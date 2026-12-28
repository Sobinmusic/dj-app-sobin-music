use std::f32::consts::PI;

const MAX_DELAY_SAMPLES: usize = 96_000; // 2.0s at 48 kHz

/// 12dB/oct State Variable Filter (Chamberlin SVF)
#[derive(Clone, Copy)]
struct SvfStage {
    low: f32,
    band: f32,
}

impl SvfStage {
    fn new() -> Self {
        Self { low: 0.0, band: 0.0 }
    }

    #[inline]
    fn process_lp(&mut self, input: f32, f: f32, q_inv: f32) -> f32 {
        self.low += f * self.band;
        let high = input - self.low - q_inv * self.band;
        self.band += f * high;
        // Soft-limit & flush denormals for stability at high resonance / silent tails
        if self.band.abs() < 1e-18 {
            self.band = 0.0;
        } else {
            self.band = self.band.clamp(-4.0, 4.0);
        }
        if self.low.abs() < 1e-18 {
            self.low = 0.0;
        } else {
            self.low = self.low.clamp(-4.0, 4.0);
        }
        self.low
    }
}

/// Zero-allocation 5-effect DJ FX Rack per deck.
/// All circular buffers are pre-allocated at `new()`.
pub struct DeckFxRack {
    sample_rate: f32,
    pub bpm: f32,

    // 1. Beat-Synced Slip Roll
    pub slip_active: bool,
    pub slip_div: f32, // 0.5, 0.25, 0.125, 0.0625 beats
    slip_buf_l: Vec<f32>,
    slip_buf_r: Vec<f32>,
    slip_write: usize,
    slip_read: usize,
    slip_len: usize,

    // 2. Vinyl Brake / Tape Stop
    pub brake_active: bool,
    pub brake_duration: f32, // 0.2 .. 2.0 sec
    pub brake_env: f32,      // 1.0 -> 0.0

    // 3. Dub Echo / Freeze Reverb
    pub echo_active: bool,
    pub echo_wet: f32,
    pub echo_feedback: f32, // 0.0 .. 1.0 (1.0 = freeze)
    pub echo_div: f32,      // beat division
    echo_buf_l: Vec<f32>,
    echo_buf_r: Vec<f32>,
    echo_idx: usize,
    echo_bp_l: SvfStage,
    echo_bp_r: SvfStage,

    // 4. Bitcrusher + 24dB/oct Resonant SVF Sweep
    pub crush_active: bool,
    pub crush_macro: f32, // 0.0 .. 1.0
    crush_hold_l: f32,
    crush_hold_r: f32,
    crush_counter: usize,
    svf1_l: SvfStage,
    svf2_l: SvfStage,
    svf1_r: SvfStage,
    svf2_r: SvfStage,

    // 5. Gater / Slicer
    pub gater_active: bool,
    pub gater_div: f32,   // 0.5 (1/8) or 0.25 (1/16)
    pub gater_depth: f32, // 0.0 .. 1.0
    gater_phase: f32,
    gater_env: f32,
}

impl DeckFxRack {
    pub fn new(sample_rate: f32) -> Self {
        Self {
            sample_rate,
            bpm: 120.0,
            slip_active: false,
            slip_div: 0.25,
            slip_buf_l: vec![0.0; MAX_DELAY_SAMPLES],
            slip_buf_r: vec![0.0; MAX_DELAY_SAMPLES],
            slip_write: 0,
            slip_read: 0,
            slip_len: 12_000,
            brake_active: false,
            brake_duration: 0.8,
            brake_env: 1.0,
            echo_active: false,
            echo_wet: 0.45,
            echo_feedback: 0.55,
            echo_div: 0.75,
            echo_buf_l: vec![0.0; MAX_DELAY_SAMPLES],
            echo_buf_r: vec![0.0; MAX_DELAY_SAMPLES],
            echo_idx: 0,
            echo_bp_l: SvfStage::new(),
            echo_bp_r: SvfStage::new(),
            crush_active: false,
            crush_macro: 0.0,
            crush_hold_l: 0.0,
            crush_hold_r: 0.0,
            crush_counter: 0,
            svf1_l: SvfStage::new(),
            svf2_l: SvfStage::new(),
            svf1_r: SvfStage::new(),
            svf2_r: SvfStage::new(),
            gater_active: false,
            gater_div: 0.25,
            gater_depth: 0.9,
            gater_phase: 0.0,
            gater_env: 1.0,
        }
    }

    pub fn set_slip_roll(&mut self, active: bool) {
        if active && !self.slip_active {
            let beat_sec = 60.0 / self.bpm.max(60.0);
            let samples = (beat_sec * self.slip_div * self.sample_rate).round() as usize;
            self.slip_len = samples.clamp(512, MAX_DELAY_SAMPLES - 1);
            // Start reading from `slip_len` samples behind `slip_write`
            self.slip_read = (self.slip_write + MAX_DELAY_SAMPLES - self.slip_len) % MAX_DELAY_SAMPLES;
        }
        self.slip_active = active;
    }

    pub fn set_vinyl_brake(&mut self, active: bool) {
        self.brake_active = active;
        if !active {
            self.brake_env = 1.0;
        }
    }

    /// Updates & returns the current vinyl brake velocity multiplier (1.0 = normal, 0.0 = stopped).
    #[inline]
    pub fn step_brake_multiplier(&mut self, block_len: usize) -> f64 {
        if !self.brake_active {
            if self.brake_env < 1.0 {
                self.brake_env = (self.brake_env + 0.08).min(1.0);
            }
            return self.brake_env as f64;
        }
        let dur_samples = (self.brake_duration.clamp(0.2, 2.0) * self.sample_rate).max(128.0);
        // Exponential decay reaching ~0.01 over `brake_duration`
        let decay = (-4.6_f32 * (block_len as f32) / dur_samples).exp();
        self.brake_env *= decay;
        if self.brake_env < 0.002 {
            self.brake_env = 0.0;
        }
        self.brake_env as f64
    }

