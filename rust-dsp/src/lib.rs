pub mod analysis;
mod deck;
mod fx;

use deck::Deck;
use fx::DeckFxRack;
use wasm_bindgen::prelude::*;

const BLOCK_SIZE: usize = 128;

// Ring buffer command opcodes (shared with JS)
pub const CMD_PLAY_PAUSE: i32 = 1;
pub const CMD_SCRATCH_TOUCH: i32 = 2;
pub const CMD_SCRATCH_DELTA: i32 = 3;
pub const CMD_SET_PITCH: i32 = 4;
pub const CMD_SET_GAIN: i32 = 5;
pub const CMD_SEEK_SECONDS: i32 = 6;
pub const CMD_CUE_PRESS: i32 = 7;
pub const CMD_SET_CUE_HERE: i32 = 8;
pub const CMD_SET_VOLUME: i32 = 9;
pub const CMD_SET_EQ_LOW: i32 = 10;
pub const CMD_SET_EQ_MID: i32 = 11;
pub const CMD_SET_EQ_HIGH: i32 = 12;
pub const CMD_SET_CUE_ENABLE: i32 = 13;

// Global mixer commands
pub const CMD_SET_CROSSFADER: i32 = 20;
pub const CMD_SET_XFADER_CURVE: i32 = 21;
pub const CMD_SET_XFADER_REVERSE: i32 = 22;
pub const CMD_SET_CUE_MIX: i32 = 23;
pub const CMD_SET_MASTER_GAIN: i32 = 24;
pub const CMD_SET_SPLIT_MONO: i32 = 25;

// Per-deck FX commands
pub const CMD_FX_SET_BPM: i32 = 30;
pub const CMD_FX_SLIP_ACTIVE: i32 = 31;
pub const CMD_FX_SLIP_DIV: i32 = 32;
pub const CMD_FX_BRAKE_ACTIVE: i32 = 33;
pub const CMD_FX_BRAKE_DUR: i32 = 34;
pub const CMD_FX_ECHO_ACTIVE: i32 = 35;
pub const CMD_FX_ECHO_WET: i32 = 36;
pub const CMD_FX_ECHO_FEEDBACK: i32 = 37;
pub const CMD_FX_CRUSH_ACTIVE: i32 = 38;
pub const CMD_FX_CRUSH_MACRO: i32 = 39;
pub const CMD_FX_GATER_ACTIVE: i32 = 40;
pub const CMD_FX_GATER_DIV: i32 = 41;
pub const CMD_FX_GATER_DEPTH: i32 = 42;

// Stems, Auto-Loops & Hot Cues
pub const CMD_STEM_ENABLE: i32 = 50; // i_val: (stem_idx << 1) | (enabled ? 1 : 0)
pub const CMD_TOGGLE_LOOP: i32 = 51; // f_val: beats (0 = exit)
pub const CMD_HOT_CUE_TRIGGER: i32 = 52; // i_val: slot 0..7
pub const CMD_HOT_CUE_CLEAR: i32 = 53; // i_val: slot 0..7

#[wasm_bindgen]
pub struct DspEngine {
    decks: [Deck; 2],
    fx: [DeckFxRack; 2],
    deck_a_l: Vec<f32>,
    deck_a_r: Vec<f32>,
    deck_b_l: Vec<f32>,
    deck_b_r: Vec<f32>,

    out_m_l: Vec<f32>,
    out_m_r: Vec<f32>,
    out_c_l: Vec<f32>,
    out_c_r: Vec<f32>,

    crossfader: f32,
    xfader_curve: f32,
    xfader_reverse: bool,
    cue_mix: f32,
    master_gain: f32,
    split_mono: bool,
    master_peak_l: f32,
    master_peak_r: f32,
}

#[wasm_bindgen]
impl DspEngine {
    #[wasm_bindgen(constructor)]
    pub fn new(sample_rate: f64) -> Self {
        Self {
            decks: [Deck::new(sample_rate), Deck::new(sample_rate)],
            fx: [
                DeckFxRack::new(sample_rate as f32),
                DeckFxRack::new(sample_rate as f32),
            ],
            deck_a_l: vec![0.0; BLOCK_SIZE],
            deck_a_r: vec![0.0; BLOCK_SIZE],
            deck_b_l: vec![0.0; BLOCK_SIZE],
            deck_b_r: vec![0.0; BLOCK_SIZE],
            out_m_l: vec![0.0; BLOCK_SIZE],
            out_m_r: vec![0.0; BLOCK_SIZE],
            out_c_l: vec![0.0; BLOCK_SIZE],
            out_c_r: vec![0.0; BLOCK_SIZE],
            crossfader: 0.0,
            xfader_curve: 0.75,
            xfader_reverse: false,
            cue_mix: 0.25,
            master_gain: 1.0,
            split_mono: false,
            master_peak_l: 0.0,
            master_peak_r: 0.0,
        }
    }

    pub fn load_track(&mut self, deck_id: i32, left: &[f32], right: &[f32]) {
        if deck_id == 0 || deck_id == 1 {
            self.decks[deck_id as usize].load_track(left, right);
        }
    }

