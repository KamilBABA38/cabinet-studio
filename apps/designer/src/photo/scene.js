/* Reads a three.js scene for the photo render: which meshes, materials and textures there are.
   Uses only the plain data of three.js objects. */

const list = (a, size) => {
  if (!a.isInterleavedBufferAttribute && !a.normalized && a.itemSize === size) return a.array;
  const out = new Float32Array(a.count * size);
  for (let i = 0; i < a.count; i++)
    for (let k = 0; k < size; k++) out[i * size + k] = a.getComponent(i, k);
  return out;
};

/* roots: three.js objects, with their matrices up to date. shown(mesh): leave a mesh out by false.
   describe(material): how the photo render should treat it, see material().
   Gives { meshes, mats, textures }; mats[n].tex names places in textures, or -1. */
export function collect(roots, { shown = () => true, describe }) {
  const meshes = [],
    mats = [],
    textures = [],
    known = new Map(),
    pictures = new Map();
  const picture = (t, color) => {
    if (!t?.image?.width) return -1;
    if (!pictures.has(t)) {
      pictures.set(t, textures.length);
      textures.push({ id: `${t.uuid}:${t.version}`, source: t.image, color, flip: !!t.flipY });
    }
    return pictures.get(t);
  };
  const place = (m) => {
    if (!known.has(m)) {
      known.set(m, mats.length);
      mats.push({
        ...material(m, describe?.(m)),
        tex: [picture(m.map, true), picture(m.normalMap, false), picture(m.roughnessMap, false)],
      });
    }
    return known.get(m);
  };
  const visit = (o) => {
    if (!o.visible) return;
    if (o.isMesh && shown(o)) {
      const g = o.geometry,
        a = g.attributes,
        whole = {
          pos: list(a.position, 3),
          nrm: a.normal && list(a.normal, 3),
          uv: a.uv && list(a.uv, 2),
          m: [...o.matrixWorld.elements],
        },
        idx = g.index?.array,
        parts = Array.isArray(o.material)
          ? g.groups.map((q) => [o.material[q.materialIndex], q.start, q.count])
          : [[o.material, 0, Infinity]];
      for (const [m, start, count] of parts) {
        const n = idx ? idx.length : a.position.count,
          all = start === 0 && count >= n;
        meshes.push({
          ...whole,
          idx: all
            ? idx
            : idx
              ? idx.slice(start, start + count)
              : Uint32Array.from({ length: Math.min(count, n - start) }, (_, i) => start + i),
          mat: place(m),
        });
      }
    }
    for (const c of o.children) visit(c);
  };
  for (const r of roots) visit(r);
  return { meshes, mats, textures };
}

/* extra: { glass, leaf, brushed, shine, light, color, emit, view }.
   view: a pane that shows its picture standing this many inches behind it, `emit` times as bright as
   the picture is; only the camera and mirrors see it, light goes through.
   shine: how much light the surface mirrors when seen straight on. leaf: share of the light that
   comes through. light: number of the lamp (from 1) that this surface is the visible part of. */
export function material(m, extra = {}) {
  const k = m.emissiveIntensity ?? 0,
    e = m.emissive;
  return {
    color: extra.color ?? (m.color ? [m.color.r, m.color.g, m.color.b] : [1, 1, 1]),
    rough: m.roughness ?? 1,
    emit: extra.emit ?? (e ? [e.r * k, e.g * k, e.b * k] : [0, 0, 0]),
    metal: m.metalness ?? 0,
    flags:
      (extra.glass || extra.view ? 1 : 0) |
      (extra.leaf ? 2 : 0) |
      (extra.brushed ? 4 : 0) |
      (extra.view ? 8 : 0),
    bump: m.normalMap ? (m.normalScale?.x ?? 1) : 0,
    shine: extra.shine ?? 0.04,
    light: extra.light ?? 0,
    spread: extra.view ?? extra.leaf ?? 0,
  };
}
