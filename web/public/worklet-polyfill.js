// Executed before wasm-bindgen ES module imports in AudioWorkletGlobalScope
if (typeof globalThis.TextDecoder === 'undefined') {
  globalThis.TextDecoder = class TextDecoder {
    decode(bytes) {
      if (!bytes) return '';
      const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
      let out = '';
      for (let i = 0; i < arr.length; i++) {
        out += String.fromCharCode(arr[i]);
      }
      return out;
    }
  };
}
if (typeof globalThis.TextEncoder === 'undefined') {
  globalThis.TextEncoder = class TextEncoder {
    encode(str) {
      const out = new Uint8Array(str.length);
      for (let i = 0; i < str.length; i++) {
        out[i] = str.charCodeAt(i) & 0xff;
      }
      return out;
    }
  };
}
