import * as T from 'three';
import * as SPL from './backsplash.js';
import { K } from './core.js';
import * as GEO from './geometry.js';
import { loadImage, pattern, repeat } from './materials.js';
import * as OUT from './outside.js';
import * as MOL from './moldings.js';
import { finishOf, handlesOn, shapeOf } from './handles.js';
import { handleShape } from './handles3d.js';
import { paintOf } from './paints.js';
import { drawStone } from './stonepic.js';
import { STONES, inches, table } from './stones.js';
import { BOARDS, HERRING_OAK, herringWood } from './surfaces.js';
import { chance, tileOf } from './tiles.js';
import { returnBoards } from './returnpanel.js';
import { areaOf, minus } from './connect.js';
import { edgeProfile, edgeSides, edgeStrips } from './edges.js';
import { FLAT, legPieces } from './waterfall.js';
import { BOARD, pins, reach, side } from './dovetail.js';
import { fbm, noise } from './noise.js';
import { isColor } from './paints.js';
import { STAINS, isStain, isWoodHood } from './woodhoods.js';
import { woodHood } from './hoodmesh.js';
import { cameraOf, pictureFov } from './views.js';
import * as EXTRA from './photo/extras.js';
import * as FIT from './photo/fittings.js';
import { KEY, meter } from './photo/develop.js';
import { disc, rect, sunlight } from './photo/lights.js';
import { QUALITY } from './photo/plan.js';
import { collect } from './photo/scene.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
/* The page of a customer: only to look at, in a light of its own (viewer/light.js) */
const CUSTOMER = import.meta.env.MODE === 'viewer';
const V = THREEv();
K.view = V;
if (K.ui.view === '3d') window.dispatchEvent(new Event('kd3d'));
function THREEv() {
  let rnd,
    cam,
    ctl,
    scene,
    root,
    host,
    walls = [],
    ceil,
    mats = {},
    ro,
    built = '',
    seed = 1;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  /* ----- Dokular ----- */
  function cv(w, h, f) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    /* kept in normal memory: the browser empties the others when the graphics card is lost */
    f(c.getContext('2d', { willReadFrequently: true }), w, h);
    const t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }
  const hex = (c, k) => {
    const q = new T.Color(c);
    q.offsetHSL(0, 0, k);
    return '#' + q.getHexString();
  };
  function grain(g, x, y, w, h, base, n, amp) {
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    g.fillStyle = base;
    g.fillRect(x, y, w, h);
    for (let i = 0; i < n; i++) {
      let px = x + rand() * w;
      g.strokeStyle = hex(base, (rand() - 0.62) * amp);
      g.globalAlpha = 0.1 + rand() * 0.35;
      g.lineWidth = 0.5 + rand() * 2.2;
      g.beginPath();
      g.moveTo(px, y - 4);
      const a = rand() * 7,
        ph = rand() * 6;
      for (let yy = y; yy <= y + h + 24; yy += 24) g.lineTo(px + Math.sin(yy / 140 + ph) * a, yy);
      g.stroke();
    }
    g.restore();
  }
  const TX = {
    wood: (b) => cv(512, 1024, (g, w, h) => grain(g, 0, 0, w, h, b, 420, 0.2)),
    floor: (b) =>
      cv(1024, 1024, (g, w, h) => {
        const n = 8,
          pw = w / n;
        for (let i = 0; i < n; i++) {
          const o = (i * 379) % h;
          for (let j = -1; j < 2; j++)
            grain(g, i * pw, o + j * h, pw, h, hex(b, (rand() - 0.5) * 0.09), 60, 0.16);
          g.fillStyle = '#0005';
          g.fillRect(i * pw, 0, 1.6, h);
          g.fillRect(i * pw, o, pw, 1.8);
        }
      }),
    /* boards glued together from short strips, as in solid wood drawers: 14 x 28 inches */
    staves: (b) =>
      cv(1024, 2048, (g, w, h) => {
        const n = 7,
          pw = w / n;
        for (let i = 0; i < n; i++) {
          let y = -rand() * 700;
          while (y < h) {
            const l = 620 + rand() * 640;
            grain(g, i * pw, y, pw, l, hex(b, (rand() - 0.5) * 0.055), 46, 0.12);
            g.fillStyle = '#5a350f30';
            g.fillRect(i * pw, y, pw, 1.6);
            y += l;
          }
          g.fillStyle = '#5a350f28';
          g.fillRect(i * pw, 0, 1.6, h);
        }
      }),
    tile: () =>
      cv(1024, 1024, (g, w, h) => {
        g.fillStyle = '#b5b4af';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 2; i++)
          for (let j = 0; j < 2; j++) {
            g.fillStyle = hex('#d5d4cf', (rand() - 0.5) * 0.02);
            g.fillRect((i * w) / 2 + 3, (j * h) / 2 + 3, w / 2 - 6, h / 2 - 6);
          }
      }),
    concrete: () =>
      cv(1024, 1024, (g, w, h) => {
        g.fillStyle = '#a5a6a4';
        g.fillRect(0, 0, w, h);
        g.filter = 'blur(22px)';
        for (let i = 0; i < 150; i++) {
          g.fillStyle = rand() > 0.5 ? '#b0b1af' : '#9a9b99';
          g.globalAlpha = 0.3;
          g.beginPath();
          g.arc(rand() * w, rand() * h, 20 + rand() * 80, 0, 7);
          g.fill();
        }
      }),
    subway: () =>
      cv(1024, 1024, (g, w, h) => {
        g.fillStyle = '#c4c4c0';
        g.fillRect(0, 0, w, h);
        const rw = w / 2,
          rh = h / 4;
        for (let r = 0; r < 4; r++)
          for (let c = -1; c < 3; c++) {
            g.fillStyle = hex('#f3f2ee', -rand() * 0.018);
            g.fillRect(c * rw + (r % 2 ? rw / 2 : 0) + 5, r * rh + 5, rw - 10, rh - 10);
          }
      }),
  };
  /* Real scanned materials from Poly Haven (CC0). A drawn texture is shown until the photo arrives, and stays if there is no internet. */
  const PH = 'https://dl.polyhaven.org/file/ph-assets/',
    TC = new Map(),
    pend = new Set();
  /* The page of a customer has small copies of its own (viewer/media); of what is missing there it takes
     half the size from Poly Haven. */
  const FINE_PX = CUSTOMER ? 1024 : 2048;
  let media = () => undefined;
  const memo = (k, f) => {
    if (!TC.has(k)) TC.set(k, f());
    return TC.get(k);
  };
  const raw = (t) => {
    t.colorSpace = T.NoColorSpace;
    return t;
  };
  const rgb = (c) => {
    const v = parseInt(new T.Color(c).getHexString(), 16);
    return [v >> 16, (v >> 8) & 255, v & 255];
  };
  /* map: diff | nor_gl | arm. tint: shift the photo's average colour to this one. amp: contrast. rough: average roughness */
  function photo(slug, map, { tint, amp = 1, rough, draw: fb } = {}) {
    return memo([slug, map, tint, amp, rough].join(), () => {
      const t = cv(8, 8, (g, w, h) => {
        g.fillStyle =
          map === 'nor_gl' ? '#8080ff' : map === 'arm' ? `rgb(255,${(rough * 255) | 0},0)` : tint;
        g.fillRect(0, 0, w, h);
      });
      if (map !== 'diff') raw(t);
      const swap = (c) => {
        t.dispose();
        t.image = c;
        t.needsUpdate = true;
        if (root) draw();
      };
      const p = new Promise((ok, no) => {
        const i = new Image();
        i.crossOrigin = 'anonymous';
        i.onload = () => ok(i);
        i.onerror = no;
        const k = FINE_PX / 1024;
        i.src =
          media(`${slug}_${map}.webp`) ??
          `${PH}Textures/jpg/${k}k/${slug}/${slug}_${map}_${k}k.jpg`;
      })
        .then((i) => {
          const c = document.createElement('canvas');
          c.width = c.height = FINE_PX;
          const g = c.getContext('2d', { willReadFrequently: true });
          g.drawImage(i, 0, 0, FINE_PX, FINE_PX);
          if (map !== 'nor_gl') {
            const q = document.createElement('canvas');
            q.width = q.height = 1;
            const qg = q.getContext('2d');
            qg.imageSmoothingQuality = 'high';
            let a = c;
            for (let n = FINE_PX / 2; n >= 1; n /= 4) {
              const z = document.createElement('canvas');
              z.width = z.height = Math.max(1, n | 0);
              z.getContext('2d').drawImage(a, 0, 0, z.width, z.height);
              a = z;
            }
            qg.drawImage(a, 0, 0, 1, 1);
            const m = qg.getImageData(0, 0, 1, 1).data,
              T3 = map === 'diff' ? rgb(tint) : [255, rough * 255, 0],
              lut = [0, 1, 2].map((k) =>
                Uint8ClampedArray.from({ length: 256 }, (_, v) =>
                  map === 'arm' && k !== 1
                    ? T3[k]
                    : T3[k] * (1 + amp * (v / Math.max(1, m[k]) - 1)),
                ),
              );
            const d = g.getImageData(0, 0, FINE_PX, FINE_PX),
              b = d.data;
            for (let k = 0; k < b.length; k += 4) {
              b[k] = lut[0][b[k]];
              b[k + 1] = lut[1][b[k + 1]];
              b[k + 2] = lut[2][b[k + 2]];
            }
            g.putImageData(d, 0, 0);
          }
          swap(c);
        })
        .catch(() => {
          TC.delete([slug, map, tint, amp, rough].join());
          if (fb) swap(fb().image);
        })
        .finally(() => pend.delete(p));
      pend.add(p);
      return t;
    });
  }
  /* the phone of a customer draws its textures smaller, to be ready sooner */
  const COARSE = !CUSTOMER ? 1 : matchMedia('(pointer: coarse)').matches ? 0.5 : 0.75;
  const px = (n, f) =>
    cv(n * COARSE, n * COARSE, (g, w) => {
      const d = g.createImageData(w, w),
        b = d.data,
        o = [0, 0, 0];
      for (let y = 0, k = 0; y < w; y++)
        for (let x = 0; x < w; x++, k += 4) {
          f(x / w, y / w, o, x, y);
          b[k] = o[0];
          b[k + 1] = o[1];
          b[k + 2] = o[2];
          b[k + 3] = 255;
        }
      g.putImageData(d, 0, 0);
    });
  const ss = (a, b, x) => {
    x = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return x * x * (3 - 2 * x);
  };
  /* Tiles: colour, relief and gloss from one pattern of tiles.js, as tileOf() gives it. The relief of
     every pattern is kept; of the colours only the last ones of each slot ('splash', 'floor'). */
  const tinted = {};
  function tiles(slot, n, p) {
    const [w, h] = p.size,
      o = [0, 0, 0, 0, 0],
      /* chance values of the tile that was looked at last */
      t = [0, 0, 0],
      gr = p.joint,
      wander = p.hand && fbm(9, 2, 23),
      at = (u, v) => {
        const [x, y] = o;
        p.at(u * w, v * h, o);
        if (p.hand) o[2] += p.hand * wander(u, v);
        if (x !== o[0] || y !== o[1])
          for (let k = 0; k < 3; k++) t[k] = chance(p, o[0], o[1], k) - 0.5;
      },
      relief = memo('tiles' + slot + p.id, () => {
        const W = fbm(6, 2, 7),
          W2 = fbm(6, 2, 17),
          be = gr * 1.3;
        return {
          normalMap: raw(
            px(n, (u, v, c) => {
              at(u, v);
              let a = 0,
                e = 0;
              if (o[2] > gr * 0.5) {
                const ed = 0.75 * (1 - ss(gr * 0.5, gr * 0.5 + be, o[2]));
                a = t[0] * p.tilt + W(u, v) * p.wob + o[3] * ed;
                e = t[1] * p.tilt + W2(u, v) * p.wob - o[4] * ed;
              }
              const l = 1 / Math.hypot(a, e, 1);
              c[0] = 127.5 + 127.5 * a * l;
              c[1] = 127.5 + 127.5 * e * l;
              c[2] = 127.5 + 127.5 * l;
            }),
          ),
          roughnessMap: raw(
            px(n >> 1, (u, v, c) => {
              at(u, v);
              c[0] = 255;
              c[1] = 255 * (o[2] > gr * 0.5 ? p.rough : 0.92);
              c[2] = 0;
            }),
          ),
        };
      }),
      k = [p.id, p.tile, p.grout].join();
    if (tinted[slot]?.k !== k) {
      const W = fbm(6, 2, 7),
        own = rgb(p.tile),
        other = p.two ? rgb(p.other) : own,
        joint = rgb(p.grout),
        /* clouds and soft lines of cut stone; every tile is from another place */
        cloud = p.stone && table(fbm(3, 5, 31)),
        lines = p.stone && table(noise(4, 37)),
        stone = (u, v) => {
          const a = u + t[0],
            b = v + t[1],
            c = cloud(a, b);
          return (
            0.1 * c - 0.06 * Math.max(0, 1 - Math.abs(lines(a + 0.2 * c, 2 * b + 0.2 * c)) * 7) ** 2
          );
        };
      tinted[slot]?.map.dispose();
      tinted[slot] = {
        k,
        map: px(n, (u, v, c) => {
          at(u, v);
          const s = ss(gr * 0.4, gr * 0.62, o[2]),
            l =
              1 +
              t[2] * p.vary +
              (s && W(u, v) * p.vary * 0.5) +
              (p.stone ? stone(u, v) : 0) -
              /* the glaze is thinner at the edges of a handmade tile */
              (p.hand ? 0.05 * ss(0.45, 0.1, o[2]) : 0),
            b = p.two && Math.round((o[0] + o[1]) / p.two) % 2 ? other : own;
          for (let i = 0; i < 3; i++) c[i] = joint[i] + (b[i] * l - joint[i]) * s;
        }),
      };
    }
    return M({ map: tinted[slot].map, ...relief, roughness: 1 }, p.size);
  }
  /* fine streaks of brushed metal, and the light texture a paint roller leaves */
  const brushed = () =>
    memo('brushed', () => {
      let q = 5;
      const r = () => (q = (q * 16807) % 2147483647) / 2147483647,
        R = Array.from({ length: 512 }, () => r() - 0.5);
      return raw(
        px(512, (u, v, o, x, y) => {
          const a = (R[y] * 0.7 + (r() - 0.5) * 0.5) * 0.09;
          o[0] = 127.5;
          o[1] = 127.5 + 127.5 * a;
          o[2] = 254;
        }),
      );
    });
  const roller = () =>
    memo('roller', () => {
      const a = fbm(48, 2, 3),
        b = fbm(48, 2, 12);
      return raw(
        px(1024, (u, v, o) => {
          o[0] = 127.5 + 13 * a(u, v);
          o[1] = 127.5 + 13 * b(u, v);
          o[2] = 254;
        }),
      );
    });
  const M = (o, s, r) => {
    const m = new T.MeshPhysicalMaterial(o);
    m.userData.s = s || [48, 48];
    if (r != null) m.userData.r = r;
    return m;
  };
  /* the user's own photo, laid out as a repeating pattern */
  function own(v, rough) {
    const m = String(v).startsWith('u:') && K.MATS.get(v.slice(2));
    if (!m) return null;
    const map = memo('own' + m.id + K.matRev, () => {
      const t = cv(8, 8, (g, w, h) => {
          g.fillStyle = '#d8d6d0';
          g.fillRect(0, 0, w, h);
        }),
        p = loadImage(m.src)
          .then((img) => {
            t.dispose();
            t.image = pattern(m, img);
            t.needsUpdate = true;
            if (root) draw();
          })
          .catch(() => {})
          .finally(() => pend.delete(p));
      pend.add(p);
      return t;
    });
    return M({ map, roughness: rough }, repeat(m));
  }
  /* The user's picture outside a window. It is as bright as it is, whatever the light in the room. */
  function viewMat(pic) {
    const v = pic && K.MATS.get(pic.slice(2));
    if (v?.kind !== 'view') return null;
    return memo('view' + v.id, () => {
      const t = cv(8, 8, (g, w, h) => {
          g.fillStyle = '#dfe9ee';
          g.fillRect(0, 0, w, h);
        }),
        m = new T.MeshBasicMaterial({ map: t, toneMapped: false }),
        p = loadImage(v.src)
          .then((img) => {
            /* kept in normal memory, so that it survives a lost graphics card */
            const c = document.createElement('canvas');
            c.width = img.naturalWidth;
            c.height = img.naturalHeight;
            c.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0);
            t.dispose();
            t.image = c;
            t.needsUpdate = true;
            if (root) draw();
          })
          .catch(() => {})
          .finally(() => pend.delete(p));
      t.wrapS = t.wrapT = T.MirroredRepeatWrapping;
      m.userData.photo = { view: OUT.DEPTH };
      m.userData.ratio = v.ratio;
      pend.add(p);
      return m;
    });
  }
  /* A countertop of stones.js. A small picture of it is there at once, a better one a moment later and the sharp
     one when it is drawn. Only the last countertops are kept, because each takes up to 80 MB. */
  const stones = new Map(),
    blurred = new Set(),
    SHARP = !CUSTOMER ? 3072 : COARSE < 0.6 ? 1024 : 2048;
  function stone(id) {
    const old = stones.get(id);
    if (old) {
      stones.delete(id);
      stones.set(id, old);
      return old;
    }
    const [w, h] = inches(id),
      at = STONES[id].make(),
      o = [0, 0, 0],
      t = cv(96, 96, (g) => {
        const d = g.createImageData(96, 96);
        for (let k = 0; k < 9216; k++) {
          at(((k % 96) + 0.5) / 96, (((k / 96) | 0) + 0.5) / 96, o);
          d.data.set(o, k * 4);
          d.data[k * 4 + 3] = 255;
        }
        g.putImageData(d, 0, 0);
      }),
      m = flatLight(M({ map: t, roughness: STONES[id].rough }, [w, h])),
      gone = () => stones.get(id) !== m;
    t.anisotropy = 16;
    m.userData.kept = true;
    m.userData.grain = STONES[id].grain;
    stones.set(id, m);
    const sharper = async (n) => {
        const c = document.createElement('canvas'),
          /* 25 dots per inch, or 34 of the small crystals */
          dots = (s) => 2 * Math.round((n * Math.max(s, w > 60 ? 0 : 80)) / 240);
        c.width = dots(w);
        c.height = dots(h);
        if (!(await drawStone(id, c, gone))) return;
        t.dispose();
        t.image = c;
        t.needsUpdate = true;
        if (root) draw();
      },
      first = sharper(768),
      last = first.then(() => sharper(SHARP)).finally(() => blurred.delete(last)),
      /* the page of a customer shows the kitchen before all of it is sharp */
      p = (CUSTOMER ? first : last).finally(() => pend.delete(p));
    pend.add(p);
    blurred.add(last);
    return m;
  }
  function forget() {
    const used = [K.P.style.counter, ...K.P.items.map((i) => i.cmat), 'quartz'];
    for (const [id, m] of stones) {
      if (stones.size <= 4) return;
      if (used.includes(id)) continue;
      stones.delete(id);
      m.map.dispose();
      m.dispose();
      /* its memory at once, not when the browser tidies up */
      if (!job) m.map.image.width = 0;
    }
  }
  /* Everything that lies flat gets the light of the sun and of the whole ceiling, about twice as much as what
     stands. The eye makes up for that in a kitchen, a picture does not: white stone had no pattern left, wood
     was pale, and black stone mirrored lamps that are not there. */
  function flatLight(m) {
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <lights_fragment_maps>',
          T.ShaderChunk.lights_fragment_maps.replace(
            'geometryNormal, material.roughness )',
            'geometryNormal, mix( material.roughness, 1.0, 0.3 * lying ) )',
          ),
        )
        .replace(
          '#include <lights_physical_fragment>',
          'float lying = smoothstep( 0.2, 0.95, dot( normal, viewMatrix[ 1 ].xyz ) );\n#include <lights_physical_fragment>',
        )
        .replace(
          '#include <aomap_fragment>',
          `#include <aomap_fragment>
          reflectedLight.directDiffuse *= 1.0 - 0.52 * lying;
          reflectedLight.indirectDiffuse *= 1.0 - 0.2 * lying;
          vec3 cool = mix( vec3( 1.0 ), vec3( 0.985, 1.0, 1.035 ), lying );
          reflectedLight.directDiffuse *= cool;
          reflectedLight.indirectDiffuse *= cool;
          reflectedLight.indirectSpecular *= 1.0 - mix( 0.7, 0.88, smoothstep( 0.1, 0.42, roughnessFactor ) ) * lying;`,
        );
    };
    m.customProgramCacheKey = () => 'flat';
    return m;
  }
  /* A countertop: one of stones.js or the user's own photo */
  function topMat(id) {
    if (STONES[id]) return stone(id);
    const m = own(id, 0.14);
    return m && flatLight(m);
  }
  /* The strips of a wooden countertop run along it, whichever way it stands. Stone lies as it was cut
     from one slab. Turns a point of the plan to where it is in the picture; rot: of the countertop. */
  const laid = (m, rot) => {
    if (!m.userData.grain) return (p) => p;
    const [c, s] = [GEO.cosd(rot), GEO.sind(rot)];
    return ([X, Z]) => [X * c + Z * s, Z * c - X * s];
  };
  /* The way the countertop of i runs: along its front, or its longer side when it is a piece of its own */
  const runOf = (i) => {
    const one = ones.find((o) => o.items.includes(i)),
      [w, d] = one ? K.joinSize(one) : i.type === 'top' ? [i.w, i.d] : [1, 0];
    return (one ? one.items[0] : i).rot + (w < d ? 90 : 0);
  };
  /* countertop material of one cabinet, when it differs from the rest of the kitchen */
  function cntOf(i) {
    if (!i.cmat || i.cmat === K.P.style.counter) return mats.cnt;
    return (mats.more[i.cmat] ??= topMat(i.cmat) ?? mats.cnt);
  }
  /* cabinet box, toe kick and inside in one door style */
  function makeDoor(color) {
    const col = K.STYLE.color.find((x) => x[0] === color)[2],
      wood = color === 'SG',
      ns = (v) => new T.Vector2(v, v);
    /* stained maple: the grain is hardly there */
    const cab = wood
      ? M(
          {
            map: photo('oak_veneer_01', 'diff', { tint: col, amp: 0.3, draw: () => TX.wood(col) }),
            normalMap: photo('oak_veneer_01', 'nor_gl'),
            normalScale: ns(0.15),
            roughnessMap: photo('oak_veneer_01', 'arm', { rough: 0.44, amp: 0.3 }),
            roughness: 1,
          },
          [52, 52],
          0.07,
        )
      : M(
          { color: col, roughness: 0.36, normalMap: roller(), normalScale: ns(0.18) },
          [9, 9],
          0.07,
        );
    return {
      cab,
      toe: M({ color: wood ? hex(col, -0.12) : hex(col, -0.04), roughness: 0.7 }),
      inn: M({ color: wood ? hex(col, 0.05) : '#e9e2d6', roughness: 0.55 }, 0, 0.03),
    };
  }
  /* What a wood hood is finished with: a cabinet color, a stain, which shows the grain, or any paint */
  function finishMat(key) {
    if (isColor(key))
      return (mats.more['paint:' + key] ??= M(
        {
          color: key,
          roughness: 0.36,
          normalMap: roller(),
          normalScale: new T.Vector2(0.18, 0.18),
        },
        [9, 9],
        0.07,
      ));
    if (!isStain(key)) return doorMats(key).cab;
    const [, color, amp] = STAINS[key];
    return (mats.more['stain:' + key] ??= M(
      {
        map: photo('oak_veneer_01', 'diff', { tint: color, amp, draw: () => TX.wood(color) }),
        normalMap: photo('oak_veneer_01', 'nor_gl'),
        normalScale: new T.Vector2(0.3, 0.3),
        roughnessMap: photo('oak_veneer_01', 'arm', { rough: 0.48, amp: 0.4 }),
        roughness: 1,
      },
      [52, 52],
      0.07,
    ));
  }
  /* A style that only some cabinets have is made when the first of them is drawn */
  function doorMats(color) {
    if (!mats.doors[color]) {
      const s = seed;
      seed = 77;
      mats.doors[color] = makeDoor(color);
      seed = s;
    }
    return mats.doors[color];
  }
  function glowing(c, k) {
    const m = new T.MeshStandardMaterial({ color: '#000', emissive: c, emissiveIntensity: k });
    m.userData.photo = { light: -1 };
    return m;
  }
  function buildMats() {
    const st = K.P.style,
      k = JSON.stringify([st, K.matRev]);
    if (mats.k === k) return;
    for (const m of [
      ...Object.values(mats),
      ...Object.values(mats.more || {}),
      ...Object.values(mats.doors || {}).flatMap((d) => Object.values(d)),
    ])
      if (m?.isMaterial && !m.userData.kept) m.dispose();
    seed = 77;
    forget();
    const ns = (v) => new T.Vector2(v, v);
    const doors = { [st.color]: makeDoor(st.color) };
    const cnt = topMat(st.counter) ?? topMat('quartz');
    const plank = (c, r, amp) =>
      M(
        {
          map: photo('wood_floor', 'diff', { tint: c, amp, draw: () => TX.floor(c) }),
          normalMap: photo('wood_floor', 'nor_gl'),
          normalScale: ns(0.8),
          roughnessMap: photo('wood_floor', 'arm', { rough: r, amp: 0.8 }),
          roughness: 1,
        },
        [67, 67],
      );
    const FL = {
      oak: () => plank('#ab9071', 0.4, 0.8),
      dark: () => plank('#5d4230', 0.36, 0.95),
      whiteoak: () => plank('#cdbb9f', 0.44, 0.7),
      natural: () => plank('#c29a5e', 0.4, 0.8),
      honey: () => plank('#a97744', 0.36, 0.85),
      brownoak: () => plank('#8b6c50', 0.38, 0.9),
      grayoak: () => plank('#a19c94', 0.44, 0.8),
      walnut: () => plank('#714c35', 0.34, 1.2),
      herringoak: () => {
        const tone = HERRING_OAK;
        return M(
          {
            map: memo('herringoak', () => px(1280, herringWood(tone))),
            normalMap: memo('herringoak-n', () => {
              const o = [0, 0, 0, 0, 0, 0],
                [w, h] = BOARDS.size;
              return raw(
                px(1024, (u, v, c) => {
                  BOARDS.at(u * w, v * h, o);
                  const e = 60 * ss(0.09, 0.02, o[2]);
                  c[0] = 127.5 + e * o[3];
                  c[1] = 127.5 - e * o[4];
                  c[2] = 240;
                }),
              );
            }),
            roughness: 0.38,
          },
          BOARDS.size,
        );
      },
      concrete: () =>
        M(
          {
            map: photo('concrete_floor_02', 'diff', {
              tint: '#a3a29e',
              amp: 0.3,
              draw: TX.concrete,
            }),
            normalMap: photo('concrete_floor_02', 'nor_gl'),
            normalScale: ns(0.18),
            roughness: 0.42,
          },
          [79, 79],
        ),
    };
    const ft = tileOf(st, 'floor'),
      fl = own(st.floor, 0.4) || (ft ? tiles('floor', 1536, ft) : (FL[st.floor] || FL.oak)());
    mats = {
      k,
      more: {},
      doors,
      cnt,
      fl,
      spl: own(st.splash, 0.16),
      wall: M(
        {
          color: paintOf(st.paint)[2],
          roughness: 0.88,
          normalMap: roller(),
          normalScale: ns(0.5),
        },
        [14, 14],
      ),
      sub: tiles(
        'splash',
        1536,
        tileOf(st, 'splash') || tileOf({ ...st, splash: 'subway' }, 'splash'),
      ),
      hnd: M({
        color: finishOf(st).color,
        metalness: finishOf(st).metal,
        roughness: finishOf(st).rough,
      }),
      steel: M(
        { color: '#c4c6c8', metalness: 1, roughness: 0.27, normalMap: brushed() },
        [18, 18],
        0.16,
      ),
      dark: M({ color: '#0b0c0e', roughness: 0.06 }, 0, 0.1),
      /* the natural wood inside a cabinet whose doors are open */
      box: M(
        {
          map: photo('oak_veneer_01', 'diff', { tint: '#d6b688', amp: 0.2 }),
          normalMap: photo('oak_veneer_01', 'nor_gl'),
          normalScale: ns(0.12),
          roughness: 0.42,
        },
        [44, 44],
        0.03,
      ),
      /* the front edge of a shelf */
      lip: M({ color: '#e2c79d', roughness: 0.5 }, 0, 0),
      /* drawers are solid wood in a warmer colour; its end grain is darker */
      drawer: M(
        { map: memo('staves', () => TX.staves('#d6b07c')), roughness: 0.4 },
        [14, 28],
        0.04,
      ),
      end: M({ map: memo('staves-end', () => TX.staves('#b3834e')), roughness: 0.6 }, [14, 28], 0),
      hole: M({ color: '#4a3a28', roughness: 1 }, 0, 0),
      seam: M({ color: '#a9a69f', roughness: 0.6 }, 0, 0),
      can: M({ color: '#1b1c1e', roughness: 0.42 }, 0, 0.1),
      trim: M({ color: '#f3f2ee', roughness: 0.38 }, 0, 0.12),
      por: M({ color: '#f5f5f3', roughness: 0.05 }, 0, 0.3),
      iron: M({ color: '#17181a', roughness: 0.52 }, 0, 0.07),
      body: M({ color: '#4c4e51', roughness: 0.45, metalness: 0.5 }, 0, 0.1),
      knob: M({ color: '#b9bbbd', metalness: 1, roughness: 0.32 }),
      lamp: glowing('#fff1dc', 9),
      gls: M({ color: '#dfe9ec', roughness: 0.03, transparent: true, opacity: 0.12 }, 0, 0),
      ceil: new T.MeshStandardMaterial({
        color: '#ffffff',
        emissive: '#fffaf2',
        emissiveIntensity: 0.95,
        roughness: 1,
        side: T.DoubleSide,
      }),
    };
  }
  /* ----- Parça yardımcıları ----- */
  function bx(g, m, w, h, d, x, y, z, hz) {
    if (w <= 0 || h <= 0 || d <= 0) return;
    const rr = Math.min(m.userData.r ?? 0.05, Math.min(w, h, d) * 0.3),
      q =
        rr > 0.015
          ? new RoundedBoxGeometry(w, h, d, fine ? 2 : 1, rr)
          : new T.BoxGeometry(w, h, d).toNonIndexed(),
      s = m.userData.s || [48, 48],
      a = rand(),
      b = rand();
    if (m.map || m.normalMap) {
      const P = q.attributes.position,
        u = q.attributes.uv,
        n = P.count / 6;
      for (let i = 0; i < P.count; i++) {
        const X = P.getX(i) + w / 2,
          Y = P.getY(i) + h / 2,
          Z = P.getZ(i) + d / 2,
          [U, W] = [
            [-Z, Y],
            [Z, Y],
            [X, -Z],
            [X, Z],
            [X, Y],
            [-X, Y],
          ][(i / n) | 0];
        hz ? u.setXY(i, W / s[0] + a, -U / s[1] + b) : u.setXY(i, U / s[0] + a, W / s[1] + b);
      }
    }
    const e = new T.Mesh(q, m);
    e.position.set(x, y, z);
    e.castShadow = e.receiveShadow = true;
    g.add(e);
    return e;
  }
  function cyl(g, m, r, l, x, y, z, ax) {
    const e = new T.Mesh(new T.CylinderGeometry(r, r, l, 24), m);
    e.position.set(x, y, z);
    if (ax === 'x') e.rotation.z = Math.PI / 2;
    if (ax === 'z') e.rotation.x = Math.PI / 2;
    e.castShadow = true;
    g.add(e);
    return e;
  }
  /* One handle of handles.js; a slim bar is two posts and a rod */
  function handle(g, { kind, x, y, z, l, lies: h, out }) {
    const m = mats.hnd;
    if (kind !== 'bar') {
      const e = new T.Mesh(handleShape(kind, l, fine), m);
      e.position.set(x, y, z);
      if (kind !== 'cup' && kind !== 'knob') e.rotation.z = h ? Math.PI / 2 : out < 0 ? Math.PI : 0;
      e.castShadow = e.receiveShadow = true;
      g.add(e);
      return;
    }
    cyl(g, m, 0.21, l, x, y, z + 1.15, h ? 'x' : 0);
    for (const s of [-1, 1])
      cyl(g, m, 0.15, 1.1, x + (h ? s * l * 0.36 : 0), y + (h ? 0 : s * l * 0.36), z + 0.6, 'z');
  }
  /* Ön kapak: g'nin yerel düzleminde, z=0 gövde yüzeyi, +z dışarı */
  function front(g, f, C, open = 0, n = null, out = null, room = null) {
    if (CUSTOMER || out !== null) {
      const q = new T.Group();
      q.userData.front = n;
      g.add(q);
      if (out !== null) slid(q, f, out, room);
      g = q;
    }
    if (open && (f.k === 'door' || f.k === 'glass'))
      g = hinged(g, f, open, n === null ? 0 : (f.lip ?? STILE));
    const e = 0.125,
      w = f.w - 2 * e,
      h = f.h - 2 * e,
      x = f.x + f.w / 2,
      y = f.y + f.h / 2,
      m = C.cab,
      t = 0.75;
    if (f.k === 'oven') {
      bx(g, mats.steel, w, h, 1.4, x, y, 0.7);
      bx(g, mats.dark, w - 5, h - 11, 0.2, x, y - 2, 1.45);
      bx(g, mats.dark, w - 3, 3.4, 0.2, x, y + h / 2 - 2.6, 1.45);
      cyl(g, mats.steel, 0.4, w - 6, x, y + h / 2 - 6, 2.8, 'x');
      return;
    }
    if (f.k === 'micro') {
      bx(g, mats.steel, w - 1.5, h - 1.5, 0.9, x, y, 0.45);
      bx(g, mats.dark, (w - 4) * 0.74, h - 5, 0.2, x - (w - 4) * 0.12, y, 0.95);
      bx(g, mats.dark, (w - 4) * 0.2, h - 5, 0.2, x + (w - 4) * 0.39, y, 0.95);
      return;
    }
    if (f.k === 'blank' || (K.P.style.door === 'slab' && f.k !== 'glass'))
      bx(g, m, w, h, t, x, y, t / 2);
    else {
      const r = h < 8 ? 1.6 : 2.5;
      bx(g, m, r, h, t, x - w / 2 + r / 2, y, t / 2);
      bx(g, m, r, h, t, x + w / 2 - r / 2, y, t / 2);
      bx(g, m, w - 2 * r, r, t, x, y + h / 2 - r / 2, t / 2, 1);
      bx(g, m, w - 2 * r, r, t, x, y - h / 2 + r / 2, t / 2, 1);
      f.k === 'glass'
        ? bx(g, mats.gls, w - 2 * r, h - 2 * r, 0.12, x, y, 0.35)
        : bx(g, m, w - 2 * r, h - 2 * r, 0.36, x, y, 0.18);
    }
    if (f.k === 'blank' || f.k === 'blankx' || f.k === 'false') return;
    if (K.P.style.handle === 'none') return;
    for (const p of handlesOn(shapeOf(K.P.style), f, K.P.style.door === 'slab')) handle(g, p);
  }
  /* Boards whose outline is given along the drawer and upwards, t thick from x on; the front is at z */
  function boards(g, m, outlines, x, y, z, t) {
    const q = new T.ExtrudeGeometry(
        outlines.map((p) => new T.Shape(p.map(([s, h]) => new T.Vector2(s, h)))),
        { depth: t, bevelEnabled: false },
      ),
      P = q.attributes.position,
      u = q.attributes.uv,
      S = m.userData.s,
      a = rand();
    /* the grain runs along the drawer */
    for (let k = 0; k < P.count; k++)
      u.setXY(k, (P.getY(k) + P.getZ(k)) / S[0] + a, P.getX(k) / S[1] + a);
    q.rotateY(Math.PI / 2);
    const e = new T.Mesh(q, m);
    e.position.set(x, y, z);
    e.castShadow = e.receiveShadow = true;
    g.add(e);
  }
  /* The box of a drawer or roll-out tray, with dovetailed corners. x: its middle, y: its lower edge,
     z: its front, from where it goes back by len */
  function drawerBox(g, w, h, len, x, y, z) {
    const t = Math.min(BOARD, w / 8),
      m = mats.drawer;
    for (const at of [x - w / 2, x + w / 2 - t]) {
      boards(g, m, [side(len, h, t)], at, y, z, t);
      boards(g, mats.end, pins(len, h, t), at, y, z, t);
    }
    for (const at of [z - t / 2, z - len + t / 2]) bx(g, m, w - 2 * t, h, t, x, y + h / 2, at, 1);
    bx(g, mats.box, w - 2 * t, 0.25, len - 2 * t, x, y + 0.6, z - len / 2);
  }
  /* A trash can, open at the top, with round corners and narrower at the bottom */
  function can(g, w, h, d, x, y, z) {
    const N = 5,
      ring = (out, up) => {
        const a = w / 2 + out,
          b = d / 2 + out,
          r = Math.min(1.6, a * 0.45, b * 0.45);
        return [
          [1, 1],
          [-1, 1],
          [-1, -1],
          [1, -1],
        ].flatMap(([p, q], k) =>
          Array.from({ length: N }, (_, n) => {
            const s = ((k + n / (N - 1)) * Math.PI) / 2;
            return [p * (a - r) + r * Math.cos(s), up, q * (b - r) + r * Math.sin(s)];
          }),
        );
      },
      V = [],
      I = [],
      band = (a, b) => {
        const o = V.length / 3,
          n = a.length;
        V.push(...a.flat(), ...b.flat());
        for (let k = 0; k < n; k++) {
          const q = (k + 1) % n;
          I.push(o + k, o + n + k, o + q, o + q, o + n + k, o + n + q);
        }
      },
      low = -Math.min(w, d) * 0.07;
    band(ring(low, 0), ring(0, h - 1.1));
    band(ring(0, h - 1.1), ring(0.4, h - 1.1));
    band(ring(0.4, h - 1.1), ring(0.4, h));
    band(ring(0.4, h), ring(-0.15, h));
    band(ring(-0.15, h), ring(low - 0.15, 0.2));
    const floor = ring(low - 0.15, 0.2);
    band(
      floor,
      floor.map(() => [0, 0.2, 0]),
    );
    const q = new T.BufferGeometry();
    q.setAttribute('position', new T.Float32BufferAttribute(V, 3));
    q.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((V.length / 3) * 2), 2));
    q.setIndex(I);
    q.computeVertexNormals();
    const e = new T.Mesh(q, mats.can);
    e.position.set(x, y, z);
    e.castShadow = e.receiveShadow = true;
    g.add(e);
  }
  /* A box of low sides with trash cans standing in the board on top of it. Its front is at z. */
  function cans(g, w, h, len, x, y, z, n, high) {
    drawerBox(g, w, h, len, x, y, z);
    bx(g, mats.box, w - 1.3, 0.5, len - 1.3, x, y + h - 1.1, z - len / 2);
    const d = (len - 1.8) / n;
    for (let k = 0; k < n; k++)
      can(g, w - 2.6, high, d - 1.3, x, y + 0.75, z - 0.9 - d * (k + 0.5));
  }
  /* A narrow pull-out for spices: three trays between a front and a back board */
  function spices(g, w, h, len, x, y, z) {
    const t = 0.55,
      m = mats.drawer;
    for (const at of [z - t / 2, z - len + t / 2]) bx(g, m, w, h, t, x, y + h / 2, at);
    for (const up of [0, h * 0.4, h - 4]) {
      for (const s of [-1, 1])
        bx(g, m, t, up ? 3.2 : 4, len - 2 * t, x + s * (w / 2 - t / 2), y + up + 2, z - len / 2);
      bx(g, mats.box, w - 2 * t, 0.3, len - 2 * t, x, y + up + 0.6, z - len / 2);
    }
  }
  /* A drawer or pull-out that stands `far` inches out: the box behind its front, on runners. `room` is
     the cabinet: { deep, low, high }. The box fits through the opening of the front frame. */
  function slid(g, f, far, room) {
    const w = f.w - (f.w < 9 ? 3.1 : 3.6),
      len = Math.min(21, room.deep - 1.9),
      x = f.x + f.w / 2,
      dy = f.y < room.low + 1 ? 1.8 : 1.05,
      y = f.y + dy,
      h = Math.max(2.5, f.h - dy - (f.y + f.h > room.high - 1 ? 1.8 : 1.05));
    far = Math.min(far, len - 3);
    g.position.z = far;
    if (far > 0)
      for (const s of [-1, 1])
        bx(g, mats.steel, 0.5, 0.45, far + 2, x + s * (w / 2 - 0.45), y - 0.2, -far / 2 - 1);
    if (f.k !== 'pull') drawerBox(g, w, h, len, x, y, -0.02);
    else if (f.w <= 12) spices(g, w, h, len, x, y, -0.02);
    else cans(g, w, 7.5, len, x, y, -0.02, 2, Math.min(17.5, f.h - 4.5));
  }
  /* The painted frame on the front of a cabinet, in the plane of its doors. list: the fronts */
  const STILE = 1.5;
  function frame(g, m, w, y0, h, list) {
    const z = -0.37,
      t = 0.76;
    for (const x of [STILE / 2, w - STILE / 2]) bx(g, m, STILE, h - y0, t, x, (y0 + h) / 2, z);
    const rail = (x0, x1, y, q) => {
      x0 = Math.max(x0, STILE);
      x1 = Math.min(x1, w - STILE);
      bx(g, m, x1 - x0, q, t - 0.02, (x0 + x1) / 2, y, z, 1);
    };
    rail(0, w, y0 + STILE / 2, STILE);
    rail(0, w, h - STILE / 2, STILE);
    for (const f of list) {
      /* nothing stands between the two doors of a pair, and one rail goes over both */
      const pair = list.some(
        (q) =>
          q.k === f.k &&
          q.hinge === 'L' &&
          f.hinge === 'R' &&
          q.y === f.y &&
          Math.abs(q.x + q.w - f.x) < 0.01,
      );
      if (pair) continue;
      const wide =
        f.k === 'door' &&
        list.some(
          (q) =>
            q !== f &&
            q.k === 'door' &&
            q.y === f.y &&
            f.hinge === 'L' &&
            q.hinge === 'R' &&
            Math.abs(f.x + f.w - q.x) < 0.01,
        )
          ? 2
          : 1;
      if (f.y > y0 + 1 && f.y < h - 1)
        rail(f.x, f.x + f.w * wide, f.y, f.k === 'door' && f.y > 40 ? 3 : STILE);
      if (f.x > 1) bx(g, m, STILE, f.h, t - 0.01, f.x, f.y + f.h / 2, z);
    }
  }
  /* A group for a door that turns on its hinge side. It turns around its front corner, so that it stays
     clear of the door next to it. */
  function hinged(g, f, open, lip = 0) {
    const p = new T.Group(),
      q = new T.Group(),
      left = f.hinge === 'L',
      x = left ? f.x + 0.125 : f.x + f.w - 0.125;
    p.position.set(x, 0, 0.75);
    p.rotation.y = ((left ? -1 : 1) * open * Math.PI) / 180;
    q.position.set(-x, 0, -0.75);
    p.add(q);
    g.add(p);
    if (!lip) return q;
    /* compact hinges: the cup with its two ears on the door, the body around the edge of the frame,
       which is `lip` inches from the edge of the door */
    const s = left ? 1 : -1,
      edge = left ? f.x : f.x + f.w,
      n = f.h > 60 ? 4 : f.h > 33 ? 3 : 2,
      at = edge + s * (lip - 0.05);
    for (let k = 0; k < n; k++) {
      const y = f.y + 3.4 + (k * (f.h - 6.8)) / (n - 1);
      cyl(q, mats.steel, 0.69, 0.07, edge + s * 0.95, y, -0.03, 'z');
      bx(q, mats.steel, 0.42, 2.1, 0.09, edge + s * 0.8, y, -0.05);
      bx(g, mats.steel, 0.5, 0.85, 0.95, at + s * 0.28, y, -0.36);
      /* the arm reaches from the body to the cup, wherever the door is */
      const [c, z, r] = [edge + s * 0.95 - x, -0.9, p.rotation.y],
        X = x + c * Math.cos(r) + z * Math.sin(r) - at,
        Z = 0.75 - c * Math.sin(r) + z * Math.cos(r) - 0.05,
        arm = bx(g, mats.steel, Math.hypot(X, Z), 0.62, 0.3, at + X / 2, y, 0.05 + Z / 2);
      if (arm) arm.rotation.y = -Math.atan2(Z, X);
    }
    return q;
  }
  /* The box of a cabinet whose doors are open: its style outside, natural wood inside */
  function openBox(g, C, w, h, d, y0, { top = true, shelves = [], lift = 1.5 } = {}) {
    const t = 0.7,
      s = 0.08,
      m = mats.box,
      y = y0 + h / 2;
    /* the frame is in front of it, and its floor is level with the frame */
    d -= 0.75;
    const z = -0.375;
    for (const k of [-1, 1]) {
      bx(g, C.cab, s, h, d, k * (w / 2 - s / 2), y, z);
      bx(g, m, t - s, h, d - 0.02, k * (w / 2 - s - (t - s) / 2), y, z);
    }
    bx(g, m, w - 2 * t, h, 0.4, 0, y, z - d / 2 + 0.2);
    bx(g, m, w - 2 * t, t, d, 0, y0 + lift - t / 2, z, 1);
    if (top) bx(g, m, w - 2 * t, t, d, 0, y0 + h - t / 2, z, 1);
    for (const v of shelves) {
      bx(g, m, w - 2 * t, t, d - 0.7, 0, v, z - 0.35, 1);
      bx(g, mats.lip, w - 2 * t, t, 0.06, 0, v, z + d / 2 - 0.67);
      for (const k of [-1, 1])
        for (const q of [d / 2 - 2.2, -d / 2 + 2.6])
          bx(g, mats.steel, 0.35, 0.18, 0.3, k * (w / 2 - t - 0.17), v - t / 2 - 0.09, z + q);
    }
    pegs(
      g,
      w / 2 - t,
      [d / 2 - 2.2, -d / 2 + 2.6],
      shelves.flatMap((v) => [-4, -3, -2, -1, 1, 2, 3, 4].map((k) => v - t / 2 + k * 1.26)),
    );
  }
  /* The rows of small holes for the shelves, on both sides at x and -x */
  function pegs(g, x, zs, ys) {
    if (!ys.length) return;
    const V = [];
    for (const s of [-1, 1])
      for (const z of zs)
        for (const y of ys)
          for (let k = 0; k < 8; k++) {
            const [a, b] = [k, k + s].map((q) => (q * Math.PI) / 4),
              r = 0.1,
              X = s * (x - 0.006);
            V.push(X, y, z, X, y + r * Math.sin(b), z + r * Math.cos(b));
            V.push(X, y + r * Math.sin(a), z + r * Math.cos(a));
          }
    const q = new T.BufferGeometry();
    q.setAttribute('position', new T.Float32BufferAttribute(V, 3));
    q.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((V.length / 3) * 2), 2));
    q.computeVertexNormals();
    g.add(new T.Mesh(q, mats.hole));
  }
  /* The same for a corner cabinet. p: its outline, whose first corner is the one in the corner of the
     room; a: how deep its two ends are */
  function openCorner(g, C, p, a, w, d, y0, y1, shelf) {
    const t = 0.7,
      s = 0.08,
      m = mats.box,
      h = y1 - y0,
      y = y0 + h / 2;
    bx(g, m, w, h, 0.4, 0, y, -d / 2 + 0.2);
    bx(g, m, 0.4, h, d, -w / 2 + 0.2, y, 0);
    bx(g, C.cab, s, h, a, w / 2 - s / 2, y, -d / 2 + a / 2);
    bx(g, m, t - s, h, a - 0.02, w / 2 - s - (t - s) / 2, y, -d / 2 + a / 2);
    bx(g, C.cab, a, h, s, -w / 2 + a / 2, y, d / 2 - s / 2);
    bx(g, m, a - 0.02, h, t - s, -w / 2 + a / 2, y, d / 2 - s - (t - s) / 2);
    /* the boards stay between the two ends */
    const board = p.map(([x, z]) => [Math.min(x, w / 2 - t), Math.min(z, d / 2 - t)]);
    for (const v of [y0 + STILE, y1, ...(shelf ? [y0 + h / 2] : [])]) poly(g, m, board, null, v, t);
  }
  /* The turning shelves of a lazy Susan: round, without the quarter in front of the doors. a: how deep
     the two ends of the cabinet are */
  function susan(g, w, a, y0, y1) {
    const c = -1.5,
      r = w / 2 - 3.2,
      n0 = a - w / 2 - 1.2,
      shape = (by) => {
        const R = r - by,
          n = n0 - by,
          s = Math.asin((n - c) / R),
          from = Math.PI / 2 - s;
        return [
          ...Array.from({ length: 49 }, (_, k) => {
            const q = from + ((1.5 * Math.PI + 2 * s) * k) / 48;
            return [c + R * Math.cos(q), c + R * Math.sin(q)];
          }),
          [n, n],
        ];
      };
    for (const y of [y0 + 2.2, (y0 + y1) / 2 + 0.6]) {
      poly(g, mats.box, shape(0.2), null, y + 0.5, 0.5);
      poly(g, mats.drawer, shape(0), shape(0.4), y + 1.7, 1.7);
    }
    cyl(g, mats.steel, 0.45, y1 - y0 - 2, c, (y0 + y1) / 2, c);
  }
  function hollow(g, C, w, h, d, y0, top = true, shelves = 0, m = C.inn) {
    const t = 0.7,
      y = y0 + h / 2;
    bx(g, C.cab, t, h, d, -w / 2 + t / 2, y, 0);
    bx(g, C.cab, t, h, d, w / 2 - t / 2, y, 0);
    bx(g, m, w - 2 * t, h, 0.4, 0, y, -d / 2 + 0.2);
    bx(g, m, w - 2 * t, t, d, 0, y0 + t / 2, 0);
    if (top) bx(g, m, w - 2 * t, t, d, 0, y0 + h - t / 2, 0);
    for (let i = 1; i <= shelves; i++)
      bx(g, m, w - 2 * t, t, d - 1, 0, y0 + (h * i) / (shelves + 1), -0.4);
  }
  const fallQuad = (i) =>
    [
      [-i.w / 2, -i.d / 2],
      [i.w / 2, -i.d / 2],
      [i.w / 2, i.d / 2],
      [-i.w / 2, i.d / 2],
    ].map((q) => K.toWorld(i, ...q));
  const inPoly = (p, x, y) => {
    let r = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const [a, b] = p[i],
        [c, d] = p[j];
      if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) r = !r;
    }
    return r;
  };
  function slab(g, m, p, holes, yTop, th, wu, open, edge = 'eased', cut = false, rot = 0) {
    const lay = laid(m, rot);
    const ar = p.reduce((a, q, i) => {
      const n = p[(i + 1) % p.length];
      return a + q[0] * n[1] - n[0] * q[1];
    }, 0);
    if (ar < 0) p = [...p].reverse();
    const shape = edge === 'eased' ? null : edgeProfile(edge, th),
      e = 0.13,
      E = edgeSides(p, (x, y) => open(wu(x, y)), cut).map((q) => ({ ...q, o: q.open ? e : 0 })),
      N = E.length;
    /* the outline with its open sides moved in by o */
    const ring = (o) =>
      E.map((f, i) => {
        const q = E[(i + N - 1) % N],
          qo = q.o && o,
          fo = f.o && o,
          D = q.n[0] * f.n[1] - q.n[1] * f.n[0],
          c1 = q.n[0] * f.a[0] + q.n[1] * f.a[1] - qo,
          c2 = f.n[0] * f.a[0] + f.n[1] * f.a[1] - fo;
        return Math.abs(D) < 1e-4
          ? [f.a[0] - f.n[0] * fo, f.a[1] - f.n[1] * fo]
          : [(c1 * f.n[1] - c2 * q.n[1]) / D, (q.n[0] * c2 - f.n[0] * c1) / D];
      });
    const rings = shape?.map((q) => ring(q[0])),
      inn = rings ? rings[0] : ring(e);
    const V = [],
      NN = [],
      UV = [],
      S = m.userData.s || [48, 48],
      pt = (x, y, z, n) => {
        V.push(x, y, z);
        NN.push(...n);
        const [X, Z] = lay(wu(x, z));
        n[1] > 0.5 || n[1] < -0.5 ? UV.push(X / S[0], Z / S[1]) : UV.push((X + Z) / S[0], y / S[1]);
      };
    const cap = (P, y, up) => {
      const v = P.map((q) => new T.Vector2(...q)),
        h = holes.map((o) => {
          const q = o.map((q) => new T.Vector2(...q));
          return T.ShapeUtils.isClockWise(q) ? q : q.reverse();
        }),
        all = [...v, ...h.flat()];
      for (const t of T.ShapeUtils.triangulateShape(v, h))
        for (const k of up ? [t[0], t[2], t[1]] : t) pt(all[k].x, y, all[k].y, [0, up ? 1 : -1, 0]);
    };
    const quad = (a, b, c, d, n1, n2) => {
      pt(...a, n1);
      pt(...c, n2);
      pt(...b, n1);
      pt(...b, n1);
      pt(...c, n2);
      pt(...d, n2);
    };
    cap(inn, yTop, true);
    cap(p, yTop - th, false);
    if (rings)
      for (const { k, n, m } of edgeStrips(shape))
        E.forEach((f, i) => {
          const j = (i + 1) % N,
            at = (r, i) => [rings[r][i][0], yTop - shape[r][1], rings[r][i][1]],
            /* a side against a wall or another countertop is flat */
            to = (v) => (f.o ? [f.n[0] * v[0], v[1], f.n[1] * v[0]] : [f.n[0], 0, f.n[1]]);
          quad(at(k, i), at(k, j), at(k + 1, i), at(k + 1, j), to(n), to(m));
        });
    else
      E.forEach((f, i) => {
        const A = inn[i],
          B = inn[(i + 1) % N],
          n = [f.n[0], 0, f.n[1]],
          y1 = yTop - f.o;
        if (f.o) {
          const k = [f.n[0] * 0.707, 0.707, f.n[1] * 0.707],
            a = [A[0], yTop, A[1]],
            b = [B[0], yTop, B[1]],
            c = [f.a[0], y1, f.a[1]],
            d = [f.b[0], y1, f.b[1]],
            mid = (p, q) => [
              p[0] * 0.29 + q[0] * 0.71 + 0,
              p[1] * 0.71 + q[1] * 0.29,
              p[2] * 0.29 + q[2] * 0.71,
            ],
            mA = mid(a, c),
            mB = mid(b, d);
          quad(a, b, mA, mB, [0, 1, 0], k);
          quad(mA, mB, c, d, k, n);
        }
        quad(
          [f.a[0], y1, f.a[1]],
          [f.b[0], y1, f.b[1]],
          [f.a[0], yTop - th, f.a[1]],
          [f.b[0], yTop - th, f.b[1]],
          n,
          n,
        );
      });
    for (const hole of holes)
      for (let i = 0; i < hole.length; i++) {
        const a = hole[i],
          b = hole[(i + 1) % hole.length],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]),
          cx = hole.reduce((s, q) => s + q[0], 0) / hole.length,
          cz = hole.reduce((s, q) => s + q[1], 0) / hole.length;
        let n = [(b[1] - a[1]) / l, 0, (a[0] - b[0]) / l],
          fl = (cx - a[0]) * n[0] + (cz - a[1]) * n[2] < 0;
        if (fl) n = n.map((v) => -v);
        const [p0, p1] = fl ? [a, b] : [b, a];
        quad(
          [p1[0], yTop, p1[1]],
          [p0[0], yTop, p0[1]],
          [p1[0], yTop - th, p1[1]],
          [p0[0], yTop - th, p0[1]],
          n,
          n,
        );
      }
    const q = new T.BufferGeometry();
    q.setAttribute('position', new T.Float32BufferAttribute(V, 3));
    q.setAttribute('normal', new T.Float32BufferAttribute(NN, 3));
    q.setAttribute('uv', new T.Float32BufferAttribute(UV, 2));
    /* make every triangle face the way its normals point */
    {
      const P = q.attributes.position.array,
        n = q.attributes.normal.array,
        u = q.attributes.uv.array;
      for (let i = 0; i < P.length; i += 9) {
        const ax = P[i + 3] - P[i],
          ay = P[i + 4] - P[i + 1],
          az = P[i + 5] - P[i + 2],
          bx = P[i + 6] - P[i],
          by = P[i + 7] - P[i + 1],
          bz = P[i + 8] - P[i + 2],
          d =
            (ay * bz - az * by) * (n[i] + n[i + 3] + n[i + 6]) +
            (az * bx - ax * bz) * (n[i + 1] + n[i + 4] + n[i + 7]) +
            (ax * by - ay * bx) * (n[i + 2] + n[i + 5] + n[i + 8]);
        if (d < 0) {
          for (let k = 0; k < 3; k++) {
            let t = P[i + 3 + k];
            P[i + 3 + k] = P[i + 6 + k];
            P[i + 6 + k] = t;
            t = n[i + 3 + k];
            n[i + 3 + k] = n[i + 6 + k];
            n[i + 6 + k] = t;
          }
          const j = (i / 9) * 6;
          for (let k = 0; k < 2; k++) {
            const t = u[j + 2 + k];
            u[j + 2 + k] = u[j + 4 + k];
            u[j + 4 + k] = t;
          }
        }
      }
    }
    const o = new T.Mesh(q, m);
    o.castShadow = o.receiveShadow = true;
    g.add(o);
    return o;
  }
  function poly(g, m, p, hole, yTop, th, wu) {
    const s = new T.Shape(p.map((q) => new T.Vector2(...q)));
    if (hole) s.holes.push(new T.Path(hole.map((q) => new T.Vector2(...q))));
    const q = new T.ExtrudeGeometry(s, { depth: th, bevelEnabled: false });
    q.rotateX(Math.PI / 2);
    q.translate(0, yTop, 0);
    if (m.map || m.normalMap) {
      const P = q.attributes.position,
        N = q.attributes.normal,
        u = q.attributes.uv,
        S = m.userData.s;
      for (let i = 0; i < P.count; i++) {
        const [X, Z] = wu ? wu(P.getX(i), P.getZ(i)) : [P.getX(i), P.getZ(i)];
        Math.abs(N.getY(i)) > 0.5
          ? u.setXY(i, X / S[0], Z / S[1])
          : u.setXY(i, (X + Z) / S[0], P.getY(i) / S[1]);
      }
    }
    const e = new T.Mesh(q, m);
    e.castShadow = e.receiveShadow = true;
    g.add(e);
    return e;
  }
  /* Appliances as a photo shows them */
  const FINE = {
    range: FIT.range,
    dish: FIT.dishwasher,
    fridge: FIT.fridge,
    hood: FIT.hood,
  };
  /* ----- Dolap ve cihazlar (yerel: arka -d/2, ön +d/2) ----- */
  function item(i) {
    const g = new T.Group(),
      { w, h, d, type: t } = i,
      F = 0.75,
      toe = 4.5,
      C = doorMats(K.doorOf(i)),
      m = C.cab;
    g.position.set(i.x, i.z, i.y);
    g.rotation.y = (-i.rot * Math.PI) / 180;
    g.userData.id = i.id;
    const face = (x, y, z, ry = 0) => {
      const f = new T.Group();
      f.position.set(x, y, z);
      f.rotation.y = ry;
      g.add(f);
      return f;
    };
    if (isWoodHood(i)) {
      const f = K.hoodFinish(i);
      woodHood(
        g,
        i,
        { bx, cyl, mats, fine, rand },
        { body: finishMat(f.body), band: finishMat(f.band) },
      );
      return g;
    }
    if (fine && FINE[t]) {
      FINE[t](g, { bx, cyl, mats }, w, h, d);
      return g;
    }
    if (t === 'range') {
      bx(g, mats.steel, w - 0.2, h - 4, d - 1.5, 0, (h - 4) / 2 + 3, -0.75);
      bx(g, mats.dark, w - 1, 3, d - 5, 0, 1.5, -2);
      bx(g, mats.dark, w - 0.2, 0.5, d - 0.5, 0, h + 0.05, -0.2);
      for (const [a, b, r] of [
        [-0.24, -0.2, 4],
        [0.24, -0.2, 3],
        [-0.24, 0.2, 3],
        [0.24, 0.2, 4],
      ]) {
        const c = cyl(g, mats.steel, r, 0.08, a * w, h + 0.33, b * d);
        c.material = C.toe;
        cyl(g, mats.dark, r - 0.25, 0.1, a * w, h + 0.34, b * d);
      }
      bx(g, mats.steel, w - 0.6, 20, 1.4, 0, 18, d / 2 - 0.9);
      bx(g, mats.dark, w - 7, 11, 0.2, 0, 17, d / 2 - 0.15);
      cyl(g, mats.steel, 0.45, w - 5, 0, 26, d / 2 + 1.4, 'x');
      bx(g, mats.steel, w - 0.6, 5, 1.4, 0, 32.6, d / 2 - 0.9);
      bx(g, mats.steel, w - 0.6, 4, 1.2, 0, 5.5, d / 2 - 1);
      for (let k = 0; k < 5; k++)
        cyl(g, mats.dark, 0.85, 1.3, (k - 2) * w * 0.17, 32.6, d / 2 + 0.3, 'z');
      return g;
    }
    if (t === 'dish') {
      bx(g, mats.dark, w - 0.5, h - 4, d - 2, 0, h / 2 + 2, -1);
      bx(g, mats.steel, w - 0.4, h - 4.7, 1.2, 0, h / 2 + 2.1, d / 2 - 0.6);
      cyl(g, mats.steel, 0.42, w - 5, 0, h - 4, d / 2 + 1.5, 'x');
      for (const s of [-1, 1])
        cyl(g, mats.steel, 0.3, 1.6, s * (w / 2 - 4), h - 4, d / 2 + 0.8, 'z');
      bx(g, mats.dark, w - 0.5, 4, 1, 0, 2, d / 2 - 3);
      return g;
    }
    if (t === 'fridge') {
      const s = mats.steel;
      bx(g, C.toe, w - 0.4, h, d - 3, 0, h / 2, -1.5).material = M({
        color: '#5e6164',
        roughness: 0.5,
      });
      const z = d / 2 - 1.4,
        dw = w / 2 - 0.2;
      for (const k of [-1, 1]) {
        bx(g, s, dw - 0.1, h - 27, 2.6, k * (dw / 2 + 0.08), 26.5 + (h - 27) / 2, z);
        cyl(g, s, 0.5, 28, k * 1.9, 46, d / 2 + 1.9);
        for (const q of [-1, 1]) cyl(g, s, 0.35, 2, k * 1.9, 46 + q * 12, d / 2 + 0.9, 'z');
      }
      bx(g, s, w - 0.4, 23.5, 2.6, 0, 14.2, z);
      cyl(g, s, 0.5, w - 8, 0, 22.5, d / 2 + 1.9, 'x');
      for (const q of [-1, 1]) cyl(g, s, 0.35, 2, q * (w / 2 - 6), 22.5, d / 2 + 0.9, 'z');
      return g;
    }
    if (t === 'hood') {
      const s = mats.steel;
      bx(g, s, w, 2.4, d, 0, 1.2, 0);
      const c = new T.Mesh(new T.CylinderGeometry(7.6, w * 0.5, Math.min(8, h * 0.3), 4, 1), s);
      c.rotation.y = Math.PI / 4;
      c.scale.set(1, 1, 1);
      const cg = new T.Group();
      cg.add(c);
      cg.scale.set(1.4, 1, (d / w) * 1.4);
      cg.position.set(0, 2.4 + Math.min(8, h * 0.3) / 2, 0);
      c.castShadow = true;
      g.add(cg);
      bx(
        g,
        s,
        12,
        h - Math.min(8, h * 0.3) - 2.2,
        10,
        0,
        (h + Math.min(8, h * 0.3) + 2.2) / 2,
        -d / 2 + 5.2,
      );
      return g;
    }
    if (t === 'micro') {
      bx(g, mats.steel, w - 0.2, h, d - 1, 0, h / 2, -0.5);
      bx(g, mats.dark, w * 0.7, h - 3, 0.6, -w * 0.12, h / 2, d / 2 - 0.2);
      cyl(g, mats.steel, 0.4, h - 5, w * 0.28, h / 2, d / 2 + 1.2);
      bx(g, mats.dark, w * 0.16, h - 3, 0.4, w * 0.4, h / 2, d / 2 - 0.2);
      return g;
    }
    const up = K.UPPER.has(t) || K.NOTOE.has(t),
      y0 = up ? 0 : toe,
      H = h - y0;
    if (K.LTYPE[t]) {
      const l = K.LTYPE[t],
        a = l - F,
        n = w - l,
        hp = K.knobAt(i, up ? 'bot' : 'top', h);
      if (i.open)
        openCorner(
          g,
          C,
          [
            [-w / 2, -d / 2],
            [w / 2, -d / 2],
            [w / 2, -d / 2 + a - 0.8],
            [-w / 2 + a - 0.8, -d / 2 + a - 0.8],
            [-w / 2 + a - 0.8, d / 2],
            [-w / 2, d / 2],
          ],
          a,
          w,
          d,
          y0,
          h,
          true,
        );
      else {
        bx(g, m, w, H, a, 0, y0 + H / 2, -d / 2 + a / 2);
        bx(g, m, a, H, d - a, -w / 2 + a / 2, y0 + H / 2, -d / 2 + a + (d - a) / 2);
      }
      if (!up) {
        bx(g, C.toe, w, toe, a - 3, 0, toe / 2, -d / 2 + (a - 3) / 2);
        bx(g, C.toe, a - 3, toe, d - a, -w / 2 + (a - 3) / 2, toe / 2, a / 2);
      }
      /* its two doors are one: they fold out together around the end with the hinges, and the handle is
         at the other end */
      const lh = i.hinge !== 'R',
        f0 = { x: lh ? 0 : F, w: n - F, hinge: lh ? 'L' : 'R' };
      let f1 = face(-w / 2 + l, 0, -d / 2 + a),
        f2 = face(-w / 2 + a, 0, d / 2, Math.PI / 2);
      if (i.open) {
        if (t === 'corner') susan(g, w, a, y0, h);
        for (const y of [y0 + STILE / 2, h - STILE / 2]) {
          bx(f1, C.cab, n + F, STILE, 0.76, (n - F) / 2, y, -0.37, 1);
          bx(f2, C.cab, n + F, STILE, 0.75, (n + F) / 2, y, -0.37, 1);
        }
        bx(f1, C.cab, STILE, H, 0.77, n - STILE / 2, y0 + H / 2, -0.37);
        bx(f2, C.cab, STILE, H, 0.77, STILE / 2, y0 + H / 2, -0.37);
        const q = hinged(lh ? f2 : f1, f0, i.open),
          fold = new T.Group(),
          k = new T.Group();
        /* the second one folds towards the first, as far as its handle lets it */
        fold.position.set(lh ? n : 0, 0, F);
        fold.rotation.y = ((lh ? -1 : 1) * Math.min(55, i.open * 0.6) * Math.PI) / 180;
        k.position.set(...(lh ? [F, 0, 0] : [a - l, 0, d - a - F]));
        k.rotation.y = ((lh ? -1 : 1) * Math.PI) / 2;
        fold.add(k);
        q.add(fold);
        [f1, f2] = lh ? [k, q] : [q, k];
      }
      const leaf = { y: y0, w: n - F, h: H, hinge: f0.hinge, hp };
      front(f1, { ...leaf, k: lh ? 'door' : 'blankx', x: F }, C);
      front(f2, { ...leaf, k: lh ? 'blankx' : 'door', x: 0 }, C);
      return g;
    }
    if (K.DTYPE[t]) {
      const l = K.DTYPE[t],
        k = l - F * 0.7,
        shape = (q) => [
          [-w / 2, -d / 2],
          [w / 2, -d / 2],
          [w / 2, -d / 2 + q],
          [-w / 2 + q, d / 2],
          [-w / 2, d / 2],
        ],
        snk = t === 'cornersink',
        bt = snk ? h - 10 : h;
      if (i.open) openCorner(g, C, shape(k - 1.2), k, w, d, y0, bt, !snk);
      else poly(g, t === 'wallcornerglass' ? C.inn : m, shape(k), null, bt, bt - y0);
      if (!up) poly(g, C.toe, shape(k - 3), null, toe, toe);
      if (snk) {
        bx(g, m, F, 10, k, w / 2 - F / 2, h - 5, -d / 2 + k / 2);
        bx(g, m, k, 10, F, -w / 2 + k / 2, h - 5, d / 2 - F / 2);
      }
      const lx = w - k,
        len = Math.hypot(lx, d - k),
        f = face(-w / 2 + k, 0, d / 2, Math.atan2(d - k, lx)),
        x = 0.6,
        fw = len - 1.2,
        hinge = i.hinge || 'L';
      if (snk) {
        front(f, { k: 'false', x, y: h - 6.75, w: fw, h: 6.75 }, C);
        front(
          f,
          { k: 'door', x, y: y0, w: fw, h: H - 6.75, hinge, hp: K.knobAt(i, 'top', h - 6.75) },
          C,
          i.open,
        );
      } else
        front(
          f,
          {
            k: t === 'wallcornerglass' ? 'glass' : 'door',
            x,
            y: 0,
            w: fw,
            h,
            hinge,
            hp: K.knobAt(i, 'bot', h),
          },
          C,
          i.open,
        );
      return g;
    }
    const hand = K.returnSide(i);
    if (hand) {
      for (const [x0, z0, x1, z1] of Object.values(returnBoards(i, hand, F)))
        bx(g, m, x1 - x0, h, z1 - z0, (x0 + x1) / 2, h / 2, (z0 + z1) / 2);
      return g;
    }
    if (t === 'panel' || (t === 'filler' && w <= 6.1)) {
      bx(g, m, w, h, t === 'panel' ? d : 0.75, 0, h / 2, t === 'panel' ? 0 : d / 2 - F - 0.375);
      return g;
    }
    if (t === 'backpanel' || t === 'shelf') {
      bx(g, m, w, h, d, 0, h / 2, 0, 1);
      return g;
    }
    if (t === 'decor') {
      front(face(-w / 2, 0, -d / 2), { k: 'blankx', x: 0, y: 0, w, h }, C);
      return g;
    }
    if (t === 'post') {
      for (const y of [3, h - 3]) bx(g, m, w, 6, d, 0, y, 0);
      for (const y of [6.6, h - 6.6]) bx(g, m, w - 0.4, 0.6, d - 0.4, 0, y, 0);
      bx(g, m, w - 1, h - 13, d - 1, 0, h / 2, 0);
      if (/M$/.test(i.code))
        for (const q of [-1, 0, 1])
          for (const z of [-1, 1]) {
            bx(g, m, 0.45, h - 17, 0.25, q * 0.95, h / 2, z * (d / 2 - 0.45));
            bx(g, m, 0.25, h - 17, 0.45, z * (w / 2 - 0.45), h / 2, q * 0.95);
          }
      return g;
    }
    if (t === 'winerack') {
      hollow(g, C, w, h, d, 0, true);
      for (const q of K.lattice(w - 1.4, h - 1.4)) {
        const e = bx(
          g,
          m,
          Math.hypot(q[2] - q[0], q[3] - q[1]),
          0.4,
          d - 1.5,
          (q[0] + q[2]) / 2 - (w - 1.4) / 2,
          h - 0.7 - (q[1] + q[3]) / 2,
          0.3,
          1,
        );
        if (e) e.rotation.z = -Math.atan2(q[3] - q[1], q[2] - q[0]);
      }
      return g;
    }
    const D = d - F,
      z = -F / 2,
      inside = !i.show && (i.slid?.length || (i.open && K.fronts(i).some((f) => f.k === 'door')));
    if (t === 'wallopen') hollow(g, C, w, h, d, 0, true, i.cfg?.n ?? 2);
    else if (t === 'wallglass') {
      const q = new T.Group();
      q.position.z = z;
      g.add(q);
      hollow(q, C, w, h, D, 0, true, 2, C.cab);
    } else if (inside) {
      const q = new T.Group(),
        list = K.fronts(i),
        boxes = list.filter((f) => f.k === 'drawer' || f.k === 'pull'),
        wet = ['sink', 'farmsink', 'vanitycombo'].includes(t),
        doors = list.filter((f) => f.k === 'door'),
        /* the part above an oven; everything below it is closed */
        from = t === 'oven' ? (doors[0]?.y ?? h) : y0,
        /* the drawers under an oven */
        low = t === 'oven' ? Math.max(y0, ...boxes.map((f) => f.y + f.h)) : y0,
        trays = K.accBoxes(i).some((a) => a.kind !== 'rack'),
        high = Math.max(y0, ...doors.map((f) => f.y + f.h)),
        top = t === 'tall' ? (doors.at(-1)?.y ?? 0) : 0,
        /* shelves about a foot apart */
        rows = (a, b) => {
          const n = Math.max(1, Math.round((b - a) / 11.5));
          return Array.from({ length: n - 1 }, (_, k) => a + ((b - a) * (k + 1)) / n);
        },
        shelves = (
          wet || !doors.length
            ? []
            : top
              ? [...(trays ? [] : rows(y0, top)), top + 1.15, ...rows(top, h)]
              : up || h - from > 60
                ? rows(from, h)
                : trays || t === 'oven'
                  ? []
                  : [from + (high - from) / 2]
        ).filter((v) => !boxes.some((f) => v > f.y - 0.5 && v < f.y + f.h + 0.2));
      q.position.z = z;
      g.add(q);
      if (h - from > 1)
        openBox(q, C, w, h - from, D, from, { top: !wet, shelves, lift: from > y0 ? 0.75 : 1.5 });
      if (low > y0) openBox(q, C, w, low - y0, D, y0);
      if (from > low) bx(q, m, w, from - low, D - 0.8, 0, (low + from) / 2, -0.4);
      if (t === 'farmsink')
        for (const s of [-1, 1]) bx(q, m, 1.5, H, 1.2, s * (w / 2 - 0.75), y0 + H / 2, D / 2);
    } else if (['sink', 'farmsink', 'vanitycombo'].includes(t)) {
      const q = new T.Group(),
        fh = t === 'farmsink' ? H - 9.4 : H;
      q.position.z = z;
      g.add(q);
      hollow(q, C, w, H, D, y0, false);
      bx(q, m, w - 1.4, fh, 0.4, 0, y0 + fh / 2, D / 2 - 0.2);
      if (t === 'farmsink')
        for (const s of [-1, 1]) bx(q, m, 1.5, H, 1.2, s * (w / 2 - 0.75), y0 + H / 2, D / 2);
    } else if (i.show) {
      const q = new T.Group();
      q.position.z = z;
      g.add(q);
      hollow(q, C, w, H, D, y0, true, t === 'tall' ? 3 : 0);
    } else bx(g, m, w, H, D, 0, y0 + H / 2, z);
    if (!up) bx(g, C.toe, w, toe, d - 3.5, 0, toe / 2, -1.75);
    if (i.show) return g;
    const f = face(-w / 2, 0, d / 2 - F),
      list = K.fronts(i);
    if (inside || (i.open && t === 'wallglass'))
      frame(f, C.cab, w, y0, t === 'farmsink' ? list[0].y + list[0].h + STILE / 2 : h, list);
    list.forEach((q, n) =>
      front(
        f,
        { ...q, lip: (q.hinge === 'R' ? q.x + q.w > w - 1 : q.x < 1) ? STILE : STILE / 2 },
        C,
        i.open,
        n,
        inside && (q.k === 'drawer' || q.k === 'pull')
          ? i.slid?.includes(n)
            ? reach(list, i.slid, n)
            : 0
          : null,
        { deep: D, low: y0, high: h },
      ),
    );
    return g;
  }
  /* A molding: its profile drawn out along the cabinets and around exposed ends, or an upright piece */
  function molding(i) {
    const g = new T.Group(),
      C = doorMats(K.doorOf(i)),
      m = i.code.startsWith('TK') ? C.toe : C.cab,
      V = [],
      N = [],
      U = [],
      S = m.userData.s || [48, 48],
      /* corners as [place, direction, picture]; their order follows the direction */
      tri = (...q) => {
        const [a, b, c] = q.map((v) => v[0]),
          e = [0, 1, 2].map((k) => b[k] - a[k]),
          f = [0, 1, 2].map((k) => c[k] - a[k]),
          n = q[0][1],
          turned =
            (e[1] * f[2] - e[2] * f[1]) * n[0] +
              (e[2] * f[0] - e[0] * f[2]) * n[1] +
              (e[0] * f[1] - e[1] * f[0]) * n[2] <
            0;
        for (const [at, to, uv] of turned ? [q[0], q[2], q[1]] : q) {
          V.push(...at);
          N.push(...to);
          U.push(...uv);
        }
      },
      caps = (p, at, n) => {
        for (const t of T.ShapeUtils.triangulateShape(
          p.map((q) => new T.Vector2(...q)),
          [],
        ))
          tri(...t.map((k) => [at(k), n, [p[k][0] / S[0], p[k][1] / S[1]]]));
      };
    g.position.set(i.x, i.z, i.y);
    g.rotation.y = (-i.rot * Math.PI) / 180;
    if (i.id) g.userData.id = i.id;
    let run = 0;
    if (MOL.MOLDS[i.code]?.up) {
      const p = MOL.section(i.code, i.w, i.d, i.side);
      MOL.outward(p).forEach(([n0, n1], k) => {
        const a = p[k],
          b = p[(k + 1) % p.length],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]),
          /* wood grain runs along the piece */
          at = (q, n, y, u) => [
            [q[0], y, q[1]],
            [n[0], 0, n[1]],
            [u / S[0], y / S[1]],
          ],
          c = [
            at(a, n0, 0, run),
            at(b, n1, 0, run + l),
            at(b, n1, i.h, run + l),
            at(a, n0, i.h, run),
          ];
        tri(c[0], c[1], c[2]);
        tri(c[0], c[2], c[3]);
        run += l;
      });
      caps(p, (k) => [p[k][0], 0, p[k][1]], [0, -1, 0]);
      caps(p, (k) => [p[k][0], i.h, p[k][1]], [0, 1, 0]);
    } else {
      const /* the back of a crown rests on the frame, behind the doors: nothing shows between them */
        back = MOL.MOLDS[i.code]?.slot === 'crown' ? -1 : 0,
        p = MOL.profile(i.code, i.h, i.d).map(([x, y]) => [x || back, y]),
        lines = p.map(([o]) => MOL.sweep(i, o)),
        way = MOL.outward(p),
        last = lines[0].length - 1,
        /* the line at the very back shows how each part of the piece runs */
        side = Array.from({ length: last }, (_, j) => {
          const far = lines.reduce((a, b) =>
              Math.hypot(b[j + 1][0] - b[j][0], b[j + 1][1] - b[j][1]) >
              Math.hypot(a[j + 1][0] - a[j][0], a[j + 1][1] - a[j][1])
                ? b
                : a,
            ),
            x = far[j + 1][0] - far[j][0],
            z = far[j + 1][1] - far[j][1],
            l = Math.hypot(x, z) || 1;
          return [x / l, z / l];
        }),
        /* where the grain begins depends on the place in the room, so it goes on from one piece to the
           next one in line with it */
        cos = Math.cos((i.rot * Math.PI) / 180),
        sin = Math.sin((i.rot * Math.PI) / 180),
        from = side.map(([x, z]) => i.x * (x * cos - z * sin) + i.y * (x * sin + z * cos));
      way.forEach(([n0, n1], k) => {
        const n = (k + 1) % p.length,
          step = Math.hypot(p[n][0] - p[k][0], p[n][1] - p[k][1]);
        for (let j = 0; j < last; j++) {
          const [ux, uz] = side[j],
            at = (r, e, to, u) => {
              const [x, z] = lines[r][e];
              return [
                [x, p[r][1], z],
                [-uz * to[0], to[1], ux * to[0]],
                [u / S[0], (from[j] + x * ux + z * uz) / S[1]],
              ];
            },
            a = at(k, j, n0, run),
            b = at(k, j + 1, n0, run),
            c = at(n, j, n1, run + step),
            e = at(n, j + 1, n1, run + step);
          tri(a, b, c);
          tri(c, b, e);
        }
        run += step;
      });
      const end = (at, [x, z]) =>
        caps(p, (k) => [lines[k].at(at)[0], p[k][1], lines[k].at(at)[1]], [x, 0, z]);
      end(0, [-side[0][0], -side[0][1]]);
      end(-1, side[last - 1]);
    }
    const q = new T.BufferGeometry();
    q.setAttribute('position', new T.Float32BufferAttribute(V, 3));
    q.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
    q.setAttribute('uv', new T.Float32BufferAttribute(U, 2));
    const e = new T.Mesh(q, m);
    e.castShadow = e.receiveShadow = true;
    g.add(e);
    return g;
  }
  /* Glass racks under wall cabinets; roll-out trays and trash bins in a cabinet that is shown open */
  function accessories(g, i) {
    const C = doorMats(K.doorOf(i));
    for (const a of K.accBoxes(i)) {
      if (a.kind === 'rack') {
        const n = Math.max(3, Math.round(a.w / 4.5));
        for (let k = 0; k <= n; k++) {
          const x = -a.w / 2 + 0.6 + (k * (a.w - 1.2)) / n;
          bx(g, C.cab, 0.5, a.h - 0.35, a.d - 0.5, x, a.y + 0.35 + (a.h - 0.35) / 2, 0);
          bx(g, C.cab, k % n ? 1.6 : 1.2, 0.35, a.d - 0.5, x, a.y + 0.18, 0);
        }
      } else if (i.show || i.open) {
        /* it comes out through the frame; the runners reach to the sides of the cabinet */
        const w = Math.min(a.w, i.w - 3.6),
          y = Math.max(a.y, 6.3),
          gap = (i.w - 1.4 - w) / 2,
          deep = Math.min(a.d, i.d - 2.6);
        for (const s of [-1, 1])
          bx(
            g,
            mats.steel,
            gap,
            0.9,
            deep,
            s * (w / 2 + gap / 2),
            y + 0.9,
            i.d / 2 - 1.6 - deep / 2,
          );
        const front = i.d / 2 - 1.5 + (i.pull || 0);
        if (a.kind === 'bin')
          cans(
            g,
            w,
            7.5,
            deep,
            0,
            y,
            front,
            /-2$/.test(a.code) ? 2 : 1,
            Math.min(17.5, i.h - y - 8),
          );
        else drawerBox(g, w, a.h, deep, 0, y, front);
      }
    }
    return g;
  }
  /* Sink bowl and faucet, in a group whose +z points to the front */
  function bowl(g, a, z0, z1, y, D, mt, tap) {
    if (fine) {
      const kit = { bx, cyl, mats };
      FIT.sink(g, kit, mt, -a, a, z0, z1, y, D, mt === mats.por ? 2.4 : 0.9);
      FIT.faucet(
        g,
        kit,
        K.P.style.handle === 'none' ? mats.steel : mats.hnd,
        y + K.topThick(),
        z0 - 2,
        tap || 1,
      );
      return;
    }
    const zc = (z0 + z1) / 2;
    bx(g, mt, 2 * a, 0.2, z1 - z0, 0, y - D, zc);
    for (const q of [-1, 1]) bx(g, mt, 0.2, D, z1 - z0, q * (a + 0.1), y - D / 2, zc);
    bx(g, mt, 2 * a, D, 0.2, 0, y - D / 2, z0 - 0.1);
    bx(g, mt, 2 * a, D, 0.2, 0, y - D / 2, z1 + 0.1);
    cyl(g, mats.dark, 1.3, 0.1, 0, y - D + 0.2, zc);
    const m = K.P.style.handle === 'none' ? mats.steel : mats.hnd,
      t = y + 1.5,
      k = tap || 1,
      c = new T.CatmullRomCurve3(
        [
          [0, 0, 0],
          [0, 9 * k, 0],
          [0, 13 * k, 0.6],
          [0, 15.4 * k, 3.4 * k],
          [0, 14.6 * k, 6.6 * k],
          [0, 11.6 * k, 7.6 * k],
        ].map((q) => new T.Vector3(...q)),
      ),
      e = new T.Mesh(new T.TubeGeometry(c, 40, 0.5, 12), m);
    e.position.set(0, t, z0 - 2);
    e.castShadow = true;
    g.add(e);
    cyl(g, m, 1, 0.5, 0, t + 0.25, z0 - 2);
    cyl(g, m, 0.25, 3, 1.7, t + 2.6 * k, z0 - 2, 'x');
  }
  function counter(i) {
    /* a sink still needs its bowl when the countertop over it is a separate piece */
    const cover = i.type === 'top' ? null : K.coveredBy(i),
      wet = ['sink', 'vanitycombo', 'farmsink', 'cornersink'].includes(i.type);
    let p = K.counterPoly(i);
    /* in connected countertops only the sinks are drawn here: whole() makes the stone */
    const part = ones.some((o) => o.items.includes(i) || o.items.includes(cover));
    if (part && !wet) return;
    if (cover && wet) p = [];
    if (!p) return;
    const g = new T.Group(),
      y = cover ? cover.z : i.type === 'top' ? i.z : K.topOf(i),
      th = cover ? cover.h : i.type === 'top' ? i.h : K.topThick(),
      w = i.w / 2,
      d = i.d / 2,
      o = K.overhang(i),
      t = i.type;
    g.position.set(i.x, 0, i.y);
    g.rotation.y = (-i.rot * Math.PI) / 180;
    /* a bar top belongs to its wall and cannot be selected */
    if (!i.id.startsWith('cap:')) g.userData.id = i.id;
    const wu = (x, z) => K.toWorld(i, x, z);
    let hole = null;
    if (t === 'sink' || t === 'vanitycombo') {
      const van = i.d <= 21,
        a = van ? 8.5 : Math.min(i.w - 6, 30) / 2,
        z0 = -d + (van ? 5 : 4.5),
        z1 = d - (van ? 4 : 3);
      hole = fine
        ? FIT.rounded(-a, a, z0, z1, van ? 2.4 : 0.9)
        : [
            [-a, z0],
            [a, z0],
            [a, z1],
            [-a, z1],
          ];
      bowl(g, a, z0, z1, y, van ? 5.5 : 9, van ? mats.por : mats.steel, van ? 0.55 : 1);
    }
    if (t === 'farmsink') {
      const a = w - 1.5,
        z0 = -d + 4.5,
        zf = d + 1;
      p = [
        [-w - o.l, -d - o.b],
        [w + o.r, -d - o.b],
        [w + o.r, d + o.f],
        [a, d + o.f],
        [a, z0],
        [-a, z0],
        [-a, d + o.f],
        [-w - o.l, d + o.f],
      ];
      /* seen from above, for a separate piece that has to leave room for the sink */
      const front = part ? d + Math.max(o.f, 1.5) + 0.5 : zf;
      hole = (cover || part) && [
        [-a, z0],
        [a, z0],
        [a, front],
        [-a, front],
      ];
      const b = a - 1;
      bowl(g, b, z0 + 1, zf - 1.2, y + 1, 9, mats.por, 1);
      bx(g, mats.por, 2 * a, 10.5, 1, 0, y - 4.25, zf - 0.5);
      for (const q of [-1, 1])
        bx(g, mats.por, 0.9, 10.5, zf - z0 - 1, q * (a - 0.45), y - 4.25, (zf + z0 - 1) / 2);
      bx(g, mats.por, 2 * a, 10.5, 0.9, 0, y - 4.25, z0 + 0.45);
    }
    if (t === 'cornersink') {
      const s = Math.SQRT1_2,
        q = new T.Group();
      q.rotation.y = Math.PI / 4;
      g.add(q);
      const a = 11,
        z0 = -2,
        z1 = 13;
      bowl(q, a, z0, z1, y, 8, mats.steel, 1);
      hole = [
        [-a, z0],
        [a, z0],
        [a, z1],
        [-a, z1],
      ].map(([u, v]) => [(u + v) * s, (v - u) * s]);
    }
    root.add(g);
    if (cover || part)
      return Object.assign(
        hole.map((q) => wu(...q)),
        { front: t === 'farmsink' },
      );
    const holes = hole && t !== 'farmsink' ? [hole] : [];
    if (t === 'top') {
      const c = GEO.cosd(i.rot),
        s = GEO.sind(i.rot),
        lim = (v, m) => Math.max(-m + 0.5, Math.min(m - 0.5, v));
      for (const q of cuts.get(i.id) || [])
        holes.push(
          q.map(([X, Y]) => [
            lim((X - i.x) * c + (Y - i.y) * s, w),
            lim((Y - i.y) * c - (X - i.x) * s, d),
          ]),
        );
    }
    slab(g, cntOf(i), p, holes, y + th, th, wu, openAt(y, [i]), K.edgeOf(i), true, runOf(i));
  }
  /* Nothing stands at a point beside a countertop whose underside is at height y. own: its own pieces */
  const openAt =
    (y, own) =>
    ([X, Y]) =>
      GEO.noRoomWall(K.P.room, X, Y, 0.3) &&
      /* in a wall, or right at it */
      !F.some((f) => {
        const o = GEO.off(f, X, Y);
        return f.wall && o < 0.3 && o > -f.t && onFace(f, X, Y);
      }) &&
      ![...K.P.items, ...extra].some((q) => {
        /* the mitre with a waterfall is flat */
        if (q.type === 'fall') return K.fallJoint(q) && inPoly(fallQuad(q), X, Y);
        if (own.includes(q) || Math.abs(K.topOf(q) - y) > 0.2) return false;
        const c = K.counterPoly(q);
        return (
          c &&
          inPoly(
            c.map((v) => K.toWorld(q, ...v)),
            X,
            Y,
          )
        );
      });
  /* Connected countertops are one slab: no seams, and one edge all around */
  function whole(one) {
    const g = new T.Group(),
      cut = one.items.flatMap((i) => cuts.get(i.id) || []),
      notches = cut.filter((q) => q.front),
      rings = notches.length ? minus(one.polys, notches) : one.rings,
      outer = rings.filter((p) => areaOf([p]) > 0),
      inner = [...rings.filter((p) => areaOf([p]) < 0), ...cut.filter((q) => !q.front)];
    /* a click selects the cabinet under it */
    g.userData.id = one.items[0].id;
    g.userData.under = one.items;
    for (const p of outer)
      slab(
        g,
        cntOf(one.items[0]),
        p,
        inner.filter((h) => inPoly(p, ...h[0])),
        one.top,
        one.th,
        (x, z) => [x, z],
        openAt(one.top - one.th, [...one.items, ...one.fills]),
        K.edgeOf(one.items[0]),
        true,
        runOf(one.items[0]),
      );
    root.add(g);
  }
  /* A waterfall side. Where it meets a countertop both are cut at 45 degrees, and the pattern of the stone
     goes on from the countertop down to the floor. */
  function waterfall(i) {
    const g = new T.Group(),
      j = K.fallJoint(i),
      stone = i.cmat ? cntOf(i) : j ? cntOf(j.end.item) : mats.cnt,
      s = j?.side ?? 1,
      W = i.w / 2,
      D = i.d / 2,
      H = (j ? j.top : i.z + i.h) - i.z;
    g.position.set(i.x, i.z, i.y);
    g.rotation.y = (-i.rot * Math.PI) / 180;
    g.userData.id = i.id;
    /* p: outline seen from the front, as [outwards, up], against the clock; from z0 to z1. A corner with
       a third and fourth number is that much further in at both ends: the eased edge of the stone. */
    const ease = 0.13;
    const rot = j ? runOf(j.end.item) : i.rot + 90;
    const prism = (m, p, z0, z1) => {
      const lay = laid(m, rot);
      if (z1 - z0 < 0.02) return;
      const V = [],
        N = [],
        U = [],
        S = m.userData.s,
        put = (list, n, flat) => {
          const [a, b, c] = list,
            e = [0, 1, 2].map((k) => b[k] - a[k]),
            f = [0, 1, 2].map((k) => c[k] - a[k]),
            turn =
              (e[1] * f[2] - e[2] * f[1]) * n[0] +
              (e[2] * f[0] - e[0] * f[2]) * n[1] +
              (e[0] * f[1] - e[1] * f[0]) * n[2];
          for (const q of turn < 0 ? [a, c, b] : list) {
            V.push(...q);
            N.push(...n);
            if (flat) {
              const [X, Z] = lay(K.toWorld(i, q[0], q[2]));
              U.push((X + Z) / S[0], (q[1] + i.z) / S[1]);
            } else {
              const [X, Z] = lay(K.toWorld(i, q[0] + s * (H - q[1]), q[2]));
              U.push(X / S[0], Z / S[1]);
            }
          }
        },
        at = ([o, y], z) => [s * o, y, z];
      const eased = p.some((q) => q.length > 2) && z1 - z0 > 4 * ease,
        r = eased ? ease : 0,
        inner = eased ? p.map(([o, y, a = 0, b = 0]) => [o - a, y - b]) : p;
      p.forEach((a, k) => {
        const m = (k + 1) % p.length,
          b = p[m],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]),
          n = [(s * (b[1] - a[1])) / l, (a[0] - b[0]) / l, 0];
        put([at(a, z0 + r), at(b, z0 + r), at(b, z1 - r)], n);
        put([at(a, z0 + r), at(b, z1 - r), at(a, z1 - r)], n);
        if (!r) return;
        /* the bevel leans to the end where the outline goes in */
        const lean =
          Math.hypot(a[0] - inner[k][0], a[1] - inner[k][1]) > 0.01 && b.length > 2
            ? Math.SQRT1_2
            : 0;
        for (const [z, e, f] of [
          [z0 + r, z0, -1],
          [z1 - r, z1, 1],
        ]) {
          const v = lean ? [n[0] * lean, n[1] * lean, f * lean] : n;
          put([at(a, z), at(b, z), at(inner[m], e)], v);
          put([at(a, z), at(inner[m], e), at(inner[k], e)], v);
        }
      });
      for (const [z, n] of [
        [z0, -1],
        [z1, 1],
      ])
        for (let k = 2; k < p.length; k++)
          put([at(inner[0], z), at(inner[k - 1], z), at(inner[k], z)], [0, 0, n], true);
      const q = new T.BufferGeometry();
      q.setAttribute('position', new T.Float32BufferAttribute(V, 3));
      q.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
      q.setAttribute('uv', new T.Float32BufferAttribute(U, 2));
      const e = new T.Mesh(q, m);
      e.castShadow = e.receiveShadow = true;
      g.add(e);
    };
    const whole = [
      [-W, 0],
      [W, 0],
      [W, H],
      [-W, H],
    ];
    if (!j) {
      prism(stone, whole, -D, D);
      return g;
    }
    const c = 0.1,
      low = H - j.th,
      slope = j.th / i.w,
      tip = [W - c / 2, H - (c / 2) * slope],
      e = ease;
    prism(stone, whole, -D, j.z0);
    prism(stone, whole, j.z1, D);
    /* the shape of the countertop's edge turns the corner and goes down to the floor */
    const free = openAt(j.top - j.th, []),
      kinds = [
        [j.first, j.z0, -1],
        [j.last, j.z1, 1],
      ].map(([q, z, f]) =>
        Math.abs(z - f * D) < 0.05 && free(K.toWorld(i, -s * (W + 0.5), z + f * 0.5))
          ? K.edgeOf(q.item)
          : null,
      );
    if (kinds.some((k) => k && k !== 'eased')) {
      const [p0, p1] = kinds.map((k) => (k ? edgeProfile(k, j.th) : FLAT(j.th))),
        all = legPieces({ w: i.w, h: H, th: j.th, z0: j.z0, z1: j.z1, p0, p1 });
      for (const [part, m] of [
        ['top', cntOf(j.end.item)],
        ['leg', stone],
        ['seam', mats.seam],
      ]) {
        const V = [],
          N = [],
          U = [],
          S = m.userData.s || [48, 48],
          lay = laid(m, rot);
        for (const { p, n, m: n2 } of all.filter((q) => q.part === part)) {
          const c = (a, b) => [
              a[1] * b[2] - a[2] * b[1],
              a[2] * b[0] - a[0] * b[2],
              a[0] * b[1] - a[1] * b[0],
            ],
            to = (a, b) => a.map((v, k) => v - b[k]),
            x = c(to(p[3], p[0]), to(p[2], p[1])),
            /* mirrored when the outside is on the left */
            turn = (x[0] * n[0] + x[1] * n[1] + x[2] * n[2]) * s < 0;
          for (const k of turn ? [0, 2, 1, 1, 2, 3] : [0, 1, 2, 1, 3, 2]) {
            const [o, y, z] = p[k],
              v = k < 2 ? n : n2;
            V.push(s * o, y, z);
            N.push(s * v[0], v[1], v[2]);
            if (Math.max(v[0], v[1]) > 0.5) {
              const [X, Z] = lay(K.toWorld(i, s * (o + H - y), z));
              U.push(X / S[0], Z / S[1]);
            } else {
              const [X, Z] = lay(K.toWorld(i, s * o, z));
              U.push((X + Z) / S[0], (y + i.z) / S[1]);
            }
          }
        }
        const q = new T.BufferGeometry();
        q.setAttribute('position', new T.Float32BufferAttribute(V, 3));
        q.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
        q.setAttribute('uv', new T.Float32BufferAttribute(U, 2));
        const e = new T.Mesh(q, m);
        e.castShadow = e.receiveShadow = part !== 'seam';
        g.add(e);
      }
      return g;
    }
    prism(
      stone,
      [
        [-W, 0],
        [W, 0, e, 0],
        [W, H - c, e, e * slope],
        [...tip, e, e * slope],
        [-W, low],
      ],
      j.z0,
      j.z1,
    );
    prism(
      cntOf(j.end.item),
      [
        [-W, low],
        [...tip, e, e * slope],
        [W - c, H, e, e],
        [-W, H, 0, e],
      ],
      j.z0,
      j.z1,
    );
    /* the glued joint, a hair thicker than the stone so that it can be seen */
    prism(
      mats.seam,
      [
        [-W, low - 0.015],
        [tip[0] + 0.004, tip[1] - 0.015],
        [tip[0] + 0.004, tip[1] + 0.015],
        [-W, low + 0.015],
      ],
      j.z0 - 0.004,
      j.z1 + 0.004,
    );
    return g;
  }
  /* The picture outside, on a pane at the back of the opening. For the 3D view and the older photo
     engine aim() moves it for the camera; the newer engine does so itself for every ray. */
  function view(g, f, o, ops) {
    const m = viewMat(OUT.outsideOf(o.i, K.P.opts)?.pic);
    if (!m) return;
    const q = new T.Mesh(new T.PlaneGeometry(o.b - o.a, o.y1 - o.y0), m);
    q.position.set(o.u, (o.y0 + o.y1) / 2, Math.min(0.05 - f.t, -4.35));
    q.userData.view = {
      f,
      o,
      r: OUT.standing(o, ops, K.P.opts, m.userData.ratio),
    };
    g.add(q);
    look(q);
    if (!fine || CUSTOMER) panes.push(q);
  }
  function look(q, c) {
    const { f, o, r } = q.userData.view,
      uv = q.geometry.attributes.uv,
      p = c?.position,
      eye = p && {
        s: GEO.along(f, p.x, p.z) - f.len / 2,
        z: p.y,
        d: GEO.off(f, p.x, p.z) - q.position.z,
      };
    [
      [o.a, o.y1],
      [o.b, o.y1],
      [o.a, o.y0],
      [o.b, o.y0],
    ].forEach(([s, z], n) => uv.setXY(n, ...OUT.seen(r, s, z, eye)));
    uv.needsUpdate = true;
  }
  const aim = (c) => {
    for (const q of panes) look(q, c);
  };
  const onFace = (f, x, y) => {
    const s = GEO.along(f, x, y);
    return s > 0 && s < f.len;
  };
  /* ----- Duvarlar ----- */
  /* One side of a wall. An inner wall has two; its first side also builds the wall itself. */
  function wall(f) {
    const R = { ...K.P.room, h: f.h },
      TH = f.t,
      len = f.len,
      g = new T.Group(),
      c = f.c,
      r = f.rot,
      body = !f.key.endsWith(':b'),
      a = (r * Math.PI) / 180;
    g.position.set(c[0], 0, c[1]);
    g.rotation.y = -a;
    const lu = (x, y) => (x - c[0]) * f.u[0] + (y - c[1]) * f.u[1],
      ops = K.opensOn(f, F)
        .map((i) => ({
          i,
          u: lu(i.x, i.y),
          a: lu(i.x, i.y) - i.w / 2,
          b: lu(i.x, i.y) + i.w / 2,
          y0: Math.max(i.z, 0.01),
          y1: Math.min(i.z + i.h, R.h - 0.5),
        }))
        .filter((o) => o.y1 > o.y0 + 1);
    const L2 = len / 2,
      /* the ends of inner walls close the corner where two of them meet */
      q0 = f.wall
        ? GEO.wallQuad(
            K.P.walls.find((w) => w.id === f.wall),
            K.P.walls,
          )
        : null,
      e0 = q0 ? Math.min(lu(...q0[0]), lu(...q0[3])) : -L2,
      e1 = q0 ? Math.max(lu(...q0[1]), lu(...q0[2])) : L2,
      s = new T.Shape(
        [
          [e0, 0],
          [e1, 0],
          [e1, R.h],
          [e0, R.h],
        ].map((q) => new T.Vector2(...q)),
      );
    for (const o of ops)
      s.holes.push(
        new T.Path(
          [
            [o.a, o.y0],
            [o.b, o.y0],
            [o.b, o.y1],
            [o.a, o.y1],
          ].map((q) => new T.Vector2(...q)),
        ),
      );
    const geo = new T.ExtrudeGeometry(s, { depth: TH, bevelEnabled: false });
    geo.translate(0, 0, -TH);
    {
      const u = geo.attributes.uv,
        S = mats.wall.userData.s;
      for (let n = 0; n < u.count; n++) u.setXY(n, u.getX(n) / S[0], u.getY(n) / S[1]);
    }
    if (body) {
      const e = new T.Mesh(geo, mats.wall);
      e.receiveShadow = true;
      g.add(e);
    } else geo.dispose();
    const m = mats.trim;
    for (const o of ops) {
      const w = o.b - o.a,
        h = o.y1 - o.y0,
        yc = (o.y0 + o.y1) / 2,
        k = 3;
      bx(g, m, k, h + k, 0.8, o.a - k / 2, yc + k / 2, 0.4);
      bx(g, m, k, h + k, 0.8, o.b + k / 2, yc + k / 2, 0.4);
      bx(g, m, w, k, 0.8, o.u, o.y1 + k / 2, 0.4);
      if (o.i.type === 'window' && GEO.outsideFace(K.P, o.i, F)?.key === f.key) view(g, f, o, ops);
      if (o.i.type === 'opening') {
        /* lining of the opening */
        if (body)
          for (const [w2, h2, x, y] of [
            [0.6, h, o.a + 0.3, yc],
            [0.6, h, o.b - 0.3, yc],
            [w, 0.6, o.u, o.y1 - 0.3],
          ])
            bx(g, m, w2, h2, TH, x, y, -TH / 2);
      } else if (o.i.type === 'window') {
        bx(g, m, w + 2 * k + 1, 1.2, 1.8, o.u, o.y0 - 0.6, 0.9);
        if (!body) continue;
        if (fine) {
          FIT.sashes(g, { bx, mats }, o);
          continue;
        }
        const f = 1.6;
        bx(g, m, f, h, 2, o.a + f / 2, yc, -2.4);
        bx(g, m, f, h, 2, o.b - f / 2, yc, -2.4);
        bx(g, m, w, f, 2, o.u, o.y0 + f / 2, -2.4);
        bx(g, m, w, f, 2, o.u, o.y1 - f / 2, -2.4);
        bx(g, m, 1.8, h, 1.8, o.u, yc, -2.4);
        bx(g, mats.gls, w - 3, h - 3, 0.15, o.u, yc, -2.6);
      } else {
        if (body) bx(g, m, w, h, 1.5, o.u, yc, -2);
        for (const [y, q] of [
          [h * 0.26, h * 0.36],
          [h * 0.7, h * 0.42],
        ])
          bx(g, m, w - 10, q, 0.4, o.u, y, -1.1);
        const n = new T.Mesh(
          new T.SphereGeometry(1.1, 18, 12),
          mats.hnd.color ? mats.hnd : mats.steel,
        );
        n.position.set(o.i.hinge === 'R' ? o.a + 3 : o.b - 3, 36, 0.4);
        g.add(n);
      }
    }
    let p = -L2;
    const ds = ops.filter((o) => o.y0 < 4).sort((x, y) => x.a - y.a);
    if (f.h < K.P.room.h && body)
      bx(g, m, e1 - e0 + 1, 1, TH + 1, (e0 + e1) / 2, f.h + 0.5, -TH / 2);
    for (const o of [...ds, { a: L2 + 3, b: L2 }]) {
      const q = o.a - 3;
      if (q > p) bx(g, m, q - p, 5, 0.6, (p + q) / 2, 2.5, 0.3);
      p = o.b + 3;
    }
    /* Tezgâh arası */
    for (const p of splash) {
      if (p.key !== f.key) continue;
      if (K.P.style.splash === SPL.STRIP) {
        const at = (x, z) => GEO.at(f, x + L2, z);
        slab(
          g,
          cntOf({ cmat: p.mat }),
          SPL.stripOutline(p, K.topThick()).map(([x, z]) => [x - L2, z]),
          [],
          p.y1,
          p.y1 - p.y0,
          at,
          /* rounded edges only where they can be seen: not at the wall or at the next strip */
          ([X, Y]) =>
            GEO.off(f, X, Y) > 0 &&
            GEO.noRoomWall(K.P.room, X, Y, 0.3) &&
            !strips.some((q) => inPoly(q, X, Y)),
          'eased',
          false,
          f.rot,
        );
        continue;
      }
      const mt = mats.spl || (K.P.style.splash === 'slab' ? mats.cnt : mats.sub),
        S = mt.userData.s,
        w = p.b - p.a,
        h = p.y1 - p.y0,
        mid = (p.a + p.b) / 2 - L2,
        /* the stone of the countertop is as thick here as there; tile is thin */
        deep = mt === mats.cnt ? SPL.stripThick(K.topThick()) : 0,
        pg = deep ? new T.BoxGeometry(w, h, deep) : new T.PlaneGeometry(w, h),
        uv = pg.attributes.uv,
        ps = pg.attributes.position;
      /* the pattern goes on around the corners of the slab */
      for (let n = 0; n < uv.count; n++) {
        const back = deep / 2 - ps.getZ(n);
        uv.setXY(n, (ps.getX(n) + mid + 500 - back) / S[0], (ps.getY(n) + h / 2 + back) / S[1]);
      }
      const e = new T.Mesh(pg, mt);
      e.position.set(mid, p.y0 + h / 2, deep ? deep / 2 : 0.35);
      e.receiveShadow = true;
      g.add(e);
    }
    g.userData.n = f.n;
    g.userData.c = c;
    /* an outside wall is left out when it stands between the camera and the room. Drawn walls are
       outside walls too, and both of their sides go together. */
    const room = GEO.roomSide(K.P, f, F);
    /* a low bar wall never hides the kitchen, and its top would float without it */
    g.userData.inner = !room || !!K.P.walls.find((w) => w.id === f.wall)?.cap;
    if (room) Object.assign(g.userData, { n: room.n, c: room.c });
    walls.push(g);
    root.add(g);
  }
  /* Yumuşak stüdyo ışığı */
  function envTex() {
    const w = 256,
      h = 128,
      d = new Float32Array(w * h * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const v = y / (h - 1),
          u = x / w;
        let k = 0.32 + 0.75 * Math.pow(v, 1.2);
        const b = (cu, cv, su, sv, p) => {
          let q = Math.abs(u - cu);
          q = Math.min(q, 1 - q);
          return q < su && Math.abs(v - cv) < sv ? p : 0;
        };
        k +=
          b(0.12, 0.74, 0.06, 0.1, 3.4) +
          b(0.62, 0.78, 0.09, 0.08, 2.4) +
          b(0.36, 0.7, 0.04, 0.12, 1.8);
        const i = (y * w + x) * 4;
        d[i] = k * 1.02;
        d[i + 1] = k;
        d[i + 2] = k * 0.97;
        d[i + 3] = 1;
      }
    const t = new T.DataTexture(d, w, h, T.RGBAFormat, T.FloatType);
    t.mapping = T.EquirectangularReflectionMapping;
    t.minFilter = t.magFilter = T.LinearFilter;
    t.wrapS = T.RepeatWrapping;
    t.needsUpdate = true;
    return t;
  }
  let sun;
  function init() {
    rnd = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    rnd.shadowMap.enabled = true;
    rnd.shadowMap.type = T.PCFSoftShadowMap;
    rnd.toneMapping = T.NeutralToneMapping;
    rnd.toneMappingExposure = 1.22;
    rnd.setPixelRatio(Math.min(2, devicePixelRatio));
    scene = new T.Scene();
    scene.background = new T.Color('#dbe4e9');
    scene.environment = envTex();
    scene.environmentIntensity = 0.72;
    cam = new T.PerspectiveCamera(42, 1, 2, 3000);
    ctl = new OrbitControls(cam, rnd.domElement);
    ctl.maxPolarAngle = Math.PI * 0.56;
    ctl.addEventListener('change', draw);
    sun = new T.DirectionalLight('#fff6ea', 1.6);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(CUSTOMER ? 2048 : 4096);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.25;
    sun.shadow.radius = 5;
    scene.add(sun, sun.target);
    let dn;
    rnd.domElement.addEventListener('pointerdown', (e) => (dn = [e.clientX, e.clientY]));
    rnd.domElement.addEventListener('pointerup', (e) => {
      /* a finger is never quite still */
      const still = e.pointerType === 'touch' ? 10 : 4;
      if (!dn || Math.hypot(e.clientX - dn[0], e.clientY - dn[1]) > still) return;
      const b = rnd.domElement.getBoundingClientRect(),
        rc = new T.Raycaster();
      rc.setFromCamera(
        new T.Vector2(
          ((e.clientX - b.left) / b.width) * 2 - 1,
          1 - ((e.clientY - b.top) / b.height) * 2,
        ),
        cam,
      );
      const h = rc.intersectObject(root, true).find((h) => {
        for (let o = h.object; o; o = o.parent) if (!o.visible) return false;
        return true;
      });
      let o = h?.object,
        front;
      while (o && !o.userData.id) {
        front ??= o.userData.front;
        o = o.parent;
      }
      const near = (i) => Math.hypot(i.x - h.point.x, i.y - h.point.z),
        id = o?.userData.under
          ? o.userData.under.reduce((p, q) => (near(q) < near(p) ? q : p)).id
          : (o?.userData.id ?? null);
      K.pick(id, e.ctrlKey || e.shiftKey || e.metaKey);
      window.dispatchEvent(
        new CustomEvent('kdsel', { detail: { id, front, point: h?.point.toArray() } }),
      );
      draw();
    });
  }
  /* A flat shape in the outline of the room */
  function plate(m, up, pts = K.P.room.pts) {
    const s = new T.Shape(pts.map((q) => new T.Vector2(q.x, q.y))),
      q = new T.ShapeGeometry(s),
      P = q.attributes.position,
      u = q.attributes.uv,
      S = m.userData.s || [48, 48];
    for (let i = 0; i < P.count; i++) {
      const [x, y] = [P.getX(i), P.getY(i)];
      P.setXYZ(i, x, 0, y);
      q.attributes.normal.setXYZ(i, 0, up ? 1 : -1, 0);
      u.setXY(i, x / S[0], -y / S[1]);
    }
    /* ShapeGeometry faces +z, which becomes down here */
    if (up) {
      const x = q.index.array;
      for (let i = 0; i < x.length; i += 3) [x[i], x[i + 1]] = [x[i + 1], x[i]];
    }
    return new T.Mesh(q, m);
  }
  let F = [];
  /* where separate countertop pieces must leave room for a sink: piece id -> outlines */
  let cuts = new Map(),
    extra = [],
    ones = [];
  /* floors of walls that stand outside the room */
  let floors = [];
  /* the backsplash, and the outlines of 4" strips in the room */
  let splash = [],
    strips = [],
    /* pictures outside the windows of the 3D view */
    panes = [];
  const bounds = () => {
    const R = K.P.room,
      X = [0, R.w, ...floors.flat().map((q) => q.x)],
      Y = [0, R.d, ...floors.flat().map((q) => q.y)];
    return { x0: Math.min(...X), x1: Math.max(...X), y0: Math.min(...Y), y1: Math.max(...Y) };
  };
  const design = () =>
    JSON.stringify([K.P.items, K.P.room, K.P.walls, K.P.style, K.P.opts, K.matRev]);
  function build() {
    const k = design();
    if (k === built) return;
    built = k;
    buildMats();
    if (root) {
      scene.remove(root);
      root.traverse((o) => o.geometry?.dispose());
    }
    root = new T.Group();
    scene.add(root);
    assemble();
    const R = K.P.room,
      B = bounds(),
      S = Math.max(B.x1 - B.x0, B.y1 - B.y0),
      [cx, cy] = [(B.x0 + B.x1) / 2, (B.y0 + B.y1) / 2],
      q = facing();
    sun.target.position.set(cx, 20, cy);
    sun.position.set(
      cx + (q[0] * 0.55 + q[1] * 0.35) * S * 1.2,
      R.h + S * 1.05,
      cy + (q[1] * 0.55 - q[0] * 0.35) * S * 1.2,
    );
    const c = sun.shadow.camera;
    c.left = c.bottom = -S;
    c.right = c.top = S;
    c.near = 1;
    c.far = S * 5;
    c.updateProjectionMatrix();
  }
  /* Walls, floor, ceiling and everything in the plan, into `root` */
  function assemble() {
    walls = [];
    if (!fine || CUSTOMER) panes = [];
    seed = 9;
    const R = K.P.room;
    F = K.faces().filter((f) => !f.open);
    cuts = new Map();
    const pg = new T.PlaneGeometry(R.w, R.d);
    pg.rotateX(-Math.PI / 2);
    const uv = pg.attributes.uv,
      s = mats.fl.userData.s;
    for (let i = 0; i < 4; i++) uv.setXY(i, (uv.getX(i) * R.w) / s[0], (uv.getY(i) * R.d) / s[1]);
    const f = R.pts ? plate(mats.fl, true) : new T.Mesh(pg, mats.fl);
    if (!R.pts) f.position.set(R.w / 2, 0, R.d / 2);
    f.receiveShadow = true;
    root.add(f);
    floors = GEO.wallFloors(K.P);
    for (const q of floors) {
      const e = plate(mats.fl, true, q);
      e.receiveShadow = true;
      root.add(e);
    }
    const cg = new T.PlaneGeometry(R.w, R.d);
    cg.rotateX(Math.PI / 2);
    ceil = R.pts ? plate(mats.ceil, false) : new T.Mesh(cg, mats.ceil);
    ceil.position.set(R.pts ? 0 : R.w / 2, R.h, R.pts ? 0 : R.d / 2);
    for (const q of floors) {
      const e = plate(mats.ceil, false, q);
      e.position.set(-ceil.position.x, 0, -ceil.position.z);
      ceil.add(e);
    }
    root.add(ceil);
    extra = K.extraTops();
    ones = K.joined();
    splash = K.splash();
    strips =
      K.P.style.splash === SPL.STRIP
        ? splash.map((p) => {
            const f = F.find((f) => f.key === p.key);
            return SPL.stripOutline(p, K.topThick()).map((q) => GEO.at(f, ...q));
          })
        : [];
    for (const f of F) wall(f);
    for (const i of K.P.items) {
      if (K.OPEN.has(i.type) || i.type === 'top') continue;
      if (i.type === 'fall') {
        root.add(waterfall(i));
        continue;
      }
      if (MOL.isMold(i)) {
        root.add(molding(i));
        continue;
      }
      const g = accessories(item(i), i);
      /* its countertop has the same id */
      if (CUSTOMER) g.userData.moves = true;
      root.add(g);
      if (!K.P.opts.counter) continue;
      const cut = counter(i);
      if (cut) {
        const q = (K.coveredBy(i) ?? i).id;
        cuts.set(q, [...(cuts.get(q) || []), cut]);
      }
    }
    for (const i of K.P.items) if (i.type === 'top') counter(i);
    for (const i of extra) if (!i.poly) counter(i);
    for (const one of ones) whole(one);
    for (const i of K.autoMolds()) root.add(molding(i));
  }
  /* The same kitchen with the details that only a photo shows. The 3D view never uses it. */
  let fine = CUSTOMER,
    closeUp = { key: '' };
  function detailed() {
    if (CUSTOMER) return { root, walls, ceil };
    if (closeUp.key === built) return closeUp;
    closeUp.root?.traverse((o) => o.geometry?.dispose());
    const plain = [root, walls, ceil];
    root = new T.Group();
    fine = true;
    try {
      assemble();
      closeUp = { key: built, root, walls, ceil };
    } finally {
      fine = false;
      [root, walls, ceil] = plain;
    }
    return closeUp;
  }
  /* ----- Only for the page of a customer ----- */
  /* paint(camera) draws instead of the 3D view, see viewer/lit.js */
  let paint = null;
  /* Builds these items again after their doors moved. Gives [old, new] for each. */
  function renew(ids) {
    built = design();
    return ids.map((id) => {
      const i = K.P.items.find((q) => q.id === id),
        old = root.children.find((g) => g.userData.moves && g.userData.id === id),
        g = accessories(item(i), i);
      g.userData.moves = true;
      root.add(g);
      root.remove(old);
      g.updateMatrixWorld(true);
      old.traverse((o) => o.geometry?.dispose());
      return [old, g];
    });
  }
  /* What stands in the kitchen besides the design, and its lamps and sun, for every place to stand */
  async function furnish() {
    const c = shot('best', 1.6);
    cam2 = [c.position.x, c.position.z];
    root.updateMatrixWorld(true);
    const stage = await props(false);
    await Promise.allSettled([...pend]);
    const light = lighting(false, stage.userData.lamps, c);
    for (const g of [stage, light.g]) g.updateMatrixWorld(true);
    return { stage, light, view: c };
  }
  /* stands with its back against a wall */
  const backed = (i) => F.some((f) => GEO.sameRot(f.rot, i.rot) && K.touches(i, f));
  /* the nearest place inside the room on the way from its middle to (x, y) */
  function inner(x, y, m = 9) {
    const c = GEO.heart(K.P.room);
    for (let k = 1; k > 0; k -= 0.05) {
      const p = [c[0] + (x - c[0]) * k, c[1] + (y - c[1]) * k];
      if (GEO.inRoom(K.P.room, p[0], p[1], m)) return p;
    }
    return c;
  }
  function facing() {
    let x = 0,
      y = 0;
    for (const i of K.P.items) {
      if (K.OPEN.has(i.type) || !backed(i)) continue;
      const a = (i.rot * Math.PI) / 180;
      x -= Math.sin(a) * i.w;
      y += Math.cos(a) * i.w;
    }
    const n = Math.hypot(x, y);
    return n < 1 ? [0.6, 0.8] : [x / n, y / n];
  }
  /* the user can take the ceiling away */
  const roofed = () => K.P.opts.ceil !== false;
  function sync(c0 = cam) {
    const p = c0.position,
      R = K.P.room;
    const within =
      (R.pts && GEO.inRoom(R, p.x, p.z)) || floors.some((q) => GEO.inside(q, p.x, p.z));
    for (const w of walls) {
      const { n, c, inner } = w.userData;
      w.visible = inner || within || (p.x - c[0]) * n[0] + (p.z - c[1]) * n[1] > -0.5;
    }
    aim(c0);
    /* like the walls: not when it stands between the camera and the room */
    ceil.visible = roofed() && p.y < R.h;
  }
  /* Outlines around the items when several are selected. Only draw() shows them, so they are never in a
     saved picture or a photo. */
  let marks = null,
    markMat = null,
    marked = '';
  function outlines() {
    const ids = K.selIds(),
      key = ids.length < 2 ? '' : ids.join() + built;
    if (marks) marks.visible = true;
    if (key === marked) return;
    marked = key;
    if (marks) {
      scene.remove(marks);
      marks.traverse((o) => o.geometry?.dispose());
      marks = null;
    }
    if (!key) return;
    markMat ??= new T.LineBasicMaterial({ color: '#2f6bff', depthTest: false, transparent: true });
    marks = new T.Group();
    for (const i of [...K.P.items, ...K.autoMolds()]) {
      if (!ids.includes(i.id)) continue;
      const box = new T.BoxGeometry(i.w + 0.5, i.h + 0.5, i.d + 0.5),
        e = new T.LineSegments(new T.EdgesGeometry(box), markMat);
      box.dispose();
      e.position.set(i.x, i.z + i.h / 2, i.y);
      e.rotation.y = (-i.rot * Math.PI) / 180;
      e.renderOrder = 9;
      marks.add(e);
    }
    scene.add(marks);
  }

  function draw() {
    if (!root) return;
    sync();
    outlines();
    if (paint) paint(cam);
    else rnd.render(scene, cam);
    if (marks) marks.visible = false;
  }
  function setCam(k) {
    const R = K.P.room,
      q = facing(),
      B = bounds(),
      wide = k !== 'eye',
      S = wide ? Math.max(B.x1 - B.x0, B.y1 - B.y0) : Math.max(R.w, R.d),
      c = wide ? [(B.x0 + B.x1) / 2, (B.y0 + B.y1) / 2] : [R.w / 2, R.d / 2];
    cam.fov = k === 'eye' ? 62 : 38;
    if (k === 'top') {
      ctl.target.set(c[0], 0, c[1]);
      cam.position.set(c[0], S * 1.9, c[1] + 1);
    } else if (k === 'eye') {
      const e = R.pts
        ? inner(c[0] + q[0] * R.w, c[1] + q[1] * R.d)
        : [
            Math.max(9, Math.min(R.w - 9, c[0] + q[0] * R.w)),
            Math.max(9, Math.min(R.d - 9, c[1] + q[1] * R.d)),
          ];
      cam.position.set(e[0], 62, e[1]);
      ctl.target.set(c[0] - q[0] * R.w * 0.3, 42, c[1] - q[1] * R.d * 0.3);
    } else {
      const a = q[0] * 0.98 + q[1] * 0.2,
        b = q[1] * 0.98 - q[0] * 0.2;
      ctl.target.set(c[0] - q[0] * S * 0.08, 38, c[1] - q[1] * S * 0.08);
      cam.position.set(c[0] + a * S * 1.5, R.h * 1.32, c[1] + b * S * 1.5);
    }
    cam.updateProjectionMatrix();
    ctl.update();
    draw();
  }
  /* ----- Saved views: the camera as numbers, and pictures of saved cameras ----- */
  const nap = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const getView = () =>
    cameraOf({
      pos: cam.position.toArray(),
      target: ctl.target.toArray(),
      fov: cam.fov,
      asp: cam.aspect,
    });
  function setView(v) {
    cam.fov = v.fov;
    cam.position.set(...v.pos);
    ctl.target.set(...v.target);
    cam.updateProjectionMatrix();
    ctl.update();
    draw();
  }
  /* Draws on the canvas of the 3D view and puts it back before the browser shows it */
  function shoot(views, W, H, bg) {
    const size = rnd.getSize(new T.Vector2()),
      ratio = rnd.getPixelRatio(),
      old = scene.background;
    scene.background = new T.Color(bg);
    rnd.setPixelRatio(1);
    rnd.setSize(W, H, false);
    try {
      return views.map((v) => {
        const c = new T.PerspectiveCamera(pictureFov(v, W / H), W / H, cam.near, cam.far);
        c.position.set(...v.pos);
        c.lookAt(...v.target);
        sync(c);
        rnd.render(scene, c);
        return { id: v.id, name: v.name, src: rnd.domElement.toDataURL('image/jpeg', 0.88) };
      });
    } finally {
      scene.background = old;
      rnd.setPixelRatio(ratio);
      rnd.setSize(size.x, size.y, false);
      draw();
    }
  }
  /* ----- Props: scanned objects from Poly Haven (CC0), only in the render, never in the price list ----- */
  const BIN = { bar_chair_round_01: 4, lemon: 4 },
    GL = new Map();
  function model(n) {
    if (!GL.has(n)) {
      const p = import('three/examples/jsm/loaders/GLTFLoader.js')
        .then(({ GLTFLoader }) => {
          const m = new T.LoadingManager();
          m.setURLModifier((u) => {
            const f = u.split('/').pop();
            if (media(f)) return media(f);
            return /\.bin$/.test(f)
              ? `${PH}Models/gltf/${BIN[n] || 8}k/${n}/${f}`
              : /\.jpg$/.test(f)
                ? `${PH}Models/jpg/1k/${n}/${f}`
                : u;
          });
          return new GLTFLoader(m).loadAsync(
            media(`${n}.gltf`) ?? `${PH}Models/gltf/1k/${n}/${n}_1k.gltf`,
          );
        })
        .then((g) => {
          const o = g.scene;
          o.scale.setScalar(39.37);
          o.updateMatrixWorld(true);
          const b = new T.Box3().setFromObject(o),
            c = b.getCenter(new T.Vector3());
          o.position.set(-c.x, -b.min.y, -c.z);
          const h = new T.Group();
          h.add(o);
          h.userData.size = b.getSize(new T.Vector3());
          return h;
        });
      p.catch(() => GL.delete(n));
      GL.set(n, p);
    }
    return GL.get(n);
  }
  const segs = () => K.P.items.filter((i) => K.counterPoly(i)),
    against = (i) => F.some((f) => K.touches(i, f));
  /* Islands: base cabinets that touch no wall, joined when they touch each other */
  function islands() {
    const a = segs().filter((i) => !against(i) && i.type !== 'panel' && i.type !== 'filler'),
      out = [];
    const seen = new Set();
    for (const i of a) {
      if (seen.has(i)) continue;
      const g = [i];
      seen.add(i);
      for (const q of g)
        for (const r of a)
          if (!seen.has(r)) {
            const x = K.box(q),
              y = K.box(r);
            if (x.x0 < y.x1 + 2 && y.x0 < x.x1 + 2 && x.y0 < y.y1 + 2 && y.y0 < x.y1 + 2) {
              seen.add(r);
              g.push(r);
            }
          }
      const b = g.map(K.box),
        x0 = Math.min(...b.map((q) => q.x0)),
        x1 = Math.max(...b.map((q) => q.x1)),
        y0 = Math.min(...b.map((q) => q.y0)),
        y1 = Math.max(...b.map((q) => q.y1));
      out.push({
        items: g,
        x0,
        x1,
        y0,
        y1,
        cx: (x0 + x1) / 2,
        cy: (y0 + y1) / 2,
        top: K.workTop(i),
        long: x1 - x0 >= y1 - y0,
      });
    }
    return out;
  }
  const free = (x, y, r, skip = []) => {
    if (!GEO.inRoom(K.P.room, x, y, r)) return false;
    if (F.some((f) => f.wall && GEO.segDist(f.a, f.b, x, y) < r)) return false;
    return !K.P.items.some((i) => {
      if (skip.includes(i) || MOL.isMold(i) || i.type === 'window' || K.layerOf(i) === 'upper')
        return false;
      const b = K.box(i),
        e = i.type === 'door' ? 26 : 0;
      return x > b.x0 - r - e && x < b.x1 + r + e && y > b.y0 - r - e && y < b.y1 + r + e;
    });
  };
  async function props(plants) {
    const g = new T.Group(),
      R = K.P.room,
      get = async (n) => {
        try {
          return await model(n);
        } catch {
          return null;
        }
      };
    const put = async (n, x, y, z, { s = 1, ry = 0, rx = 0 } = {}) => {
        const m = await get(n);
        if (!m) return null;
        const o = new T.Group(),
          c = m.clone(true);
        o.add(c);
        c.rotation.x = rx;
        c.scale.setScalar(s);
        o.position.set(x, y, z);
        o.rotation.y = ry;
        g.add(o);
        return o;
      },
      jobs = [],
      lamps = [];
    for (const I of islands()) {
      const L = I.long ? I.x1 - I.x0 : I.y1 - I.y0,
        at = (t, q = 0) => (I.long ? [I.cx + t, I.cy + q] : [I.cx + q, I.cy + t]);
      /* fruit bowl */
      const [bx0, by0] = at(L > 50 ? -L * 0.14 : 0),
        bs = 2.3;
      jobs.push(
        put('wooden_bowl_02', bx0, I.top, by0, { s: bs }).then(async (b) => {
          if (!b || !(await get('lemon'))) return;
          b.traverse(
            (o) => o.material && (o.material.userData.photo = { color: [0.72, 0.8, 0.86] }),
          );
          /* let the lemons fall into the bowl one after the other */
          b.updateMatrixWorld(true);
          const rc = new T.Raycaster(),
            down = new T.Vector3(0, -1, 0),
            floor = (x, z) => {
              rc.set(new T.Vector3(x, I.top + 30, z), down);
              return rc.intersectObject(b, true)[0]?.point.y ?? -Infinity;
            },
            lies = [];
          for (const [k, [a, c]] of [
            [1.5, 0.7],
            [-1.6, 0.8],
            [0.2, -1.7],
            [0.1, 0.4],
            [-1.1, -0.6],
            [1.2, -0.9],
          ].entries()) {
            const y = EXTRA.drop(bx0 + a, by0 + c, 1.12, floor, lies);
            if (y === null) continue;
            lies.push([bx0 + a, y, by0 + c, 1.12]);
            const o = await put('lemon', bx0 + a, 0, by0 + c, {
              s: 0.95,
              ry: k * 1.9,
              rx: k * 0.7,
            });
            /* a model stands on its own lowest point: move its middle to the ball */
            const q = new T.Box3().setFromObject(o).getCenter(new T.Vector3());
            o.position.set(2 * (bx0 + a) - q.x, y - q.y, 2 * (by0 + c) - q.z);
          }
        }),
      );
      if (L > 50) {
        const [vx, vy] = at(L * 0.2, 1);
        jobs.push(put('potted_plant_04', vx, I.top, vy, { s: 0.95, ry: 0.6 }));
      }
      /* stools on the side without cabinet fronts */
      const rot = I.items[0].rot,
        b = I.long ? (rot === 0 ? -1 : rot === 180 ? 1 : 0) : rot === 270 ? -1 : rot === 90 ? 1 : 0;
      if (b && I.items.every((i) => i.rot === rot)) {
        const n = Math.min(4, Math.floor((L - 6) / 23)),
          dep = (I.long ? I.y1 - I.y0 : I.x1 - I.x0) / 2 + 7.5;
        for (let k = 0; k < n; k++) {
          const t = (k - (n - 1) / 2) * Math.min(26, L / n),
            [x, y] = at(t, b * dep);
          if (free(x, y, 8, I.items))
            jobs.push(
              put('bar_chair_round_01', x + Math.sin(k * 5) * 0.6, 0, y + Math.cos(k * 7) * 0.6, {
                s: 0.88,
                ry: k * 1.3,
              }),
            );
        }
      }
      /* pendants */
      const n = L >= 84 ? 3 : L >= 44 ? 2 : 1,
        sc = Math.max(0.55, Math.min(1, (R.h - 67) / 37.5));
      for (let k = 0; k < n; k++) {
        const [x, y] = at(((k - (n - 1) / 2) * L) / n);
        lamps.push([x, y]);
        jobs.push(
          put('modern_ceiling_lamp_01', x, R.h - 37.48 * sc, y, { s: sc }).then((o) => {
            if (o) o.userData.lamp = [x, R.h - 37.48 * sc, y, sc];
          }),
        );
      }
    }
    /* wall counters: a few objects near the wall, clear of sinks, ranges and low wall cabinets */
    const spots = segs().filter(
        (i) =>
          against(i) &&
          ![
            'sink',
            'farmsink',
            'cornersink',
            'vanitycombo',
            'filler',
            'panel',
            'dish',
            'knee',
          ].includes(i.type) &&
          i.w >= 12 &&
          (K.isCorner(i) || backed(i)),
      ),
      near = (i, t) =>
        Math.min(
          ...K.P.items
            .filter((q) => t.includes(q.type))
            .map((q) => Math.hypot(q.x - i.x, q.y - i.y)),
          1e9,
        ),
      used = new Set();
    const tap = K.P.style.handle === 'none' ? mats.steel : mats.hnd;
    const spot = (f, w) => {
        const a = spots
          .filter((i) => !used.has(i) && i.w >= w && !K.isCorner(i))
          .sort((a, b) => f(a) - f(b))[0];
        if (a) used.add(a);
        return a;
      },
      loc = (i, lx, ly) => K.toWorld(i, lx, ly),
      yaw = (i) => (-i.rot * Math.PI) / 180;
    const C = spots.find((i) => K.isCorner(i));
    if (C) {
      const y = K.workTop(C),
        o = (l, m) => loc(C, -C.w / 2 + l, -C.d / 2 + m),
        [a, b] = o(8.5, 8.5);
      jobs.push(put('ceramic_vase_02', a, y, b, { s: 1, ry: 0.4 }));
      const [c, d] = o(16.5, 7);
      jobs.push(put('ceramic_vase_04', c, y, d, { s: 0.72, ry: yaw(C) + 2.4 }));
    }
    const A = spot((i) => near(i, ['range']), 15);
    if (A) {
      const y = K.workTop(A),
        [a, b] = loc(A, 0, -A.d / 2 + 3.1);
      jobs.push(
        put('wooden_cutting_board', a, y + 0.1, b, { ry: yaw(A) }).then((o) => {
          if (!o) return;
          const c = o.children[0];
          c.rotation.x = Math.PI / 2 - 0.16;
          c.position.y = 4.85;
        }),
      );
      if (A.w >= 15) {
        const [p, q] = loc(A, -A.w / 2 + 3.4, -A.d / 2 + 8.5),
          s = EXTRA.spoons();
        s.position.set(p, y, q);
        g.add(s);
      }
      if (A.w >= 24) {
        const [c, d] = loc(A, A.w / 2 - 4.5, -A.d / 2 + 6.5);
        jobs.push(put('ceramic_vase_01', c, y, d, { s: 0.55 }));
      }
    }
    const B = spot((i) => near(i, ['sink', 'farmsink']), 12);
    /* soap next to the faucet, and what a bathroom needs */
    for (const i of K.P.items) {
      if (!['sink', 'farmsink', 'vanitycombo'].includes(i.type) || !backed(i)) continue;
      const y = K.workTop(i),
        van = i.d <= 21,
        [a, b] = loc(i, van ? 5.5 : 6.5, -i.d / 2 + 2.7),
        s = EXTRA.soap(tap);
      s.position.set(a, y, b);
      s.rotation.y = yaw(i) - 0.5;
      if (van) s.scale.setScalar(0.85);
      g.add(s);
      const f = F.find((f) => GEO.sameRot(f.rot, i.rot) && K.touches(i, f)),
        over = K.P.items.some(
          (q) =>
            q !== i &&
            q.z + q.h > y + 10 &&
            Math.hypot(q.x - i.x, q.y - i.y) < (q.w + i.w) / 2 &&
            K.touches(q, f),
        );
      if (!van || over) continue;
      const h = Math.min(36, f.h - y - 16),
        w = Math.min(i.w + 2, 30);
      if (h < 20) continue;
      const m = EXTRA.mirror(w, h, tap),
        [p, q] = loc(i, 0, -i.d / 2);
      m.position.set(p, y + 9 + h / 2, q);
      m.rotation.y = yaw(i);
      g.add(m);
    }
    if (B) {
      const y = K.workTop(B),
        [a, b] = loc(B, 0, -B.d / 2 + 7);
      jobs.push(put('potted_plant_04', a, y, b, { s: 1.05, ry: 2 }));
    }
    /* a big plant on the floor in an empty corner, only when asked for */
    const co = (
      R.pts
        ? R.pts.map((q, k) => {
            /* into the corner, along the line that halves it */
            const h = (GEO.cornerAngle(R.pts, k) * Math.PI) / 360,
              f = K.faces()[k],
              l = 19 / Math.max(0.2, Math.sin(h));
            return [
              q.x + (f.u[0] * Math.cos(h) + f.n[0] * Math.sin(h)) * l,
              q.y + (f.u[1] * Math.cos(h) + f.n[1] * Math.sin(h)) * l,
            ];
          })
        : [
            [1, 1],
            [0, 1],
            [1, 0],
            [0, 0],
          ].map(([a, b]) => [a ? R.w - 19 : 19, b ? R.d - 19 : 19])
    ).filter(([x, y]) => free(x, y, 17) && (!cam2 || Math.hypot(cam2[0] - x, cam2[1] - y) > 70));
    if (plants && co[0])
      jobs.push(put('potted_plant_02', co[0][0], 0, co[0][1], { s: 1.25, ry: 1 }));
    await Promise.all(jobs);
    g.userData.lamps = g.children.filter((o) => o.userData.lamp).map((o) => o.userData.lamp);
    return g;
  }
  let cam2 = null;
  /* ----- Lights: sun and sky through the windows, ceiling cans, strips under the wall cabinets, pendants ----- */
  /* Middle of a window, on the room side of the wall */
  const pane = (w) => [w.x - (GEO.sind(w.rot) * w.d) / 2, w.y + (GEO.cosd(w.rot) * w.d) / 2];
  /* Windows that let daylight in: those in the outside walls. One that was put into a drawn wall from
     the outside is turned, so that its light goes into the room. */
  const daylight = () =>
    K.P.items
      .filter((i) => i.type === 'window')
      .flatMap((i) => {
        const h = GEO.hostOf(i, F);
        if (!h?.wall) return [i];
        const f = GEO.outsideFace(K.P, i, F);
        if (!f) return [];
        if (f === h) return [i];
        const [x, y] = GEO.at(f, GEO.along(f, i.x, i.y), -i.d / 2);
        return [{ ...i, x, y, rot: f.rot }];
      });
  /* Try several sun positions and keep the one whose light falls where the camera sees it */
  function sunny(wins, dir, c) {
    const ms = [];
    root.updateMatrixWorld();
    c.updateMatrixWorld();
    root.traverse((o) => {
      if (!o.isMesh || o.material === mats.gls || o.userData.view) return;
      /* handles and the like do not decide where the sun stands, but take a phone long to try */
      if (CUSTOMER) o.geometry.computeBoundingSphere();
      if (!CUSTOMER || o.geometry.boundingSphere.radius > 9) ms.push(o);
    });
    const [NA, NB] = CUSTOMER ? [3, 2] : [5, 4],
      rc = new T.Raycaster(),
      eye = c.position,
      first = (p, d, far) => {
        rc.set(p, d);
        rc.far = far;
        return rc.intersectObjects(ms, false)[0];
      };
    let best = null;
    for (const w of wins) {
      const n = dir(w.rot);
      for (const sl of [0.34, 0.5, 0.7])
        for (const k of [-1.1, -0.7, -0.35, 0.35, 0.7, 1.1]) {
          const d = new T.Vector3(n[0] - n[1] * k, -sl, n[1] + n[0] * k).normalize();
          let v = 0;
          for (let a = 0; a < NA; a++)
            for (let b = 0; b < NB; b++) {
              const u = (a / (NA - 1) - 0.5) * (w.w - 8),
                z = w.z + 5 + (b / (NB - 1)) * (w.h - 10),
                [wx, wy] = pane(w),
                x = wx + GEO.cosd(w.rot) * u + n[0] * 6,
                y = wy + GEO.sind(w.rot) * u + n[1] * 6,
                h = first(new T.Vector3(x, z, y), d, 600);
              if (!h) continue;
              const q = h.point.clone().project(c);
              if (Math.abs(q.x) > 0.95 || Math.abs(q.y) > 0.95 || q.z > 1) continue;
              const e = h.point.clone().sub(eye),
                L = e.length(),
                o = first(eye, e.normalize(), L + 1);
              if (!o || o.distance < L - 1.5) continue;
              v += h.point.y < 50 ? 1 : 0.45;
            }
          if (!best || v > best.v) best = { v, d };
        }
    }
    return best.d.multiplyScalar(-1).toArray();
  }
  /* Gives the lamps (see photo/lights.js), the sun, and the parts of the lamps that can be seen */
  function lighting(night, lamps, c) {
    const g = new T.Group(),
      lights = [],
      R = K.P.room,
      wins = daylight(),
      glow = (l, n = 0) => {
        const m = new T.MeshStandardMaterial({ color: '#000', emissive: '#fff' });
        m.emissive.setRGB(...l.color);
        m.userData.photo = { light: n || -1 };
        return m;
      };
    const dir = (r) => [-GEO.sind(r), GEO.cosd(r)];
    for (const w of wins) {
      const n = dir(w.rot),
        [x, y] = pane(w);
      lights.push(
        rect({
          kind: 'sky',
          pos: [x - n[0] * 1.1, w.z + w.h / 2, y - n[1] * 1.1],
          n: [n[0], 0, n[1]],
          u: [n[1], 0, -n[0]],
          w: w.w - 3,
          h: w.h - 3,
          color: night ? '#5f7fc4' : '#dfeaff',
          power: night ? 0.25 : 9,
        }),
      );
    }
    const sun = wins.length && !night ? sunlight(sunny(wins, dir, c), '#ffe6c8', 6) : null;
    /* a lamp every 68 inches; fewer in a whole floor, because the engine knows 64 lights */
    const step = Math.max(68, Math.sqrt((R.w * R.d) / 32)),
      nx = Math.max(1, Math.round(R.w / step)),
      ny = Math.max(1, Math.round(R.d / step)),
      rim = new T.MeshStandardMaterial({ color: '#f6f6f4', roughness: 0.5 });
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny; j++) {
        const x = ((i + 0.5) * R.w) / nx,
          y = ((j + 0.5) * R.d) / ny;
        if (
          (R.pts && !GEO.inRoom(R, x, y, 8)) ||
          K.P.items.some((q) => {
            const b = K.box(q);
            return (
              K.topOf(q) > R.h - 8 && x > b.x0 - 4 && x < b.x1 + 4 && y > b.y0 - 4 && y < b.y1 + 4
            );
          }) ||
          lamps.some((l) => Math.hypot(l[0] - x, l[2] - y) < 16)
        )
          continue;
        const l = disc({
          pos: [x, R.h - 0.35, y],
          r: 2.2,
          color: '#ffe6cb',
          power: night ? 62 : 36,
        });
        lights.push(l);
        const o = new T.Mesh(new T.TorusGeometry(2.55, 0.36, 10, 40), rim);
        o.rotation.x = Math.PI / 2;
        o.position.set(x, R.h - 0.1, y);
        const d = new T.Mesh(new T.CircleGeometry(2.2, 32), glow(l, lights.length));
        d.rotation.x = Math.PI / 2;
        d.position.set(...l.pos);
        o.userData.can = d.userData.can = true;
        g.add(o, d);
      }
    /* strips: one per run of wall cabinets */
    const up = K.P.items
        .filter(
          (i) =>
            K.layerOf(i) === 'upper' &&
            i.src === 'cab' &&
            i.type !== 'shelf' &&
            !K.isCorner(i) &&
            i.z >= 44 &&
            i.z <= 66 &&
            backed(i),
        )
        .sort(
          (a, b) =>
            a.rot - b.rot ||
            a.x * Math.cos((a.rot * Math.PI) / 180) +
              a.y * Math.sin((a.rot * Math.PI) / 180) -
              (b.x * Math.cos((b.rot * Math.PI) / 180) + b.y * Math.sin((b.rot * Math.PI) / 180)),
        ),
      runs = [];
    for (const i of up) {
      const p = runs[runs.length - 1],
        a = (i.rot * Math.PI) / 180,
        u = i.x * Math.cos(a) + i.y * Math.sin(a);
      if (
        p &&
        p.rot === i.rot &&
        Math.abs(p.u1 - (u - i.w / 2)) < 1 &&
        p.z === i.z &&
        p.d === i.d
      ) {
        p.u1 += i.w;
      } else runs.push({ rot: i.rot, u0: u - i.w / 2, u1: u + i.w / 2, z: i.z, d: i.d, i, u });
    }
    for (const r of runs) {
      const k = (r.u0 + r.u1) / 2 - r.u,
        [x, y] = K.toWorld(r.i, k, r.d / 2 - 3.2);
      lights.push(
        rect({
          pos: [x, r.z - 0.25, y],
          n: [0, -1, 0],
          u: [GEO.cosd(r.rot), 0, GEO.sind(r.rot)],
          w: r.u1 - r.u0 - 2,
          h: 1.1,
          color: '#ffd9ad',
          power: night ? 26 : 9,
        }),
      );
    }
    for (const [x, y, z, s] of lamps) {
      const l = disc({
        pos: [x, y + 2.2 * s, z],
        r: 4.5 * s,
        color: '#ffddb6',
        power: night ? 30 : 15,
      });
      lights.push(l);
      const b = new T.Mesh(new T.SphereGeometry(1.7 * s, 20, 14), glow(l));
      b.position.set(x, y + 4.6 * s, z);
      g.add(b);
    }
    /* soft fill from behind the camera, the way a photographer bounces a flash */
    const q = facing(),
      at = [R.w / 2 + q[0] * R.w * 0.36, R.d / 2 + q[1] * R.d * 0.36],
      [fx, fy] = R.pts ? inner(...at, 20) : at,
      from = new T.Vector3(fx, R.h - 3, fy),
      n = new T.Vector3(R.w / 2 - q[0] * R.w * 0.25, 20, R.d / 2 - q[1] * R.d * 0.25)
        .sub(from)
        .normalize(),
      u = new T.Vector3(0, 1, 0).cross(n).normalize();
    lights.push(
      rect({
        kind: 'soft',
        pos: from.toArray(),
        n: n.toArray(),
        u: u.toArray(),
        w: R.w * 0.5,
        h: R.d * 0.32,
        color: '#fff1e0',
        power: night ? 0.4 : wins.length ? 1 : 2,
      }),
    );
    return { g, lights, sun };
  }
  /* The same lamps for the older engine */
  function areaLights({ g, lights, sun }) {
    const a = new T.Group();
    a.add(g);
    for (const l of lights) {
      const k = Math.max(...l.color),
        q = new T.RectAreaLight('#fff', k, l.w, l.h);
      q.color.setRGB(...l.color.map((v) => v / k));
      q.isCircular = l.kind === 1;
      q.matrixAutoUpdate = false;
      /* its light leaves towards -z */
      q.matrix.makeBasis(
        new T.Vector3(...l.u).normalize(),
        new T.Vector3(...l.v).normalize().negate(),
        new T.Vector3(...l.n).negate(),
      );
      q.matrix.setPosition(...l.pos);
      q.matrix.decompose(q.position, q.quaternion, q.scale);
      q.scale.set(1, 1, 1);
      q.matrixAutoUpdate = true;
      a.add(q);
    }
    if (sun) {
      const s = new T.DirectionalLight('#fff', 1);
      s.color.setRGB(...sun.color);
      s.position.set(...sun.dir).multiplyScalar(200);
      a.add(s, s.target);
    }
    return a;
  }
  /* ----- Camera: a 24 mm lens at chest height, kept level so vertical lines stay vertical ----- */
  function shot(mode, asp) {
    const R = K.P.room,
      c = new T.PerspectiveCamera(46, asp, 2, 4000),
      cabs = K.P.items.filter(
        (i) =>
          !K.OPEN.has(i.type) &&
          !['filler', 'panel', 'backpanel', 'post', 'shelf', 'top', 'fall', 'molding'].includes(
            i.type,
          ),
      ),
      odd = R.pts || K.P.walls.length,
      /* in a room that is not a plain rectangle, walls can hide things */
      clear = (x, y, i) =>
        !odd ||
        GEO.sees(F, { x, y }, { x: i.x - GEO.sind(i.rot) * 2, y: i.y + GEO.cosd(i.rot) * 2 }),
      isl = islands();
    if (mode === 'mine' || !cabs.length) {
      const k = cam.clone();
      k.aspect = asp;
      k.updateProjectionMatrix();
      return k;
    }
    const H = 52,
      hf = Math.atan(Math.tan((c.fov * Math.PI) / 360) * asp),
      blocks = K.P.items.filter(
        (i) => i.type !== 'window' && !MOL.isMold(i) && !(K.layerOf(i) === 'upper' && i.z > 62),
      ),
      onI = new Set(isl.flatMap((i) => i.items));
    let best = null;
    const m = 11;
    const walls =
      mode === 'wall'
        ? [facing()].map((q) =>
            Math.abs(q[0]) > Math.abs(q[1]) ? [Math.sign(q[0]), 0] : [0, Math.sign(q[1]) || 1],
          )
        : null;
    for (let x = m; x <= R.w - m; x += Math.max(6, (R.w - 2 * m) / 14))
      for (let y = m; y <= R.d - m; y += Math.max(6, (R.d - 2 * m) / 14)) {
        if (
          (odd &&
            (!GEO.inRoom(R, x, y, m) ||
              F.some((f) => f.wall && GEO.segDist(f.a, f.b, x, y) < m))) ||
          blocks.some((i) => {
            const b = K.box(i);
            return x > b.x0 - 13 && x < b.x1 + 13 && y > b.y0 - 13 && y < b.y1 + 13;
          })
        )
          continue;
        const seen = new Set(cabs.filter((i) => clear(x, y, i)));
        for (let k = 0; k < 32; k++) {
          let a = (k * Math.PI) / 16;
          if (walls) {
            const w = walls[0];
            a = Math.atan2(-w[1], -w[0]);
            if (k) break;
          }
          const dx = Math.cos(a),
            dy = Math.sin(a);
          let v = 0,
            off = 0,
            sw = 0;
          for (const i of seen) {
            const n = [-Math.sin((i.rot * Math.PI) / 180), Math.cos((i.rot * Math.PI) / 180)],
              px0 = i.x - x,
              py0 = i.y - y,
              D = Math.hypot(px0, py0),
              f = px0 * dx + py0 * dy,
              s = -px0 * dy + py0 * dx,
              an = Math.atan2(s, f),
              fc = -(px0 * n[0] + py0 * n[1]) / D,
              W = i.w * (onI.has(i) ? 0.45 : 1) * (K.isCorner(i) ? 0.8 : 1);
            if (f < 20 || Math.abs(an) > hf * 0.93) continue;
            const face = onI.has(i) ? 0.7 : Math.max(0, fc);
            if (face <= 0) continue;
            const fit = Math.min(1, D / 95);
            v += W * Math.sqrt(face) * fit;
            off += an * W;
            sw += W;
          }
          for (const i of K.P.items)
            if (i.type === 'window') {
              const X = i.x - x,
                Y = i.y - y,
                f = X * dx + Y * dy,
                an = Math.atan2(-X * dy + Y * dx, f);
              if (f > 0 && Math.abs(an) < hf * 0.9) v += i.w * 0.7;
            }
          if (isl.some((I) => I.x0 - 16 < x && x < I.x1 + 16 && I.y0 - 16 < y && y < I.y1 + 16))
            v *= 0.6;
          for (const I of isl) {
            const D = Math.hypot(I.cx - x, I.cy - y);
            if (D < 75) v *= 0.75;
          }
          if (sw) v *= 1 - 0.55 * Math.min(1, Math.abs(off / sw) / hf);
          if (!best || v > best.v) best = { v, x, y, a };
        }
      }
    if (!best) {
      const q = facing();
      const p = [R.w / 2 + q[0] * R.w * 0.42, R.d / 2 + q[1] * R.d * 0.42];
      const [x, y] = R.pts ? inner(...p) : p;
      best = { x, y, a: Math.atan2(-q[1], -q[0]) };
    }
    c.position.set(best.x, H, best.y);
    c.lookAt(best.x + Math.cos(best.a), H, best.y + Math.sin(best.a));
    c.setViewOffset(
      1600,
      Math.round(1600 / asp),
      0,
      Math.round((1600 / asp) * 0.055),
      1600,
      Math.round(1600 / asp),
    );
    c.updateProjectionMatrix();
    return c;
  }
  /* ----- Path-traced render ----- */
  const QUAL = {
    fast: [1600, 900, 70, 1024],
    good: [1920, 1080, 110, 2048],
    best: [2560, 1440, 320, 2048],
  };
  let job = null,
    sky = null,
    unet = null;
  const skyMap = () =>
    (sky ??= import('three/examples/jsm/loaders/RGBELoader.js')
      .then(({ RGBELoader }) =>
        new RGBELoader().loadAsync(PH + 'HDRIs/hdr/2k/charolettenbrunn_park_2k.hdr'),
      )
      .then((t) => {
        t.mapping = T.EquirectangularReflectionMapping;
        return t;
      })
      .catch(() => {
        sky = null;
        return null;
      }));
  const denoiser = () =>
    (unet ??= (async () => {
      if (!navigator.gpu) return null;
      const { initUNetFromURL } = await import('oidn-web/dist/oidn.js');
      return initUNetFromURL(
        'https://cdn.jsdelivr.net/gh/pissang/oidn-web@0.7.1/weights/rt_hdr_alb_nrm.tza',
        undefined,
        { aux: true, hdr: true },
      );
    })().catch((e) => {
      console.warn('denoiser', e);
      unet = null;
      return null;
    }));
  const FS = `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
  /* development of the photo: exposure, film curve, a little bloom and vignette */
  /* the same film curve as photo/shader-develop.js */
  const DEV = `varying vec2 vUv;uniform sampler2D map,glow;uniform vec3 ev;uniform float bloom;
