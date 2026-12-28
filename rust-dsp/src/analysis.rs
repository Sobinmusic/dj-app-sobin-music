use rustfft::{num_complex::Complex, FftPlanner};
use std::f32::consts::PI;
use wasm_bindgen::prelude::*;

/// Temperley / Krumhansl-Schmuckler hybrid major & minor profiles (C, C#, D, ..., B)
const MAJOR_PROFILE: [f32; 12] = [
    5.0, 2.0, 3.5, 2.0, 4.5, 4.0, 2.0, 4.5, 2.0, 3.5, 1.5, 4.0,
];
const MINOR_PROFILE: [f32; 12] = [
    5.0, 2.0, 3.5, 4.5, 2.0, 4.0, 2.0, 4.5, 3.5, 2.0, 3.0, 2.5,
];

const MAJOR_CAMELOT: [&str; 12] = [
    "8B", "3B", "10B", "5B", "12B", "7B", "2B", "9B", "4B", "11B", "6B", "1B",
];
const MINOR_CAMELOT: [&str; 12] = [
    "5A", "12A", "7A", "2A", "9A", "4A", "11A", "6A", "1A", "8A", "3A", "10A",
];
const NOTE_NAMES: [&str; 12] = [
    "C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B",
];

#[wasm_bindgen]
pub struct AnalysisResult {
    pub bpm: f32,
    pub first_beat_sec: f32,
    key_index: usize,
    is_minor: bool,
    rgb_peaks: Vec<f32>,
    pub buckets: usize,
}

#[wasm_bindgen]
impl AnalysisResult {
    pub fn camelot(&self) -> String {
        if self.is_minor {
            MINOR_CAMELOT[self.key_index].to_string()
        } else {
            MAJOR_CAMELOT[self.key_index].to_string()
        }
    }

    pub fn key_name(&self) -> String {
        let mode = if self.is_minor { "min" } else { "maj" };
        format!("{} {}", NOTE_NAMES[self.key_index], mode)
    }

    /// Returns interleaved [low, mid, high] normalized floats (length = buckets * 3).
    pub fn take_rgb_peaks(&self) -> Vec<f32> {
        self.rgb_peaks.clone()
    }
}

#[inline]
fn autocorr_at(sig: &[f32], lag: usize, limit: usize) -> f32 {
    if lag == 0 || lag >= limit {
        return 0.0;
    }
    let n = limit - lag;
    let mut sum = 0.0_f32;
    for i in 0..n {
        sum += sig[i] * sig[i + lag];
    }
    sum / (n as f32)
}

