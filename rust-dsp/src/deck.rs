use std::f32::consts::PI;

/// Simple 2nd-order biquad filter (zero allocation, per-channel state).
#[derive(Clone, Copy)]
struct Biquad {
    b0: f32,
    b1: f32,
    b2: f32,
    a1: f32,
    a2: f32,
    x1: f32,
    x2: f32,
    y1: f32,
    y2: f32,
}

impl Biquad {
    fn new() -> Self {
        Self {
            b0: 1.0,
            b1: 0.0,
            b2: 0.0,
            a1: 0.0,
            a2: 0.0,
            x1: 0.0,
            x2: 0.0,
            y1: 0.0,
            y2: 0.0,
        }
    }

    #[inline]
    fn process(&mut self, x: f32) -> f32 {
        let mut y = self.b0 * x + self.b1 * self.x1 + self.b2 * self.x2
            - self.a1 * self.y1
            - self.a2 * self.y2;
        if y.abs() < 1e-18 {
            y = 0.0;
        }
        self.x2 = self.x1;
        self.x1 = x;
        self.y2 = self.y1;
        self.y1 = y;
        y
    }

    fn set_low_shelf(&mut self, sample_rate: f32, freq: f32, gain_db: f32) {
        let a = 10.0_f32.powf(gain_db / 40.0);
        let w0 = 2.0 * PI * freq / sample_rate;
        let cos_w0 = w0.cos();
        let sin_w0 = w0.sin();
        let alpha = sin_w0 / 2.0 * 2.0_f32.sqrt();
        let two_sqrt_a_alpha = 2.0 * a.sqrt() * alpha;

        let b0 = a * ((a + 1.0) - (a - 1.0) * cos_w0 + two_sqrt_a_alpha);
        let b1 = 2.0 * a * ((a - 1.0) - (a + 1.0) * cos_w0);
        let b2 = a * ((a + 1.0) - (a - 1.0) * cos_w0 - two_sqrt_a_alpha);
        let a0 = (a + 1.0) + (a - 1.0) * cos_w0 + two_sqrt_a_alpha;
        let a1 = -2.0 * ((a - 1.0) + (a + 1.0) * cos_w0);
        let a2 = (a + 1.0) + (a - 1.0) * cos_w0 - two_sqrt_a_alpha;

        self.b0 = b0 / a0;
        self.b1 = b1 / a0;
        self.b2 = b2 / a0;
        self.a1 = a1 / a0;
        self.a2 = a2 / a0;
    }

    fn set_peaking(&mut self, sample_rate: f32, freq: f32, q: f32, gain_db: f32) {
        let a = 10.0_f32.powf(gain_db / 40.0);
        let w0 = 2.0 * PI * freq / sample_rate;
        let cos_w0 = w0.cos();
        let sin_w0 = w0.sin();
        let alpha = sin_w0 / (2.0 * q);

        let b0 = 1.0 + alpha * a;
        let b1 = -2.0 * cos_w0;
        let b2 = 1.0 - alpha * a;
        let a0 = 1.0 + alpha / a;
        let a1 = -2.0 * cos_w0;
        let a2 = 1.0 - alpha / a;

        self.b0 = b0 / a0;
        self.b1 = b1 / a0;
        self.b2 = b2 / a0;
        self.a1 = a1 / a0;
        self.a2 = a2 / a0;
    }

    fn set_high_shelf(&mut self, sample_rate: f32, freq: f32, gain_db: f32) {
        let a = 10.0_f32.powf(gain_db / 40.0);
        let w0 = 2.0 * PI * freq / sample_rate;
        let cos_w0 = w0.cos();
        let sin_w0 = w0.sin();
        let alpha = sin_w0 / 2.0 * 2.0_f32.sqrt();
        let two_sqrt_a_alpha = 2.0 * a.sqrt() * alpha;

        let b0 = a * ((a + 1.0) + (a - 1.0) * cos_w0 + two_sqrt_a_alpha);
        let b1 = -2.0 * a * ((a - 1.0) + (a + 1.0) * cos_w0);
        let b2 = a * ((a + 1.0) + (a - 1.0) * cos_w0 - two_sqrt_a_alpha);
        let a0 = (a + 1.0) - (a - 1.0) * cos_w0 + two_sqrt_a_alpha;
        let a1 = 2.0 * ((a - 1.0) - (a + 1.0) * cos_w0);
        let a2 = (a + 1.0) - (a - 1.0) * cos_w0 - two_sqrt_a_alpha;

        self.b0 = b0 / a0;
        self.b1 = b1 / a0;
        self.b2 = b2 / a0;
        self.a1 = a1 / a0;
        self.a2 = a2 / a0;
    }
}

/// Converts normalized DJ EQ knob (0.0..2.0, 1.0 = 0dB, 0.0 = -26dB kill, 2.0 = +12dB) to dB.
#[inline]
fn knob_to_db(val: f32) -> f32 {
    if val <= 1.0 {
        // 0.0 -> -26 dB, 1.0 -> 0 dB
        (val - 1.0) * 26.0
    } else {
        // 1.0 -> 0 dB, 2.0 -> +12 dB
        (val - 1.0) * 12.0
    }
}

