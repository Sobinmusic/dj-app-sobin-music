export interface PreparedStemsI16 {
  vocL: Int16Array;
  vocR: Int16Array;
  instL: Int16Array;
  instR: Int16Array;
  bassL: Int16Array;
  bassR: Int16Array;
  drumL: Int16Array;
  drumR: Int16Array;
  providerLabel: string;
}

const OPFS_DIR = 'sobin-stems-v1';

function sanitizeKey(trackKey: string): string {
  return trackKey.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 96);
}

async function getStemsDir(): Promise<FileSystemDirectoryHandle | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) {
    return null;
  }
  try {
    const root = await navigator.storage.getDirectory();
    return await root.getDirectoryHandle(OPFS_DIR, { create: true });
  } catch {
    return null;
  }
}

export async function loadCachedStemsFromOpfs(
  trackKey: string,
  expectedSamples: number
): Promise<PreparedStemsI16 | null> {
  const dir = await getStemsDir();
  if (!dir) return null;

  try {
    const handle = await dir.getFileHandle(`${sanitizeKey(trackKey)}.stems`);
    const file = await handle.getFile();
    const buf = await file.arrayBuffer();
    const expectedBytes = expectedSamples * 2 * 8; // 8 channels of i16
    if (buf.byteLength !== expectedBytes) {
      return null;
    }

    const stride = expectedSamples;
    const all = new Int16Array(buf);
    return {
      vocL: all.slice(0, stride),
      vocR: all.slice(stride, stride * 2),
      instL: all.slice(stride * 2, stride * 3),
      instR: all.slice(stride * 3, stride * 4),
      bassL: all.slice(stride * 4, stride * 5),
      bassR: all.slice(stride * 5, stride * 6),
      drumL: all.slice(stride * 6, stride * 7),
      drumR: all.slice(stride * 7, stride * 8),
      providerLabel: 'OPFS CACHE (i16)',
    };
  } catch {
    return null;
  }
}

export async function saveStemsToOpfs(
  trackKey: string,
  stems: PreparedStemsI16
): Promise<void> {
  const dir = await getStemsDir();
  if (!dir) return;

  try {
    const n = stems.vocL.length;
    const packed = new Int16Array(n * 8);
    packed.set(stems.vocL, 0);
    packed.set(stems.vocR, n);
    packed.set(stems.instL, n * 2);
    packed.set(stems.instR, n * 3);
    packed.set(stems.bassL, n * 4);
    packed.set(stems.bassR, n * 5);
    packed.set(stems.drumL, n * 6);
    packed.set(stems.drumR, n * 7);

    const handle = await dir.getFileHandle(`${sanitizeKey(trackKey)}.stems`, { create: true });
    const writable = await handle.createWritable();
    await writable.write(packed.buffer);
    await writable.close();
  } catch {
    // Ignore OPFS quota errors gracefully
  }
}