    pub fn load_stems(
        &mut self,
        deck_id: i32,
        voc_l: &[i16],
        voc_r: &[i16],
        inst_l: &[i16],
        inst_r: &[i16],
        bass_l: &[i16],
        bass_r: &[i16],
        drum_l: &[i16],
        drum_r: &[i16],
    ) {
        if deck_id == 0 || deck_id == 1 {
            self.decks[deck_id as usize].load_stems(
                voc_l, voc_r, inst_l, inst_r, bass_l, bass_r, drum_l, drum_r,
            );
        }
    }

    pub fn apply_control(&mut self, cmd: i32, deck_id: i32, i_val: i32, f_val: f32) {
        match cmd {
            CMD_SET_CROSSFADER => {
                self.crossfader = f_val.clamp(-1.0, 1.0);
                return;
            }
            CMD_SET_XFADER_CURVE => {
                self.xfader_curve = f_val.clamp(0.0, 1.0);
                return;
            }
            CMD_SET_XFADER_REVERSE => {
                self.xfader_reverse = i_val != 0;
                return;
            }
            CMD_SET_CUE_MIX => {
                self.cue_mix = f_val.clamp(0.0, 1.0);
                return;
            }
            CMD_SET_MASTER_GAIN => {
                self.master_gain = f_val.clamp(0.0, 2.0);
                return;
            }
            CMD_SET_SPLIT_MONO => {
                self.split_mono = i_val != 0;
                return;
            }
            _ => {}
        }

        if deck_id != 0 && deck_id != 1 {
            return;
        }
        let d_idx = deck_id as usize;
        let deck = &mut self.decks[d_idx];
        let fx = &mut self.fx[d_idx];

        match cmd {
            CMD_PLAY_PAUSE => {
                if i_val < 0 {
                    deck.set_playing(!deck.playing);
                } else {
                    deck.set_playing(i_val != 0);
                }
            }
            CMD_SCRATCH_TOUCH => deck.set_scratching(i_val != 0),
            CMD_SCRATCH_DELTA => deck.add_scratch_delta(f_val as f64),
            CMD_SET_PITCH => deck.pitch_ratio = (f_val as f64).clamp(0.25, 2.0),
            CMD_SET_GAIN => deck.gain = f_val.clamp(0.0, 2.0),
            CMD_SEEK_SECONDS => deck.seek_seconds(f_val as f64),
            CMD_CUE_PRESS => deck.trigger_cue(i_val != 0),
            CMD_SET_CUE_HERE => deck.set_cue_here(),
            CMD_SET_VOLUME => deck.volume = f_val.clamp(0.0, 1.5),
            CMD_SET_EQ_LOW => deck.set_eq_low(f_val),
            CMD_SET_EQ_MID => deck.set_eq_mid(f_val),
            CMD_SET_EQ_HIGH => deck.set_eq_high(f_val),
            CMD_SET_CUE_ENABLE => deck.cue_enable = i_val != 0,

            // FX commands
            CMD_FX_SET_BPM => fx.bpm = f_val.clamp(60.0, 200.0),
            CMD_FX_SLIP_ACTIVE => fx.set_slip_roll(i_val != 0),
            CMD_FX_SLIP_DIV => fx.slip_div = f_val.clamp(0.0625, 1.0),
            CMD_FX_BRAKE_ACTIVE => fx.set_vinyl_brake(i_val != 0),
            CMD_FX_BRAKE_DUR => fx.brake_duration = f_val.clamp(0.2, 2.0),
            CMD_FX_ECHO_ACTIVE => fx.echo_active = i_val != 0,
            CMD_FX_ECHO_WET => fx.echo_wet = f_val.clamp(0.0, 1.0),
            CMD_FX_ECHO_FEEDBACK => fx.echo_feedback = f_val.clamp(0.0, 1.0),
            CMD_FX_CRUSH_ACTIVE => fx.crush_active = i_val != 0,
            CMD_FX_CRUSH_MACRO => fx.crush_macro = f_val.clamp(0.0, 1.0),
            CMD_FX_GATER_ACTIVE => fx.gater_active = i_val != 0,
            CMD_FX_GATER_DIV => fx.gater_div = f_val.clamp(0.125, 1.0),
            CMD_FX_GATER_DEPTH => fx.gater_depth = f_val.clamp(0.0, 1.0),
            CMD_STEM_ENABLE => {
                let stem_idx = (i_val >> 1) as usize;
                let enabled = (i_val & 1) != 0;
                deck.set_stem_enable(stem_idx, enabled);
            }
            CMD_TOGGLE_LOOP => {
                let bpm = fx.bpm as f64;
                deck.toggle_loop(f_val as f64, bpm);
            }
            CMD_HOT_CUE_TRIGGER => deck.trigger_hot_cue(i_val as usize),
            CMD_HOT_CUE_CLEAR => deck.clear_hot_cue(i_val as usize),
            _ => {}
        }
    }

