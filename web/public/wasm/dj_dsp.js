export class AnalysisResult {
    static __wrap(ptr) {
        const obj = Object.create(AnalysisResult.prototype);
        obj.__wbg_ptr = ptr;
        AnalysisResultFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        AnalysisResultFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_analysisresult_free(ptr, 0);
    }
    /**
     * @returns {string}
     */
    camelot() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.analysisresult_camelot(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {string}
     */
    key_name() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.analysisresult_key_name(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * Returns interleaved [low, mid, high] normalized floats (length = buckets * 3).
     * @returns {Float32Array}
     */
    take_rgb_peaks() {
        const ret = wasm.analysisresult_take_rgb_peaks(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {number}
     */
    get bpm() {
        const ret = wasm.__wbg_get_analysisresult_bpm(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    get buckets() {
        const ret = wasm.__wbg_get_analysisresult_buckets(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    get first_beat_sec() {
        const ret = wasm.__wbg_get_analysisresult_first_beat_sec(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {number} arg0
     */
    set bpm(arg0) {
        wasm.__wbg_set_analysisresult_bpm(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set buckets(arg0) {
        wasm.__wbg_set_analysisresult_buckets(this.__wbg_ptr, arg0);
    }
    /**
     * @param {number} arg0
     */
    set first_beat_sec(arg0) {
        wasm.__wbg_set_analysisresult_first_beat_sec(this.__wbg_ptr, arg0);
    }
}
if (Symbol.dispose) AnalysisResult.prototype[Symbol.dispose] = AnalysisResult.prototype.free;

export class DspEngine {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        DspEngineFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_dspengine_free(ptr, 0);
    }
    /**
     * @param {number} cmd
     * @param {number} deck_id
     * @param {number} i_val
     * @param {number} f_val
     */
    apply_control(cmd, deck_id, i_val, f_val) {
        wasm.dspengine_apply_control(this.__wbg_ptr, cmd, deck_id, i_val, f_val);
    }
    /**
     * @param {number} deck_id
     * @returns {number}
     */
    is_playing(deck_id) {
        const ret = wasm.dspengine_is_playing(this.__wbg_ptr, deck_id);
        return ret;
    }
    /**
     * @param {number} deck_id
     * @returns {number}
     */
    is_scratching(deck_id) {
        const ret = wasm.dspengine_is_scratching(this.__wbg_ptr, deck_id);
        return ret;
    }
    /**
     * @param {number} deck_id
     * @param {Int16Array | number[]} voc_l
     * @param {Int16Array | number[]} voc_r
     * @param {Int16Array | number[]} inst_l
     * @param {Int16Array | number[]} inst_r
     * @param {Int16Array | number[]} bass_l
     * @param {Int16Array | number[]} bass_r
     * @param {Int16Array | number[]} drum_l
     * @param {Int16Array | number[]} drum_r
     */
    load_stems(deck_id, voc_l, voc_r, inst_l, inst_r, bass_l, bass_r, drum_l, drum_r) {
        const val9 = +deck_id;
        let ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5, ptr6, len6, ptr7, len7;
        try {
            ptr0 = passArray16ToWasm0(voc_l, wasm.__wbindgen_malloc);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passArray16ToWasm0(voc_r, wasm.__wbindgen_malloc);
            len1 = WASM_VECTOR_LEN;
            ptr2 = passArray16ToWasm0(inst_l, wasm.__wbindgen_malloc);
            len2 = WASM_VECTOR_LEN;
            ptr3 = passArray16ToWasm0(inst_r, wasm.__wbindgen_malloc);
            len3 = WASM_VECTOR_LEN;
            ptr4 = passArray16ToWasm0(bass_l, wasm.__wbindgen_malloc);
            len4 = WASM_VECTOR_LEN;
            ptr5 = passArray16ToWasm0(bass_r, wasm.__wbindgen_malloc);
            len5 = WASM_VECTOR_LEN;
            ptr6 = passArray16ToWasm0(drum_l, wasm.__wbindgen_malloc);
            len6 = WASM_VECTOR_LEN;
            ptr7 = passArray16ToWasm0(drum_r, wasm.__wbindgen_malloc);
            len7 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr7) { wasm.__wbindgen_free(ptr7, len7 * 2, 2); }
            if (ptr6) { wasm.__wbindgen_free(ptr6, len6 * 2, 2); }
            if (ptr5) { wasm.__wbindgen_free(ptr5, len5 * 2, 2); }
            if (ptr4) { wasm.__wbindgen_free(ptr4, len4 * 2, 2); }
            if (ptr3) { wasm.__wbindgen_free(ptr3, len3 * 2, 2); }
            if (ptr2) { wasm.__wbindgen_free(ptr2, len2 * 2, 2); }
            if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 2, 2); }
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 2, 2); }
            throw e;
        }
        wasm.dspengine_load_stems(this.__wbg_ptr, val9, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5, ptr6, len6, ptr7, len7);
    }
    /**
     * @param {number} deck_id
     * @param {Float32Array | number[]} left
     * @param {Float32Array | number[]} right
     */
    load_track(deck_id, left, right) {
        const val3 = +deck_id;
        let ptr0, len0, ptr1, len1;
        try {
            ptr0 = passArrayF32ToWasm0(left, wasm.__wbindgen_malloc);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passArrayF32ToWasm0(right, wasm.__wbindgen_malloc);
            len1 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 4, 4); }
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 4, 4); }
            throw e;
        }
        wasm.dspengine_load_track(this.__wbg_ptr, val3, ptr0, len0, ptr1, len1);
    }
    /**
     * @returns {number}
     */
    master_peak_l() {
        const ret = wasm.dspengine_master_peak_l(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    master_peak_r() {
        const ret = wasm.dspengine_master_peak_r(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {number} sample_rate
     */
    constructor(sample_rate) {
        const ret = wasm.dspengine_new(sample_rate);
        this.__wbg_ptr = ret;
        DspEngineFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    out_c_l_ptr() {
        const ret = wasm.dspengine_out_c_l_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    out_c_r_ptr() {
        const ret = wasm.dspengine_out_c_r_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    out_m_l_ptr() {
        const ret = wasm.dspengine_out_m_l_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    out_m_r_ptr() {
        const ret = wasm.dspengine_out_m_r_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} deck_id
     * @returns {number}
     */
    peak_l(deck_id) {
        const ret = wasm.dspengine_peak_l(this.__wbg_ptr, deck_id);
        return ret;
    }
    /**
     * @param {number} deck_id
     * @returns {number}
     */
    peak_r(deck_id) {
        const ret = wasm.dspengine_peak_r(this.__wbg_ptr, deck_id);
        return ret;
    }
    /**
     * @param {number} deck_id
     * @returns {number}
     */
    playhead_seconds(deck_id) {
        const ret = wasm.dspengine_playhead_seconds(this.__wbg_ptr, deck_id);
        return ret;
    }
    process_block() {
        wasm.dspengine_process_block(this.__wbg_ptr);
    }
    /**
     * @param {number} deck_id
     * @returns {number}
     */
    total_samples(deck_id) {
        const ret = wasm.dspengine_total_samples(this.__wbg_ptr, deck_id);
        return ret >>> 0;
    }
    /**
     * @param {number} deck_id
     * @returns {number}
     */
    velocity(deck_id) {
        const ret = wasm.dspengine_velocity(this.__wbg_ptr, deck_id);
        return ret;
    }
}
if (Symbol.dispose) DspEngine.prototype[Symbol.dispose] = DspEngine.prototype.free;

/**
 * Runs STFT-based BPM (bass-weighted flux + multi-harmonic comb autocorrelation),
 * first-downbeat phase, tonal Camelot key, and 3-band RGB waveform analysis in Rust/Wasm.
 * @param {Float32Array | number[]} left
 * @param {Float32Array | number[]} right
 * @param {number} sample_rate
 * @param {number} target_buckets
 * @returns {AnalysisResult}
 */
export function analyze_track(left, right, sample_rate, target_buckets) {
    const val3 = +sample_rate;
    const val4 = +target_buckets;
    let ptr0, len0, ptr1, len1;
    try {
        ptr0 = passArrayF32ToWasm0(left, wasm.__wbindgen_malloc);
        len0 = WASM_VECTOR_LEN;
        ptr1 = passArrayF32ToWasm0(right, wasm.__wbindgen_malloc);
        len1 = WASM_VECTOR_LEN;
    } catch (e) {
        if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 4, 4); }
        if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 4, 4); }
        throw e;
    }
    const ret = wasm.analyze_track(ptr0, len0, ptr1, len1, val3, val4);
    return AnalysisResult.__wrap(ret);
}
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg___wbindgen_throw_4c88d8bf264fd984: function(arg0, arg1) {
            throw new Error(getStringFromWasm0(arg0, arg1));
        },
        __wbindgen_init_externref_table: function() {
            const table = wasm.__wbindgen_externrefs;
            table.set(0, undefined);
            table.set(1024, undefined);
            table.set(1025, null);
            table.set(1026, true);
            table.set(1027, false);
        },
    };
    return {
        __proto__: null,
        "./dj_dsp_bg.js": import0,
    };
}

const AnalysisResultFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_analysisresult_free(ptr, 1));
const DspEngineFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_dspengine_free(ptr, 1));

function getArrayF32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

let cachedFloat32ArrayMemory0 = null;
function getFloat32ArrayMemory0() {
    if (cachedFloat32ArrayMemory0 === null || cachedFloat32ArrayMemory0.byteLength === 0) {
        cachedFloat32ArrayMemory0 = new Float32Array(wasm.memory.buffer);
    }
    return cachedFloat32ArrayMemory0;
}

function getStringFromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return decodeText(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}

let cachedUint16ArrayMemory0 = null;
function getUint16ArrayMemory0() {
    if (cachedUint16ArrayMemory0 === null || cachedUint16ArrayMemory0.byteLength === 0) {
        cachedUint16ArrayMemory0 = new Uint16Array(wasm.memory.buffer);
    }
    return cachedUint16ArrayMemory0;
}

let cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
        cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
}

function passArray16ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 2, 2) >>> 0;
    getUint16ArrayMemory0().set(arg, ptr / 2);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function passArrayF32ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 4, 4) >>> 0;
    getFloat32ArrayMemory0().set(arg, ptr / 4);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

let cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true });
cachedTextDecoder.decode();
const MAX_SAFARI_DECODE_BYTES = 2146435072;
let numBytesDecoded = 0;
function decodeText(bytes) {
    numBytesDecoded += bytes.length;
    if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
        cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true });
        cachedTextDecoder.decode();
        numBytesDecoded = bytes.length;
    }
    return cachedTextDecoder.decode(bytes);
}

let WASM_VECTOR_LEN = 0;

let wasmModule, wasmInstance, wasm;
function __wbg_finalize_init(instance, module) {
    wasmInstance = instance;
    wasm = instance.exports;
    wasmModule = module;
    cachedFloat32ArrayMemory0 = null;
    cachedUint16ArrayMemory0 = null;
    cachedUint8ArrayMemory0 = null;
    wasm.__wbindgen_start();
    return wasm;
}

async function __wbg_load(module, imports) {
    if (typeof Response === 'function' && module instanceof Response) {
        if (!module.ok) {
            throw new Error(`failed to fetch Wasm: ${module.status} ${module.statusText} fetching '${module.url}'`);
        }

        if (typeof WebAssembly.instantiateStreaming === 'function') {
            try {
                return await WebAssembly.instantiateStreaming(module, imports);
            } catch (e) {
                const validResponse = expectedResponseType(module.type);

                if (validResponse && module.headers.get('Content-Type') !== 'application/wasm') {
                    console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);

                } else { throw e; }
            }
        }

        const bytes = await module.arrayBuffer();
        return await WebAssembly.instantiate(bytes, imports);
    } else {
        const instance = await WebAssembly.instantiate(module, imports);

        if (instance instanceof WebAssembly.Instance) {
            return { instance, module };
        } else {
            return instance;
        }
    }

    function expectedResponseType(type) {
        switch (type) {
            case 'basic': case 'cors': case 'default': return true;
        }
        return false;
    }
}

function initSync(module) {
    if (wasm !== undefined) return wasm;


    if (module !== undefined) {
        if (Object.getPrototypeOf(module) === Object.prototype) {
            ({module} = module)
        } else {
            console.warn('using deprecated parameters for `initSync()`; pass a single object instead')
        }
    }

    const imports = __wbg_get_imports();
    if (!(module instanceof WebAssembly.Module)) {
        module = new WebAssembly.Module(module);
    }
    const instance = new WebAssembly.Instance(module, imports);
    return __wbg_finalize_init(instance, module);
}

let __wbg_init_promise;
async function __wbg_init(module_or_path) {
    if (wasm !== undefined) return wasm;
    if (__wbg_init_promise === undefined) {
        __wbg_init_promise = __wbg_init_once(module_or_path);
        __wbg_init_promise.catch(() => { __wbg_init_promise = undefined; });
    }
    return __wbg_init_promise;
}

async function __wbg_init_once(module_or_path) {

    if (module_or_path !== undefined) {
        if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
            ({module_or_path} = module_or_path)
        } else {
            console.warn('using deprecated parameters for the initialization function; pass a single object instead')
        }
    }

    if (module_or_path === undefined) {
        module_or_path = new URL('dj_dsp_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
