/* Reads a presentation back, for the tests: only what zip.js and pptx.js write */

/* The files in a zip, by name. It follows the list at the end, as every reader does. */
export function unzip(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.length),
    text = new TextDecoder(),
    end = bytes.length - 22,
    out = {};
  if (v.getUint32(end, true) !== 0x06054b50) throw new Error('No end of a zip file');
  let p = v.getUint32(end + 16, true);
  for (let n = v.getUint16(end + 10, true); n; n--) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error('No entry in the list');
    const size = v.getUint32(p + 24, true),
      name = v.getUint16(p + 28, true),
      at = v.getUint32(p + 42, true);
    if (v.getUint32(at, true) !== 0x04034b50) throw new Error('No file where the list says');
    const from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
    out[text.decode(bytes.subarray(p + 46, p + 46 + name))] = {
      crc: v.getUint32(p + 16, true),
      data: bytes.subarray(from, from + size),
    };
    p += 46 + name;
  }
  return out;
}

/* Whether every element that opens also closes, in the right order */
export function wellFormed(xml) {
  const open = [];
  for (const [, close, name, empty] of xml
    .replace(/^<\?xml[^>]*\?>\s*/, '')
    .matchAll(/<(\/?)([\w:]+)(?:\s+[\w:]+="[^"<]*")*\s*(\/?)>/g))
    if (close) {
      if (open.pop() !== name) return false;
    } else if (!empty) open.push(name);
  /* no other < or > and no loose & is left over */
  const rest = xml
    .replace(/^<\?xml[^>]*\?>\s*/, '')
    .replace(/<\/?[\w:]+(?:\s+[\w:]+="[^"<]*")*\s*\/?>/g, '');
  return !open.length && !/[<>]|&(?!(amp|lt|gt|quot);)/.test(rest);
}

/* The texts on a slide */
export const textsOf = (xml) =>
  [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) =>
    m[1].replace(/&(amp|lt|gt|quot);/g, (_, c) => ({ amp: '&', lt: '<', gt: '>', quot: '"' })[c]),
  );