/// Zero-allocation audio deck with 4-point Hermite interpolation, platter inertia, and 3-band EQ.
pub struct Deck {
    left: Vec<f32>,
    right: Vec<f32>,
    len: usize,
    sample_rate: f64,

    pub playhead: f64,
    pub velocity: f64,
    pub playing: bool,
    pub scratching: bool,
    pub pitch_ratio: f64,
    pub gain: f32,
    pub volume: f32,
    pub cue_enable: bool,
    pub cue_point: f64,

    eq_low_val: f32,
    eq_mid_val: f32,
    eq_high_val: f32,
    eq_low_l: Biquad,
    eq_low_r: Biquad,
    eq_mid_l: Biquad,
    eq_mid_r: Biquad,
    eq_high_l: Biquad,
    eq_high_r: Biquad,

    scratch_impulse: f64,
    scratch_velocity: f64,
    pub peak_l: f32,
    pub peak_r: f32,
}

impl Deck {
    pub fn new(sample_rate: f64) -> Self {
        let mut d = Self {
            left: Vec::new(),
            right: Vec::new(),
            len: 0,
            sample_rate,
            playhead: 0.0,
            velocity: 0.0,
            playing: false,
            scratching: false,
            pitch_ratio: 1.0,
            gain: 1.0,
            volume: 1.0,
            cue_enable: false,
            cue_point: 0.0,
            eq_low_val: 1.0,
            eq_mid_val: 1.0,
            eq_high_val: 1.0,
            eq_low_l: Biquad::new(),
            eq_low_r: Biquad::new(),
            eq_mid_l: Biquad::new(),
            eq_mid_r: Biquad::new(),
            eq_high_l: Biquad::new(),
            eq_high_r: Biquad::new(),
            scratch_impulse: 0.0,
            scratch_velocity: 0.0,
            peak_l: 0.0,
            peak_r: 0.0,
        };
        d.set_eq_low(1.0);
        d.set_eq_mid(1.0);
        d.set_eq_high(1.0);
        d
    }

    pub fn load_track(&mut self, left: &[f32], right: &[f32]) {
        let len = left.len().min(right.len());
        self.left.clear();
        self.right.clear();
        self.left.extend_from_slice(&left[..len]);
        self.right.extend_from_slice(&right[..len]);
        self.len = len;
        self.playhead = 0.0;
        self.velocity = 0.0;
        self.playing = false;
        self.scratching = false;
        self.cue_point = 0.0;
        self.scratch_impulse = 0.0;
        self.scratch_velocity = 0.0;
        self.peak_l = 0.0;
        self.peak_r = 0.0;
    }

    #[inline]
    pub fn total_samples(&self) -> usize {
        self.len
    }

    #[inline]
    pub fn playhead_seconds(&self) -> f32 {
        if self.sample_rate > 0.0 {
            (self.playhead / self.sample_rate) as f32
        } else {
            0.0
        }
    }

    #[inline]
    pub fn set_playing(&mut self, play: bool) {
        if self.len == 0 {
            self.playing = false;
            return;
        }
        if play && self.playhead >= (self.len.saturating_sub(1)) as f64 {
            self.playhead = 0.0;
        }
        self.playing = play;
    }

    #[inline]
    pub fn set_scratching(&mut self, active: bool) {
        self.scratching = active;
        if !active {
            self.scratch_impulse = 0.0;
        } else {
            self.scratch_velocity = 0.0;
        }
    }

    #[inline]
    pub fn add_scratch_delta(&mut self, delta_samples: f64) {
        self.scratch_impulse += delta_samples;
    }

    #[inline]
    pub fn seek_seconds(&mut self, seconds: f64) {
        if self.len == 0 {
            return;
        }
        self.playhead = (seconds * self.sample_rate).clamp(0.0, (self.len - 1) as f64);
    }

    #[inline]
    pub fn trigger_cue(&mut self, pressed: bool) {
        if self.len == 0 {
            return;
        }
        if pressed {
            self.playhead = self.cue_point.clamp(0.0, (self.len - 1) as f64);
            self.playing = true;
        } else {
            self.playing = false;
            self.playhead = self.cue_point.clamp(0.0, (self.len - 1) as f64);
            self.velocity = 0.0;
        }
    }

    #[inline]
    pub fn set_cue_here(&mut self) {
        self.cue_point = self.playhead;
    }

    pub fn set_eq_low(&mut self, val: f32) {
        self.eq_low_val = val.clamp(0.0, 2.0);
        let db = knob_to_db(self.eq_low_val);
        let sr = self.sample_rate as f32;
        self.eq_low_l.set_low_shelf(sr, 250.0, db);
        self.eq_low_r.set_low_shelf(sr, 250.0, db);
    }

    pub fn set_eq_mid(&mut self, val: f32) {
        self.eq_mid_val = val.clamp(0.0, 2.0);
        let db = knob_to_db(self.eq_mid_val);
        let sr = self.sample_rate as f32;
        self.eq_mid_l.set_peaking(sr, 1000.0, 0.85, db);
        self.eq_mid_r.set_peaking(sr, 1000.0, 0.85, db);
    }

