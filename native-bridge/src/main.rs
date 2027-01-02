use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use crossbeam_channel::{bounded, Receiver, Sender};
use dj_dsp::{
    DspEngine, CMD_CUE_PRESS, CMD_PLAY_PAUSE, CMD_SCRATCH_DELTA, CMD_SCRATCH_TOUCH,
    CMD_SET_CROSSFADER, CMD_SET_CUE_ENABLE, CMD_SET_CUE_MIX, CMD_SET_EQ_HIGH,
    CMD_SET_EQ_LOW, CMD_SET_EQ_MID, CMD_SET_GAIN, CMD_SET_MASTER_GAIN, CMD_SET_PITCH,
    CMD_SET_VOLUME,
};
use midir::{Ignore, MidiInput, MidiOutput};
use serde::{Deserialize, Serialize};
use std::fs::File;
use std::net::TcpListener;
use std::thread;
use std::time::Duration;
use symphonia::core::audio::SampleBuffer;
use symphonia::core::codecs::DecoderOptions;
use symphonia::core::formats::FormatOptions;
use symphonia::core::io::MediaSourceStream;
use symphonia::core::meta::MetadataOptions;
use symphonia::core::probe::Hint;

enum AudioMsg {
    Control {
        cmd: i32,
        deck_id: i32,
        i_val: i32,
        f_val: f32,
    },
    LoadTrack {
        deck_id: i32,
        left: Vec<f32>,
        right: Vec<f32>,
    },
}

#[derive(Deserialize)]
#[serde(tag = "type")]
enum WsCommand {
    #[serde(rename = "control")]
    Control {
        cmd: i32,
        deck_id: i32,
        i_val: i32,
        f_val: f32,
    },
    #[serde(rename = "load_file")]
    LoadFile { deck_id: i32, path: String },
}

#[derive(Serialize)]
struct BridgeStatus {
    host: String,
    device: String,
    sample_rate: u32,
    channels: u16,
    midi_in: Option<String>,
}

fn decode_audio_file(path: &str) -> Result<(Vec<f32>, Vec<f32>, u32), String> {
    let file = File::open(path).map_err(|e| format!("Failed to open {path}: {e}"))?;
    let mss = MediaSourceStream::new(Box::new(file), Default::default());
    let mut hint = Hint::new();
    if let Some(ext) = std::path::Path::new(path).extension().and_then(|s| s.to_str()) {
        hint.with_extension(ext);
    }

    let probed = symphonia::default::get_probe()
        .format(&hint, mss, &FormatOptions::default(), &MetadataOptions::default())
        .map_err(|e| format!("Probe failed: {e}"))?;

    let mut format = probed.format;
    let track = format
        .default_track()
        .ok_or_else(|| "No default audio track found".to_string())?;
    let track_id = track.id;
    let sample_rate = track.codec_params.sample_rate.unwrap_or(48000);

    let mut decoder = symphonia::default::get_codecs()
        .make(&track.codec_params, &DecoderOptions::default())
        .map_err(|e| format!("Decoder init failed: {e}"))?;

    let mut left = Vec::new();
    let mut right = Vec::new();

    while let Ok(packet) = format.next_packet() {
        if packet.track_id() != track_id {
            continue;
        }
        if let Ok(decoded) = decoder.decode(&packet) {
            let spec = *decoded.spec();
            let channels = spec.channels.count();
            let mut sbuf = SampleBuffer::<f32>::new(decoded.capacity() as u64, spec);
            sbuf.copy_interleaved_ref(decoded);
            let samples = sbuf.samples();

            for frame in samples.chunks_exact(channels.max(1)) {
                left.push(frame[0]);
                right.push(if channels > 1 { frame[1] } else { frame[0] });
            }
        }
    }

    Ok((left, right, sample_rate))
}

fn select_host() -> cpal::Host {
    #[cfg(feature = "asio")]
    {
        if let Ok(asio) = cpal::host_from_id(cpal::HostId::Asio) {
            return asio;
        }
    }
    cpal::default_host()
}

