// Minimal zip reader for the game file (an APK is a zip). Reads the central directory, then inflates
// only the entries asked for, using the browser's built-in DecompressionStream. No libraries.

export async function openZip(file) {
  const size = file.size;
  // The end-of-central-directory record is in the last 64 KB.
  const tailStart = Math.max(0, size - 65558);
  const tail = new DataView(await file.slice(tailStart, size).arrayBuffer());
  let eocd = -1;
  for (let i = tail.byteLength - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('This file is not an APK (no zip directory found).');
  const count = tail.getUint16(eocd + 10, true), cdSize = tail.getUint32(eocd + 12, true), cdOff = tail.getUint32(eocd + 16, true);
  const cd = new DataView(await file.slice(cdOff, cdOff + cdSize).arrayBuffer());
  const dec = new TextDecoder();
  const entries = new Map();
  let p = 0;
  for (let n = 0; n < count && p < cd.byteLength; n++) {
    if (cd.getUint32(p, true) !== 0x02014b50) break;
    const method = cd.getUint16(p + 10, true), csize = cd.getUint32(p + 20, true), usize = cd.getUint32(p + 24, true);
    const nameLen = cd.getUint16(p + 28, true), extraLen = cd.getUint16(p + 30, true), commentLen = cd.getUint16(p + 32, true);
    const local = cd.getUint32(p + 42, true);
    const name = dec.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nameLen));
    entries.set(name, { name, method, csize, usize, local });
    p += 46 + nameLen + extraLen + commentLen;
  }

  async function read(name) {
    const e = entries.get(name);
    if (!e) throw new Error('Missing in the APK: ' + name);
    const h = new DataView(await file.slice(e.local, e.local + 30).arrayBuffer());
    const start = e.local + 30 + h.getUint16(26, true) + h.getUint16(28, true);
    const raw = file.slice(start, start + e.csize);
    if (e.method === 0) return raw;
    if (e.method !== 8) throw new Error('Unsupported compression in ' + name);
    const stream = raw.stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return await new Response(stream).blob();
  }
  return { names: [...entries.keys()], entries, read };
}
