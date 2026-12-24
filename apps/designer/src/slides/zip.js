/* A zip file, as small as the format allows: the files stand in it as they are, not compressed. The
   pictures of a presentation are compressed already, and its texts are small. Pure and unit-tested. */

const TABLE = /* @__PURE__ */ Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
export function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = TABLE[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/* files: [{ name, data: text or bytes }] with plain names, date: when they were made */
export function zip(files, date) {
  const text = new TextEncoder(),
    all = files.map(({ name, data }) => {
      const bytes = typeof data === 'string' ? text.encode(data) : data;
      return { name: text.encode(name), bytes, crc: crc32(bytes) };
    }),
    time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1),
    day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
    names = all.reduce((a, f) => a + f.name.length, 0),
    data = all.reduce((a, f) => a + f.bytes.length, 0),
    out = new Uint8Array(30 * all.length + names + data + 46 * all.length + names + 22),
    view = new DataView(out.buffer);
  let p = 0;
  const n2 = (v) => {
      view.setUint16(p, v, true);
      p += 2;
    },
    n4 = (v) => {
      view.setUint32(p, v, true);
      p += 4;
    },
    put = (bytes) => {
      out.set(bytes, p);
      p += bytes.length;
    },
    /* what is said about a file both before it and in the list at the end */
    about = (f) => {
      for (const v of [20, 0, 0, time, day]) n2(v);
      for (const v of [f.crc, f.bytes.length, f.bytes.length]) n4(v);
      n2(f.name.length);
      n2(0);
    };
  for (const f of all) {
    f.at = p;
    n4(0x04034b50);
    about(f);
    put(f.name);
    put(f.bytes);
  }
  const list = p;
  for (const f of all) {
    n4(0x02014b50);
    n2(20);
    about(f);
    for (const v of [0, 0, 0]) n2(v);
    n4(0);
    n4(f.at);
    put(f.name);
  }
  const size = p - list;
  n4(0x06054b50);
  for (const v of [0, 0, all.length, all.length]) n2(v);
  n4(size);
  n4(list);
  n2(0);
  return out;
}
