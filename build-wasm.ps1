# Build Rust/Wasm DSP engine and copy artifacts into web/public/wasm
$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$RustDir = Join-Path $Root "rust-dsp"
$OutDir = Join-Path $Root "web\public\wasm"

if (!(Test-Path $OutDir)) {
    New-Item -ItemType Directory -Path $OutDir -Force | Out-Null
}

Push-Location $RustDir
try {
    Write-Host "Building dj_dsp (wasm32-unknown-unknown --release)..." -ForegroundColor Cyan
    cargo build --target wasm32-unknown-unknown --release
    if ($LASTEXITCODE -ne 0) { throw "cargo build failed" }

    $WasmPath = Join-Path $RustDir "target\wasm32-unknown-unknown\release\dj_dsp.wasm"
    Write-Host "Running wasm-bindgen -> $OutDir..." -ForegroundColor Cyan
    wasm-bindgen --target web --out-dir $OutDir --no-typescript $WasmPath
    if ($LASTEXITCODE -ne 0) { throw "wasm-bindgen failed" }

    Write-Host "Wasm build complete!" -ForegroundColor Green
}
finally {
    Pop-Location
}
