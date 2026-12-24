/* How much work a photo gets: sizes, when it is clean enough, and how much one step may do.
   Pure, so that it can be tested without a graphics card. */

/* w, h: size. most: rays per pixel at the very most. error: when a part of the picture counts as
   clean (the average may still be off by this share of white). looks: after how many rays per pixel
   a filtered preview is worth its time. budget: seconds after which a slow computer stops. */
export const QUALITY = {
  fast: { w: 1600, h: 900, least: 24, most: 64, error: 0.03, looks: [4], budget: 25 },
  good: { w: 1920, h: 1080, least: 48, most: 256, error: 0.017, looks: [4, 24], budget: 75 },
  best: { w: 2560, h: 1440, least: 96, most: 1024, error: 0.009, looks: [4, 32, 160], budget: 300 },
};

/* Blocks of 8 x 8 pixels that cover the picture, in small squares of 4 x 4 blocks that follow each
   other in rings around the middle: what matters most comes first */
export function allBlocks(w, h) {
  const nx = Math.ceil(w / 8),
    ny = Math.ceil(h / 8),
    out = [];
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) out.push([x, y]);
  const far = ([x, y]) =>
    Math.round(
      Math.hypot(((x >> 2) + 0.5) * 4 - nx / 2, (((y >> 2) + 0.5) * 4 - ny / 2) * 1.4) / 4,
    );
  const key = (b) => (far(b) * 1e4 + (b[1] >> 2)) * 1e4 + (b[0] >> 2);
  return Uint32Array.from(
    out
      .map((b) => [key(b), b])
      .sort((p, q) => p[0] - q[0] || p[1][1] - q[1][1] || p[1][0] - q[1][0])
      .map(([, [x, y]]) => x | (y << 16)),
  );
}

/* The blocks that still need light: too much error themselves or right next to one that has it.
   error: one number per block, row by row. */
export function dirty(blocks, error, w, limit) {
  const nx = Math.ceil(w / 8);
  return blocks.filter((b) => {
    const x = b & 0xffff,
      y = b >>> 16;
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++)
        if (x + i >= 0 && x + i < nx && error[(y + j) * nx + x + i] > limit * (i || j ? 1.5 : 1))
          return true;
    return false;
  });
}

/* Milliseconds for one ray per pixel of one block. Another program that uses the graphics card makes
   some steps look much longer than they are, so the shortest of the last steps counts. */
export const cost = (old, work, ms) => Math.min((old ?? Infinity) * 1.1, ms / Math.max(1, work));

/* How many blocks one step may take with `count` rays per pixel. Aims at `aim` ms, so that the computer
   stays usable and Windows never thinks that the graphics card hangs. */
export const pace = (cost, count, aim) =>
  cost ? Math.max(16, Math.min(65535, Math.round(aim / (cost * count)))) : 128;

/* The next aim. When other programs keep the graphics card busy, every step has to wait its turn
   (`took` ms for `work` ms of work), so fewer and larger steps get more done. */
export const bite = (aim, work, took) =>
  Math.max(30, Math.min(160, took > 3 * work + 10 ? aim * 1.25 : aim * 0.8));