fn setup_midi(tx: Sender<AudioMsg>) -> Option<String> {
    let mut midi_in = MidiInput::new("SobinDJ-In").ok()?;
    midi_in.ignore(Ignore::None);

    let ports = midi_in.ports();
    let port = ports
        .iter()
        .find(|p| {
            midi_in
                .port_name(p)
                .map(|n| n.to_lowercase().contains("dj-202") || n.to_lowercase().contains("roland"))
                .unwrap_or(false)
        })
        .or_else(|| ports.first())?;

    let name = midi_in.port_name(port).ok()?;
    println!("[MIDI] Connecting input: {name}");

    // Optional output for LED feedback
    let _midi_out = MidiOutput::new("SobinDJ-Out").ok();

    let conn = midi_in
        .connect(
            port,
            "sobin-dj202",
            move |_stamp, data, _| {
                if data.len() < 2 {
                    return;
                }
                let status = data[0];
                let msg_type = status & 0xf0;
                let ch = (status & 0x0f) as i32;
                let d1 = data[1];
                let d2 = if data.len() > 2 { data[2] } else { 0 };

                if msg_type == 0x90 || msg_type == 0x80 {
                    let on = msg_type == 0x90 && d2 > 0;
                    if ch == 0 || ch == 1 {
                        match d1 {
                            0x00 if on => {
                                let _ = tx.try_send(AudioMsg::Control {
                                    cmd: CMD_PLAY_PAUSE,
                                    deck_id: ch,
                                    i_val: -1,
                                    f_val: 0.0,
                                });
                            }
                            0x01 => {
                                let _ = tx.try_send(AudioMsg::Control {
                                    cmd: CMD_CUE_PRESS,
                                    deck_id: ch,
                                    i_val: if on { 1 } else { 0 },
                                    f_val: 0.0,
                                });
                            }
                            0x1b if on => {
                                let _ = tx.try_send(AudioMsg::Control {
                                    cmd: CMD_SET_CUE_ENABLE,
                                    deck_id: ch,
                                    i_val: 1,
                                    f_val: 0.0,
                                });
                            }
                            0x06 => {
                                let _ = tx.try_send(AudioMsg::Control {
                                    cmd: CMD_SCRATCH_TOUCH,
                                    deck_id: ch,
                                    i_val: if on { 1 } else { 0 },
                                    f_val: 0.0,
                                });
                            }
                            _ => {}
                        }
                    }
                } else if msg_type == 0xb0 {
                    let norm01 = (d2 as f32) / 127.0;
                    let norm02 = norm01 * 2.0;
                    let norm_bi = norm01 * 2.0 - 1.0;

                    if ch == 0 || ch == 1 {
                        match d1 {
                            0x06 => {
                                let rel = (d2 as i32) - 64;
                                if rel != 0 {
                                    let _ = tx.try_send(AudioMsg::Control {
                                        cmd: CMD_SCRATCH_DELTA,
                                        deck_id: ch,
                                        i_val: 0,
                                        f_val: (rel as f32) * 185.0,
                                    });
                                }
                            }
                            0x1c => {
                                let _ = tx.try_send(AudioMsg::Control {
                                    cmd: CMD_SET_VOLUME,
                                    deck_id: ch,
                                    i_val: 0,
                                    f_val: norm01 * 1.15,
                                });
                            }
                            0x09 => {
                                let _ = tx.try_send(AudioMsg::Control {
                                    cmd: CMD_SET_PITCH,
                                    deck_id: ch,
                                    i_val: 0,
                                    f_val: 1.0 + norm_bi * 0.08,
                                });
                            }
                            0x17 => {
                                let _ = tx.try_send(AudioMsg::Control {
                                    cmd: CMD_SET_EQ_HIGH,
                                    deck_id: ch,
                                    i_val: 0,
                                    f_val: norm02,
                                });
                            }
                            0x18 => {
                                let _ = tx.try_send(AudioMsg::Control {
                                    cmd: CMD_SET_EQ_MID,
                                    deck_id: ch,
                                    i_val: 0,
                                    f_val: norm02,
                                });
                            }
                            0x19 => {
                                let _ = tx.try_send(AudioMsg::Control {
                                    cmd: CMD_SET_EQ_LOW,
                                    deck_id: ch,
                                    i_val: 0,
                                    f_val: norm02,
                                });
                            }
                            0x16 => {
                                let _ = tx.try_send(AudioMsg::Control {
                                    cmd: CMD_SET_GAIN,
                                    deck_id: ch,
                                    i_val: 0,
                                    f_val: norm02,
                                });
                            }
                            _ => {}
                        }
                    } else if ch == 15 {
                        match d1 {
                            0x08 => {
                                let _ = tx.try_send(AudioMsg::Control {
                                    cmd: CMD_SET_CROSSFADER,
                                    deck_id: 0,
                                    i_val: 0,
                                    f_val: norm_bi,
                                });
                            }
                            0x0d => {
                                let _ = tx.try_send(AudioMsg::Control {
                                    cmd: CMD_SET_CUE_MIX,
                                    deck_id: 0,
                                    i_val: 0,
                                    f_val: norm01,
                                });
                            }
                            0x0e => {
                                let _ = tx.try_send(AudioMsg::Control {
                                    cmd: CMD_SET_MASTER_GAIN,
                                    deck_id: 0,
                                    i_val: 0,
                                    f_val: norm02,
                                });
                            }
                            _ => {}
                        }
                    }
                }
            },
            (),
        )
        .ok()?;

    // Keep connection alive for process lifetime
    Box::leak(Box::new(conn));
    Some(name)
}

