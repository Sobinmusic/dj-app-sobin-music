# SobinMusic DJ — Native Low-Latency Audio & Roland DJ-202 Bridge

Reuses the exact `rust-dsp` (`dj_dsp`) engine on native Windows **WASAPI** or **ASIO** with direct **`midir`** USB MIDI for your **Roland DJ-202** (~2.67 ms 128-sample block latency) and a local WebSocket server (`ws://127.0.0.1:9101`).

## 1. Quick Start (Windows WASAPI — No Extra SDK Needed)
```powershell
cd native-bridge
cargo run --release --target x86_64-pc-windows-msvc
```

## 2. Pro ASIO Mode (Sub-4ms Roland DJ-202 ASIO Driver)
1. Install the official **Roland DJ-202 Windows Driver** from:
   https://www.roland.com/global/products/dj-202/support/
2. Download the **Steinberg ASIO SDK** and set `CPAL_ASIO_DIR`:
```powershell
$env:CPAL_ASIO_DIR = "C:\path\to\asiosdk_2.3.3"
cd native-bridge
cargo run --release --target x86_64-pc-windows-msvc --features asio
```