/// Runs STFT-based BPM (bass-weighted flux + multi-harmonic comb autocorrelation),
/// first-downbeat phase, tonal Camelot key, and 3-band RGB waveform analysis in Rust/Wasm.
#[wasm_bindgen]
pub fn analyze_track(
    left: &[f32],
    right: &[f32],
    sample_rate: f32,
    target_buckets: usize,
) -> AnalysisResult {
    let len = left.len().min(right.len());
    if len < 4096 || sample_rate <= 0.0 {
        return AnalysisResult {
            bpm: 120.0,
            first_beat_sec: 0.0,
            key_index: 0,
            is_minor: false,
            rgb_peaks: vec![0.0; target_buckets.max(64) * 3],
            buckets: target_buckets.max(64),
        };
    }

    let fft_size: usize = 2048;
    let hop_size: usize = 512;
    let mut planner = FftPlanner::<f32>::new();
    let fft = planner.plan_fft_forward(fft_size);

    let hann: Vec<f32> = (0..fft_size)
        .map(|i| 0.5 * (1.0 - (2.0 * PI * (i as f32) / (fft_size as f32)).cos()))
        .collect();

    let mut buffer = vec![Complex { re: 0.0_f32, im: 0.0_f32 }; fft_size];
    let num_frames = (len - fft_size) / hop_size;
    let half_bins = fft_size / 2;

    let mut prev_log_mag = vec![0.0_f32; half_bins];
    let mut flux = Vec::with_capacity(num_frames);
    let mut chroma = [0.0_f64; 12];

    let bin_hz = sample_rate / (fft_size as f32);
    let low_max_bin = ((250.0 / bin_hz).round() as usize).clamp(1, half_bins - 1);
    let mid_max_bin = ((2500.0 / bin_hz).round() as usize).clamp(low_max_bin + 1, half_bins - 1);

    let buckets = target_buckets.max(64);
    let mut rgb_peaks = vec![0.0_f32; buckets * 3];

    for frame in 0..num_frames {
        let start = frame * hop_size;
        for i in 0..fft_size {
            let mono = (left[start + i] + right[start + i]) * 0.5;
            buffer[i].re = mono * hann[i];
            buffer[i].im = 0.0;
        }
        fft.process(&mut buffer);

        let mut frame_flux = 0.0_f32;
        let mut low_e = 0.0_f32;
        let mut mid_e = 0.0_f32;
        let mut high_e = 0.0_f32;
        let mut frame_chroma = [0.0_f64; 12];
        let mut tonal_energy = 0.0_f64;

        for b in 1..half_bins {
            let c = buffer[b];
            let mag = (c.re * c.re + c.im * c.im).sqrt();

            // Log-compressed magnitude reduces shaker/hi-hat dominance
            let log_mag = (1.0 + 10.0 * mag).ln();
            let diff = log_mag - prev_log_mag[b];
            if diff > 0.0 {
                // Weight kick/bass/log-drum (<= 250 Hz) 3.5x higher than highs
                let band_weight = if b <= low_max_bin {
                    3.5
                } else if b <= mid_max_bin {
                    1.2
                } else {
                    0.4
                };
                frame_flux += diff * band_weight;
            }
            prev_log_mag[b] = log_mag;

            if b <= low_max_bin {
                low_e += mag;
            } else if b <= mid_max_bin {
                mid_e += mag;
            } else {
                high_e += mag;
            }

            // Tonal chromagram (130 Hz .. 2400 Hz) with smooth semitone bell weighting
            let freq = (b as f32) * bin_hz;
            if (130.0..=2400.0).contains(&freq) {
                let midi = 69.0 + 12.0 * (freq / 440.0).log2();
                let nearest = midi.round();
                let cents_off = midi - nearest;
                let w = (1.0 / (1.0 + 6.0 * cents_off * cents_off)) as f64;
                let pc = ((nearest as i32).rem_euclid(12)) as usize;
                let pwr = (mag as f64) * (mag as f64) * w;
                frame_chroma[pc] += pwr;
                tonal_energy += pwr;
            }
        }

        flux.push(frame_flux);

        // Normalize frame chroma so loud drum hits don't dominate quiet harmonic pads
        if tonal_energy > 1e-6 {
            let inv = 1.0 / tonal_energy.sqrt();
            for pc in 0..12 {
                chroma[pc] += frame_chroma[pc] * inv;
            }
        }

        // Map frame into RGB peak bucket
        let bucket = (frame * buckets) / num_frames.max(1);
        let b_idx = bucket * 3;
        let nl = (low_e / (low_max_bin as f32 * 24.0)).min(1.0);
        let nm = (mid_e / ((mid_max_bin - low_max_bin) as f32 * 9.0)).min(1.0);
        let nh = (high_e / ((half_bins - mid_max_bin) as f32 * 3.5)).min(1.0);
        if nl > rgb_peaks[b_idx] {
            rgb_peaks[b_idx] = nl;
        }
        if nm > rgb_peaks[b_idx + 1] {
            rgb_peaks[b_idx + 1] = nm;
        }
        if nh > rgb_peaks[b_idx + 2] {
            rgb_peaks[b_idx + 2] = nh;
        }
    }

    // High-resolution 4096-point FFT pass for accurate low-mid pitch / Camelot Key detection
    let chroma_fft_size: usize = 4096;
    if len >= chroma_fft_size {
        let chroma_fft = planner.plan_fft_forward(chroma_fft_size);
        let chroma_hann: Vec<f32> = (0..chroma_fft_size)
            .map(|i| 0.5 * (1.0 - (2.0 * PI * (i as f32) / (chroma_fft_size as f32)).cos()))
            .collect();
        let mut c_buf = vec![Complex { re: 0.0_f32, im: 0.0_f32 }; chroma_fft_size];
        let c_hop = 2048;
        let c_frames = (len - chroma_fft_size) / c_hop;
        let c_bin_hz = sample_rate / (chroma_fft_size as f32);
        let c_half = chroma_fft_size / 2;

        chroma = [0.0_f64; 12];
        for cf in 0..c_frames {
            let start = cf * c_hop;
            for i in 0..chroma_fft_size {
                let mono = (left[start + i] + right[start + i]) * 0.5;
                c_buf[i].re = mono * chroma_hann[i];
                c_buf[i].im = 0.0;
            }
            chroma_fft.process(&mut c_buf);

            let mut fc = [0.0_f64; 12];
            let mut te = 0.0_f64;
            for b in 1..c_half {
                let freq = (b as f32) * c_bin_hz;
                if !(110.0..=2400.0).contains(&freq) {
                    continue;
                }
                let c = c_buf[b];
                let mag2 = (c.re * c.re + c.im * c.im) as f64;
                let midi = 69.0 + 12.0 * (freq / 440.0).log2();
                let nearest = midi.round();
                let cents_off = midi - nearest;
                let w = (1.0 / (1.0 + 8.0 * cents_off * cents_off)) as f64;
                let pc = ((nearest as i32).rem_euclid(12)) as usize;
                let pwr = mag2 * w;
                fc[pc] += pwr;
                te += pwr;
            }
            if te > 1e-6 {
                let inv = 1.0 / te.sqrt();
                for pc in 0..12 {
                    chroma[pc] += fc[pc] * inv;
                }
            }
        }
    }

    // 1. Adaptive Local-Mean Subtraction on Onset Flux
    let fps = sample_rate / (hop_size as f32);
    let win_radius = ((0.22 * fps).round() as usize).clamp(4, 30);
    let mut onset = vec![0.0_f32; flux.len()];
    for i in 0..flux.len() {
        let s = i.saturating_sub(win_radius);
        let e = (i + win_radius + 1).min(flux.len());
        let mut sum = 0.0_f32;
        for j in s..e {
            sum += flux[j];
        }
        let local_mean = sum / ((e - s) as f32);
        onset[i] = (flux[i] - local_mean * 1.05).max(0.0);
    }

    // 2. Multi-Harmonic Comb Autocorrelation (70..170 BPM)
    // Evaluates lag L plus 2*L (half-time/2-beat) and 4*L (1-bar) to reject 3:2 / 4:3 syncopation
    let min_bpm = 70.0_f32;
    let max_bpm = 170.0_f32;
    let min_lag = ((60.0 / max_bpm) * fps).floor() as usize;
    let max_lag = ((60.0 / min_bpm) * fps).ceil() as usize;
    let limit = onset.len().min(5500); // ~60s analysis window

    let mut best_lag = min_lag.max(1);
    let mut best_score = -1.0_f32;

    for lag in min_lag..=max_lag {
        if lag >= limit {
            break;
        }
        let c1 = autocorr_at(&onset, lag, limit);
        let c2 = autocorr_at(&onset, lag * 2, limit);
        let c4 = autocorr_at(&onset, lag * 4, limit);
        // Penalize triplet / dotted-8th false locks (1.5x lag)
        let c_tri = autocorr_at(&onset, (lag * 3) / 2, limit);

        let score = (c1 + 0.75 * c2 + 0.55 * c4 - 0.25 * c_tri).max(0.0);

        let cand_bpm = 60.0 * fps / (lag as f32);
        // Gentle DJ tempo prior centered around 95..140 BPM
        let prior = if (95.0..=140.0).contains(&cand_bpm) {
            1.08
        } else if (80.0..=155.0).contains(&cand_bpm) {
            1.02
        } else {
            0.95
        };

        let weighted = score * prior;
        if weighted > best_score {
            best_score = weighted;
            best_lag = lag;
        }
    }

    // Parabolic sub-frame interpolation around best_lag for 0.1 BPM precision
    let refined_lag = if best_lag > min_lag && best_lag < max_lag && best_lag + 1 < limit {
        let y0 = autocorr_at(&onset, best_lag - 1, limit);
        let y1 = autocorr_at(&onset, best_lag, limit);
        let y2 = autocorr_at(&onset, best_lag + 1, limit);
        let denom = y0 - 2.0 * y1 + y2;
        if denom.abs() > 1e-9 {
            let delta = (0.5 * (y0 - y2) / denom).clamp(-0.5, 0.5);
            (best_lag as f32) + delta
        } else {
            best_lag as f32
        }
    } else {
        best_lag as f32
    };

    let bpm = ((60.0 * fps / refined_lag).clamp(min_bpm, max_bpm) * 10.0).round() / 10.0;

    // 3. First Downbeat Phase Detection
    let beat_frames = (60.0 / bpm) * fps;
    let step_frames = (beat_frames.round() as usize).max(1);
    let mut best_phase = 0usize;
    let mut best_phase_energy = -1.0_f32;
    let phase_scan = step_frames.min(onset.len());
    for p in 0..phase_scan {
        let mut e = 0.0_f32;
        let mut pos = p;
        let mut count = 0;
        while pos < onset.len() && count < 32 {
            e += onset[pos];
            pos += step_frames;
            count += 1;
        }
        if e > best_phase_energy {
            best_phase_energy = e;
            best_phase = p;
        }
    }
    let first_beat_sec = (best_phase as f32) / fps;

    // 4. Camelot Key Detection (Normalized Chroma vs Temperley/Krumhansl Profiles)
    let mut best_key = 0usize;
    let mut best_minor = false;
    let mut best_corr = f64::NEG_INFINITY;

    let chroma_mean = chroma.iter().sum::<f64>() / 12.0;
    let maj_mean = MAJOR_PROFILE.iter().sum::<f32>() as f64 / 12.0;
    let min_mean = MINOR_PROFILE.iter().sum::<f32>() as f64 / 12.0;

    for root in 0..12 {
        let mut num_maj = 0.0_f64;
        let mut den_a = 0.0_f64;
        let mut den_maj = 0.0_f64;
        let mut num_min = 0.0_f64;
        let mut den_min = 0.0_f64;

        for i in 0..12 {
            let c_val = chroma[(root + i) % 12] - chroma_mean;
            let mj = (MAJOR_PROFILE[i] as f64) - maj_mean;
            let mn = (MINOR_PROFILE[i] as f64) - min_mean;
            num_maj += c_val * mj;
            num_min += c_val * mn;
            den_a += c_val * c_val;
            den_maj += mj * mj;
            den_min += mn * mn;
        }

        let corr_maj = num_maj / (den_a * den_maj).sqrt().max(1e-9);
        let corr_min = num_min / (den_a * den_min).sqrt().max(1e-9);

        if corr_maj > best_corr {
            best_corr = corr_maj;
            best_key = root;
            best_minor = false;
        }
        if corr_min > best_corr {
            best_corr = corr_min;
            best_key = root;
            best_minor = true;
        }
    }

    AnalysisResult {
        bpm,
        first_beat_sec,
        key_index: best_key,
        is_minor: best_minor,
        rgb_peaks,
        buckets,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn synth_beat_track(bpm: f32, amapiano_syncopation: bool, root_hz: f32, minor: bool) -> (Vec<f32>, Vec<f32>) {
        let sr = 48000.0_f32;
        let dur = 16.0_f32;
        let n = (sr * dur) as usize;
        let beat_sec = 60.0 / bpm;
        let mut l = vec![0.0_f32; n];
        let mut r = vec![0.0_f32; n];

        let third_ratio = if minor { 2.0_f32.powf(3.0 / 12.0) } else { 2.0_f32.powf(4.0 / 12.0) };
        let fifth_ratio = 2.0_f32.powf(7.0 / 12.0);

        for i in 0..n {
            let t = (i as f32) / sr;
            let beat_pos = t / beat_sec;
            let in_beat = beat_pos.fract();

            // Kick on every beat
            let kick = (2.0 * PI * (48.0 + 95.0 * (-in_beat * 25.0).exp()) * in_beat * beat_sec).sin()
                * (-in_beat * 14.0).exp()
                * 0.65;

            // Optional Amapiano dotted-8th log-drum & shaker syncopation
            let mut sync = 0.0_f32;
            if amapiano_syncopation {
                let dotted_pos = (beat_pos * 4.0 / 3.0).fract();
                sync = (2.0 * PI * 75.0 * dotted_pos * beat_sec).sin()
                    * (-dotted_pos * 18.0).exp()
                    * 0.28;
            }

            // Sustained triad pad for key detection
            let pad = (2.0 * PI * root_hz * t).sin() * 0.14
                + (2.0 * PI * root_hz * third_ratio * t).sin() * 0.11
                + (2.0 * PI * root_hz * fifth_ratio * t).sin() * 0.11;

            let s = (kick + sync + pad).clamp(-0.95, 0.95);
            l[i] = s;
            r[i] = s;
        }
        (l, r)
    }

    #[test]
    fn detects_110_bpm_amapiano_and_key() {
        // 110 BPM Amapiano-style syncopated beat in A minor (220 Hz -> 8A)
        let (l, r) = synth_beat_track(110.0, true, 220.0, true);
        let res = analyze_track(&l, &r, 48000.0, 400);
        assert!(
            (res.bpm - 110.0).abs() <= 1.2,
            "Expected ~110.0 BPM, got {}",
            res.bpm
        );
        assert_eq!(res.camelot(), "8A", "Expected A minor (8A), got {}", res.camelot());
    }

    #[test]
    fn detects_124_bpm_house_and_c_major() {
        // 124 BPM House beat in C major (261.63 Hz -> 8B)
        let (l, r) = synth_beat_track(124.0, false, 261.63, false);
        let res = analyze_track(&l, &r, 48000.0, 400);
        assert!(
            (res.bpm - 124.0).abs() <= 1.2,
            "Expected ~124.0 BPM, got {}",
            res.bpm
        );
        assert_eq!(res.camelot(), "8B", "Expected C major (8B), got {}", res.camelot());
    }
}
