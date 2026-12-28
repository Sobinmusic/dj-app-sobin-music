use rustfft::{num_complex::Complex, FftPlanner};
use std::f32::consts::PI;
use wasm_bindgen::prelude::*;

/// Krumhansl-Schmuckler major & minor key profiles (C, C#, D, ..., B)
const MAJOR_PROFILE: [f32; 12] = [
    6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88,
];
const MINOR_PROFILE: [f32; 12] = [
    6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17,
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

/// Runs STFT-based BPM, first-downbeat, Camelot key, and 3-band RGB waveform analysis in Rust/Wasm.
#[wasm_bindgen]
pub fn analyze_track(left: &[f32], right: &[f32], sample_rate: f32, target_buckets: usize) -> AnalysisResult {
    let len = left.len().min(right.len());
    if len < 2048 || sample_rate <= 0.0 {
        return AnalysisResult {
            bpm: 120.0,
            first_beat_sec: 0.0,
            key_index: 0,
            is_minor: false,
            rgb_peaks: vec![0.0; target_buckets * 3],
            buckets: target_buckets,
        };
    }

    let fft_size: usize = 1024;
    let hop_size: usize = 512;
    let mut planner = FftPlanner::<f32>::new();
    let fft = planner.plan_fft_forward(fft_size);

    let hann: Vec<f32> = (0..fft_size)
        .map(|i| 0.5 * (1.0 - (2.0 * PI * (i as f32) / (fft_size as f32)).cos()))
        .collect();

    let mut buffer = vec![Complex { re: 0.0_f32, im: 0.0_f32 }; fft_size];
    let num_frames = (len - fft_size) / hop_size;
    let half_bins = fft_size / 2;

    let mut prev_mag = vec![0.0_f32; half_bins];
    let mut flux = Vec::with_capacity(num_frames);
    let mut chroma = [0.0_f64; 12];

    // Band bin boundaries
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

        // Analyze up to half_bins
        for b in 1..half_bins {
            let c = buffer[b];
            let mag = (c.re * c.re + c.im * c.im).sqrt();

            // Spectral flux (half-wave rectified)
            let diff = mag - prev_mag[b];
            if diff > 0.0 {
                frame_flux += diff;
            }
            prev_mag[b] = mag;

            // Band energy accumulation for RGB waveforms
            if b <= low_max_bin {
                low_e += mag;
            } else if b <= mid_max_bin {
                mid_e += mag;
            } else {
                high_e += mag;
            }

            // Chromagram accumulation (60 Hz .. 2200 Hz, every 2nd frame for speed)
            if frame % 2 == 0 {
                let freq = (b as f32) * bin_hz;
                if (65.0..=2200.0).contains(&freq) {
                    let midi = 69.0 + 12.0 * (freq / 440.0).log2();
                    let pc = ((midi.round() as i32).rem_euclid(12)) as usize;
                    chroma[pc] += (mag as f64);
                }
            }
        }

        flux.push(frame_flux);

        // Map frame into RGB peak bucket
        let bucket = (frame * buckets) / num_frames.max(1);
        let b_idx = bucket * 3;
        let nl = (low_e / (low_max_bin as f32 * 18.0)).min(1.0);
        let nm = (mid_e / ((mid_max_bin - low_max_bin) as f32 * 6.0)).min(1.0);
        let nh = (high_e / ((half_bins - mid_max_bin) as f32 * 2.5)).min(1.0);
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

    // 1. BPM Detection via Autocorrelation on Onset Flux (70..170 BPM)
    let fps = sample_rate / (hop_size as f32);
    let min_bpm = 70.0_f32;
    let max_bpm = 170.0_f32;
    let min_lag = ((60.0 / max_bpm) * fps).floor() as usize;
    let max_lag = ((60.0 / min_bpm) * fps).ceil() as usize;

    // Mean-subtracted flux for cleaner autocorrelation
    let mean_flux: f32 = if flux.is_empty() {
        0.0
    } else {
        flux.iter().sum::<f32>() / (flux.len() as f32)
    };
    let centered: Vec<f32> = flux.iter().map(|&v| (v - mean_flux).max(0.0)).collect();

    let mut best_lag = min_lag.max(1);
    let mut best_score = -1.0_f32;
    let limit = centered.len().min(3000); // ~35 seconds is plenty for tempo lock

    for lag in min_lag..=max_lag {
        if lag >= limit {
            break;
        }
        let mut score = 0.0_f32;
        for i in 0..(limit - lag) {
            score += centered[i] * centered[i + lag];
        }
        // Slight preference for 95-140 BPM to avoid half/double-time ambiguity
        let cand_bpm = 60.0 * fps / (lag as f32);
        let weight = if (92.0..=145.0).contains(&cand_bpm) { 1.08 } else { 1.0 };
        let weighted = score * weight;
        if weighted > best_score {
            best_score = weighted;
            best_lag = lag;
        }
    }

    let bpm = (60.0 * fps / (best_lag as f32)).clamp(min_bpm, max_bpm);
    // Round to 0.1 BPM for clean Serato-style readout
    let bpm = (bpm * 10.0).round() / 10.0;

    // 2. First Downbeat Phase Detection
    let beat_frames = (60.0 / bpm) * fps;
    let step_frames = beat_frames.round() as usize;
    let mut best_phase = 0usize;
    let mut best_phase_energy = -1.0_f32;
    let phase_scan = step_frames.min(centered.len());
    for p in 0..phase_scan {
        let mut e = 0.0_f32;
        let mut pos = p;
        let mut count = 0;
        while pos < centered.len() && count < 32 {
            e += centered[pos];
            pos += step_frames.max(1);
            count += 1;
        }
        if e > best_phase_energy {
            best_phase_energy = e;
            best_phase = p;
        }
    }
    let first_beat_sec = (best_phase as f32) / fps;

    // 3. Camelot Key Detection (Krumhansl-Schmuckler correlation)
    let mut best_key = 0usize;
    let mut best_minor = false;
    let mut best_corr = f64::NEG_INFINITY;

    let chroma_mean = chroma.iter().sum::<f64>() / 12.0;

    for root in 0..12 {
        let mut num_maj = 0.0_f64;
        let mut den_a = 0.0_f64;
        let mut den_maj = 0.0_f64;
        let mut num_min = 0.0_f64;
        let mut den_min = 0.0_f64;

        let maj_mean = MAJOR_PROFILE.iter().sum::<f32>() as f64 / 12.0;
        let min_mean = MINOR_PROFILE.iter().sum::<f32>() as f64 / 12.0;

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
