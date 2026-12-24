/* Makes the small copies of pictures and models that the page of a customer uses, so that it opens
   fast on a phone: node links/media.mjs
   Everything comes from Poly Haven and is free for any use (CC0): https://polyhaven.com/license
   Only noise.tza, the numbers of the noise filter of the photos, is from Intel's Open Image Denoise
   (Apache License 2.0: https://github.com/RenderKit/oidn-weights).
   The result is kept in Git (src/viewer/media). Run it again only when something new is needed there;
   whatever is missing the page takes from Poly Haven itself. */
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { WEIGHTS } from '../src/photo/tracer.js';

const PH = 'https://dl.polyhaven.org/file/ph-assets/',
  out = new URL('../src/viewer/media/', import.meta.url),
  SURFACES = {
    oak_veneer_01: ['diff', 'nor_gl', 'arm'],
    wood_floor: ['diff', 'nor_gl', 'arm'],
    concrete_floor_02: ['diff', 'nor_gl'],
  },
  /* the folder in which the shape of a model is */
  MODELS = {
    bar_chair_round_01: 4,
    ceramic_vase_01: 8,
    ceramic_vase_02: 8,
    ceramic_vase_04: 8,
    lemon: 4,
    modern_ceiling_lamp_01: 8,
    potted_plant_04: 8,
    wooden_bowl_02: 8,
    wooden_cutting_board: 8,
  };

const load = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return Buffer.from(await r.arrayBuffer());
};
await mkdir(out, { recursive: true });
let total = 0;
const save = async (name, data) => {
  await writeFile(new URL(name, out), data);
  total += data.length;
  console.log(name, Math.round(data.length / 1024), 'KB');
};
const browser = await chromium.launch({ channel: 'msedge' }),
  page = await browser.newPage();
/* A picture as webp, `size` dots wide */
const smaller = async (data, size, quality) => {
  const text = await page.evaluate(
    async ([base64, size, quality]) => {
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)),
        image = await createImageBitmap(new Blob([bytes]), {
          resizeWidth: size,
          resizeHeight: size,
          resizeQuality: 'high',
          premultiplyAlpha: 'none',
          colorSpaceConversion: 'none',
        }),
        c = document.createElement('canvas');
      c.width = c.height = size;
      c.getContext('2d').drawImage(image, 0, 0);
      return c.toDataURL('image/webp', quality).split(',')[1];
    },
    [data.toString('base64'), size, quality],
  );
  return Buffer.from(text, 'base64');
};

await save('noise.tza', await load(WEIGHTS));

/* ----- Wood and stone ----- */
for (const [name, maps] of Object.entries(SURFACES))
  for (const map of maps)
    await save(
      `${name}_${map}.webp`,
      await smaller(await load(`${PH}Textures/jpg/1k/${name}/${name}_${map}_1k.jpg`), 1024, 0.72),
    );

/* ----- The garden: its light up to 12 times white, kept as the root of its share of that ----- */
{
  const file = await load(`${PH}HDRIs/hdr/2k/charolettenbrunn_park_2k.hdr`),
    head = /-Y (\d+) \+X (\d+)\n/.exec(file.subarray(0, 2000).toString('latin1')),
    [h, w] = [Number(head[1]), Number(head[2])],
    rgba = Buffer.alloc(w * h * 4, 255);
  let at = head.index + head[0].length;
  const line = new Uint8Array(w * 4);
  for (let y = 0; y < h; y++) {
    at += 4;
    for (let c = 0; c < 4; c++)
      for (let x = 0; x < w;) {
        const n = file[at++];
        if (n > 128) {
          line.fill(file[at++], c * w + x, c * w + x + n - 128);
          x += n - 128;
        } else {
          line.set(file.subarray(at, at + n), c * w + x);
          at += n;
          x += n;
        }
      }
    for (let x = 0; x < w; x++) {
      const k = 2 ** (line[3 * w + x] - 136);
      for (let c = 0; c < 3; c++)
        rgba[(y * w + x) * 4 + c] = Math.round(
          255 * Math.sqrt(Math.min(1, (line[c * w + x] * k) / 12)),
        );
    }
  }
  const text = await page.evaluate(
    ([base64, w, h]) => {
      const bytes = Uint8ClampedArray.from(atob(base64), (c) => c.charCodeAt(0)),
        c = document.createElement('canvas');
      [c.width, c.height] = [w, h];
      c.getContext('2d').putImageData(new ImageData(bytes, w, h), 0, 0);
      return c.toDataURL('image/webp', 0.95).split(',')[1];
    },
    [rgba.toString('base64'), w, h],
  );
  await save('sky.webp', Buffer.from(text, 'base64'));
}