fn main() {
    let host = select_host();
    let host_name = format!("{:?}", host.id());

    let device = host
        .output_devices()
        .ok()
        .and_then(|mut devs| {
            devs.find(|d| {
                d.name()
                    .map(|n| n.to_lowercase().contains("dj-202") || n.to_lowercase().contains("roland"))
                    .unwrap_or(false)
            })
        })
        .or_else(|| host.default_output_device())
        .expect("No audio output device found");

    let device_name = device.name().unwrap_or_else(|_| "Unknown".to_string());
    let supported = device
        .default_output_config()
        .expect("Failed to read default output config");

    let sample_rate = supported.sample_rate().0;
    let channels = if supported.channels() >= 4 { 4 } else { 2 };
    let config = cpal::StreamConfig {
        channels,
        sample_rate: cpal::SampleRate(sample_rate),
        buffer_size: cpal::BufferSize::Default,
    };

    println!("[AUDIO] Host: {host_name} | Device: {device_name} | {sample_rate} Hz | {channels} ch");

    let (tx, rx): (Sender<AudioMsg>, Receiver<AudioMsg>) = bounded(512);
    let midi_in_name = setup_midi(tx.clone());

    let mut engine = DspEngine::new(sample_rate as f64);

    let stream = device
        .build_output_stream(
            &config,
            move |data: &mut [f32], _: &cpal::OutputCallbackInfo| {
                while let Ok(msg) = rx.try_recv() {
                    match msg {
                        AudioMsg::Control {
                            cmd,
                            deck_id,
                            i_val,
                            f_val,
                        } => engine.apply_control(cmd, deck_id, i_val, f_val),
                        AudioMsg::LoadTrack {
                            deck_id,
                            left,
                            right,
                        } => engine.load_track(deck_id, &left, &right),
                    }
                }

                let ch = channels as usize;
                let total_frames = data.len() / ch;
                let mut offset = 0;

                while offset < total_frames {
                    engine.process_block();
                    let block = (total_frames - offset).min(128);
                    unsafe {
                        let ml = std::slice::from_raw_parts(engine.out_m_l_ptr(), 128);
                        let mr = std::slice::from_raw_parts(engine.out_m_r_ptr(), 128);
                        let cl = std::slice::from_raw_parts(engine.out_c_l_ptr(), 128);
                        let cr = std::slice::from_raw_parts(engine.out_c_r_ptr(), 128);

                        for i in 0..block {
                            let base = (offset + i) * ch;
                            data[base] = ml[i];
                            data[base + 1] = mr[i];
                            if ch >= 4 {
                                data[base + 2] = cl[i];
                                data[base + 3] = cr[i];
                            }
                        }
                    }
                    offset += block;
                }
            },
            |err| eprintln!("[AUDIO ERROR] {err}"),
            None,
        )
        .expect("Failed to build audio output stream");

    stream.play().expect("Failed to start audio stream");

    // Local WebSocket bridge for web UI integration (default ws://127.0.0.1:9101; override with SOBIN_BRIDGE_PORT)
    let port: u16 = std::env::var("SOBIN_BRIDGE_PORT")
        .ok()
        .and_then(|s| s.parse().ok())
        .unwrap_or(9101);
    let addr = format!("127.0.0.1:{port}");
    let status_json = serde_json::to_string(&BridgeStatus {
        host: host_name,
        device: device_name,
        sample_rate,
        channels,
        midi_in: midi_in_name,
    })
    .unwrap();

    let server = TcpListener::bind(&addr).unwrap_or_else(|e| panic!("Failed to bind ws://{addr}: {e}"));
    println!("[BRIDGE] WebSocket server listening on ws://{addr}");

    for stream in server.incoming().flatten() {
        let tx_ws = tx.clone();
        let hello = status_json.clone();
        thread::spawn(move || {
            if let Ok(mut ws) = tungstenite::accept(stream) {
                let _ = ws.send(tungstenite::Message::Text(hello.into()));
                while let Ok(msg) = ws.read() {
                    if let tungstenite::Message::Text(txt) = msg {
                        if let Ok(cmd) = serde_json::from_str::<WsCommand>(&txt) {
                            match cmd {
                                WsCommand::Control {
                                    cmd,
                                    deck_id,
                                    i_val,
                                    f_val,
                                } => {
                                    let _ = tx_ws.try_send(AudioMsg::Control {
                                        cmd,
                                        deck_id,
                                        i_val,
                                        f_val,
                                    });
                                }
                                WsCommand::LoadFile { deck_id, path } => {
                                    if let Ok((left, right, _sr)) = decode_audio_file(&path) {
                                        let _ = tx_ws.send(AudioMsg::LoadTrack {
                                            deck_id,
                                            left,
                                            right,
                                        });
                                    }
                                }
                            }
                        }
                    }
                    thread::sleep(Duration::from_millis(1));
                }
            }
        });
    }
}