    pub fn set_eq_high(&mut self, val: f32) {
        self.eq_high_val = val.clamp(0.0, 2.0);
        let db = knob_to_db(self.eq_high_val);
        let sr = self.sample_rate as f32;
        self.eq_high_l.set_high_shelf(sr, 2800.0, db);
        self.eq_high_r.set_high_shelf(sr, 2800.0, db);
    }

    #[inline]
    fn sample_at(buf: &[f32], idx: isize, len: usize) -> f32 {
        if idx < 0 || (idx as usize) >= len {
            0.0
        } else {
            unsafe { *buf.get_unchecked(idx as usize) }
        }
    }

    #[inline]
    fn hermite(buf: &[f32], pos: f64, len: usize) -> f32 {
        let idx = pos.floor() as isize;
        let t = (pos - (idx as f64)) as f32;

        let y0 = Self::sample_at(buf, idx - 1, len);
        let y1 = Self::sample_at(buf, idx, len);
        let y2 = Self::sample_at(buf, idx + 1, len);
        let y3 = Self::sample_at(buf, idx + 2, len);

        let c0 = y1;
        let c1 = 0.5 * (y2 - y0);
        let c2 = y0 - 2.5 * y1 + 2.0 * y2 - 0.5 * y3;
        let c3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2);

        ((c3 * t + c2) * t + c1) * t + c0
    }

    /// Zero-allocation audio render for one 128-sample block with 3-band EQ, vinyl brake, & channel fader.
    pub fn process_block(&mut self, out_l: &mut [f32], out_r: &mut [f32], brake_mult: f64) {
        let block_len = out_l.len().min(out_r.len());
        if self.len == 0 || block_len == 0 {
            for i in 0..block_len {
                out_l[i] = 0.0;
                out_r[i] = 0.0;
            }
            self.peak_l = 0.0;
            self.peak_r = 0.0;
            self.velocity = 0.0;
            return;
        }

        let target_vel = if self.scratching {
            let raw_vel = (self.scratch_impulse / (block_len as f64)).clamp(-16.0, 16.0);
            self.scratch_impulse = 0.0;
            self.scratch_velocity += (raw_vel - self.scratch_velocity) * 0.45;
            if self.scratch_velocity.abs() < 0.002 && raw_vel == 0.0 {
                self.scratch_velocity = 0.0;
            }
            self.scratch_velocity
        } else if self.playing {
            self.pitch_ratio * brake_mult
        } else {
            0.0
        };

        let smoothing = if self.scratching { 0.65 } else { 0.16 };
        let start_vel = self.velocity;
        let end_vel = start_vel + (target_vel - start_vel) * smoothing;
        let vel_step = (end_vel - start_vel) / (block_len as f64);

        let max_pos = (self.len - 1) as f64;
        let mut peak_l: f32 = 0.0;
        let mut peak_r: f32 = 0.0;
        let mut cur_vel = start_vel;
        let ch_gain = self.gain * self.volume;

        // Kill-switch attenuation if all EQs are at 0
        let eq_kill_l = self.eq_low_val < 0.01 && self.eq_mid_val < 0.01 && self.eq_high_val < 0.01;

        for i in 0..block_len {
            cur_vel += vel_step;

            if cur_vel.abs() < 1e-5 && !self.playing && !self.scratching {
                out_l[i] = 0.0;
                out_r[i] = 0.0;
                continue;
            }

            let raw_l = Self::hermite(&self.left, self.playhead, self.len) * self.gain;
            let raw_r = Self::hermite(&self.right, self.playhead, self.len) * self.gain;

            let eq_l = if eq_kill_l {
                0.0
            } else {
                let s = self.eq_low_l.process(raw_l);
                let s = self.eq_mid_l.process(s);
                self.eq_high_l.process(s)
            };

            let eq_r = if eq_kill_l {
                0.0
            } else {
                let s = self.eq_low_r.process(raw_r);
                let s = self.eq_mid_r.process(s);
                self.eq_high_r.process(s)
            };

            let l = eq_l * self.volume;
            let r = eq_r * self.volume;

            out_l[i] = l;
            out_r[i] = r;

            // Pre-fader-ish / post-EQ VU for channel meter
            let ml = (eq_l * (if ch_gain > 0.0 { 1.0 } else { 0.0 })).abs();
            let mr = (eq_r * (if ch_gain > 0.0 { 1.0 } else { 0.0 })).abs();
            if ml > peak_l {
                peak_l = ml;
            }
            if mr > peak_r {
                peak_r = mr;
            }

            self.playhead += cur_vel;

            if self.playhead < 0.0 {
                self.playhead = 0.0;
                if !self.scratching {
                    cur_vel = 0.0;
                }
            } else if self.playhead >= max_pos {
                self.playhead = max_pos;
                if !self.scratching && self.playing {
                    self.playing = false;
                    cur_vel = 0.0;
                }
            }
        }

        self.velocity = if !self.playing && !self.scratching && end_vel.abs() < 0.002 {
            0.0
        } else {
            end_vel
        };
        self.peak_l = peak_l;
        self.peak_r = peak_r;
    }
}