    /// Zero-allocation FX chain processing over a 128-sample stereo block.
    pub fn process_block(&mut self, buf_l: &mut [f32], buf_r: &mut [f32]) {
        let n = buf_l.len().min(buf_r.len());
        let beat_sec = 60.0 / self.bpm.max(60.0);

        let echo_delay = ((beat_sec * self.echo_div * self.sample_rate).round() as usize)
            .clamp(256, MAX_DELAY_SAMPLES - 1);

        let gater_period = (beat_sec * self.gater_div * self.sample_rate).max(256.0);

        // Bitcrusher + 24dB/oct SVF parameters
        let macro_v = self.crush_macro.clamp(0.0, 1.0);
        let downsample = 1 + (macro_v * 18.0) as usize;
        let bits = 16.0 - macro_v * 11.5;
        let levels = 2.0_f32.powf(bits);
        // Sweep cutoff from 18 kHz down to 220 Hz
        let cutoff = 18000.0 * (220.0_f32 / 18000.0).powf(macro_v);
        let svf_f = (2.0 * (PI * cutoff / self.sample_rate).sin()).clamp(0.01, 1.4);
        let q_inv = (1.2 - macro_v * 0.85).max(0.22);

        // Dub Echo band-pass coefficient (~1100 Hz)
        let bp_f = (2.0 * (PI * 1100.0 / self.sample_rate).sin()).clamp(0.01, 1.2);

        for i in 0..n {
            let mut l = buf_l[i];
            let mut r = buf_r[i];

            // 1. Slip Roll (record always, substitute when active)
            self.slip_buf_l[self.slip_write] = l;
            self.slip_buf_r[self.slip_write] = r;
            self.slip_write = (self.slip_write + 1) % MAX_DELAY_SAMPLES;

            if self.slip_active {
                l = self.slip_buf_l[self.slip_read];
                r = self.slip_buf_r[self.slip_read];
                self.slip_read += 1;
                // Wrap within the captured loop window
                let loop_start =
                    (self.slip_write + MAX_DELAY_SAMPLES - self.slip_len) % MAX_DELAY_SAMPLES;
                if self.slip_read >= MAX_DELAY_SAMPLES {
                    self.slip_read = 0;
                }
                let dist = (self.slip_read + MAX_DELAY_SAMPLES - loop_start) % MAX_DELAY_SAMPLES;
                if dist >= self.slip_len {
                    self.slip_read = loop_start;
                }
            }

            // 2. Bitcrusher + 24dB/oct SVF
            if self.crush_active && macro_v > 0.01 {
                if self.crush_counter == 0 {
                    self.crush_hold_l = (l * levels).round() / levels;
                    self.crush_hold_r = (r * levels).round() / levels;
                }
                self.crush_counter = (self.crush_counter + 1) % downsample;

                let lp1_l = self.svf1_l.process_lp(self.crush_hold_l, svf_f, q_inv);
                l = self.svf2_l.process_lp(lp1_l, svf_f, q_inv);

                let lp1_r = self.svf1_r.process_lp(self.crush_hold_r, svf_f, q_inv);
                r = self.svf2_r.process_lp(lp1_r, svf_f, q_inv);
            }

            // 3. Gater / Slicer
            if self.gater_active {
                self.gater_phase += 1.0;
                if self.gater_phase >= gater_period {
                    self.gater_phase -= gater_period;
                }
                let target = if (self.gater_phase / gater_period) < 0.5 {
                    1.0
                } else {
                    1.0 - self.gater_depth.clamp(0.0, 1.0)
                };
                self.gater_env += (target - self.gater_env) * 0.08;
                l *= self.gater_env;
                r *= self.gater_env;
            }

            // 4. Dub Echo / Freeze Reverb
            let read_idx = (self.echo_idx + MAX_DELAY_SAMPLES - echo_delay) % MAX_DELAY_SAMPLES;
            let tap_l = self.echo_buf_l[read_idx];
            let tap_r = self.echo_buf_r[read_idx];

            if self.echo_active {
                let freeze = self.echo_feedback >= 0.99;
                let fb = if freeze { 1.0 } else { self.echo_feedback.clamp(0.0, 0.96) };
                let in_gain = if freeze { 0.0 } else { 1.0 };

                // Band-pass + tanh soft-clipper inside feedback loop
                self.echo_bp_l.process_lp(tap_l, bp_f, 0.7);
                let filt_l = self.echo_bp_l.band;
                self.echo_bp_r.process_lp(tap_r, bp_f, 0.7);
                let filt_r = self.echo_bp_r.band;

                let fb_l = ((l * in_gain) + filt_l * fb).tanh();
                let fb_r = ((r * in_gain) + filt_r * fb).tanh();

                self.echo_buf_l[self.echo_idx] = fb_l;
                self.echo_buf_r[self.echo_idx] = fb_r;

                let wet = self.echo_wet.clamp(0.0, 1.0);
                l = l * (1.0 - wet * 0.4) + tap_l * wet;
                r = r * (1.0 - wet * 0.4) + tap_r * wet;
            } else {
                // Smoothly decay delay tail when bypassed
                self.echo_buf_l[self.echo_idx] = tap_l * 0.85;
                self.echo_buf_r[self.echo_idx] = tap_r * 0.85;
            }
            self.echo_idx = (self.echo_idx + 1) % MAX_DELAY_SAMPLES;

            buf_l[i] = l;
            buf_r[i] = r;
        }
    }
}