/* ----- Models: shapes with 16 and 8 bits per number instead of 32, and small pictures ----- */
for (const [name, folder] of Object.entries(MODELS)) {
  const g = JSON.parse((await load(`${PH}Models/gltf/1k/${name}/${name}_1k.gltf`)).toString()),
    from = await load(`${PH}Models/gltf/${folder}k/${name}/${name}.bin`),
    parts = [],
    views = [];
  let size = 0;
  const keep = (data, stride, target) => {
    while (size % 4) {
      parts.push(Buffer.alloc(1));
      size++;
    }
    views.push({
      buffer: 0,
      byteOffset: size,
      byteLength: data.byteLength,
      ...(stride && { byteStride: stride }),
      ...(target && { target }),
    });
    parts.push(Buffer.from(data.buffer, data.byteOffset, data.byteLength));
    size += data.byteLength;
    return views.length - 1;
  };
  const read = (a) => {
    const v = g.bufferViews[a.bufferView],
      n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type],
      [Kind, bytes] = { 5126: [Float32Array, 4], 5123: [Uint16Array, 2], 5125: [Uint32Array, 4] }[
        a.componentType
      ],
      start = (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
      stride = v.byteStride ?? n * bytes,
      list = new Kind(a.count * n);
    for (let i = 0; i < a.count; i++)
      for (let k = 0; k < n; k++) {
        const o = start + i * stride + k * bytes;
        list[i * n + k] =
          Kind === Float32Array
            ? from.readFloatLE(o)
            : bytes === 2
              ? from.readUInt16LE(o)
              : from.readUInt32LE(o);
      }
    return list;
  };
  const accessors = [],
    done = new Map(),
    put = (i, how) => {
      if (!done.has(i)) {
        accessors.push(how(g.accessors[i], read(g.accessors[i])));
        done.set(i, accessors.length - 1);
      }
      return done.get(i);
    };
  for (const mesh of g.meshes)
    for (const p of mesh.primitives) {
      const a = p.attributes;
      p.attributes = {
        POSITION: put(a.POSITION, (q, list) => ({
          bufferView: keep(list, 12, 34962),
          componentType: 5126,
          count: q.count,
          type: 'VEC3',
          min: q.min,
          max: q.max,
        })),
        NORMAL: put(a.NORMAL, (q, list) => {
          const b = new Int8Array(q.count * 4);
          for (let i = 0; i < q.count; i++)
            for (let k = 0; k < 3; k++) b[i * 4 + k] = Math.round(list[i * 3 + k] * 127);
          return {
            bufferView: keep(b, 4, 34962),
            componentType: 5120,
            normalized: true,
            count: q.count,
            type: 'VEC3',
          };
        }),
        ...(a.TEXCOORD_0 !== undefined && {
          TEXCOORD_0: put(a.TEXCOORD_0, (q, list) => {
            /* only places inside the picture fit into 16 bits */
            const small = list.every((v) => v >= 0 && v <= 1),
              b = small ? Uint16Array.from(list, (v) => Math.round(v * 65535)) : list;
            return {
              bufferView: keep(b, small ? 4 : 8, 34962),
              componentType: small ? 5123 : 5126,
              ...(small && { normalized: true }),
              count: q.count,
              type: 'VEC2',
            };
          }),
        }),
      };
      p.indices = put(p.indices, (q, list) => {
        const most = list.reduce((m, v) => Math.max(m, v), 0),
          b = most < 65536 ? Uint16Array.from(list) : list;
        return {
          bufferView: keep(b, 0, 34963),
          componentType: most < 65536 ? 5123 : 5125,
          count: q.count,
          type: 'SCALAR',
        };
      });
    }
  g.accessors = accessors;
  g.bufferViews = views;
  g.buffers = [{ uri: `${name}.bin`, byteLength: size }];
  g.extensionsUsed = [...new Set([...(g.extensionsUsed ?? []), 'KHR_mesh_quantization'])];
  g.extensionsRequired = ['KHR_mesh_quantization'];
  delete g.animations;
  for (const image of g.images ?? []) {
    const file = image.uri.split('/').pop(),
      to = file.replace(/(_1k)?\.\w+$/, '.webp');
    await save(
      to,
      await smaller(
        await load(`${PH}Models/jpg/1k/${name}/${file}`),
        /diff|nor/.test(file) ? 512 : 256,
        0.7,
      ),
    );
    image.uri = to;
    image.mimeType = 'image/webp';
  }
  await save(`${name}.bin`, Buffer.concat(parts));
  await save(`${name}.gltf`, Buffer.from(JSON.stringify(g)));
}
console.log('together', Math.round(total / 1024), 'KB');
await browser.close();