    #[inline]
    fn crossfader_gains(&self) -> (f32, f32) {
        let mut x = self.crossfader;
        if self.xfader_reverse {
            x = -x;
        }
        let t = (x + 1.0) * 0.5;
        let sharp = self.xfader_curve;
        let exp = 0.5 - sharp * 0.46;
        let gain_a = (1.0 - t).powf(exp).clamp(0.0, 1.0);
        let gain_b = t.powf(exp).clamp(0.0, 1.0);
        (gain_a, gain_b)
    }

    pub fn process_block(&mut self) {
        let brake_a = self.fx[0].step_brake_multiplier(BLOCK_SIZE);
        let brake_b = self.fx[1].step_brake_multiplier(BLOCK_SIZE);

        self.decks[0].process_block(&mut self.deck_a_l, &mut self.deck_a_r, brake_a);
        self.decks[1].process_block(&mut self.deck_b_l, &mut self.deck_b_r, brake_b);

        self.fx[0].process_block(&mut self.deck_a_l, &mut self.deck_a_r);
        self.fx[1].process_block(&mut self.deck_b_l, &mut self.deck_b_r);

        let (xf_a, xf_b) = self.crossfader_gains();
        let cue_a = if self.decks[0].cue_enable { 1.0_f32 } else { 0.0_f32 };
        let cue_b = if self.decks[1].cue_enable { 1.0_f32 } else { 0.0_f32 };
        let master_in_cue = self.cue_mix;
        let cue_only_mix = 1.0 - self.cue_mix;

        let mut m_peak_l: f32 = 0.0;
        let mut m_peak_r: f32 = 0.0;

        for i in 0..BLOCK_SIZE {
            let al = self.deck_a_l[i];
            let ar = self.deck_a_r[i];
            let bl = self.deck_b_l[i];
            let br = self.deck_b_r[i];

            let ml = (al * xf_a + bl * xf_b) * self.master_gain;
            let mr = (ar * xf_a + br * xf_b) * self.master_gain;

            let cl = (al * cue_a + bl * cue_b) * cue_only_mix + ml * master_in_cue;
            let cr = (ar * cue_a + br * cue_b) * cue_only_mix + mr * master_in_cue;

            if self.split_mono {
                let m_mono = (ml + mr) * 0.5;
                let c_mono = (cl + cr) * 0.5;
                self.out_m_l[i] = m_mono;
                self.out_m_r[i] = c_mono;
                self.out_c_l[i] = c_mono;
                self.out_c_r[i] = c_mono;
            } else {
                self.out_m_l[i] = ml;
                self.out_m_r[i] = mr;
                self.out_c_l[i] = cl;
                self.out_c_r[i] = cr;
            }

            let aml = ml.abs();
            let amr = mr.abs();
            if aml > m_peak_l {
                m_peak_l = aml;
            }
            if amr > m_peak_r {
                m_peak_r = amr;
            }
        }

        self.master_peak_l = m_peak_l;
        self.master_peak_r = m_peak_r;
    }

    pub fn out_m_l_ptr(&self) -> *const f32 {
        self.out_m_l.as_ptr()
    }
    pub fn out_m_r_ptr(&self) -> *const f32 {
        self.out_m_r.as_ptr()
    }
    pub fn out_c_l_ptr(&self) -> *const f32 {
        self.out_c_l.as_ptr()
    }
    pub fn out_c_r_ptr(&self) -> *const f32 {
        self.out_c_r.as_ptr()
    }

    pub fn playhead_seconds(&self, deck_id: i32) -> f32 {
        if deck_id == 0 || deck_id == 1 {
            self.decks[deck_id as usize].playhead_seconds()
        } else {
            0.0
        }
    }

    pub fn velocity(&self, deck_id: i32) -> f32 {
        if deck_id == 0 || deck_id == 1 {
            self.decks[deck_id as usize].velocity as f32
        } else {
            0.0
        }
    }

    pub fn is_playing(&self, deck_id: i32) -> i32 {
        if (deck_id == 0 || deck_id == 1) && self.decks[deck_id as usize].playing {
            1
        } else {
            0
        }
    }

    pub fn is_scratching(&self, deck_id: i32) -> i32 {
        if (deck_id == 0 || deck_id == 1) && self.decks[deck_id as usize].scratching {
            1
        } else {
            0
        }
    }

    pub fn peak_l(&self, deck_id: i32) -> f32 {
        if deck_id == 0 || deck_id == 1 {
            self.decks[deck_id as usize].peak_l
        } else {
            0.0
        }
    }

    pub fn peak_r(&self, deck_id: i32) -> f32 {
        if deck_id == 0 || deck_id == 1 {
            self.decks[deck_id as usize].peak_r
        } else {
            0.0
        }
    }

    pub fn total_samples(&self, deck_id: i32) -> usize {
        if deck_id == 0 || deck_id == 1 {
            self.decks[deck_id as usize].total_samples()
        } else {
            0
        }
    }

    pub fn master_peak_l(&self) -> f32 {
        self.master_peak_l
    }

    pub fn master_peak_r(&self) -> f32 {
        self.master_peak_r
    }
}