vec3 bend(vec3 x){vec3 t=max(x-.55,0.)/.45;return min(min(x,vec3(.55))+.45*t*(1.+t/40.)/(1.+t),vec3(1.));}
vec3 curve(vec3 c){c*=ev;float l=dot(c,vec3(.2126,.7152,.0722));return mix(bend(c),min(c*(bend(vec3(l)).x/max(l,1e-4)),vec3(1.)),.5);}
void main(){vec3 c=max(texture2D(map,vUv).rgb,0.);c=mix(c,texture2D(glow,vUv).rgb,bloom);c=curve(c);c=mix(c*12.92,1.055*pow(max(c,vec3(1e-6)),vec3(1./2.4))-.055,step(.0031308,c));c=mix(c,c*c*(3.-2.*c),.12);vec2 d=vUv-.5;c*=1.-dot(d,d)*.2;gl_FragColor=vec4(clamp(c,0.,1.),1.);}`;
  const BLUR = `varying vec2 vUv;uniform sampler2D map;uniform vec2 d;uniform float cut;void main(){vec3 s=vec3(0.);float w=0.;for(int i=-14;i<=14;i++){float k=exp(-float(i*i)/70.);vec3 c=max(texture2D(map,vUv+d*float(i)).rgb,0.);if(cut>0.)c=min(c,vec3(cut));s+=c*k;w+=k;}gl_FragColor=vec4(s/w,1.);}`;
  function lab(r, W, H) {
    const sc = new T.Scene(),
      cm = new T.Camera(),
      q = new T.Mesh(new T.PlaneGeometry(2, 2));
    q.frustumCulled = false;
    sc.add(q);
    const rt = () =>
        new T.WebGLRenderTarget(W >> 2, H >> 2, { type: T.HalfFloatType, depthBuffer: false }),
      A = rt(),
      B = rt(),
      mk = (f, u) =>
        new T.ShaderMaterial({
          vertexShader: FS,
          fragmentShader: f,
          uniforms: u,
          depthTest: false,
          depthWrite: false,
          toneMapped: false,
        }),
      blur = mk(BLUR, { map: { value: null }, d: { value: new T.Vector2() }, cut: { value: 0 } }),
      dev = mk(DEV, {
        map: { value: null },
        glow: { value: B.texture },
        ev: { value: new T.Vector3(1, 1, 1) },
        bloom: { value: 0.05 },
      });
    const pass = (m, t) => {
      q.material = m;
      r.setRenderTarget(t);
      r.render(sc, cm);
      r.setRenderTarget(null);
    };
    return {
      show(tex, ev) {
        blur.uniforms.map.value = tex;
        blur.uniforms.cut.value = 6 / ev[1];
        blur.uniforms.d.value.set((2.2 / W) * 1.6, 0);
        pass(blur, A);
        blur.uniforms.map.value = A.texture;
        blur.uniforms.cut.value = 0;
        blur.uniforms.d.value.set(0, (2.2 / H) * 1.6);
        pass(blur, B);
        dev.uniforms.map.value = tex;
        dev.uniforms.ev.value.set(...ev);
        pass(dev, null);
      },
    };
  }
  /* colour and surface direction of every pixel, so the denoiser keeps edges and wood grain sharp */
  function guides(r, cm, W, H) {
    const read = (t) => {
        const b = new Uint8Array(W * H * 4);
        r.readRenderTargetPixels(t, 0, 0, W, H, b);
        t.dispose();
        return new Uint8ClampedArray(b.buffer);
      },
      rt = () => new T.WebGLRenderTarget(W, H, { samples: 4 }),
      bg = scene.background,
      hid = [],
      sw = [],
      C = new Map();
    scene.background = null;
    r.setClearColor(new T.Color(0.5, 0.5, 0.5), 1);
    scene.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      if (o.material === mats.gls) {
        o.visible = false;
        hid.push(o);
      }
    });
    let t = rt();
    scene.overrideMaterial = new T.MeshNormalMaterial();
    r.setRenderTarget(t);
    r.render(scene, cm);
    scene.overrideMaterial = null;
    const nrm = read(t);
    scene.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      const m = o.material;
      if (!C.has(m)) {
        const e = m.emissiveIntensity > 1;
        C.set(
          m,
          new T.MeshBasicMaterial({
            map: e ? null : m.map || null,
            color: e ? '#fff' : m.color,
            side: m.side,
          }),
        );
      }
      sw.push([o, m]);
      o.material = C.get(m);
    });
    t = rt();
    r.setClearColor('#fff', 1);
    r.setRenderTarget(t);
    r.render(scene, cm);
    r.setRenderTarget(null);
    const alb = read(t);
    for (const [o, m] of sw) o.material = m;
    for (const m of C.values()) m.dispose();
    for (const o of hid) o.visible = true;
    scene.background = bg;
    return { nrm, alb };
  }
  /* The browser pauses normal animation when another tab is in front. This clock keeps the render going, and waits for the graphics card after every step so the computer stays usable */
  function clock(gl) {
    let f = null,
      q = null,
      w = null;
    const go = () => {
      if (!f) return;
      if (q) {
        if (gl.clientWaitSync(q, 0, 0) === gl.TIMEOUT_EXPIRED) return;
        gl.deleteSync(q);
        q = null;
      }
      const g = f;
      f = null;
      g();
    };
    try {
      const u = URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),6)']));
      w = new Worker(u);
      URL.revokeObjectURL(u);
      w.onmessage = go;
    } catch {
      const t = setInterval(go, 6);
      w = { terminate: () => clearInterval(t) };
    }
    const n = (g) => {
      q = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      f = g;
    };
    n.stop = () => {
      f = null;
      w.terminate();
    };
    return n;
  }
  /* A plain colour as a picture: the light shader then stays the same for day, evening and outside views, and is prepared only once per computer */
  function flat(c) {
    c = new T.Color(c);
    const d = new Float32Array(32);
    for (let i = 0; i < 32; i += 4) d.set([c.r, c.g, c.b, 1], i);
    const t = new T.DataTexture(d, 4, 2, T.RGBAFormat, T.FloatType);
    t.mapping = T.EquirectangularReflectionMapping;
    t.needsUpdate = true;
    return t;
  }
  /* ----- The fast engine, on WebGPU: see photo/tracer.js ----- */
  let tracer = null,
    /* how often the graphics card was lost while a photo was being made */
    losses = 0;
  const fast = async () => {
    const t = await (tracer ??= (async () => {
      if (!navigator.gpu || losses > 1) return null;
      const { openTracer } = await import('./photo/tracer.js');
      return openTracer(losses > 0);
    })().catch((e) => {
      console.warn('photo engine', e);
      return null;
    }));
    if (!t?.dead) return t;
    tracer = null;
    return fast();
  };
  /* Gets the photo engine ready while the person still looks at the kitchen. soon: a photo is about to
     be asked for, so also fetch what it needs from the internet. */
  async function prepare(soon) {
    if (soon) skyMap();
    const t = await fast();
    if (soon) t?.filter();
  }
  /* The kitchen as the 3D view draws it, in the frame of the photo, until the first light is there */
  function sketch(c, canvas) {
    const size = rnd.getSize(new T.Vector2()),
      ratio = rnd.getPixelRatio();
    rnd.setPixelRatio(1);
    rnd.setSize(canvas.width, canvas.height, false);
    sync(c);
    rnd.render(scene, c);
    canvas.getContext('2d', { willReadFrequently: true }).drawImage(rnd.domElement, 0, 0);
    rnd.setPixelRatio(ratio);
    rnd.setSize(size.x, size.y, false);
    draw();
  }
  let stages = { key: '' };
  /* Everything in the room for this photo: added objects, lamps and which walls are left out */
  async function setting(o, c, night) {
    cam2 = [c.position.x, c.position.z];
    const inside = roofed() && c.position.y < K.P.room.h && GEO.inRoom(K.P.room, cam2[0], cam2[1]),
      key = JSON.stringify([built, o.decor, o.decor && !!o.plants, o.decor && cam2]),
      hdr = skyMap();
    if (stages.key !== key) stages = { key, g: o.decor ? await props(o.plants) : null };
    await Promise.allSettled([...pend]);
    const stage = stages.g;
    return {
      inside,
      hdr: await hdr,
      stage,
      light: lighting(night, stage?.userData.lamps || [], c),
    };
  }
  /* What the photo engine must know about a material beyond what three.js does */
  const describe = (night) => (m) =>
    m === mats.gls
      ? { glass: true, color: [0.96, 0.98, 0.97] }
      : m === mats.ceil
        ? { emit: night ? [0.02, 0.017, 0.013] : [0.046, 0.041, 0.034], color: [0.86, 0.86, 0.85] }
        : m === mats.steel
          ? { brushed: true }
          : m.userData.photo?.view
            ? { ...m.userData.photo, emit: night ? [0.03, 0.04, 0.065] : [1.25, 1.25, 1.25] }
            : m.userData.photo;
  /* One photo with the engine t: camera c, on this canvas, in the quality q. ev: a fixed exposure. */
  async function expose(
    t,
    { c, canvas, q, night, inside, hdr, stage, light, key, turn, ev },
    cb,
    live,
  ) {
    const D = detailed(),
      p = c.position;
    D.ceil.visible = inside;
    for (const w of D.walls)
      w.visible =
        inside ||
        w.userData.inner ||
        (p.x - w.userData.c[0]) * w.userData.n[0] + (p.z - w.userData.c[1]) * w.userData.n[1] >
          -0.5;
    /* no ceiling, no lamps in it */
    for (const m of light.g.children) if (m.userData.can) m.visible = inside;
    const roots = [D.root, light.g, ...(stage ? [stage] : [])],
      seen = [D.ceil, ...D.walls].map((w) => +w.visible).join('');
    for (const g of roots) g.updateMatrixWorld(true);
    await t.ready;
    /* every ray aims the picture outside by itself */
    if (CUSTOMER) aim();
    const { meshes, mats: list, textures } = collect(roots, { describe: describe(night) });
    await t.setScene({ key: key + seen + light.lights.length, meshes: () => meshes });
    const ids = await t.setTextures(textures);
    if (!live()) return;
    t.setMaterials(list.map((m) => ({ ...m, tex: m.tex.map((i) => (i < 0 ? 0 : ids[i])) })));
    t.setLights(light.lights);
    t.setSky(
      hdr && {
        id: hdr.uuid,
        data: hdr.image.data,
        width: hdr.image.width,
        height: hdr.image.height,
      },
    );
    performance.mark('photo:ready');
    c.updateMatrixWorld();
    const e = c.matrixWorld.elements,
      plain = !inside || !hdr;
    return t.shoot(
      {
        inv: new T.Matrix4().multiplyMatrices(c.matrixWorld, c.projectionMatrixInverse).elements,
        eye: p.toArray(),
        pixel: (2 * Math.tan((c.fov * Math.PI) / 360)) / q.h,
        right: [e[0], e[1], e[2]],
        up: [e[4], e[5], e[6]],
        ahead: [-e[8], -e[9], -e[10]],
        sun: light.sun?.dir ?? [0, 1, 0],
        sunSize: 0.022,
        sunLight: light.sun?.color ?? [0, 0, 0],
        inside,
        plain,
        back: plain
          ? new T.Color(night ? '#0b1424' : inside ? '#e8f1f7' : '#dbe4e9').toArray()
          : night
            ? [0.012, 0.018, 0.034]
            : [1, 1, 1],
        turn: (turn || 0) / (2 * Math.PI),
        sky: inside ? 3.2 : 1,
        skyMax: 12,
        outside: night ? 1 : 0.3,
        ev,
      },
      q,
      canvas,
      night ? KEY.night : KEY.day,
      cb,
      live,
    );
  }
  async function shootFast(t, el, o, cb, my) {
    /* the browser tests ask for a very small photo */
    const q = o.plan || (losses && o.q === 'best' ? QUALITY.good : QUALITY[o.q] || QUALITY.good),
      night = o.time === 'night',
      gone = () => job !== my,
      c = shot(o.view, q.w / q.h),
      canvas = document.createElement('canvas');
    canvas.width = q.w;
    canvas.height = q.h;
    sketch(c, canvas);
    el.replaceChildren(canvas);
    my.canvas = canvas;
    t.filter();
    const { inside, hdr, stage, light } = await setting(o, c, night);
    if (gone()) return;
    performance.mark('photo:loaded');
    cb('light', 0);
    const done = await expose(
      t,
      { c, canvas, q, night, inside, hdr, stage, light, key: stages.key, turn: o.sky },
      cb,
      () => !gone(),
    );
    if (gone()) return;
    if (!done) throw new Error('lost');
    my.info = () => done;
    finish(canvas, cb, my);
  }
  function finish(canvas, cb, my) {
    my.done = true;
    cb('done', 1);
  }
  async function startRender(el, o, cb) {
    stopRender();
    const my = (job = { live: true });
    cb('load', 0);
    build();
    for (;;) {
      const t = await fast();
      if (job !== my) return;
      if (!t) {
        await shootOld(el, o, cb, my);
        return;
      }
      try {
        await shootFast(t, el, o, cb, my);
        return;
      } catch (e) {
        if (job !== my) return;
        console.warn('photo engine', e);
        /* the graphics card was lost or is full: once more with a fresh start, then the older engine */
        losses++;
        t.close();
      }
    }
  }
  async function shootOld(el, o, cb, my) {
    const gone = () => !my.live;
    let undo = () => {};
    try {
      const [W, H, N, TS] = o.plan
          ? [o.plan.w, o.plan.h, o.plan.least, 256]
          : QUAL[o.q] || QUAL.good,
        night = o.time === 'night',
        { WebGLPathTracer } = await import('three-gpu-pathtracer/build/index.module.js');
      const c = shot(o.view, W / H);
      denoiser();
      const { inside, hdr, stage, light } = await setting(o, c, night);
      if (gone()) return;
      const r = new T.WebGLRenderer({
        antialias: false,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
      my.r = r;
      r.setPixelRatio(1);
      r.setSize(W, H);
      r.toneMapping = T.NoToneMapping;
      r.outputColorSpace = T.LinearSRGBColorSpace;
      el.replaceChildren(r.domElement);
      const extra = new T.Group();
      if (stage) extra.add(stage);
      extra.add(areaLights(light));
      const old = {
        bg: scene.background,
        env: scene.environmentIntensity,
        bi: scene.backgroundIntensity,
        br: scene.backgroundRotation.y,
        ei: mats.ceil.emissiveIntensity,
        sun: sun.visible,
        vis: walls.map((w) => w.visible),
        cv: ceil.visible,
        panes: panes.map((q) => [q, q.material]),
      };
      scene.add(extra);
      aim(c);
      for (const [q, m] of old.panes) {
        q.material = new T.MeshStandardMaterial({
          color: '#000',
          emissive: '#fff',
          emissiveMap: m.map,
          emissiveIntensity: night ? 0.03 : 1.5,
        });
        q.material.castShadow = false;
      }
      undo = () => {
        undo = () => {};
        scene.remove(extra);
        scene.background = old.bg;
        scene.environmentIntensity = old.env;
        scene.backgroundIntensity = old.bi;
        scene.backgroundRotation.y = old.br;
        mats.ceil.emissiveIntensity = old.ei;
        sun.visible = old.sun;
        walls.forEach((w, i) => (w.visible = old.vis[i]));
        ceil.visible = old.cv;
        for (const [q, m] of old.panes) {
          q.material.dispose();
          q.material = m;
        }
      };
      my.undo = () => undo();
      if (inside) {
        for (const w of walls) w.visible = true;
        ceil.visible = true;
        scene.environmentIntensity = 0;
        mats.ceil.emissiveIntensity = 0;
        sun.visible = false;
      } else {
        const p = cam.position;
        for (const w of walls) {
          const { n, c: q, inner } = w.userData;
          w.visible = inner || (p.x - q[0]) * n[0] + (p.z - q[1]) * n[1] > -0.5;
        }
        ceil.visible = false;
        scene.environmentIntensity = night ? 0.12 : 0.5;
        sun.visible = !night;
      }
      if (inside) {
        if (night) scene.background = flat('#0b1424');
        else if (hdr) {
          scene.background = hdr;
          scene.backgroundIntensity = 3.2;
          scene.backgroundRotation.y = o.sky || 0;
        } else scene.background = flat('#e8f1f7');
      } else if (scene.background?.isColor) scene.background = flat('#dbe4e9'); // also in dark mode
      const pt = (my.pt = new WebGLPathTracer(r)),
        pm = pt._pathTracer.material,
        f0 = pm.fragmentShader;
      /* the real sun is a disc, not a point: soften shadow edges */
      pm.fragmentShader = f0.replace(
        'rec.direction = light.u;',
        'vec3 sT = normalize( cross( light.u, vec3( 0.31, 0.2, 0.93 ) ) ); vec3 sB = cross( light.u, sT ); float sR = 0.012 * sqrt( ruv.y ), sA = 6.2831853 * ruv.z; rec.direction = normalize( light.u + sR * ( cos( sA ) * sT + sin( sA ) * sB ) );',
      );
      /* prepare the shader for the target it really draws to, otherwise it is built twice */
      const pp = pt._pathTracer;
      pp.compileMaterial = () => {
        const t = r.getRenderTarget();
        r.setRenderTarget(pp._primaryTarget);
        const q = r.compileAsync(pp._fsQuad._mesh);
        r.setRenderTarget(t);
        return q;
      };
      pt.renderToCanvas = false;
      pt.rasterizeScene = false;
      pt.bounces = 9;
      pt.transmissiveBounces = 6;
      pt.filterGlossyFactor = 0.35;
      pt.tiles.set(3, 3);
      pt.renderDelay = 0;
      pt.fadeDuration = 0;
      pt.minSamples = 1;
      pt.textureSize.set(TS, TS);
      cb('light', 0);
      await new Promise((q) => setTimeout(q, 30));
      if (gone()) return;
      pt.setScene(scene, c);
      const G = guides(r, c, W, H);
      undo();
      draw();
      const L = lab(r, W, H),
        buf = new Float32Array(W * H * 4),
        key = night ? KEY.night : KEY.day;
      let ev = [1, 1, 1],
        metered = 0,
        clean = null;
      my.info = () => ({ n: pt.samples, ev, W, H });
      const grab = () => r.readRenderTargetPixels(pt.target, 0, 0, W, H, buf);
      const tidy = async () => {
        const u = await denoiser();
        if (!u || gone()) return false;
        grab();
        ev = meter(buf, G.alb, key, 4 * 61, 255, true);
        const inp = new Float32Array(buf.length),
          k = [...ev, 1];
        for (let i = 0; i < buf.length; i++) {
          const v = buf[i] * k[i % 4];
          inp[i] = i % 4 === 3 ? 1 : v >= 0 && v < 1e9 ? Math.min(v, 24) : i > 3 ? inp[i - 4] : 0;
        }
        const out = await new Promise((ok, no) =>
          u.tileExecute({
            color: { data: inp, width: W, height: H },
            albedo: { data: G.alb, width: W, height: H },
            normal: { data: G.nrm, width: W, height: H },
            done: (d) => ok(d.data || d),
            error: no,
          }),
        );
        if (gone()) return false;
        for (let i = 3; i < out.length; i += 4) out[i] = 1;
        clean?.dispose();
        clean = new T.DataTexture(out, W, H, T.RGBAFormat, T.FloatType);
        clean.minFilter = clean.magFilter = T.LinearFilter;
        clean.needsUpdate = true;
        L.show(clean, [1, 1, 1]);
        return true;
      };
      const looks = [Math.min(24, N >> 1), N > 300 ? 200 : 1e9];
      const next = (my.next = clock(r.getContext()));
      const loop = async () => {
        if (gone()) return;
        try {
          if (pt.samples < N) {
            pt.renderSample();
            const n = pt.samples;
            if (n >= 1) {
              if (n >= 2 && metered < 3 && n >= metered * 3) {
                grab();
                ev = meter(buf, G.alb, key, 4 * 61, 255, true);
                metered++;
              }
              if (!clean) L.show(pt.target.texture, ev);
              cb('light', Math.min(1, n / N), !!clean);
              if (looks.length && n >= looks[0]) {
                looks.shift();
                await tidy();
              }
            }
          } else {
            cb('clean', 1);
            if (!(await tidy()) && !gone()) {
              grab();
              ev = meter(buf, G.alb, key, 4 * 61, 255, true);
              L.show(pt.target.texture, ev);
            }
            if (gone()) return;
            next.stop();
            finish(r.domElement, cb, my);
            return;
          }
        } catch (e) {
          console.error(e);
          cb('error', 0, e.message);
          return;
        }
        next(loop);
      };
      loop();
    } catch (e) {
      undo();
      console.error(e);
      if (!gone()) cb('error', 0, e.message);
    }
  }
  function stopRender() {
    if (job) {
      job.live = false;
      job.next?.stop();
      job.undo?.();
      if (job.r) {
        job.r.dispose();
        job.r.forceContextLoss();
      }
      job = null;
    }
  }
  return {
    attach(el) {
      const first = !rnd;
      if (first) init();
      build();
      if (!job)
        scene.background = new T.Color(
          getComputedStyle(document.documentElement).getPropertyValue('--scene').trim() ||
            '#dbe4e9',
        );
      if (host !== el) {
        host = el;
        el.replaceChildren(rnd.domElement);
        ro?.disconnect();
        ro = new ResizeObserver(() => {
          const w = el.clientWidth,
            h = el.clientHeight;
          if (!w || !h) return;
          rnd.setSize(w, h);
          cam.aspect = w / h;
          cam.updateProjectionMatrix();
          draw();
        });
        ro.observe(el);
        rnd.setSize(el.clientWidth || 800, el.clientHeight || 600);
        cam.aspect = (el.clientWidth || 800) / (el.clientHeight || 600);
        cam.updateProjectionMatrix();
      }
      if (first && !CUSTOMER) {
        const idle = globalThis.requestIdleCallback ?? ((f) => setTimeout(f, 1500));
        idle(() => prepare(false), { timeout: 4000 });
        /* the mouse reaches the Render button a moment before the click */
        for (const e of ['pointerover', 'focusin'])
          document.addEventListener(e, ({ target }) => {
            if (target.closest?.('[data-act="render"]')) prepare(true);
          });
      }
      if (first || this.fresh) {
        this.fresh = false;
        setCam('auto');
      } else draw();
    },
    detach() {
      host = null;
      ro?.disconnect();
    },
    reset() {
      this.fresh = true;
    },
    camera: setCam,
    get controls() {
      return ctl;
    },
    getView,
    setView,
    /* The camera of the best photo, for a picture of shape `asp`. Ask for it inside `views()`. */
    best(asp) {
      const c = shot('best', asp),
        way = c.getWorldDirection(new T.Vector3()).multiplyScalar(100);
      return cameraOf({
        pos: c.position.toArray(),
        target: c.position.clone().add(way).toArray(),
        fov: c.fov,
        asp,
      });
    },
    /* photos of wood, stone and tile are still on their way */
    get loading() {
      return pend.size > 0;
    },
    /* nothing in the picture gets sharper any more */
    get sharp() {
      return !pend.size && !blurred.size;
    },
    /* Pictures of the kitchen as it is now, seen from the cameras that `views()` gives. Waits at most
       `wait` ms for photo textures. Also works when the 3D view was never opened. */
    async pictures(views, W, H, { bg = '#dbe4e9', wait = 0 } = {}) {
      for (let end = Date.now() + wait; ;) {
        /* a photo render changes the lights of the scene */
        while (job) await nap(300);
        if (!rnd) {
          init();
          this.fresh = true;
        }
        build();
        const left = end - Date.now();
        if (!pend.size || left <= 0) return shoot(views(), W, H, bg);
        await Promise.race([Promise.allSettled([...pend]), nap(left)]);
      }
    },
    snapshot() {
      draw();
      return rnd.domElement.toDataURL('image/jpeg', 0.92);
    },
    startRender: CUSTOMER ? null : startRender,
    /* the page of a customer draws and lights the kitchen by itself, see viewer/lit.js */
    own: CUSTOMER && {
      get renderer() {
        return rnd;
      },
      get scene() {
        return scene;
      },
      get root() {
        return root;
      },
      get camera() {
        return cam;
      },
      /* media(name): the address of a small copy */
      set media(f) {
        media = f;
      },
      set paint(f) {
        paint = f;
      },
      within: (p) => roofed() && p.y < K.P.room.h && GEO.inRoom(K.P.room, p.x, p.z),
      roofed,
      draw,
      renew,
      furnish,
      expose,
      describe: describe(false),
    },
    stopRender,
    renderImage: (t = 'image/png') => (job?.canvas ?? job?.r?.domElement)?.toDataURL(t, 0.88),
    get job() {
      return job;
    },
  };
}
