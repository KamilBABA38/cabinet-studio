import * as B from './backsplash.js';
import { addProjects, isBackup, losesWork, makeBackup } from './backup.js';
import * as C from './clearance.js';
import * as CN from './connect.js';
import * as G from './geometry.js';
import * as GR from './group.js';
import { box, ext, sameRot, toWorld } from './geometry.js';
import * as D from './doorstyles.js';
import { LC_DATE, LC_REV, lineCraftItems } from './linecraft.js';
import * as GAP from './gaps.js';
import * as M from './moldings.js';
import * as AM from './automolds.js';
import * as MP from './moldparts.js';
import { EDGES, edgeProfile } from './edges.js';
import * as W from './wallmove.js';
import * as WF from './waterfall.js';
import * as O from './outside.js';
import * as KN from './knobs.js';
import * as HD from './handles.js';
import { PAINTS, isColor, paintOf } from './paints.js';
import { STONES, inches } from './stones.js';
import { BOARDS, HERRING_OAK, herringWood } from './surfaces.js';
import * as TL from './tiles.js';
import * as WH from './woodhoods.js';
import { panes } from './panes.js';
import * as RS from './resize.js';
import { returnBoards, returnSide } from './returnpanel.js';
import { accessoryText, orderList } from './orderlist.js';
import {
  dropUnused,
  isFull,
  isRenderPicture,
  loadPictures,
  lookOf,
  quoteLayout,
  readRenders,
  savePictures,
} from './renders.js';
import * as SH from './shapes.js';
import { dashes, placeSizes, quad, textWidth } from './topsizes.js';
import { moveViews, nextName, readViews } from './views.js';
import { mirrored } from './mirror.js';
import { amount, readCosts, splitCosts } from './costs.js';
import { wheelClicks } from './wheelclick.js';
import { backText, needs, readStock, sayShort, shortOf, shortages, stockOf } from './stock.js';
import { askStock, canAsk, signIn } from './stockroom.js';
import { localReader } from './planlocal.js';
import { planWindow } from './planwindow.js';
import { linkWindow } from './links/window.js';
import { shareable } from './links/share.js';
import {
  MATS,
  cutPhoto,
  isMaterial,
  isPicture,
  loadImage,
  loadMaterials,
  removeMaterial,
  saveMaterial,
} from './materials.js';
/* ========== Temel ========== */
const $ = (s) => document.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 10);
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem('kd.' + k);
      return v ? JSON.parse(v) : d;
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem('kd.' + k, JSON.stringify(v));
      return true;
    } catch {
      toast(
        L('Kaydedilemedi: tarayıcı hafızası dolu.', 'Could not save: browser storage is full.'),
      );
      return false;
    }
  },
};
let S = Object.assign({ lang: 'tr', company: '', phone: '' }, store.get('settings', {}));
S.lang = 'en';
const setTheme = () =>
  (document.documentElement.dataset.theme = S.theme === 'dark' ? 'dark' : 'light');
setTheme();
const L = (tr, en) => (S.lang === 'tr' ? tr : en);
const nm = (o) => L(o.tr || o.name, o.name || o.tr) || '';
const usd = (v) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(v || 0);
function toast(m, ms = 3200) {
  const t = $('#toast');
  t.textContent = m;
  t.classList.add('on');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('on'), ms);
}
/* inç yazımı: 34 1/2" */
function fmt(v) {
  const s = v < 0 ? '-' : '';
  let n = Math.round(Math.abs(v) * 16),
    w = Math.floor(n / 16),
    f = n % 16,
    q = 16;
  while (f && f % 2 === 0) {
    f /= 2;
    q /= 2;
  }
  return s + (f ? (w ? w + ' ' : '') + f + '/' + q : w) + '"';
}
function parseLen(t) {
  t = String(t)
    .trim()
    .replace(',', '.')
    .replace(/["”″]|in$/g, '')
    .trim();
  let m;
  if ((m = t.match(/^(\d+(?:\.\d+)?)\s*['’′]\s*-?\s*(.*)$/)))
    return +m[1] * 12 + (m[2] ? parseLen(m[2]) : 0);
  if ((m = t.match(/^(-?\d+)\s+(\d+)\/(\d+)$/)))
    return +m[1] + (+m[2] / +m[3]) * (m[1][0] === '-' ? -1 : 1);
  if ((m = t.match(/^(\d+)\/(\d+)$/))) return +m[1] / +m[2];
  return t === '' ? NaN : Number(t);
}

/* ========== Kabinet türleri ========== */
const TYPES = {
  base: 'Base',
  basefull: 'Base, full height door',
  drawerbase: 'Drawer base',
  sink: 'Sink base',
  farmsink: 'Farm sink base',
  cornersink: 'Corner sink base',
  waste: 'Pull-out base',
  microbase: 'Microwave base',
  blind: 'Base blind corner',
  corner: 'Lazy Susan corner',
  vanitycombo: 'Vanity combo',
  knee: 'Knee drawer',
  wall: 'Wall',
  wallglass: 'Wall, glass door',
  wallopen: 'Open wall',
  winerack: 'Wine rack',
  wallcorner: 'Wall diagonal corner',
  wallcornerglass: 'Wall diagonal corner, glass',
  wallL: 'Wall easy reach corner',
  wallblind: 'Wall blind corner',
  ctd: 'Countertop drawers',
  shelf: 'Floating shelf',
  tall: 'Pantry',
  oven: 'Oven cabinet',
  filler: 'Filler',
  panel: 'End panel',
  backpanel: 'Back panel',
  decor: 'Decorative door',
  post: 'Post',
  accessory: 'Molding or accessory',
};
const CATS = {
  base: 'Base cabinets',
  wall: 'Wall cabinets',
  tall: 'Tall cabinets',
  vanity: 'Vanity cabinets',
  trim: 'Fillers, panels, doors',
  acc: 'Moldings and accessories',
  app: 'Appliances',
  hood: 'Wood hoods',
  open: 'Doors and windows',
};
const UPPER = new Set([
  'wall',
  'wallglass',
  'wallopen',
  'winerack',
  'wallcorner',
  'wallcornerglass',
  'wallL',
  'wallblind',
  'shelf',
  'hood',
  'micro',
]);
const TALLT = new Set(['tall', 'oven']),
  TRIM = new Set(['filler', 'panel', 'backpanel', 'decor', 'post']);
const catOf = (i) =>
  i.type === 'accessory'
    ? 'acc'
    : TRIM.has(i.type)
      ? 'trim'
      : TALLT.has(i.type)
        ? 'tall'
        : UPPER.has(i.type) || i.type === 'ctd'
          ? 'wall'
          : /^V(\d|DB|SD|SB)/i.test(i.code)
            ? 'vanity'
            : 'base';
const TOP = new Set([
  'base',
  'basefull',
  'drawerbase',
  'sink',
  'farmsink',
  'cornersink',
  'waste',
  'microbase',
  'blind',
  'corner',
  'vanitycombo',
  'knee',
  'dish',
  'filler',
  'panel',
]);
const OPEN = new Set(['window', 'door', 'opening']),
  THIN = new Set(['decor', 'backpanel', 'post']),
  CUT = new Set(['filler', 'panel', 'backpanel', 'post', 'knee']),
  NOTOE = new Set(['ctd', 'knee']);
/* Corner footprints: leg depth along each wall. L = inside corner, diagonal = angled face */
const LTYPE = { corner: 24, wallL: 12 },
  DTYPE = { wallcorner: 12, wallcornerglass: 12, cornersink: 24 };
const legOf = (i) => LTYPE[i.type] || DTYPE[i.type] || 0,
  isCorner = (i) => !!legOf(i);
const isCab = (i) => i.src === 'cab';

const APPL = [
  ['RANGE30', 'Ocak / fırın 30"', 'Range 30"', 'range', 30, 36, 26],
  ['RANGE36', 'Ocak / fırın 36"', 'Range 36"', 'range', 36, 36, 26],
  ['RANGE48', 'Ocak / fırın 48"', 'Range 48"', 'range', 48, 36, 26],
  ['DW24', 'Bulaşık makinesi', 'Dishwasher', 'dish', 24, 34.5, 24],
  ['DW18', 'Bulaşık makinesi 18"', 'Dishwasher 18"', 'dish', 18, 34.5, 24],
  ['REF36', 'Buzdolabı 36"', 'Refrigerator 36"', 'fridge', 36, 70, 30],
  ['REF33', 'Buzdolabı 33"', 'Refrigerator 33"', 'fridge', 33, 69, 30],
  ['HOOD30', 'Davlumbaz 30"', 'Hood 30"', 'hood', 30, 30, 20],
  ['REF30', 'Buzdolabı 30"', 'Refrigerator 30"', 'fridge', 30, 67, 30],
  ['REF48', 'Buzdolabı 48"', 'Refrigerator 48"', 'fridge', 48, 84, 25],
  ['HOOD36', 'Davlumbaz 36"', 'Hood 36"', 'hood', 36, 30, 20],
  ['HOOD48', 'Davlumbaz 48"', 'Hood 48"', 'hood', 48, 30, 22],
  ['OTR30', 'Ocak üstü mikrodalga', 'Over-range microwave', 'micro', 30, 16.5, 16],
].map(([code, tr, name, type, w, h, d]) => ({ code, tr, name, type, w, h, d, src: 'app' }));
const OPENS = [
  ['WIN30', 'Pencere 30"', 'Window 30"', 'window', 30, 36],
  ['WIN36', 'Pencere 36"', 'Window 36"', 'window', 36, 42],
  ['WIN48', 'Pencere 48"', 'Window 48"', 'window', 48, 42],
  ['WIN72', 'Pencere 72"', 'Window 72"', 'window', 72, 42],
  ['DOOR32', 'Kapı 32"', 'Door 32"', 'door', 32, 80],
  ['DOOR36', 'Kapı 36"', 'Door 36"', 'door', 36, 80],
  ['OPEN36', 'Açıklık 36"', 'Opening without door 36"', 'opening', 36, 80],
].map(([code, tr, name, type, w, h]) => ({ code, tr, name, type, w, h, d: 4.5, src: 'open' }));
const WHOODS = WH.hoodItems(),
  /* everything that is not in a catalog */
  EXTRAS = [...APPL, ...WHOODS, ...OPENS];

/* Tedarikçi kodundan ölçü ve tür tahmini: W3030, DB18, SB36, WP1884, W361224 ... */
function infer(code) {
  const c = String(code)
      .toUpperCase()
      .replace(/[\s\-_.]/g, '')
      .replace(/^\d(?=[A-Z])/, ''),
    m = c.match(/^([A-Z]+)(\d+)/);
  const none = { type: 'accessory', w: 0, h: 0, d: 0 };
  if (!m) return none;
  const p = m[1],
    n = m[2];
  let a,
    b = 0,
    k = 0;
  if (n.length <= 2) a = +n;
  else if (n.length === 3) {
    a = +n[0];
    b = +n.slice(1);
  } else {
    a = +n.slice(0, 2);
    b = +n.slice(2, 4);
    k = +n.slice(4, 6) || 0;
  }
  const R = (type, w, h, d) => (w > 0 && h > 0 ? { type, w, h, d } : none);
  if (/^(TK|CM|SM|LR|OCM|SCM|QR|BM|TUK|VAL)/.test(p)) return none;
  if (/GD$/.test(c) && /^W$/.test(p)) return R('wallglass', a, b || 30, 12);
  if (/^WER$/.test(p)) return R('wallL', a, b || 30, a);
  if (/^BSR$/.test(p)) return R('waste', a, 34.5, 24);
  if (/^FSB$/.test(p)) return R('farmsink', a, 34.5, 24);
  if (/^CSB$/.test(p)) return R('cornersink', a, 34.5, a);
  if (/^(WDC|DCW|DW?CW|CWD)$/.test(p)) return R('wallcorner', a, b || 30, a);
  if (/^(WBC|BWC|WBL|BLW|WBLC)$/.test(p)) return R('wallblind', a, b || 30, 12);
  if (/^(WGD|GDW|WG|GW|WMD|GD)$/.test(p)) return R('wallglass', a, b || 30, 12);
  if (/^(WO|OW|WES|WOS)$/.test(p)) return R('wallopen', a, b || 30, 12);
  if (/^(WF|UF)$/.test(p)) return R('filler', a, b || 30, 12);
  if (/^(BF|F|TF)$/.test(p))
    return n.length === 4 && a > 9
      ? R('filler', +n[0], +n.slice(1), 24)
      : R('filler', a, b || (p === 'TF' ? 96 : 34.5), b >= 30 && b <= 42 ? 12 : 24);
  if (/^(REP|RP|TEP)$/.test(p)) return R('panel', 0.75, b || 84, a >= 12 ? a : 24);
  if (/^(BEP|EP|DWP|DWR|BP)$/.test(p)) return R('panel', 0.75, b || 34.5, 24);
  if (/^(LS|BLS|LSB|SLS|BSS|EZR|ERB|CLS|BER)$/.test(p)) return R('corner', a, 34.5, a);
  if (/^(BBC|BC|BBLC|BLB|BBL|CBB)$/.test(p)) return R('blind', a, 34.5, 24);
  if (/^(BWB|WB|TB|BTR|BWBK|TBC|BT)$/.test(p)) return R('waste', a, 34.5, 24);
  if (/^(DB|BD|BDB|PB)$/.test(p)) return R('drawerbase', a, 34.5, 24);
  if (/^(SB|FSB|SBF|BS|SBA|HSB)$/.test(p)) return R('sink', a, 34.5, 24);
  if (/^(VSB|VS|V|VB)$/.test(p)) return R('sink', a, 34.5, 21);
  if (/^(VDB|VD)$/.test(p)) return R('drawerbase', a, 34.5, 21);
  if (/^(OC|OV|DOC|SOC|TOC|UO|OVC)$/.test(p)) return R('oven', a, b || 84, 24);
  if (/^(WP|PC|T|U|UC|TP|P|TC|PT|WPC)$/.test(p)) return R('tall', a, b || 84, k || 24);
  if (/^(W|RW|WR|R|DW|WC)$/.test(p)) return n.length >= 3 ? R('wall', a, b, k || 12) : none;
  if (/^(B|BB|BR)$/.test(p)) return R('base', a, 34.5, 24);
  if (/^(BFD|BFH|FDB|FHB)$/.test(p)) return R('basefull', a, 34.5, 24);
  return none;
}

let CATALOGS = store.get('catalogs', null) || [];
if (CATALOGS.some((c) => c.sample)) {
  store.set('catalogs_old', CATALOGS);
  CATALOGS = CATALOGS.filter((c) => !c.sample);
}
if (!CATALOGS.some((c) => c.id === 'linecraft'))
  CATALOGS.unshift({
    id: 'linecraft',
    name: 'LineCraft Cabinetry',
    rev: LC_REV,
    items: lineCraftItems(),
  });
/* Newer built-in list: take it over, but keep prices the user typed and items the user added */
{
  const c = CATALOGS.find((c) => c.id === 'linecraft');
  if ((c.rev || 0) < LC_REV) {
    const old = c.items,
      m = new Map(old.map((i) => [i.code, i])),
      gone = new Set(['BDD1830S', 'SAMP', 'TOUCH UP KIT']),
      items = lineCraftItems();
    if (c.rev === 2026)
      for (const i of items) {
        const q = m.get(i.code);
        if (q?.price != null) i.price = q.price;
        if (q?.prices && Object.keys(q.prices).length) i.prices = { ...i.prices, ...q.prices };
        else if (q?.price != null) delete i.prices;
      }
    const has = new Set(items.map((i) => i.code));
    c.items = [...items, ...old.filter((i) => !has.has(i.code) && !gone.has(i.code))];
    c.rev = LC_REV;
  }
}
store.set('catalogs', CATALOGS);
const saveCats = () => store.set('catalogs', CATALOGS);
const activeCat = () => CATALOGS.find((c) => c.id === P?.catalogId) || CATALOGS[0];
const priceMap = () => new Map(activeCat().items.map((i) => [i.code.toUpperCase(), i]));
const priceOf = (i, st = P.style.color) => D.priceIn(i, st);
function setPrice(i, v, st) {
  if (st) {
    i.prices = { ...i.prices };
    if (v == null) delete i.prices[st];
    else i.prices[st] = v;
  } else i.price = v;
}
const hasPrices = (c) =>
  c.items.some((i) => i.price != null || (i.prices && Object.keys(i.prices).length));
const ncode = (t) =>
  String(t || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
function codeFinder(cat) {
  const m = new Map(),
    n = {};
  for (const i of cat.items) {
    m.set(ncode(i.code), i);
    const b = i.code.split('-')[0];
    if (b !== i.code) (n[ncode(b)] ??= []).push(i);
  }
  for (const k in n) if (n[k].length === 1 && !m.has(k)) m.set(k, n[k][0]);
  return (code) => {
    const c = ncode(code);
    if (m.has(c)) return [m.get(c), null];
    let q = c.match(/^(SW|SD|SG|SE)(.+)$/);
    if (q && m.has(q[2])) return [m.get(q[2]), q[1]];
    q = c.match(/^(.+)(SW|SD|SG|SE)$/);
    return q && m.has(q[1]) ? [m.get(q[1]), q[2]] : [null, null];
  };
}
/* v5: rooms of any shape (room.pts), inner walls, notes, countertop sizes */
function migrate(p) {
  M.renew(p.items);
  if (p.v === 5) return p;
  p = migrate4(p);
  p.v = 5;
  p.walls ??= [];
  p.notes ??= [];
  p.opts.ctO ??= 1.5;
  p.opts.ctT ??= 1.5;
  return p;
}
function migrate4(p) {
  if (p.v === 4) return p;
  p.v = 4;
  if (p.name === '\u00d6rnek mutfak') p.name = 'Sample kitchen';
  p.room.top ??= 84;
  p.style.door = 'shaker';
  p.style.color =
    { white: 'SW', gray: 'SD', sage: 'SE', oak: 'SG', walnut: 'SG' }[p.style.color] ||
    (/^S[WDGE]$/.test(p.style.color) ? p.style.color : 'SW');
  if (!CATALOGS.some((c) => c.id === p.catalogId)) p.catalogId = 'linecraft';
  if (p.catalogId !== 'linecraft') return p;
  const m = new Map(CATALOGS.find((c) => c.id === 'linecraft').items.map((i) => [i.code, i]));
  const nn = (c) =>
    /^TCO/.test(c)
      ? c.replace('TCO', 'TCK')
      : m.has(c)
        ? c
        : c
            .replace(/^LS(\d\d)$/, 'LSB$1')
            .replace(/^WDC/, 'DCW')
            .replace(/^DB(\d\d)$/, 'DB$1-3')
            .replace(/^BBC42$/, 'BBC42-45')
            .replace(/^BWB18$/, 'TCK18-2')
            .replace(/^BDD1830S$/, 'BDD1830')
            .replace(/^WP(\d{4})$/, 'PC$1')
            .replace(/^WGD(\d{4})$/, 'W$1GD')
            .replace(/^W9(\d\d)$/, 'W09$1')
            .replace(/^B9$/, 'B09FH')
            .replace(/^[BW]F3\d*$/, 'WF342')
            .replace(/^REP2484$/, 'RRP9630-3/4');
  for (const i of p.items) {
    if (i.src !== 'cab') continue;
    const c = m.get(nn(i.code));
    if (c && c.w === i.w)
      Object.assign(i, { code: c.code, name: c.name, tr: '', type: c.type, cfg: c.cfg });
  }
  for (const e of p.extras)
    e.code = { CM8: 'CM', SAMP: 'SAMP-DO', 'TOUCH UP KIT': 'TUK' }[e.code] || e.code;
  return p;
}

/* ========== Proje ========== */
const STYLE = {
  /* the doors as measured in photos of the real cabinets, next to the white one */
  color: [
    ['SW', 'Shaker White (SW)', '#f4f5f6'],
    ['SD', 'Shaker Dove (SD)', '#edebe5'],
    ['SG', 'Shaker Grain (SG)', '#a67e5e'],
    ['SE', 'Shaker Evergreen (SE)', '#989d90'],
  ],
  /* a fourth entry is the group on the buttons; the first choice stands in for one that is gone */
  counter: [
    ['quartz', ['Beyaz kuvars', 'White quartz'], '#ebeae6', 'White'],
    [
      'marble',
      ['Mermer', 'Marble'],
      'linear-gradient(120deg,#f2f1ee 45%,#aeb0b3 50%,#f2f1ee 56%)',
      'White',
    ],
    ['softvein', 'White, soft gray veins', '#eeedea', 'White'],
    ['goldvein', 'White, gold veins', '#efe6d6', 'White'],
    ['sagequartzite', 'Quartzite, gray and sage layers', '#d3d3c9', 'White'],
    ['whitegranite', 'White and gray granite', '#c6c5c2', 'White'],
    ['quartzite', 'Warm quartzite', '#e2d5c0', 'Warm and wood'],
    ['beigegranite', 'Beige granite', '#c4a57c', 'Warm and wood'],
    ['butcher', ['Ahşap tezgâh', 'Butcher block'], '#b98550', 'Warm and wood'],
    ['walnut', 'Walnut block', '#6d4a31', 'Warm and wood'],
    ['lightgray', 'Light gray quartz', '#b5b7b8', 'Gray and black'],
    ['concrete', 'Concrete look', '#999793', 'Gray and black'],
    ['soapstone', 'Soapstone look', '#4e5655', 'Gray and black'],
    ['granite', ['Siyah granit', 'Black granite'], '#2a2b2d', 'Gray and black'],
    ['blackvein', 'Black, white veins', '#1e1e20', 'Gray and black'],
  ],
  handle: Object.entries(HD.FINISHES).map(([k, f]) => [k, f.name, f.swatch]),
  /* the shape; optional in P.style, as older designs do not have it */
  hshape: Object.entries(HD.SHAPES).map(([k, q]) => [k, q.name]),
  floor: [
    ['oak', ['Meşe', 'Oak'], '#c4a27a', 'Wood'],
    ['whiteoak', 'Light white oak', '#d9c8ad', 'Wood'],
    ['natural', 'Natural oak', '#d2a75f', 'Wood'],
    ['honey', 'Honey oak', '#b4803f', 'Wood'],
    ['brownoak', 'Mid-brown oak', '#957454', 'Wood'],
    ['grayoak', 'Gray oak', '#a9a49c', 'Wood'],
    ['walnut', 'Walnut', '#77503a', 'Wood'],
    ['dark', ['Koyu ahşap', 'Dark wood'], '#6a4a34', 'Wood'],
    ['herringoak', 'Herringbone oak', '#bd9d72', 'Wood'],
    ['tile', ['Seramik', 'Tile'], '#d3d2cd', 'Tile and concrete'],
    ...Object.entries(TL.PATTERNS.floor)
      .slice(1)
      .map(([k, p]) => [k, p.name, '#d3d2cd', 'Tile and concrete']),
    ['concrete', ['Beton', 'Concrete'], '#a4a5a3', 'Tile and concrete'],
  ],
  paint: PAINTS,
  splash: [
    ['none', ['Yok', 'None']],
    ...Object.entries(TL.PATTERNS.splash).map(([k, p]) => [k, p.name]),
    ['slab', ['Tezgâhla aynı', 'Same as counter']],
    [B.STRIP, '4" countertop'],
  ],
};
const STYLE_L = {
  color: 'Cabinet color',
  counter: ['Tezgâh', 'Countertop'],
  handle: ['Kulp', 'Handles'],
  hshape: 'Handle shape',
  floor: ['Zemin', 'Floor'],
  paint: ['Duvar', 'Wall paint'],
  splash: ['Tezgâh arası', 'Backsplash'],
};
const isDoor = (v) => STYLE.color.some((x) => x[0] === v),
  doorName = (v) => STYLE.color.find((x) => x[0] === v)[1];
const finish = () => doorName(P.style.color);
/* The door style of a cabinet, panel or molding: its own, or that of the kitchen. A molding without
   its own takes the style of the cabinets it runs along. */
function doorOf(i) {
  if (isDoor(i.color)) return i.color;
  if (!M.isMold(i)) return P.style.color;
  const at = (key) => P.items.find((q) => q.id === key.split(':')[0]);
  let c;
  if (i.on) {
    const on = i.on.map(at).filter((q) => q);
    c = on.find((q) => !TRIM.has(q.type)) ?? on[0];
  } else if (M.MOLDS[i.code]) {
    const { up, slot } = M.MOLDS[i.code],
      e = D.frontBehind(
        i,
        moldRuns(up ? 'up' : slot).flatMap((r) => r.edges),
      );
    c = e && at(e.key);
  }
  return c ? doorOf(c) : P.style.color;
}
const setDoor = (i, v) => {
  if (v) i.color = v;
  else delete i.color;
};
/* The finishes of a wood hood, their colours in drawings and their names */
const hoodFinish = (i) => WH.finishOf(i, P.style.color, isDoor),
  finishHex = (v) =>
    isColor(v) ? v : WH.isStain(v) ? WH.STAINS[v][1] : STYLE.color.find((x) => x[0] === v)[2],
  finishName = (v) =>
    isColor(v)
      ? (hoodPaint(v)?.[1] ?? `Custom color ${v}`)
      : WH.isStain(v)
        ? `${WH.STAINS[v][0]} stain`
        : doorName(v),
  /* paints that people choose for a hood, by their color; it can be any other too */
  HOOD_PAINTS = ['pure', 'greige', 'slateblue', 'navy', 'sage', 'forest', 'clay', 'softblack'].map(
    paintOf,
  ),
  hoodPaint = (v) => HOOD_PAINTS.find((p) => p[2] === v.toLowerCase());
/* An appliance on the quote; a wood hood also says how it is finished */
function appText(i) {
  if (!WH.isWoodHood(i)) return nm(i);
  const { body, band } = hoodFinish(i),
    trim = band === body ? '' : `, ${WH.trimName(i).toLowerCase()} in ${finishName(band)}`;
  return `${nm(i)}, ${finishName(body)}${trim}`;
}
/* More than one door style on the cabinets: drawings then show the colours */
const twoTone = () => new Set(P.items.filter(isCab).map(doorOf)).size > 1;
const tone = (i) => `style="--tone:${STYLE.color.find((x) => x[0] === doorOf(i))[2]}"`;
/* The cabinets in one piece with cabinet i. Appliances in between do not interrupt the row. */
const rowOf = (i) =>
  D.connected(
    i,
    P.items.filter((q) => isCab(q) || q.src === 'app'),
    worldQuads,
  ).filter(isCab);
/* Built-in choices followed by the user's own photos */
const styles = (k) => [
  ...STYLE[k],
  ...[...MATS.values()]
    .filter((m) => m.kind === k)
    .map((m) => ['u:' + m.id, m.name, `center/cover url(${m.thumb})`, 'Your photos']),
];
const styleOf = (k, v = P.style[k]) =>
  k === 'paint' ? paintOf(v) : styles(k).find((x) => x[0] === v) || STYLE[k][0];
/* A small picture of a tile in its colours, for the buttons */
const tilePics = new Map();
/* The same of a stone of stones.js or the floor of surfaces.js. wide: how many inches of it; N: its pixels */
function stonePic(id, make, [w, h], wide, N) {
  const key = id + N;
  if (!tilePics.has(key)) {
    const c = document.createElement('canvas'),
      g = c.getContext('2d'),
      d = g.createImageData((c.width = N), (c.height = N)),
      at = make(),
      o = [0, 0, 0],
      k = wide / N;
    for (let y = 0, n = 0; y < N; y++)
      for (let x = 0; x < N; x++, n += 4) {
        at((x * k) / w + 0.2, (y * k) / h + 0.2, o);
        for (let q = 0; q < 3; q++) d.data[n + q] = o[q];
        d.data[n + 3] = 255;
      }
    g.putImageData(d, 0, 0);
    tilePics.set(key, `center/cover url(${c.toDataURL()})`);
  }
  return tilePics.get(key);
}
/* What the button of choice x shows: its colour, or a picture of it */
function swatch(k, x, N = 96) {
  if (TL.PATTERNS[k]?.[x[0]]) return tilePic(k, x[0]);
  if (k === 'counter' && STONES[x[0]]) {
    const size = inches(x[0]);
    return stonePic(
      x[0],
      STONES[x[0]].make,
      size,
      size[0] > 60 ? (size[1] > 60 ? 48 : 15) : 9,
      N > 96 ? N : 80,
    );
  }
  if (k === 'floor' && x[0] === 'herringoak')
    return stonePic(x[0], () => herringWood(HERRING_OAK), BOARDS.size, 30, N);
  if (k === 'splash')
    return x[0] === 'none' ? 'var(--panel)' : x[2] || swatch('counter', styleOf('counter'));
  return x[2];
}
/* [group, its choices], in the order of the list */
function grouped(k) {
  const m = new Map();
  for (const x of styles(k)) m.set(x[3] ?? '', [...(m.get(x[3] ?? '') ?? []), x]);
  return [...m];
}
const shapePic = (k) =>
  `<svg class="shp" viewBox="0 0 40 24" aria-hidden="true"><path d="M1 17.5h38"/><path class="on" d="${HD.SHAPES[k].icon}"/></svg>`;
/* The button that opens all choices with their names */
const allBtn = (k) =>
  `<button class="bare all" data-act="choices" data-v="${k}" aria-label="Show all: ${pair(STYLE_L[k]).toLowerCase()}">Show all</button>`;
/* One choice of the kitchen on the right: small buttons in groups */
function styleRow(k) {
  const cur = styleOf(k),
    one = (x) =>
      `<button data-act="style" data-k="${k}" data-v="${x[0]}" class="${x[0] === cur[0] ? 'on' : ''}" ${k === 'hshape' ? '' : `style="background:${swatch(k, x)}"`} title="${esc(pair(x[1]))}" aria-label="${esc(pair(x[1]))}">${k === 'hshape' ? shapePic(x[0]) : ''}</button>`,
    any =
      k === 'paint'
        ? `<div class="sw"><input type="color" class="${isColor(cur[0]) ? 'on' : ''}" data-set="style.paint" value="${cur[2]}" title="Any other color" aria-label="Wall paint: any other"><span class="mut" style="font-size:12.5px">Any other color</span></div>`
        : '',
    head = `<div class="swh"><span><span class="mut">${pair(STYLE_L[k])}:</span> ${esc(pair(cur[1]))}</span>${STYLE[k].length > 5 ? allBtn(k) : ''}</div>`;
  if (k === 'hshape')
    return P.style.handle === 'none'
      ? ''
      : `<div>${head}<div class="sw shapes">${styles(k).map(one).join('')}</div></div>`;
  return k === 'splash'
    ? `<div>${head}<select data-set="style.${k}" aria-label="${pair(STYLE_L[k])}">${styles(k)
        .map((x) => opt(x[0], pair(x[1]), cur[0]))
        .join('')}</select></div>${tileRows(k)}`
    : `<div>${head}<div class="sws">${grouped(k)
        .map(
          ([name, a]) =>
            `<div>${name ? `<small class="mut">${name}</small>` : ''}<div class="sw">${a.map(one).join('')}</div></div>`,
        )
        .join('')}${any}</div></div>${TL.PATTERNS[k] ? tileRows(k) : ''}`;
}
/* All choices of one kind, large and with their names */
function choicesModal(k) {
  const cur = styleOf(k);
  modal(
    `<h2>${pair(STYLE_L[k])}</h2>${grouped(k)
      .map(
        ([name, a]) =>
          `${name ? `<h3 class="chh">${name}</h3>` : ''}<div class="choices">${a
            .map(
              (x) =>
                `<button data-act="pickstyle" data-k="${k}" data-v="${x[0]}" aria-pressed="${x[0] === cur[0]}">${k === 'hshape' ? shapePic(x[0]) : `<i style="background:${swatch(k, x)}"></i>`}<span>${esc(pair(x[1]))}</span></button>`,
            )
            .join('')}</div>`,
      )
      .join(
        '',
      )}<div class="row" style="justify-content:flex-end;margin-top:16px"><button data-act="close">Close</button></div>`,
    true,
  );
}
/* The finishes in words, for the price list and the quote. Only what the kitchen has. */
function finishText() {
  const say = (k) => pair(styleOf(k)[1]),
    tile = TL.tileOf(P.style, 'splash'),
    floor = TL.tileOf(P.style, 'floor'),
    mine = (t, name) => (t?.own ? `${name}, ${TL.colorName(t.tile).toLowerCase()}` : name),
    paint = styleOf('paint');
  return [
    ['Countertop', P.opts.counter ? say('counter') : ''],
    ['Backsplash', P.style.splash === 'none' ? '' : mine(tile, say('splash'))],
    ['Handles', HD.handleName(P.style)],
    ['Floor', mine(floor, say('floor'))],
    ['Wall paint', isColor(paint[0]) ? `${paint[1]} ${paint[2]}` : say('paint')],
  ].filter((q) => q[1]);
}
const finishHTML = () =>
  `<p class="fins">${finishText()
    .map(([k, v]) => `<span>${k}: <b>${esc(v)}</b></span>`)
    .join(' ')}</p>`;
function tilePic(kind, id) {
  const p = TL.tileOf({ ...P.style, [kind]: id }, kind),
    key = [kind, id, p.tile, p.grout].join();
  if (!tilePics.has(key)) tilePics.set(key, tileArea(p, 56, 56, (kind === 'floor' ? 40 : 12) / 56));
  return tilePics.get(key);
}
/* An area of w x h pixels covered with tile p; k: inches in a pixel */
function tileArea(p, w, h, k) {
  const c = document.createElement('canvas'),
    g = c.getContext('2d'),
    o = [];
  c.width = w;
  c.height = h;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      p.at(x * k, y * k, o);
      const two = p.two && Math.round((o[0] + o[1]) / p.two) % 2;
      g.fillStyle = o[2] < k * 0.7 ? p.grout : two ? p.other : p.tile;
      g.fillRect(x, y, 1, 1);
    }
  return `center/cover url(${c.toDataURL()})`;
}
const groutOpts = (kind) => {
  const v = P.style[TL.KEYS[kind].grout] || '';
  return opt('', 'Automatic', v) + TL.GROUTS.map(([c, n]) => opt(c, n, v)).join('');
};
/* The colours of the tile on the 'splash' or the 'floor', on the right */
function tileRows(kind) {
  const p = TL.tileOf(P.style, kind);
  if (!p) return '';
  const { tile, grout } = TL.KEYS[kind],
    where = kind === 'floor' ? 'Floor tile' : 'Tile',
    name = TL.colorName(p.tile),
    mine = !TL.COLORS.some((c) => c[0] === p.tile);
  return `<div><div style="font-size:13px;margin-bottom:5px"><span class="mut">${where} color:</span> ${name}</div><div class="sw">${TL.COLORS.map(([c, n]) => `<button data-act="style" data-k="${tile}" data-v="${c}" class="${c === p.tile ? 'on' : ''}" style="background:${c}" title="${n}" aria-label="${where} color: ${n}"></button>`).join('')}<input type="color" class="${mine ? 'on' : ''}" data-set="style.${tile}" value="${p.tile}" title="Any other color" aria-label="${where} color: any other"></div><label class="row" style="margin-top:8px"><span class="mut" style="font-size:13px">Grout</span><select data-set="style.${grout}" aria-label="${kind === 'floor' ? 'Floor grout' : 'Grout'}">${groutOpts(kind)}</select></label></div>`;
}
/* The same on the Surfaces tab */
function tileTools(kind) {
  const p = TL.tileOf(P.style, kind);
  if (!p) return '';
  const { tile, grout } = TL.KEYS[kind],
    mine = !TL.COLORS.some((c) => c[0] === p.tile);
  return (
    usel(
      'Color',
      `data-set="style.${tile}"`,
      TL.COLORS.map(([c, n]) => opt(c, n, p.tile)).join('') +
        (mine ? opt(p.tile, TL.colorName(p.tile), p.tile) : ''),
    ) + usel('Grout', `data-set="style.${grout}"`, groutOpts(kind))
  );
}
function blank(name) {
  return {
    id: uid(),
    v: 5,
    name: name || 'New project',
    customer: '',
    address: '',
    room: { w: 144, d: 120, h: 96, top: 84 },
    items: [],
    walls: [],
    notes: [],
    extras: [],
    catalogId: typeof P !== 'undefined' && P ? P.catalogId : CATALOGS[0].id,
    style: {
      door: 'shaker',
      color: 'SW',
      counter: 'quartz',
      handle: 'black',
      floor: 'oak',
      paint: 'white',
      splash: 'subway',
    },
    opts: { counter: true, toe: true, crown: false, ctO: 1.5, ctT: 1.5 },
    price: {
      styleUp: 0,
      mult: 1,
      markup: 0,
      tax: 0,
      counter: 0,
      splash: 0,
      disc: 0,
      delivery: 0,
      install: 0,
    },
    updated: Date.now(),
  };
}
function zDefault(c) {
  const top = P.room.top || 84,
    up = c.h >= 29 ? 54 : top - c.h;
  if (WH.isWoodHood(c)) return WH.standing(P.room.h).z;
  if (c.type === 'hood') return Math.max(60, P.room.h - c.h);
  if (c.type === 'micro') return top - 31.5;
  if (c.type === 'window') return 80 - c.h;
  if (c.type === 'top') return 34.5;
  if (c.type === 'ctd') return 36;
  if (c.type === 'knee') return 34.5 - c.h;
  if (c.type === 'shelf') return 56;
  if (c.type === 'decor') return /^W/i.test(c.code) ? up : /^B/i.test(c.code) ? 4.75 : 0;
  return UPPER.has(c.type) ? up : 0;
}
/* Trim is ordered in stock sizes and cut on site: this is the size it is drawn at */
function cutSize(c) {
  const top = Math.min(P.room.top || 84, P.room.h);
  if (c.type === 'filler' && c.d < 1)
    return c.h > 90 ? { w: c.w, h: top, d: 24 } : { w: c.w, h: 34.5, d: 24 };
  if (c.type === 'panel' && c.h > 60) return { w: c.w, h: top, d: c.d };
  if (c.type === 'backpanel') return { w: c.w, h: 34.5, d: c.d };
  if (c.type === 'post') return { w: c.w, h: 34.5, d: c.d };
  if (c.type === 'knee') return { w: 30, h: c.h, d: c.d };
  if (c.type === 'decor' && c.h > 80) return { w: c.w, h: Math.min(c.h, top), d: c.d };
  if (WH.isWoodHood(c)) return { w: c.w, h: WH.standing(P.room.h).h, d: c.d };
  return { w: c.w, h: c.h, d: c.d };
}
function make(c, x, y, rot, z) {
  return {
    id: uid(),
    src: c.src || 'cab',
    code: c.code,
    name: c.name,
    tr: c.tr || '',
    type: c.type,
    cfg: c.cfg,
    ...(c.hood && { hood: c.hood }),
    ...(c.band && { band: c.band }),
    ...cutSize(c),
    x,
    y,
    rot: rot || 0,
    z: z ?? zDefault(c),
    hinge: 'L',
    price: null,
    note: '',
  };
}
function demo() {
  P = blank('Sample kitchen');
  P.catalogId = 'linecraft';
  P.room = { w: 156, d: 150, h: 96, top: 84 };
  P.style.color = 'SE';
  P.style.counter = 'marble';
  P.style.handle = 'brass';
  const lc = CATALOGS.find((c) => c.id === 'linecraft').items,
    c = (k) => [...lc, ...APPL, ...OPENS].find((i) => i.code === k),
    a = (k, x, y, r, z) => {
      if (!c(k)) return {};
      const i = make(c(k), x, y, r, z);
      P.items.push(i);
      return i;
    };
  a('LSB36', 18, 18, 0);
  a('B18', 45, 12, 0);
  a('RANGE30', 69, 13, 0);
  a('DB18-3', 93, 12, 0);
  a('B18', 111, 12, 0).hinge = 'R';
  a('REF36', 138, 15, 0);
  a('DW24', 12, 48, 270);
  a('SB36', 12, 78, 270);
  a('B15', 12, 103.5, 270);
  a('DCW2430', 12, 12, 0);
  a('W3030', 39, 6, 0);
  a('HOOD30', 69, 10, 0, 66);
  a('W3630', 102, 6, 0);
  a('W361224', 138, 12, 0, 72);
  a('W3630', 6, 42, 270);
  a('W1530', 6, 103.5, 270);
  const w = a('WIN30', -2.25, 78, 270, 44);
  w.w = 28;
  a('DB30-3', 75, 86, 180);
  a('DB30-3', 105, 86, 180);
  a('DOOR32', 122, 152.25, 180);
  return P;
}
var P = null;
{
  const last = store.get('last', null),
    all = store.get('projects', {});
  P = last && all[last] ? migrate(all[last]) : demo();
}
let main = null;
const ui = {
  view: 'plan',
  cat: 'base',
  q: '',
  /* the selected item; `more` are the others when several are selected. A new sel ends the group. */
  get sel() {
    return main;
  },
  set sel(id) {
    if (id !== main) this.grip = null;
    main = id;
    this.more = [];
  },
  more: [],
  layer: 'all',
  wall: 's0',
  placing: null,
  vb: null,
  ghost: null,
  tab: 'home',
  tool: null,
  wsel: null,
  nsel: null,
  tsel: null,
  over: null,
  /* the selected molding while its ends can be dragged */
  grip: null,
  /* the part of the selected molding that was right-clicked, { id, leg, s } (moldparts.js) */
  part: null,
  /* 'point' or 'line': the next click on the selected molding puts it there */
  aim: null,
  /* a line that goes on from a molding and follows the pointer */
  line: null,
  crown: 'CM',
  /* how far the button opens doors */
  angle: 90,
  px: 0.2,
  step: 15,
  shape: { w: 144, d: 120 },
  win: { w: 36, h: 42, z: 38 },
  door: { w: 32, h: 80 },
  top: { w: 48, d: 25.5 },
  bar: { h: 42, d: 16 },
  by: '1"',
};
const undoS = [],
  redoS = [];
let snap0 = JSON.stringify(P);
function save() {
  P.updated = Date.now();
  const a = store.get('projects', {});
  a[P.id] = P;
  const ok = store.set('projects', a);
  store.set('last', P.id);
  return ok;
}
function followMolds() {
  const lines = MP.carry(P.items);
  if (P.items.some((i) => M.isMold(i) && i.on)) {
    const rows = (slot) => moldRows(slot),
      done = new Set();
    P.items = MP.followPieces(P.items, rows, alongRun, newPiece, done);
    P.items = M.follow(P.items, rows, alongRun, newPiece, uprightOf, done);
  }
  lines(P.items);
  P.items = MP.meet(P.items);
}
const newPiece = (m) => ({ ...m, id: uid() });
/* The outside walls were deleted: the room is the floor between the walls that were drawn */
const freeRoom = () => !!P.room.free && !!P.room.pts?.every((q) => q.open);
/* free: true until the drawn walls have a floor with everything on it, then 'walls': from there on the
   floor always goes with the walls, also when a cabinet stays behind */
const floorNow = () => G.roomOfWalls(P, isOpening, P.room.free === 'walls');
function followWalls() {
  if (!freeRoom()) return;
  const p = floorNow();
  P.room.free = p ? 'walls' : true;
  if (!p) return;
  P.room.pts = p;
  tidyRoom();
}
/* Walls are on their own: only their windows and doors go with them, cabinets stay where they are */
const onWalls = () =>
  G.attach({ ...P, items: P.items.filter(isOpening) }, isOpening).map((a) => ({
    ...a,
    at: [a.i.x, a.i.y],
  }));
/* A corner was pulled: windows and doors stay where they were, in the new place of their wall */
function stayPut(list) {
  const F = new Map(faces().map((f) => [f.key, f]));
  G.reattach(
    P,
    list.map((a) => (F.has(a.key) ? { ...a, s: G.along(F.get(a.key), ...a.at) } : a)),
  );
}
function commit() {
  keepAutos();
  ui.part = ui.aim = null;
  followWalls();
  followMolds();
  tidyJoins();
  pickLeft();
  const s = JSON.stringify(P);
  if (s !== snap0) {
    undoS.push(snap0);
    if (undoS.length > 80) undoS.shift();
    redoS.length = 0;
  }
  const ok = save();
  snap0 = JSON.stringify(P);
  render();
  stockNews();
  return ok;
}
function travel(a, b) {
  if (!a.length) return;
  b.push(snap0);
  const room = JSON.stringify(P.room);
  P = JSON.parse(a.pop());
  autos = null;
  if (JSON.stringify(P.room) !== room) ui.vb = null;
  ui.wsel = ui.nsel = ui.tool = null;
  if (ui.line) stopLine();
  snap0 = JSON.stringify(P);
  pickLeft();
  save();
  render();
  used = usedNow();
}
function openProject(p) {
  P = migrate(p);
  autos = null;
  ui.sel = ui.wsel = ui.nsel = ui.tsel = ui.tool = null;
  ui.vb = null;
  undoS.length = redoS.length = 0;
  save();
  snap0 = JSON.stringify(P);
  K.view?.reset();
  render();
  used = usedNow();
}

/* ========== Geometri (inç; x sağa, y arkadan öne) ========== */
/* Most rooms are plain rectangles. They keep their own, older rules below. */
const simple = () => !P.room.pts && !P.walls.length;
const faces = () => G.faces(P);
const solid = () => faces().filter((f) => !f.open);
function localRects(i) {
  const w = i.w / 2,
    d = i.d / 2;
  if (isCorner(i)) {
    const l = legOf(i);
    return [
      [-w, -d, w, -d + l],
      [-w, -d + l, -w + l, d],
    ];
  }
  if (OPEN.has(i.type)) return [[-w, -d, w, d + 0.5]];
  return [[-w, -d, w, d]];
}
const worldRects = (i) =>
  localRects(i).map(([a, b, c, e]) => {
    const p = toWorld(i, a, b),
      q = toWorld(i, c, e);
    return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])];
  });
const worldQuads = (i) =>
  localRects(i).map(([a, b, c, e]) =>
    [
      [a, b],
      [c, b],
      [c, e],
      [a, e],
    ].map((q) => toWorld(i, ...q)),
  );
/* ----- Moldings: what they run along ----- */
const cornerKind = (i) => (LTYPE[i.type] ? 'L' : DTYPE[i.type] ? 'D' : null);
const edgesOf = (i) => M.frontEdges(i, cornerKind(i), legOf(i));
/* The highest place of a cabinet that still gets the moldings on the floor */
const RAISED = 6;
/* Rows of cabinet fronts for one kind of molding: crown, rail (light rail), toe, base, round, or
   'up' for pieces that stand upright */
function moldRuns(slot) {
  const E = [],
    top = slot === 'crown',
    rail = slot === 'rail',
    floor = !top && !rail && slot !== 'up';
  for (const i of P.items) {
    if (!isCab(i) || i.type === 'shelf' || THIN.has(i.type)) continue;
    const soft = TRIM.has(i.type),
      high = UPPER.has(i.type) || i.z >= 36,
      /* a wall cabinet just above the floor, such as the back of an island: the molding covers the gap */
      raised = i.z > 0 && i.z <= RAISED,
      z = top ? topOf(i) : floor ? 0 : i.z;
    if (
      top
        ? !(high || TALLT.has(i.type) || (soft && topOf(i) > 60))
        : rail
          ? !high || i.type === 'ctd'
          : floor && !raised && (i.z > 0 || (!soft && !toeLen(i)))
    )
      continue;
    const foot = i.z === 0 && !soft ? 4.5 : 0,
      /* an upright piece also belongs on the joint between two styles */
      style = slot === 'up' ? null : doorOf(i);
    for (const e of edgesOf(i))
      E.push({ ...e, z, soft, style, low: i.z, foot: i.z + foot, top: topOf(i) });
  }
  return M.moldingRuns(E);
}
/* The same rows, without the fronts of a molding that keeps to a part of its row. m: one that is not
   saved yet, or is on the pointer. */
const moldRows = (slot, m) =>
  AM.rowsOf(moldRuns(slot), [
    ...P.items.filter((q) => M.isMold(q) && M.MOLDS[q.code]?.slot === slot),
    ...(m ? [m] : []),
  ]);
/* ----- Toe kicks and crowns that go on by themselves (automolds.js) ----- */
/* Inches of toe kick or crown that the price list counts for cabinet i when it goes on by itself */
const autoLen = (i, slot) =>
  slot === 'toe' ? toeLen(i) : crowned(i) ? (isCorner(i) ? 17 : i.w) : 0;
/* A saved molding of this kind is on front e of cabinet i */
const moldedAt = (i, e, slot) =>
  P.items.some(
    (m) =>
      M.isMold(m) &&
      Math.abs(slot === 'crown' ? m.z - topOf(i) : m.z) < 6 &&
      M.covers(m, [e], slot),
  );
/* The same length for only those fronts that have no molding and from which none was taken off */
function autoLeft(i, slot) {
  const all = autoLen(i, slot);
  if (!all) return 0;
  const E = edgesOf(i);
  return (
    (all * E.filter((e, n) => !AM.isBare(i, slot, n) && !moldedAt(i, e, slot)).length) / E.length
  );
}
/* What autoMolds() found, for which design, and how each piece was then: a piece that is dragged or
   changed on the right is changed here, and commit() then saves it */
let autos = null;
/* An automatic piece and the saved one it became, both ways: undo and redo keep it selected */
const twins = new Map();
/* The automatic pieces, as moldings that are drawn and can be selected like any other. They are not in
   P.items: only the first change puts one there. */
function autoMolds() {
  if (!P.opts.toe && !P.opts.crown) return [];
  const key = JSON.stringify([P.items, P.walls, P.room, P.opts, P.style.color, P.catalogId]);
  if (autos?.key === key) return autos.list;
  const byId = new Map(P.items.map((i) => [i.id, i])),
    list = Object.entries(AM.AUTO)
      .filter(([slot]) => P.opts[slot])
      .flatMap(([slot, code]) => {
        const c = activeCat()?.items.find((q) => q.code === code) ?? { code, name: code },
          at = (e) => {
            const [id, n] = AM.frontOf(e.key);
            return [byId.get(id), n];
          };
        return AM.autoRuns(
          moldRuns(slot),
          (e) => {
            const [i, n] = at(e);
            return autoLen(i, slot) > 0 && !AM.isBare(i, slot, n);
          },
          (e) => moldedAt(at(e)[0], e, slot),
        ).map((r) => ({ ...newMold(c), ...alongRun(code, r), id: AM.autoId(slot, r.keys) }));
      });
  autos = { key, list, was: list.map((m) => JSON.stringify(m)) };
  return list;
}
/* From now on nothing goes on by itself at the fronts with these keys */
function bareFronts(keys, slot) {
  for (const k of keys) {
    const [id, n] = AM.frontOf(k),
      i = P.items.find((q) => q.id === id);
    if (i && !TRIM.has(i.type)) AM.setBare(i, slot, n, true);
  }
}
/* The user takes molding m away from its cabinets: no automatic one comes in its place */
function leaveFronts(m) {
  const slot = M.MOLDS[m.code]?.slot;
  if (!AM.AUTO[slot] || !P.opts[slot]) return;
  bareFronts(
    m.on ??
      P.items
        .filter((i) => isCab(i) && Math.abs(slot === 'crown' ? m.z - topOf(i) : m.z) < 6)
        .flatMap(edgesOf)
        .filter((e) => M.covers(m, [e], slot))
        .map((e) => e.key),
    slot,
  );
}
/* Automatic pieces that the user changed become normal moldings */
function keepAutos() {
  const { list = [], was = [] } = autos || {};
  autos = null;
  list.forEach((m, k) => {
    if (JSON.stringify(m) === was[k]) return;
    const id = uid(),
      grip = ui.grip === m.id;
    twins.set(id, m.id).set(m.id, id);
    leaveFronts(JSON.parse(was[k]));
    if (isSel(m.id)) pick(selIds().map((q) => (q === m.id ? id : q)));
    if (grip) ui.grip = id;
    addMold({ ...m, id });
  });
}
/* What a wood hood takes up from z to z + h: a crown ends at a box, and goes on around the end of its
   cabinet beside a chimney */
function hoodQuads(i, z, h) {
  const s = WH.isWoodHood(i) && WH.sizeAt(i, z - i.z, z + h - i.z);
  if (!s) return [];
  const [x, y] = toWorld(i, 0, (s.d - i.d) / 2);
  return worldQuads({ ...i, ...s, x, y });
}
/* The switch is on again: every front that has no molding of this kind gets one */
function allAutos(slot) {
  P.items = MP.whole(P.items, slot, moldRuns(slot), AM.AUTO[slot]);
  const has = P.items.filter((m) => M.isMold(m) && M.MOLDS[m.code]?.slot === slot);
  for (const i of P.items.filter((q) => q.bare))
    edgesOf(i).forEach((e, n) => {
      const near = (m) => Math.abs(slot === 'crown' ? m.z - topOf(i) : m.z) < 6;
      /* not where a loose piece reaches: there would be two on top of each other */
      if (!has.some((m) => near(m) && AM.overlapOn(m, e) > 0.5)) AM.setBare(i, slot, n, false);
    });
}
/* A place next to a cabinet that something covers, at heights from z to z + h */
function blockedAt(z, h, skip = []) {
  const at = { z, h },
    Q = P.items
      .filter(
        (i) =>
          !OPEN.has(i.type) &&
          !M.isMold(i) &&
          !['top', 'hood'].includes(i.type) &&
          !skip.includes(i.id) &&
          zHit(at, i),
      )
      .flatMap(worldQuads)
      .concat(P.items.flatMap((i) => hoodQuads(i, z, h)))
      .concat(P.walls.map((w) => G.wallQuad(w, P.walls)))
      .map((q) => q.map(([x, y]) => ({ x, y }))),
    floors = [G.outline(P.room), ...G.wallFloors(P)];
  return (x, y) => !floors.some((p) => G.inside(p, x, y)) || Q.some((q) => G.inside(q, x, y));
}
function alongRun(code, r) {
  const m = M.MOLDS[code],
    at = M.alongRun(code, r, {
      ceiling: P.room.h,
      /* just below the top of the cabinets, or just above their bottom */
      blocked: blockedAt(
        m.slot === 'crown' ? r.z - 3 : r.z + 1,
        /* next to a cabinet above the floor others can be above the floor too */
        m.slot === 'crown' || m.slot === 'rail' ? 2 : Math.max(2, ...r.edges.map((e) => e.low + 1)),
      ),
    });
  return { ...at, part: r.part };
}
/* What stands around the cabinets, for upright pieces. taken: next to the front e, near its top or bottom */
function around() {
  const at = new Map(),
    look = (z) => at.get(z) ?? at.set(z, blockedAt(z, 2)).get(z),
    walls = P.walls.map((w) => G.wallQuad(w, P.walls).map(([x, y]) => ({ x, y }))),
    floors = [G.outline(P.room), ...G.wallFloors(P)];
  return {
    taken: (x, y, e) => look(e.foot + 1)(x, y) || look(e.top - 3)(x, y),
    wall: (x, y) => !floors.some((p) => G.inside(p, x, y)) || walls.some((q) => G.inside(q, x, y)),
  };
}
const samePlace = (m, u) => m.side === u.side && m.on?.[0] === u.on[0];
/* Where the upright piece m stands on its cabinet now; null when that place is gone */
function uprightOf(m) {
  const u = M.uprightPlaces(m.code, moldRuns('up'), around()).find((q) => samePlace(m, q));
  return u ? M.standing(u) : null;
}
/* Where molding m goes when it is held at (x, y): along the cabinets there, or free */
function moldAt(m, x, y) {
  const k = M.MOLDS[m.code];
  if (!k) return { x, y };
  if (k.up) {
    const u = M.uprightAt(m.code, moldRuns('up'), x, y, 14, around());
    if (u) return M.tallTo(u, samePlace(m, u) ? m.cut : undefined);
  } else {
    const r = M.nearestRun(moldRows(k.slot, m), x, y);
    if (r) {
      const all = alongRun(m.code, r);
      /* one of several pieces stays where it is on its own row */
      if (MP.isPiece(m) && r.keys.some((k) => m.on.includes(k))) {
        const at = MP.pieceAt(r, all, m);
        return at ? M.cutTo(at, m.cut) : {};
      }
      return {
        ...M.cutTo(all, m.on?.join() === r.keys.join() ? m.cut : undefined),
        ...(MP.isPiece(m) || m.line ? { from: undefined, to: undefined, side: undefined } : {}),
        ...(m.line ? { line: undefined } : {}),
      };
    }
  }
  return {
    from: undefined,
    to: undefined,
    x: Math.round(x * 4) / 4,
    y: Math.round(y * 4) / 4,
    on: undefined,
    side: undefined,
    cut: undefined,
    part: undefined,
    rl: 0,
    rr: 0,
    tl: 0,
    tr: 0,
  };
}
/* From now on it no longer follows cabinets */
function setLoose(i) {
  if (P.items.includes(i) && M.isMold(i)) leaveFronts(i);
  delete i.on;
  delete i.part;
  delete i.side;
  delete i.cut;
  delete i.from;
  delete i.to;
}
/* The molding along its whole row, without what the user cut off; null when it follows no cabinets */
function wholeMold(i) {
  if (i.on && M.MOLDS[i.code]?.up) return uprightOf(i);
  if (!i.on) return null;
  const R = moldRows(M.MOLDS[i.code]?.slot, i);
  if (MP.isPiece(i)) {
    const r = MP.rowOf(i, R);
    return r && MP.pieceAt(r, alongRun(i.code, r), i);
  }
  const r = R.find((q) => q.keys.join() === i.on.join());
  return r ? alongRun(i.code, r) : null;
}
/* The ends of cabinets along molding i, and the walls it runs into (lo, hi), measured along it from its
   middle; back: how far it is to the wall behind it */
function moldStops(i) {
  const u = [G.cosd(i.rot), G.sind(i.rot)],
    along = ([x, y]) => (x - i.x) * u[0] + (y - i.y) * u[1],
    beside = ([x, y]) => Math.abs((y - i.y) * u[0] - (x - i.x) * u[1]),
    at = P.items
      .filter((q) => isCab(q) && q.type !== 'shelf')
      .flatMap(edgesOf)
      .filter((e) => sameRot(e.rot, i.rot) && beside(e.a) < 6)
      .flatMap((e) => [along(e.a), along(e.b)]);
  let lo = -Infinity,
    hi = Infinity;
  for (const f of solid()) {
    const n = u[0] * f.n[0] + u[1] * f.n[1];
    if (Math.abs(n) < 0.1) continue;
    const s = ((f.c[0] - i.x) * f.n[0] + (f.c[1] - i.y) * f.n[1]) / n,
      a = G.along(f, i.x + u[0] * s, i.y + u[1] * s);
    if (a < -0.1 || a > f.len + 0.1) continue;
    if (n < 0 && s > i.w / 2 - 0.5) hi = Math.min(hi, s);
    if (n > 0 && s < 0.5 - i.w / 2) lo = Math.max(lo, s);
  }
  /* the pieces of one molding do not go over each other */
  for (const q of P.items) {
    if (q === i || !M.isMold(q) || !(MP.isPiece(i) || MP.isPiece(q))) continue;
    if (M.MOLDS[q.code]?.slot !== M.MOLDS[i.code]?.slot || !sameRot(q.rot, i.rot)) continue;
    if (Math.abs(q.z - i.z) > 0.1 || beside([q.x, q.y]) > 1) continue;
    const s = along([q.x, q.y]);
    if (s > 0) hi = Math.min(hi, s - q.w / 2);
    else lo = Math.max(lo, s + q.w / 2);
  }
  return { at, lo, hi, back: GAP.wallGaps(i, faces()).b ?? 120 };
}
const newMold = (c) => {
  const k = M.MOLDS[c.code],
    top = P.room.top || 84;
  return {
    ...make({ ...c, src: 'mold', type: 'molding', cfg: undefined }, 0, 0, 0, 0),
    w: k.up ? k.w : 96,
    d: k.d,
    h: k.up ? 30 : k.h,
    z: k.slot === 'crown' ? top : k.slot === 'rail' ? 52 : 0,
  };
};
/* A new molding takes the place of the same kind that was there */
function addMold(m) {
  const slot = M.MOLDS[m.code]?.slot,
    /* a whole one takes the place of all pieces on its row */
    piece = (q) =>
      m.on &&
      !MP.isPiece(m) &&
      MP.isPiece(q) &&
      M.MOLDS[q.code]?.slot === slot &&
      q.on?.some((k) => m.on.includes(k));
  P.items = P.items.filter(
    (q) => !(M.isMold(q) && q.id !== m.id && (M.sameSpot(q, m) || piece(q))),
  );
  P.items.push(m);
}
/* The cabinet at (x, y) that can hold this accessory; else any cabinet there */
function holderAt(code, x, y) {
  const a = P.items
    .filter(
      (i) =>
        isCab(i) &&
        !TRIM.has(i.type) &&
        worldQuads(i).some((q) =>
          G.inside(
            q.map(([x, y]) => ({ x, y })),
            x,
            y,
          ),
        ),
    )
    .sort((p, q) => q.z - p.z);
  return a.find((i) => M.holds(i, code)) ?? a[0];
}
const accSize = (code) => {
  const { w = 12, h = 3, d = 12 } = activeCat().items.find((i) => i.code === code) || {};
  return { w, h, d };
};
const accBoxes = (i) => (i.acc?.length ? M.accessoryBoxes(i, accSize) : []);
/* Lists on a cabinet are replaced, never changed in place: a copied cabinet shares them */
function setAcc(i, code, n) {
  const a = (i.acc || []).filter((q) => q.code !== code || n > 0),
    k = a.findIndex((q) => q.code === code);
  i.acc = k < 0 ? (n > 0 ? [...a, { code, q: n }] : a) : a.with(k, { code, q: n });
  if (!i.acc.length) {
    delete i.acc;
    delete i.show;
  }
}
const accCount = (i, code) => i.acc?.find((a) => a.code === code)?.q || 0;
const zHit = (a, b) => a.z < b.z + b.h - 0.2 && b.z < a.z + a.h - 0.2;
function conflicts() {
  if (!simple() || P.items.some((i) => i.rot % 90 && !M.isMold(i))) return conflictsAny();
  const bad = new Set(),
    I = P.items.filter((i) => !M.isMold(i)),
    R = I.map(worldRects),
    E = 0.2;
  I.forEach((a, i) => {
    if (!OPEN.has(a.type)) {
      const b = box(a);
      if (
        b.x0 < -E ||
        b.y0 < -E ||
        b.x1 > P.room.w + E ||
        b.y1 > P.room.d + E ||
        a.z + a.h > P.room.h + E
      )
        bad.add(a.id);
    }
    for (let j = i + 1; j < I.length; j++) {
      const b = I[j];
      if (!zHit(a, b)) continue;
      if (
        R[i].some((r) =>
          R[j].some(
            (s) => r[0] < s[2] - E && s[0] < r[2] - E && r[1] < s[3] - E && s[1] < r[3] - E,
          ),
        )
      ) {
        bad.add(a.id);
        bad.add(b.id);
      }
    }
  });
  return bad;
}
/* The same checks for walls and cabinets at any angle */
function conflictsAny() {
  const bad = new Set(),
    E = 0.2,
    I = P.items.filter((i) => !M.isMold(i)),
    Q = I.map(worldQuads),
    F = faces(),
    floors = [G.outline(P.room), ...G.wallFloors(P)],
    W = P.walls.map((w) => [G.wallQuad(w), w.h || P.room.h]);
  I.forEach((a, i) => {
    if (OPEN.has(a.type)) {
      const f = G.hostOf(a, F),
        s = f && G.span(a, f);
      if (!f || s.s0 < -E || s.s1 > f.len + E || a.z + a.h > f.h + E) bad.add(a.id);
    } else if (
      a.z + a.h > P.room.h + E ||
      floors.every((p) => G.outOfRoom(p, Q[i], E)) ||
      W.some(([w, h]) => a.z < h - E && Q[i].some((q) => G.overlap(q, w, E)))
    )
      bad.add(a.id);
    for (let j = i + 1; j < I.length; j++) {
      const b = I[j];
      if (zHit(a, b) && Q[i].some((p) => Q[j].some((q) => G.overlap(p, q, E)))) {
        bad.add(a.id);
        bad.add(b.id);
      }
    }
  });
  return bad;
}
/* ----- Clearance warnings: narrow walkways and fronts that hit something ----- */
const allWarnings = () =>
  P.opts.warn === false
    ? []
    : C.findWarnings(P, {
        fronts,
        quads: worldQuads,
        corner: isCorner,
        walk: P.opts.walk,
        pull: P.opts.pull,
      });
/* The list for the properties panel: all of them, or those of one item */
function warnProps(i) {
  const all = allWarnings(),
    list = i ? C.warningsOf(all, i.id) : C.mergeWarnings(all),
    num = numbers(),
    name = (id) => {
      const q = P.items.find((x) => x.id === id);
      return num.has(id) ? `${q.code} (${num.get(id)})` : q.code;
    },
    text = (w) => esc(C.warningText(w, name, fmt));
  if (!list.length) return '';
  if (i) return list.map((w) => `<div class="warn clr">${text(w)}</div>`).join('');
  return `<section class="clrs"><h3>Clearance warnings</h3>${list
    .slice(0, 6)
    .map(
      (w) =>
        `<button class="warn clr" data-act="warnsel" data-v="${C.warningItem(w)}">${text(w)}</button>`,
    )
    .join(
      '',
    )}${list.length > 6 ? `<p class="mut">And ${list.length - 6} more.</p>` : ''}<button class="bare" data-act="tab" data-v="notes">Change the limits</button></section>`;
}
/* The same warnings on the plan: the narrow place with its size, or the two spaces that cross */
function warnSVG(warnings) {
  const p = ui.px,
    pt = (q) => `${q[0]} ${q[1]}`;
  return warnings
    .map((w) => {
      if (w.k !== 'gap')
        return `<g class="cw"><path class="z" d="${w.zones.map((z) => `M${poly(z)}Z`).join('')}"/><circle cx="${w.at[0]}" cy="${w.at[1]}" r="${9 * p}"/><text x="${w.at[0]}" y="${w.at[1] + 5 * p}" text-anchor="middle" style="font-size:${14 * p}px">!</text></g>`;
      const t = fmt(w.d),
        x = (w.p[0] + w.q[0]) / 2,
        y = (w.p[1] + w.q[1]) / 2,
        k = 12 * p,
        b = t.length * k * 0.62 + k * 0.7;
      return `<g class="cw"><path class="g" d="M${pt(w.p)}L${pt(w.q)}"/><circle class="e" cx="${w.p[0]}" cy="${w.p[1]}" r="${3 * p}"/><circle class="e" cx="${w.q[0]}" cy="${w.q[1]}" r="${3 * p}"/><rect x="${x - b / 2}" y="${y - k * 0.8}" width="${b}" height="${k * 1.6}" rx="${k * 0.3}"/><text x="${x}" y="${y + k * 0.36}" text-anchor="middle" style="font-size:${k}px">${t}</text></g>`;
    })
    .join('');
}
function layerOf(i) {
  if (OPEN.has(i.type)) return 'open';
  if (i.z >= 36) return 'upper';
  return i.z + i.h >= 54 ? 'tall' : 'base';
}
/* skip: ids of items it does not snap to */
function clampSnap(i, px, py, skip = []) {
  if (M.isMold(i)) return moldAt(i, px, py);
  const fall = i.type === 'fall' && fallAt(i, px, py, skip);
  if (fall) return fall;
  const items = P.items.filter((q) => !M.isMold(q) && !skip.includes(q.id));
  if (!simple() || i.rot % 90)
    return G.snapItem({ ...P, items }, faces(), i, px, py, {
      open: OPEN.has(i.type),
      corner: isCorner(i),
      thin: THIN.has(i.type),
      hit: (q) => zHit(i, q),
      isOpen: (q) => OPEN.has(q.type),
    });
  const R = P.room,
    w = [
      [0, py],
      [90, R.w - px],
      [180, R.d - py],
      [270, px],
    ].sort((a, b) => a[1] - b[1])[0];
  const o = { x: px, y: py, rot: i.rot };
  const cl = (v, a, b) => (a > b ? (a + b) / 2 : Math.max(a, Math.min(b, v)));
  if (OPEN.has(i.type)) {
    o.rot = w[0];
    if (o.rot % 180) {
      o.x = o.rot === 90 ? R.w + i.d / 2 : -i.d / 2;
      o.y = cl(Math.round(py), i.w / 2, R.d - i.w / 2);
    } else {
      o.y = o.rot === 180 ? R.d + i.d / 2 : -i.d / 2;
      o.x = cl(Math.round(px), i.w / 2, R.w - i.w / 2);
    }
    for (const q of items)
      if (q.id !== i.id && !OPEN.has(q.type) && q.rot === o.rot) {
        const k = o.rot % 180 ? 'y' : 'x';
        if (Math.abs(q[k] - o[k]) < 2.5) {
          o[k] = q[k];
          break;
        }
      }
    return o;
  }
  if (isCorner(i)) {
    const h = i.w / 2,
      g = i.d / 2,
      cs = [
        [0, h, g],
        [90, R.w - g, h],
        [180, R.w - h, R.d - g],
        [270, g, R.d - h],
      ]
        .map((c) => [...c, Math.hypot(px - c[1], py - c[2])])
        .sort((a, b) => a[3] - b[3])[0];
    if (cs[3] < 30) return { rot: cs[0], x: cs[1], y: cs[2] };
  }
  let lock = null;
  if (w[1] < i.d / 2 + 9 && !THIN.has(i.type)) {
    o.rot = w[0];
    lock = o.rot % 180 ? 'x' : 'y';
    if (o.rot === 0) o.y = i.d / 2;
    if (o.rot === 180) o.y = R.d - i.d / 2;
    if (o.rot === 270) o.x = i.d / 2;
    if (o.rot === 90) o.x = R.w - i.d / 2;
  }
  const [ew, ed] = ext(i, o.rot),
    hx = ew / 2,
    hy = ed / 2,
    X = [
      [hx, 3],
      [R.w - hx, 3],
    ],
    Y = [
      [hy, 3],
      [R.d - hy, 3],
    ];
  for (const q of items) {
    if (q.id === i.id) continue;
    if (OPEN.has(q.type)) {
      if (q.rot === o.rot) (q.rot % 180 ? Y : X).push([q.rot % 180 ? q.y : q.x, 1.5]);
      continue;
    }
    const b = box(q),
      same = zHit(i, q),
      ny = b.y0 - 3 < o.y + hy && b.y1 + 3 > o.y - hy,
      nx = b.x0 - 3 < o.x + hx && b.x1 + 3 > o.x - hx;
    if (same) {
      if (ny) X.push([b.x0 - hx, 5], [b.x1 + hx, 5]);
      if (nx) Y.push([b.y0 - hy, 5], [b.y1 + hy, 5]);
      if (ny) Y.push([b.y0 + hy, 2.5], [b.y1 - hy, 2.5]);
      if (nx) X.push([b.x0 + hx, 2.5], [b.x1 - hx, 2.5]);
    } else if (q.rot === o.rot && nx && ny) {
      X.push([b.x0 + hx, 1.5], [b.x1 - hx, 1.5], [q.x, 1.5]);
      Y.push([b.y0 + hy, 1.5], [b.y1 - hy, 1.5], [q.y, 1.5]);
    }
  }
  const pick = (v, c) => {
    let best = null,
      bd = 1e9;
    for (const [t, m] of c) {
      const e = Math.abs(t - v);
      if (e < m && e < bd) {
        bd = e;
        best = t;
      }
    }
    return best ?? Math.round(v * 4) / 4;
  };
  if (lock !== 'x') o.x = cl(pick(o.x, X), hx, R.w - hx);
  if (lock !== 'y') o.y = cl(pick(o.y, Y), hy, R.d - hy);
  return o;
}
const topOf = (i) => i.z + i.h;
/* A countertop piece the user placed takes the place of the automatic top under it */
const coveredBy = (i) =>
  P.items.find((q) => {
    if (q.type !== 'top' || Math.abs(q.z - topOf(i)) > 2) return false;
    const c = G.cosd(q.rot),
      s = G.sind(q.rot),
      x = i.x - q.x,
      y = i.y - q.y;
    return Math.abs(x * c + y * s) < q.w / 2 && Math.abs(y * c - x * s) < q.d / 2;
  });
const canTop = (i) =>
  TOP.has(i.type) && !(i.z > 0 && i.type !== 'knee') && topOf(i) >= 30 && topOf(i) <= 36;
/* i.ct: how far this cabinet's top hangs over at the front, back, left and right (below 0 it is
   shorter than the cabinet); off = no top */
const overhang = (i) => ({ f: P.opts.ctO, b: 0, l: 0, r: 0, ...i.ct });
function setCt(i, k, v) {
  const o = { ...i.ct, [k]: v };
  if (!o[k] && k !== 'f') delete o[k];
  if (o.f === P.opts.ctO) delete o.f;
  if (Object.keys(o).length) i.ct = o;
  else delete i.ct;
}
/* The straight piece of countertop over cabinet i and the cabinets in line with it. Sizes are
   measured in the direction of i: x along the front, y from back to front. */
function topRun(i) {
  if (!i || i.type === 'top' || !counterPoly(i)) return null;
  const c = G.cosd(i.rot),
    s = G.sind(i.rot),
    loc = (q) => {
      const x = (q.x - i.x) * c + (q.y - i.y) * s,
        y = (q.y - i.y) * c - (q.x - i.x) * s;
      return { q, x0: x - q.w / 2, x1: x + q.w / 2, y0: y - q.d / 2, y1: y + q.d / 2 };
    },
    me = loc(i),
    all = isCorner(i)
      ? []
      : P.items
          .filter(
            (q) =>
              q !== i &&
              q.type !== 'top' &&
              !isCorner(q) &&
              sameRot(q.rot, i.rot) &&
              Math.abs(topOf(q) - topOf(i)) < 0.1 &&
              counterPoly(q),
          )
          .map(loc)
          .filter((q) => Math.abs(q.y0 - me.y0) < 0.3),
    row = [me];
  for (let n = 0; n < row.length; n++)
    for (const q of all)
      if (
        !row.includes(q) &&
        (Math.abs(q.x0 - row[n].x1) < 0.3 || Math.abs(q.x1 - row[n].x0) < 0.3)
      )
        row.push(q);
  row.sort((a, b) => a.x0 - b.x0);
  const L = row[0],
    R = row.at(-1),
    F = solid();
  return {
    i,
    row,
    items: row.map((r) => r.q),
    corner: isCorner(i),
    wall: row.some((r) => F.some((f) => sameRot(f.rot, r.q.rot) && touches(r.q, f))),
    /* the cabinets */
    c0: L.x0,
    c1: R.x1,
    b0: me.y0,
    /* the countertop */
    x0: L.x0 - overhang(L.q).l,
    x1: R.x1 + overhang(R.q).r,
    y0: Math.min(...row.map((r) => r.y0 - overhang(r.q).b)),
    y1: Math.max(...row.map((r) => r.y1 + overhang(r.q).f)),
  };
}
/* Puts one side of a run at a new place: l, r, f(ront) or b(ack) at v, in the run's own measures */
function moveTop(t, side, v) {
  const lim = (n, a, b) => Math.max(a, Math.min(b, n)),
    L = t.row[0],
    R = t.row.at(-1);
  if (side === 'l') setCt(L.q, 'l', lim(L.x0 - v, 1 - L.q.w - Math.min(0, overhang(L.q).r), 120));
  if (side === 'r') setCt(R.q, 'r', lim(v - R.x1, 1 - R.q.w - Math.min(0, overhang(R.q).l), 120));
  for (const r of t.row) {
    if (side === 'f') setCt(r.q, 'f', lim(v - r.y1, 4 - r.q.d, 96));
    if (side === 'b') setCt(r.q, 'b', lim(r.y0 - v, 4 - r.q.d, 96));
  }
}
/* The countertop that is selected */
const selTop = () => (ui.tsel ? topRun(P.items.find((i) => i.id === ui.tsel)) : null);
const topThick = () => P.opts.ctT;
/* The edge of the countertop over i: its own, or the one of the kitchen */
const edgeOf = (i) => (EDGES[i.edge] ? i.edge : EDGES[P.opts.edge] ? P.opts.edge : 'eased');
const setEdge = (i, v) => {
  if (v) i.edge = v;
  else delete i.edge;
};
/* The edges in the design other than the standard one, by name */
const edgeNames = () => {
  const s = new Set(topPieces().flatMap((t) => t.items.map(edgeOf)));
  return s.size > 1 || !s.has('eased') ? [...s].map((k) => EDGES[k]) : [];
};
/* The edge seen from the side, drawn small */
function edgePic(kind, th) {
  const p = edgeProfile(kind, th),
    k = Math.min(16 / th, 12);
  return `<svg class="edge" viewBox="0 0 34 20" role="img" aria-label="${EDGES[kind]} edge"><path d="M1 2H${p
    .map(([x, y]) => `${(31 - x * k).toFixed(2)} ${(2 + y * k).toFixed(2)}`)
    .join('L')
    .replace(' ', 'V')}H1"/></svg>`;
}
const edgeSel = (attr, v, same) =>
  `<select ${attr} aria-label="Countertop edge">${same ? opt('', same, v) : ''}${Object.entries(
    EDGES,
  )
    .map(([k, l]) => opt(k, l, v))
    .join('')}</select>`;
/* ----- Doors that stand open in 3D and in photos ----- */
/* i.open: how far the doors of a cabinet are open, in degrees. i.pull: how far its roll-out trays and
   trash cans are pulled out, in inches. */
const hasDoors = (i) =>
  isCab(i) && (isCorner(i) || fronts(i).some((f) => f.k === 'door' || f.k === 'glass'));
const MAXOPEN = 170;
/* i.slid: the numbers of the fronts (drawers and pull-outs) that stand out */
const drawersOf = (i) =>
  isCab(i)
    ? fronts(i)
        .map((f, n) => ({ ...f, n }))
        .filter((f) => f.k === 'drawer' || f.k === 'pull')
        .sort((a, b) => b.y - a.y || a.x - b.x)
    : [];
function setSlid(i, list) {
  if (list.length) i.slid = list;
  else delete i.slid;
}
/* The cabinets of the button: the selected ones, or else all */
const drawerCabs = () => {
  const a = selItems().filter((i) => drawersOf(i).length);
  return a.length ? a : P.items.filter((i) => drawersOf(i).length);
};
function drawerProps(i) {
  const a = i.show ? [] : drawersOf(i);
  if (!a.length) return '';
  const row = a.every((f) => f.y === a[0].y),
    name = (k) =>
      a.length === 1
        ? 'Pull it out'
        : row
          ? ['Left', 'Right'][k]
          : k === 0
            ? 'Top'
            : k === a.length - 1
              ? 'Bottom'
              : a.length === 3
                ? 'Middle'
                : `Number ${k + 1}`;
  return `<section><h3>Drawers in 3D</h3>${a.map((f, k) => `<label class="row"><input type="checkbox" data-open="drawer" data-n="${f.n}" ${i.slid?.includes(f.n) ? 'checked' : ''}>${name(k)}</label>`).join('')}</section>`;
}
/* A tray only comes out past a door that is out of its way */
const CLEAR = 80;
function setOpen(i, v) {
  const n = Math.round(Math.max(0, Math.min(MAXOPEN, v)));
  if (n) i.open = n;
  else delete i.open;
  if (!i.show && n < CLEAR) delete i.pull;
}
const pulls = (i) => (i.show || i.open >= CLEAR) && accBoxes(i).some((a) => a.kind !== 'rack');
/* The doors that the button opens: of the selected cabinets, or else of all */
const doorCabs = () => {
  const a = selItems().filter(hasDoors);
  return a.length ? a : P.items.filter(hasDoors);
};
function openProps(i) {
  if (!hasDoors(i)) return '';
  const v = i.open || 0;
  return `<section><h3>Doors in 3D</h3><div class="f"><span>Open</span><input type="range" data-open="slide" aria-label="Slide to open the doors" min="0" max="${MAXOPEN}" step="5" value="${v}"><span>Angle</span><input data-open="type" aria-label="Door angle" inputmode="decimal" value="${v}\u00b0">${
    pulls(i)
      ? `<span>Pull out</span><input data-open="pull" aria-label="Pull out the trays" value="${esc(fmt(i.pull || 0))}">`
      : ''
  }</div>${ui.view === '3d' ? '' : '<p class="mut" style="font-size:12.5px;margin:8px 0 0">You see it in 3D and in photos.</p>'}</section>`;
}
function openChange(k, t) {
  const i = sel();
  if (!i) return;
  if (k === 'drawer') {
    const n = +t.dataset.n,
      rest = (i.slid || []).filter((q) => q !== n);
    setSlid(i, t.checked ? [...rest, n] : rest);
    commit();
    return;
  }
  const v = k === 'pull' ? parseLen(t.value) : parseFloat(t.value);
  if (!(v >= 0 && v <= (k === 'pull' ? 20 : MAXOPEN))) {
    toast(k === 'pull' ? 'Enter 0" to 20".' : `Enter an angle from 0 to ${MAXOPEN}.`);
    renderProps();
    return;
  }
  if (k !== 'pull') setOpen(i, v);
  else if (v) i.pull = v;
  else delete i.pull;
  commit();
}
/* ----- Waterfall sides and bar tops ----- */
/* The bar tops of the low walls as countertop pieces. They belong to their wall (w.cap) and are never
   items of the project. */
function barTops() {
  const low = P.walls.filter((w) => w.cap && w.h && w.h < P.room.h);
  if (!low.length) return [];
  const F = faces();
  return low.map((w) =>
    WF.barTop(
      w,
      F.find((f) => f.key === w.id + ':a'),
      (e) => {
        const at = { x: w[e + 'x'], y: w[e + 'y'] },
          next = G.endsAt(P.walls, at, w.id).map((q) => q.w);
        /* around a corner it covers the corner; against another wall it ends there */
        const cap = next.find((q) => low.includes(q))?.cap;
        if (cap) return next.find((q) => low.includes(q)).t / 2 + Math.max(cap.a, cap.b);
        const stops =
          next.length ||
          P.walls.some(
            (q) =>
              q !== w &&
              G.segDist({ x: q.ax, y: q.ay }, { x: q.bx, y: q.by }, at.x, at.y) < q.t / 2 + 1,
          ) ||
          (!freeRoom() && G.edgeDist(G.outline(P.room), at.x, at.y) < 1);
        return stops ? 0 : w.cap.e;
      },
      topThick(),
    ),
  );
}
/* The sides of all countertops where a waterfall can stand */
function topEnds() {
  const out = [];
  for (const i of [...P.items, ...barTops()]) {
    const own = i.type === 'top';
    if (!own && !P.opts.counter) continue;
    const p = counterPoly(i)?.map((q) => toWorld(i, ...q));
    if (!p) continue;
    const bar = i.id.startsWith('cap:'),
      m = p.reduce((s, q) => [s[0] + q[0] / p.length, s[1] + q[1] / p.length], [0, 0]),
      ks = LTYPE[i.type] ? [1, 4] : DTYPE[i.type] ? [1, 3] : own && !bar ? [0, 1, 2, 3] : [1, 3];
    for (const k of ks) {
      const a = p[k],
        b = p[(k + 1) % p.length],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 1) continue;
      let n = [(b[1] - a[1]) / l, (a[0] - b[0]) / l];
      if ((a[0] - m[0]) * n[0] + (a[1] - m[1]) * n[1] < 0) n = [-n[0], -n[1]];
      const across = isCorner(i) ? k !== 1 : k % 2 === 0;
      out.push({
        a,
        b,
        n,
        rot: (i.rot + (across ? (isCorner(i) ? 270 : 90) : 0)) % 360,
        top: workTop(i),
        th: own ? i.h : topThick(),
        item: i,
      });
    }
  }
  return out;
}
/* Those with room for a waterfall. skip: ids of items that do not count */
function freeEnds(skip = []) {
  const E = topEnds(),
    tops = [...P.items, ...extraTops()].filter(
      (i) => (i.type === 'top' || P.opts.counter) && counterPoly(i),
    ),
    taken = blockedAt(1, 30, skip);
  return E.filter((e) => {
    const x = (e.a[0] + e.b[0]) / 2 + e.n[0] * 0.7,
      y = (e.a[1] + e.b[1]) / 2 + e.n[1] * 0.7;
    return (
      !taken(x, y) &&
      !tops.some(
        (q) =>
          q !== e.item &&
          Math.abs(workTop(q) - e.top) < 0.3 &&
          G.inside(
            counterPoly(q)
              .map((v) => toWorld(q, ...v))
              .map(([x, y]) => ({ x, y })),
            x,
            y,
          ),
      )
    );
  });
}
const fallJoint = (i) => WF.joint(i, topEnds());
/* Square inches of a waterfall; at a mitre the countertop reaches over it */
const fallArea = (i) => i.d * (i.h + (fallJoint(i) ? i.w : 0));
const newFall = () => ({
  src: 'top',
  type: 'fall',
  code: 'WATERFALL',
  name: 'Waterfall side',
  w: P.opts.ctT,
  d: ui.top.d,
  h: 34.5 + P.opts.ctT,
  z0: 0,
});
/* A waterfall near the end of a countertop goes to it. One that is not in the design yet takes the whole
   width of the countertop; later its own width stays. */
function fallAt(i, x, y, skip) {
  const e = WF.nearestEnd([x, y], freeEnds([...skip, i.id]), 9);
  return e && WF.standAt(e, i.w, P.items.includes(i) ? i.d : undefined, [x, y]);
}
/* Height of the finished work surface */
const workTop = (i) => (i.type === 'top' ? topOf(i) : topOf(i) + topThick());
function counterPoly(i) {
  if (i.poly) return i.poly;
  if (i.type === 'top')
    return [
      [-i.w / 2, -i.d / 2],
      [i.w / 2, -i.d / 2],
      [i.w / 2, i.d / 2],
      [-i.w / 2, i.d / 2],
    ];
  if (!canTop(i) || i.ct?.off || coveredBy(i)) return null;
  const h = overhang(i),
    w = i.w / 2,
    d = i.d / 2,
    o = h.f,
    l = legOf(i);
  if (l) {
    const a = -w + l + o,
      b = -d + l + o;
    return LTYPE[i.type]
      ? [
          [-w, -d],
          [w, -d],
          [w, b],
          [a, b],
          [a, d],
          [-w, d],
        ]
      : [
          [-w, -d],
          [w, -d],
          [w, b],
          [a, d],
          [-w, d],
        ];
  }
  return [
    [-w - h.l, -d - h.b],
    [w + h.r, -d - h.b],
    [w + h.r, d + o],
    [-w - h.l, d + o],
  ];
}
/* ----- Connected countertops ----- */
/* i.join: the name of the group of countertops that the user made one piece. Which cabinets are in it,
   and the stone in the gap between them, follow from where they stand (connect.js). */
/* Every countertop piece as it lies on the cabinets: a corner or a piece of its own, or all cabinets
   in line under it */
function topRows() {
  const out = [],
    done = new Set();
  for (const i of [...P.items, ...barTops()]) {
    if (done.has(i) || !(i.type === 'top' || P.opts.counter) || !counterPoly(i)) continue;
    const T = topRun(i),
      items = T?.items || [i];
    for (const q of items) done.add(q);
    out.push({ i, T, items });
  }
  return out;
}
/* The same in the form that connect.js takes */
function asRow({ i, items }) {
  const own = i.type === 'top';
  return {
    list: items,
    top: workTop(i),
    th: own ? i.h : topThick(),
    items: items.map((q) => {
      const poly = counterPoly(q).map((v) => toWorld(q, ...v)),
        side = (k, sure) => ({ a: poly[k], b: poly[(k + 1) % poly.length], sure });
      return {
        poly,
        ends: own
          ? [0, 1, 2, 3].map((k) => side(k, k % 2 === (q.w >= q.d ? 1 : 0)))
          : (LTYPE[q.type] ? [1, 4] : [1, 3]).map((k) => side(k, true)),
      };
    }),
  };
}
/* What a countertop cannot go through: the name of the first thing in these shapes, or '' */
function inWayOfTop(shapes, top, th) {
  const at = { z: top - th, h: th },
    floors = [G.outline(P.room), ...G.wallFloors(P)],
    off = shapes.some((p) => {
      const m = [0, 1].map((k) => p.reduce((s, q) => s + q[k], 0) / p.length);
      return !floors.some((f) => G.inside(f, ...m));
    });
  return off
    ? 'A wall'
    : CN.inTheWay(shapes, [
        ...P.items
          .filter((i) => !OPEN.has(i.type) && !M.isMold(i) && i.type !== 'top' && zHit(at, i))
          .map((i) => ({
            name:
              i.type === 'fall' ? 'A waterfall side' : i.src === 'app' ? `The ${nm(i)}` : i.code,
            quads: worldQuads(i),
          })),
        ...P.walls
          .filter((w) => !w.h || w.h > at.z + 0.2)
          .map((w) => ({ name: 'A wall', quads: [G.wallQuad(w, P.walls)] })),
      ]);
}
/* The groups found last: { ids, why, parts: [{ items, top, th, polys, rings, area, fills }] }. why: the group is more than
   one piece now. fills: the stone in the gaps, as countertop pieces that are never items of the project. */
const joins = { key: '', of: null, list: [] };
function joinGroups() {
  if (!P.items.some((i) => i.join)) return [];
  const key = JSON.stringify([P.items, P.walls, P.room, P.opts]);
  /* after an undo the items are equal but not the same */
  if (key === joins.key && joins.of === P.items) return joins.list;
  const rows = topRows().filter((r) => !r.i.id.startsWith('cap:')),
    groups = [];
  for (const r of rows) {
    const ids = new Set(r.items.map((i) => i.join).filter(Boolean));
    if (!ids.size) continue;
    const g = { ids, rows: [r] };
    /* a run with cabinets of two groups makes them one */
    for (let k = groups.length - 1; k >= 0; k--)
      if ([...ids].some((q) => groups[k].ids.has(q))) {
        const [o] = groups.splice(k, 1);
        g.rows.unshift(...o.rows);
        for (const q of o.ids) ids.add(q);
      }
    groups.push(g);
  }
  const loose = rows.filter((r) => !groups.some((g) => g.rows.includes(r)));
  joins.key = key;
  joins.of = P.items;
  joins.list = groups.map((g) => {
    const { why, parts } = CN.connect(g.rows.map(asRow), loose.map(asRow), inWayOfTop);
    return {
      ids: g.ids,
      why,
      parts: parts.map(({ rows, polys, rings, area, fills }) => {
        const items = rows.flatMap((r) => r.list),
          i = items.find((q) => q.join);
        return {
          items,
          one: rows.length > 1,
          top: rows[0].top,
          th: rows[0].th,
          polys,
          rings,
          area,
          fills: fills.map((p, n) => {
            const X = p.map((q) => q[0]),
              Y = p.map((q) => q[1]),
              [x0, x1, y0, y1] = [Math.min(...X), Math.max(...X), Math.min(...Y), Math.max(...Y)],
              [x, y] = [(x0 + x1) / 2, (y0 + y1) / 2];
            return {
              id: `join:${i.id}:${n}`,
              of: i.id,
              src: 'top',
              type: 'top',
              x,
              y,
              rot: 0,
              w: x1 - x0,
              d: y1 - y0,
              z: rows[0].top - rows[0].th,
              h: rows[0].th,
              poly: p.map((q) => [q[0] - x, q[1] - y]),
              ...(i.cmat && { cmat: i.cmat }),
              ...(i.edge && { edge: i.edge }),
            };
          }),
        };
      }),
    };
  });
  return joins.list;
}
/* The connected countertops that are one piece now */
const joined = () => joinGroups().flatMap((g) => g.parts.filter((p) => p.one));
const joinFills = () => joined().flatMap((p) => p.fills);
const joinedOf = (i) => joined().find((p) => p.items.includes(i));
/* What gets the same material and edge as i */
const matesOf = (i) => joinedOf(i)?.items ?? [i];
/* Countertop pieces that are not items of the project: bar tops, and stone between connected ones */
const extraTops = () => [...barTops(), ...joinFills()];
/* The countertops of these items, also when a separate piece lies on a cabinet */
const topsOf = (items) => [
  ...new Set(
    items.flatMap((i) => {
      if (i.type !== 'top' && !P.opts.counter) return [];
      return counterPoly(i) ? [i] : (canTop(i) && !i.ct?.off && coveredBy(i)) || [];
    }),
  ),
];
/* Those that are selected */
const pickedTops = () => topsOf(ui.tsel ? P.items.filter((i) => i.id === ui.tsel) : selItems());
const ONE = 'These countertops are one piece already.';
/* Makes one piece of the selected countertops, or says why that cannot be */
function connectTops() {
  const picked = pickedTops();
  if (!picked.length || (picked.length < 2 && !ui.more.length)) {
    toast('Click a countertop, then hold Ctrl and click the one to connect it to.', 5000);
    return;
  }
  const all = topRows().filter((r) => !r.i.id.startsWith('cap:')),
    groups = joinGroups().filter((g) =>
      g.parts.some((p) => p.items.some((i) => picked.includes(i))),
    ),
    has = (r) => r.items.some((i) => picked.includes(i)),
    rows = all.filter((r) => has(r) || r.items.some((i) => groups.some((g) => g.ids.has(i.join))));
  if (rows.length < 2 || joined().some((p) => picked.every((i) => p.items.includes(i)))) {
    toast(picked.length < 2 ? 'Select another countertop too.' : ONE);
    return;
  }
  const { why, parts } = CN.connect(
    rows.map(asRow),
    all.filter((r) => !rows.includes(r)).map(asRow),
    inWayOfTop,
  );
  if (why) {
    toast(CN.sentence(why, fmt), 6000);
    return;
  }
  /* the largest one decides about the material and the edge */
  const size = (r) => r.items.reduce((s, i) => s + area(counterPoly(i)), 0),
    [{ i: main }] = rows.toSorted((a, b) => size(b) - size(a)),
    id = uid();
  for (const i of parts[0].rows.flatMap((r) => r.list)) {
    i.join = id;
    if (main.cmat) i.cmat = main.cmat;
    else delete i.cmat;
    setEdge(i, main.edge);
  }
  commit();
  toast('The countertops are one piece now.');
}
function disconnectTops() {
  const ids = new Set(pickedTops().flatMap((i) => [i.join, ...matesOf(i).map((q) => q.join)]));
  for (const i of P.items) if (i.join && ids.has(i.join)) delete i.join;
  commit();
}
/* A group needs two countertops */
function tidyJoins() {
  const n = new Map();
  for (const i of P.items) if (i.join) n.set(i.join, (n.get(i.join) || 0) + 1);
  for (const i of P.items) if (n.get(i.join) === 1) delete i.join;
}
/* Overall size of a connected countertop, as seen from the front of its first cabinet */
function joinSize({ items: [i], rings }) {
  const c = G.cosd(i.rot),
    s = G.sind(i.rot),
    X = rings[0].map(([x, y]) => x * c + y * s),
    Y = rings[0].map(([x, y]) => y * c - x * s);
  return [Math.max(...X) - Math.min(...X), Math.max(...Y) - Math.min(...Y)];
}
/* The buttons for the selected countertops in the panel on the right */
function joinProps() {
  const a = pickedTops(),
    p = a.length && joined().find((p) => a.every((i) => p.items.includes(i))),
    off = '<button data-act="ctsplit">Disconnect countertops</button>',
    row = (h) => `<div class="row" style="margin-top:12px">${h}</div>`;
  if (p)
    return `<section><h3>Connected countertop</h3><div class="f"><span>Overall size</span><div>${joinSize(p).map(fmt).join(' × ')}</div><span>Area</span><div>${(p.area / 144).toFixed(1)} sq ft</div></div>${row(off)}</section>`;
  const g = joinGroups().find((g) => g.why && a.some((i) => g.ids.has(i.join))),
    rows = a.length > 1 ? topRows().filter((r) => r.items.some((i) => a.includes(i))) : [],
    on = rows.length > 1 ? '<button data-act="ctjoin">Connect countertops</button>' : '';
  if (!g && !on) return '';
  return `<section><h3>Connect countertops</h3>${g ? `<div class="warn">Not one piece now. ${esc(CN.sentence(g.why, fmt))}</div>` : '<p class="mut" style="font-size:12.5px;margin:0">Makes one piece of them and fills the gap between them.</p>'}${row(on + (g ? off : ''))}</section>`;
}
/* The pieces of the backsplash. The price, the 3D view and the elevations all use these. */
function splash() {
  const F = faces(),
    on = P.opts.counter;
  return B.backsplash({
    style: P.style.splash,
    faces: F,
    opens: (f) => opensOn(f, F),
    thick: topThick(),
    items: [...P.items, ...joinFills()].map((i) => {
      const free = i.type === 'top',
        own = free || on ? counterPoly(i) : null,
        top = own ? i : on && !free ? coveredBy(i) : null;
      return {
        ...i,
        ...(WH.isWoodHood(i) && WH.coverOf(i)),
        work: top ? workTop(top) : null,
        top: own && own.map((q) => toWorld(i, ...q)),
        mat: i.cmat || P.style.counter,
        upper: layerOf(i) === 'upper',
        corner: isCorner(i),
        fill: !!i.poly,
      };
    }),
  });
}
const crowned = (i) =>
  i.src === 'cab' &&
  (UPPER.has(i.type) || TALLT.has(i.type)) &&
  i.type !== 'shelf' &&
  topOf(i) >= (P.room.top || 84) - 0.5;
const toeLen = (i) =>
  i.src !== 'cab' || i.z > 0 || TRIM.has(i.type)
    ? 0
    : LTYPE[i.type]
      ? 2 * (i.w - legOf(i))
      : DTYPE[i.type]
        ? (i.w - legOf(i)) * 1.42
        : i.w;
const area = (p) =>
  Math.abs(
    p.reduce((s, a, i) => {
      const b = p[(i + 1) % p.length];
      return s + a[0] * b[1] - b[0] * a[1];
    }, 0) / 2,
  );
/* Ön yüz parçaları: hem çizimde hem 3D'de kullanılır (y alttan) */
function fronts(i) {
  const { type: t, w, h } = i,
    o = [],
    c = i.cfg || {},
    T = 4.5,
    ft = h - T,
    H = i.hinge || 'L',
    D = 6.75;
  const door = (x, y, ww, hh, hp, k = 'door') => {
      const n = ww <= 22 ? 1 : 2;
      for (let q = 0; q < n; q++)
        o.push({
          k,
          x: x + (q * ww) / n,
          y,
          w: ww / n,
          h: hh,
          hp: KN.knobAt(i, hp, y + hh),
          hinge: n === 1 ? H : q ? 'R' : 'L',
        });
    },
    dr = (x, y, ww, hh, k = 'drawer') => o.push({ k, x, y, w: ww, h: hh }),
    stack = (x, y, ww, hh, n) => {
      for (let q = 0; q < n; q++) dr(x, y + (q * hh) / n, ww, hh / n);
    };
  if (t === 'base') {
    const n = w >= 33 ? 2 : 1;
    for (let q = 0; q < n; q++) dr((q * w) / n, h - D, w / n, D);
    door(0, T, w, ft - D, 'top');
  } else if (t === 'basefull') door(0, T, w, ft, 'top');
  else if (t === 'drawerbase') {
    if (c.n === 2) stack(0, T, w, ft, 2);
    else {
      dr(0, h - D, w, D);
      stack(0, T, w, ft - D, 2);
    }
  } else if (t === 'sink') {
    dr(0, h - D, w, D, 'false');
    door(0, T, w, ft - D, 'top');
  } else if (t === 'farmsink') door(0, T, w, 18, 'top');
  else if (t === 'waste') {
    if (c.dr) {
      dr(0, h - D, w, D);
      dr(0, T, w, ft - D, 'pull');
    } else dr(0, T, w, ft, 'pull');
  } else if (t === 'microbase') {
    dr(0, T, w, 9.5);
    o.push({ k: 'micro', x: 0, y: T + 9.5, w, h: ft - 9.5 });
  } else if (t === 'vanitycombo') {
    let x = 0;
    for (const [k, ww] of c.top || [['false', w]]) {
      dr(x, h - D, ww, D, k);
      x += ww;
    }
    x = 0;
    for (const [k, ww] of c.cols || [['door', w]]) {
      k === 'door' ? door(x, T, ww, ft - D, 'top') : stack(x, T, ww, ft - D, 2);
      x += ww;
    }
  } else if (t === 'blind') {
    const dw = c.dw || Math.min(18, Math.max(9, w - 24)),
      bw = w - dw,
      x = H === 'L' ? bw : 0;
    o.push({ k: 'blank', x: H === 'L' ? 0 : dw, y: T, w: bw, h: ft });
    dr(x, h - D, dw, D);
    door(x, T, dw, ft - D, 'top');
  } else if (t === 'knee') dr(0, 0, w, h);
  else if (t === 'ctd') {
    dr(0, 0, w, 11);
    dr(0, 11, w, h - 11);
  } else if (t === 'wall' || t === 'wallglass')
    door(0, 0, w, h, 'bot', t === 'wall' ? 'door' : 'glass');
  else if (t === 'wallblind') {
    const dw = c.dw || Math.max(9, w - 13),
      bw = w - dw;
    o.push({ k: 'blank', x: H === 'L' ? 0 : dw, y: 0, w: bw, h });
    door(H === 'L' ? bw : 0, 0, dw, h, 'bot');
  } else if (t === 'tall') {
    const s = Math.min(54, h - 20);
    door(0, T, w, s - T, 'top');
    door(0, s, w, h - s, 'bot');
  } else if (t === 'oven') {
    dr(0, T, w, 11.5);
    dr(0, 16, w, D);
    dr(0, 16 + D, w, D);
    o.push({ k: 'oven', x: 0, y: 29.5, w, h: 26 }, { k: 'micro', x: 0, y: 55.5, w, h: 16.5 });
    door(0, 72, w, h - 72, 'bot');
  } else if (t === 'decor') o.push({ k: 'blankx', x: 0, y: 0, w, h });
  else if (TRIM.has(t)) o.push({ k: 'blank', x: 0, y: 0, w, h });
  return o;
}
/* Which side the user can choose on a cabinet: of its hinges, of its blind part, or none */
const hingeKind = (i) =>
  !isCab(i)
    ? ''
    : /blind/.test(i.type)
      ? 'blind'
      : isCorner(i) ||
          (['base', 'basefull', 'wall', 'wallglass', 'tall'].includes(i.type) && i.w <= 22)
        ? 'hinge'
        : '';
const numbers = () => new Map(P.items.filter(isCab).map((i, n) => [i.id, n + 1]));

/* ========== Hesap ========== */
/* Everything on the quote */
function calc() {
  const map = priceMap(),
    find = (code) => map.get(code.toUpperCase()),
    pr = P.price,
    kitchen = P.style.color,
    num = numbers(),
    lines = [];
  let list = 0,
    cost = 0,
    missing = 0,
    cab = 0;
  const add = (key, code, item, qty, n, over, note, auto, style = kitchen) =>
    lines.push({ key, code, item, qty, n, over, note, auto, style });
  for (const i of P.items.filter(isCab))
    add(
      [i.code, i.price, i.note].join('|'),
      i.code,
      i,
      1,
      num.get(i.id),
      i.price,
      i.note,
      false,
      doorOf(i),
    );
  const own = new Set(lines.map((l) => l.key));
  for (const i of P.items.filter(isCab))
    for (const { code, q } of i.acc || [])
      add(
        'c|' + code,
        code,
        { name: code, type: 'accessory' },
        q,
        num.get(i.id),
        null,
        '',
        false,
        D.accessoryStyle(code, find(code), doorOf(i)),
      );
  for (const e of P.extras)
    add(
      'x|' + e.code,
      e.code,
      { name: e.code, type: 'accessory' },
      e.qty,
      0,
      null,
      '',
      false,
      D.accessoryStyle(e.code, find(e.code), kitchen),
    );
  const cabs = P.items.filter(isCab),
    doors = [kitchen, ...STYLE.color.map((x) => x[0]).filter((v) => v !== kitchen)],
    toeLF = (v) =>
      cabs.filter((i) => doorOf(i) === v).reduce((a, i) => a + autoLeft(i, 'toe'), 0) / 12,
    crownLF = (v) =>
      cabs.filter((i) => doorOf(i) === v).reduce((a, i) => a + autoLeft(i, 'crown'), 0) / 12,
    stock = (re, d) =>
      activeCat().items.find((i) => i.type === 'accessory' && re.test(i.code)) || {
        code: d,
        name: d,
        type: 'accessory',
      },
    TK = stock(/^TK/i, 'TK8'),
    CM = stock(/^CM/i, 'CM');
  /* moldings in the design: one row per code and door style, together with what is added
     automatically */
  const feet = new Map();
  for (const i of P.items)
    if (M.isMold(i)) {
      const f = feet.get(i.code) ?? {},
        v = doorOf(i);
      feet.set(i.code, f);
      f[v] = (f[v] || 0) + M.moldLength(i) / 12;
    }
  const auto = (on, lf, key, z) => {
    const f = feet.get(z.code) ?? {};
    feet.delete(z.code);
    for (const v of doors) {
      const ft = (on ? lf(v) : 0) + (f[v] || 0);
      if (ft) add(key, z.code, z, M.pieces(ft), 0, null, '', true, v);
    }
  };
  auto(P.opts.toe, toeLF, 'a|TK', TK);
  auto(P.opts.crown, crownLF, 'a|CM', CM);
  for (const [code, f] of feet)
    for (const v of doors)
      if (f[v])
        add(
          'm|' + code,
          code,
          { name: code, type: 'accessory' },
          M.pieces(f[v]),
          0,
          null,
          '',
          true,
          v,
        );
  const rows = D.priceRows(lines, { find, pr, asm: P.opts.asm, kitchen });
  for (const r of rows) {
    cab += r.total;
    list += (r.list || 0) * r.qty;
    cost += r.cu * r.qty;
    if (r.unit == null) missing += r.qty;
  }
  /* the 4" strip is countertop; full height in the countertop's material has no price of its own */
  const wall = B.splashArea(splash()),
    low = P.style.splash === B.STRIP ? wall : 0,
    tileSqft = low || P.style.splash === 'slab' ? 0 : wall,
    tile = tileSqft * (pr.splash || 0),
    ones = joined(),
    inOne = new Set(ones.flatMap((p) => p.items)),
    sqft =
      [...P.items, ...barTops()].reduce(
        (a, i) => {
          if (i.type === 'fall') return a + fallArea(i);
          if (inOne.has(i)) return a;
          const p = P.opts.counter || i.type === 'top' ? counterPoly(i) : null;
          return a + (p ? area(p) : 0);
        },
        ones.reduce((a, p) => a + p.area, 0),
      ) /
        144 +
      low,
    counter = sqft * pr.counter;
  const apps = P.items.filter((i) => i.src === 'app'),
    appT = apps.reduce((a, i) => a + (i.price || 0), 0),
    goods = cab + counter + tile + appT,
    disc = (goods * Math.min(100, Math.max(0, pr.disc || 0))) / 100,
    costs = splitCosts(P.costs),
    tax = ((goods - disc + costs.taxedSum) * pr.tax) / 100;
  return {
    rows,
    /* everything that is not a cabinet: accessories, moldings, extras */
    parts: rows.filter((r) => !own.has(r.key)),
    list,
    cost,
    cab,
    missing,
    sqft,
    /* the part of sqft that is the 4" strip */
    low,
    counter,
    tileSqft,
    tile,
    apps,
    appT,
    goods,
    disc,
    costs,
    tax,
    total: goods - disc + costs.taxedSum + tax + pr.delivery + pr.install + costs.freeSum,
    styles: D.stylesIn(rows, kitchen),
  };
}

/* The quote after switching the kitchen to another door style. It is worked out on a copy that really
   is switched: cabinets with their own style keep it, and moldings join or split as they would. */
function calcIn(st) {
  if (st === P.style.color) return calc();
  const now = P;
  P = structuredClone(P);
  P.style.color = st;
  try {
    followMolds();
    return calc();
  } finally {
    P = now;
  }
}
/* ========== LineCraft's stock ========== */
/* list: what is in the warehouse (stock.js), at: when all of it was read, tried: when that was last
   attempted, state: how the last question ended (stockroom.js). Kept on this computer, never in a project. */
const stock = { list: null, at: 0, ...store.get('stock', {}), tried: 0, state: '', busy: false },
  STOCK_AGE = 10 * 60 * 1000;
/* Of what there is not enough for this design, and what the design used after the last change */
let short = new Map(),
  used = new Map();
const lineCraft = () => activeCat().id === 'linecraft',
  usedNow = () => needs(calc().rows),
  shortDoor = (style) => (style ? doorName(style).replace(/ \(.*/, '') : ''),
  shortText = (q) => sayShort(q, shortDoor(q.style), Date.now()),
  shortHere = (i) => (isCab(i) || M.isMold(i) ? shortOf(short, i.code, doorOf(i)) : null),
  shortProps = (i) => {
    const q = shortHere(i);
    return q ? `<div class="warn">${esc(shortText(q))}</div>` : '';
  };
const countStock = () =>
  (short = stock.list && lineCraft() ? shortages(usedNow(), stock.list) : new Map());
function tellShort(keys) {
  const a = keys.map((k) => short.get(k)).filter((q) => q);
  if (!a.length) return false;
  toast(shortText(a[0]) + (a.length > 1 ? ` And ${a.length - 1} more.` : ''), 8000);
  return true;
}
/* After a change: warns about what was just added, and asks LineCraft again about exactly that */
async function stockNews() {
  const now = usedNow(),
    more = [...now].filter(([k, n]) => n > (used.get(k) || 0)).map(([k]) => k);
  used = now;
  if (!more.length || !lineCraft()) return;
  const told = tellShort(more);
  if (stock.state !== 'ok') return;
  const codes = [...new Set(more.map((k) => k.split('|')[0]))];
  await checkStock(codes.length > 8 ? [] : codes);
  if (!told) tellShort(more.filter((k) => used.has(k)));
}
/* Asks for the stock of these items, or of all */
async function checkStock(codes = []) {
  if (!canAsk() || !lineCraft() || (stock.busy && !codes.length)) return;
  if (!codes.length) {
    stock.busy = true;
    stock.tried = Date.now();
    showStock();
  }
  const { state, rows } = await askStock(codes);
  if (!codes.length) stock.busy = false;
  stock.state = state;
  if (state === 'ok') {
    const found = readStock(rows);
    if (codes.length) stock.list = { ...stock.list, ...found };
    else if (Object.keys(found).length) {
      stock.list = found;
      stock.at = Date.now();
    } else stock.state = 'offline';
    store.set('stock', { list: stock.list, at: stock.at });
  }
  countStock();
  showStock();
}
/* Draws the news when it does not disturb: not while something is dragged or typed */
function showStock() {
  clearTimeout(showStock.t);
  if (
    drag ||
    $('#modal').classList.contains('on') ||
    document.activeElement?.matches('input,select,textarea')
  )
    showStock.t = setTimeout(showStock, 1500);
  else render();
}
async function stockSignIn() {
  const { state } = await signIn();
  if (state === 'ok') return checkStock();
  stock.state = state === 'closed' ? 'signin' : state;
  showStock();
}
function stockTime() {
  const d = new Date(stock.at),
    day = d.toDateString() === new Date().toDateString() ? '' : backDay(d) + ', ';
  return day + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}
const backDay = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
/* The panel on the right when nothing is selected */
function stockHTML() {
  if (!lineCraft() || (!canAsk() && !stock.list)) return '';
  const all = [...short.values()],
    say = stock.busy
      ? 'Checking the stock now.'
      : stock.state === 'signin'
        ? 'Sign in to LineCraft once, then this app tells you what is out of stock.'
        : stock.state === 'offline'
          ? 'LineCraft could not be reached.'
          : '';
  return `<section id="stock"><h3>LineCraft stock</h3>${all.map((q) => `<div class="warn" style="margin-bottom:8px">${esc(shortText(q))}</div>`).join('')}${stock.list && !all.length ? '<p style="margin:0 0 6px">Everything in this design is in stock.</p>' : ''}${say ? `<p style="margin:0 0 6px">${say}</p>` : ''}${stock.at ? `<p class="mut" style="font-size:12.5px;margin:0">Checked ${stockTime()}</p>` : ''}${canAsk() ? `<div class="row" style="margin-top:10px">${stock.state === 'signin' ? '<button class="pri" data-act="stocksign">Sign in to LineCraft</button>' : `<button data-act="stockcheck" ${stock.busy ? 'disabled' : ''}>Check now</button>`}</div>` : ''}</section>`;
}
/* A mark on every cabinet on the plan of which there is not enough */
function stockSVG() {
  if (!short.size) return '';
  const r = Math.max(2.6, 7 * ui.px);
  return P.items
    .filter((i) => isCab(i) && shortHere(i) && !dimmed(i))
    .map((i) => {
      const [x, y] = toWorld(i, i.w / 2 - r * 1.15, i.d / 2 - r * 1.15);
      return `<g class="sk"><circle cx="${x}" cy="${y}" r="${r}"/><text x="${x}" y="${y + r * 0.52}" text-anchor="middle" style="fill:var(--on);font-weight:700;font-size:${r * 1.5}px">!</text></g>`;
    })
    .join('');
}
const shortRows = () =>
  [...short.values()].map((q) => ({
    ...q,
    door: shortDoor(q.style),
    day: backText(q.back, Date.now()),
  }));

/* The order and installer list. It must stay free of prices: see orderlist.js */
function orderRows() {
  const map = priceMap(),
    num = numbers(),
    c = calc();
  const list = orderList(
    P.items.filter(isCab).map((i) => {
      const m = map.get(i.code.toUpperCase()),
        z = m || i,
        side = hingeKind(i),
        ret = returnSide(i, P.items);
      return {
        n: num.get(i.id),
        code: i.code,
        name: nm(m?.name ? m : i),
        style: doorName(doorOf(i)),
        size: z.w && z.type !== 'accessory' ? [z.w, z.h, z.d] : null,
        hinge: ret
          ? `Side panel ${ret === 'R' ? 'Right' : 'Left'}`
          : side && (side === 'blind' ? 'Blind side ' : '') + (i.hinge === 'R' ? 'Right' : 'Left'),
        note: i.note || '',
        acc: i.acc || [],
      };
    }),
    c.parts.map((r) => ({
      code: r.code,
      name: nm(r),
      style: r.style ? doorName(r.style) : '',
      qty: r.qty,
      nums: r.nums,
      stock: !!r.auto || !!M.MOLDS[r.code],
    })),
  );
  /* two: there is more than one door style to tell apart */
  return { ...list, finish: orderFinish(c), two: c.styles.length > 1 };
}
/* Door styles and, where the catalog has both, how the cabinets are delivered */
const orderFinish = (c) =>
  doorNames(c) +
  (activeCat().items.some((i) => i.asm) ? (P.opts.asm ? ', assembled' : ', flat pack') : '');

/* ========== 2D çizim ========== */
/* diagonal slats of a wine rack, clipped to the box */
function lattice(w, h) {
  const o = [];
  for (let c = -h + 7.5; c < w; c += 7.5) {
    const x0 = Math.max(0, c),
      x1 = Math.min(w, c + h);
    if (x1 - x0 > 1) {
      o.push([x0, x0 - c, x1, x1 - c], [x0, h - (x0 - c), x1, h - (x1 - c)]);
    }
  }
  return o;
}
/* How a room door opens: from its hinges into the room, or out of it; a sliding door has no arc.
   i.hinge: seen from inside the room. i.swing: 'out' or 'slide', otherwise into the room. */
function doorArc(i) {
  if (i.swing === 'slide') return '';
  const w = i.hinge === 'R' ? i.w / 2 : -i.w / 2,
    k = i.swing === 'out' ? -1 : 1,
    y = (k * i.d) / 2;
  return `<path class="hg" data-door fill="none" d="M${w} ${y}V${y + k * i.w}A${i.w} ${i.w} 0 0 ${w * k < 0 ? 0 : 1} ${-w} ${y}"/>`;
}
function frontSVG(i) {
  const shape = HD.shapeOf(P.style),
    /* handles of another shape than the slim bars, which are drawn as they always were */
    marks = (f) =>
      HD.handlesOn(shape, f, P.style.door === 'slab')
        .map((p) => HD.handleMark(p, h))
        .join(''),
    bar = (f) => HD.SHAPES[shape][['door', 'glass'].includes(f.k) ? 'door' : 'drawer'] === 'bar',
    { w, h, type: t } = i,
    R = (c, x, y, a, b) =>
      `<rect class="${c}" x="${x}" y="${h - y - b}" width="${Math.max(0, a)}" height="${Math.max(0, b)}"/>`;
  let s;
  if (t === 'window')
    return (
      R('l', 0, 0, w, h) + R('gl', 2, 2, w / 2 - 3, h - 4) + R('gl', w / 2 + 1, 2, w / 2 - 3, h - 4)
    );
  if (t === 'door')
    return (
      R('l', 0, 0, w, h) +
      R('in', 5, 8, w - 10, h * 0.38) +
      R('in', 5, h * 0.38 + 13, w - 10, h * 0.62 - 20) +
      `<circle class="dk" cx="${i.hinge === 'R' ? 3.5 : w - 3.5}" cy="${h - 36}" r="1.2"/>`
    );
  if (t === 'opening') return R('l', 0, 0, w, h) + R('in', 2, 0, w - 4, h - 2);
  if (t === 'top' || t === 'fall') return R('st', 0, 0, w, h);
  if (t === 'range')
    return (
      R('st', 0, 0, w, h) +
      R('in', 2, 8, w - 4, 20) +
      R('gl', 5, 12, w - 10, 11) +
      R('dk', 4, 26, w - 8, 1) +
      [0.15, 0.32, 0.5, 0.68, 0.85]
        .map((k) => `<circle class="dk" cx="${w * k}" cy="${h - 32}" r="1.2"/>`)
        .join('')
    );
  if (t === 'dish')
    return R('st', 0, 4, w, h - 4) + R('dk', 0, 0, w, 4) + R('dk', 3, h - 5, w - 6, 1);
  if (t === 'fridge')
    return (
      R('st', 0, 0, w, h) +
      R('in', 0, 2, w, 24) +
      R('in', 0, 26, w / 2, h - 26) +
      R('dk', w / 2 - 2, 36, 1, 24) +
      R('dk', w / 2 + 1, 36, 1, 24) +
      R('dk', 5, 22, w - 10, 1)
    );
  if (WH.isWoodHood(i)) {
    const f = hoodFinish(i),
      /* the colours only when they tell something */
      plain = f.body === P.style.color && !twoTone();
    return WH.frontOf(i)
      .map(
        ({ m, pts }) =>
          `<g ${plain && f[m] === f.body ? '' : `class="tone" style="--tone:${finishHex(f[m])}"`}><path class="l hd" d="M${pts.map(([x, y]) => `${+(x + w / 2).toFixed(3)} ${+(h - y).toFixed(3)}`).join('L')}Z"/></g>`,
      )
      .join('');
  }
  if (t === 'hood')
    return `<path class="st" d="M0 ${h}V${h - 3}L${w * 0.3} ${h * 0.6}V0H${w * 0.7}V${h * 0.6}L${w} ${h - 3}V${h}Z"/>`;
  if (t === 'micro')
    return R('st', 0, 0, w, h) + R('gl', 2, 2, w * 0.68, h - 4) + R('dk', w * 0.74, 3, 1, h - 6);
  if (LTYPE[t]) {
    const l = LTYPE[t],
      up = UPPER.has(t),
      T = up ? 0 : 4.5,
      m = i.mir,
      dw = w - l,
      x = m ? 0 : l;
    return (
      R('l', 0, 0, w, h) +
      R('in', x, T, dw, h - T) +
      R('in', x + 2, T + 2, dw - 4, h - T - 4) +
      /* the handle is on one of its two doors, at the end without hinges */
      (!m === (i.hinge !== 'R')
        ? bar({ k: 'door' })
          ? R(
              'dk',
              m ? 1 : x + dw - 1.6,
              KN.knobY(KN.knobAt(i, up ? 'bot' : 'top', h), T, h - T, 5, 3) - 2.5,
              0.6,
              5,
            )
          : marks({
              k: 'door',
              x,
              y: T,
              w: dw,
              h: h - T,
              hinge: m ? 'R' : 'L',
              hp: KN.knobAt(i, up ? 'bot' : 'top', h),
            })
        : '')
    );
  }
  if (DTYPE[t]) {
    const T = t === 'cornersink' ? 4.5 : 0,
      H = T ? h - 6.75 : h;
    return (
      R('l', 0, 0, w, h) +
      R('in', 2, T, w - 4, H - T) +
      R(t === 'wallcornerglass' ? 'gl' : 'in', 4.5, T + 2.5, w - 9, H - T - 5) +
      (T ? R('in', 2, H, w - 4, 6.75) : '')
    );
  }
  s = R('l', 0, 0, w, h);
  if (t === 'wallopen') {
    for (let k = 1, n = (i.cfg?.n ?? 2) + 1; k < n; k++)
      s += R('in', 0.75, (h * k) / n, w - 1.5, 0.75);
    return s + R('in', 0.75, 0.75, w - 1.5, h - 1.5);
  }
  if (t === 'winerack') {
    for (const g of lattice(w, h)) s += `<path class="in" d="M${g[0]} ${g[1]}L${g[2]} ${g[3]}"/>`;
    return s;
  }
  if (t === 'post') return s + R('in', 0, 6, w, h - 12) + R('in', 1.5, 7, w - 3, h - 14);
  if (t === 'farmsink') s += R('st', 1.5, h - 9.5, w - 3, 10.5);
  for (const f of fronts(i)) {
    if (f.k === 'blank') {
      if (f.w < w) s += R('in', f.x, f.y, f.w, f.h);
      continue;
    }
    s += R('in', f.x + 0.2, f.y + 0.2, f.w - 0.4, f.h - 0.4);
    if (f.k === 'oven' || f.k === 'micro') {
      s +=
        R('gl', f.x + 4, f.y + 3, f.w - 8, f.h - 10) + R('dk', f.x + 3, f.y + f.h - 5, f.w - 6, 1);
      continue;
    }
    const r = f.h < 9 ? 1.5 : 2.5;
    if (P.style.door === 'shaker')
      s += R(f.k === 'glass' ? 'gl' : 'in', f.x + r, f.y + r, f.w - 2 * r, f.h - 2 * r);
    if (f.k === 'door' || f.k === 'glass') {
      const a = f.hinge === 'L' ? f.x + f.w - 0.3 : f.x + 0.3,
        b = f.hinge === 'L' ? f.x + 0.3 : f.x + f.w - 0.3;
      s +=
        `<path class="hg" d="M${a} ${h - f.y - f.h}L${b} ${h - f.y - f.h / 2}L${a} ${h - f.y}"/>` +
        (bar(f)
          ? R(
              'dk',
              f.hinge === 'L' ? f.x + f.w - 1.7 : f.x + 1,
              KN.knobY(f.hp, f.y, f.h, 5, 3) - 2.5,
              0.7,
              5,
            )
          : marks(f));
    } else if (f.k !== 'false' && f.k !== 'blankx')
      s += bar(f)
        ? R(
            'dk',
            f.x + f.w / 2 - 2.5,
            f.k === 'pull' ? f.y + f.h - 3 : f.y + f.h / 2 - 0.35,
            5,
            0.7,
          )
        : marks(f);
  }
  return s;
}
const thumb = (i) => {
  const w = i.w || 20,
    h = i.h || 20;
  return i.type === 'accessory'
    ? `<svg viewBox="0 0 40 20"><path class="in" d="M2 14L30 4L38 7L10 17Z"/></svg>`
    : `<svg viewBox="-1 -1 ${w + 2} ${h + 2}">${frontSVG({ ...i, hinge: 'L' })}</svg>`;
};
function dims(segs, at, vert, txt = 1) {
  let s = '<g class="dim">';
  for (const [a, b] of segs) {
    if (b - a < 0.1) continue;
    const m = (a + b) / 2,
      L1 = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`,
      small = b - a < 11,
      fs = small ? 3.2 : 4.4;
    s += vert
      ? L1(at, a, at, b) +
        L1(at - 1.5, a, at + 1.5, a) +
        L1(at - 1.5, b, at + 1.5, b) +
        `<text style="font-size:${fs}px" text-anchor="middle" transform="translate(${at - 1.5 * txt + (txt < 0 ? 3 : 0)} ${m}) rotate(-90)">${fmt(b - a)}</text>`
      : L1(a, at, b, at) +
        L1(a, at - 1.5, a, at + 1.5) +
        L1(b, at - 1.5, b, at + 1.5) +
        `<text style="font-size:${fs}px" text-anchor="middle" x="${m}" y="${txt > 0 ? at - 1.6 : at + 5}">${fmt(b - a)}</text>`;
  }
  return s + '</g>';
}
const touches = G.touching;
function runs(f, upper) {
  const iv = [];
  for (const i of P.items) {
    if (OPEN.has(i.type) || i.type === 'top' || M.isMold(i) || !touches(i, f)) continue;
    const l = layerOf(i);
    if (upper ? l === 'base' : l === 'upper') continue;
    const s = G.span(i, f);
    iv.push([Math.max(0, s.s0), Math.min(f.len, s.s1)]);
  }
  return chain(iv, f.len);
}
/* Fills the gaps between intervals, for a row of dimensions */
function chain(iv, len) {
  if (!iv.length) return [];
  iv.sort((a, b) => a[0] - b[0]);
  const out = [];
  let p = 0;
  for (const [a, b] of iv) {
    if (a > p + 0.1) out.push([p, a]);
    if (b > p + 0.1) {
      out.push([Math.max(a, p), b]);
      p = b;
    }
  }
  if (p < len - 0.1) out.push([p, len]);
  return out;
}
const opensOn = (f, F = faces()) =>
  P.items.filter((i) => {
    if (!OPEN.has(i.type)) return false;
    const h = G.hostOf(i, F);
    return h && (h.key === f.key || h.key === f.twin);
  });
const openRuns = (f, F) =>
  chain(
    opensOn(f, F).map((i) => {
      const s = G.along(f, i.x, i.y);
      return [s - i.w / 2, s + i.w / 2];
    }),
    f.len,
  );
/* Dimensions along a wall, at `at` inches behind it. Text stays readable from below or from the right. */
function dimsOn(f, segs, at) {
  const back = f.rot >= 90 && f.rot < 270;
  return `<g transform="translate(${back ? f.b.x : f.a.x} ${back ? f.b.y : f.a.y}) rotate(${back ? f.rot - 180 : f.rot})">${dims(
    back ? segs.map(([a, b]) => [f.len - b, f.len - a]) : segs,
    back ? at : -at,
    0,
    back ? -1 : 1,
  )}</g>`;
}
const wallName = (f, F = faces()) => {
  if (f.wall) {
    const name = 'Wall ' + String.fromCharCode(65 + P.walls.findIndex((w) => w.id === f.wall)),
      p = G.at(f, f.len / 2, 6),
      /* a wall outside the room has a floor on one side */
      own = G.wallFloors(P).concat(freeRoom() ? [P.room.pts] : []),
      on = (x, y) => own.some((q) => G.inside(q, x, y)),
      front = on(...p),
      back = on(...G.at(f, f.len / 2, -f.t - 6));
    return front !== back
      ? name + (front ? '' : ', back')
      : `${name}, side ${f.key.endsWith(':a') ? 1 : 2}`;
  }
  if (f.plain) return ['Back', 'Right', 'Front', 'Left'][f.side];
  return 'Wall ' + (F.filter((q) => !q.wall && !q.open && q.side <= f.side).length || f.side + 1);
};
const poly = (p) => p.map((q) => (q.x ?? q[0]) + ' ' + (q.y ?? q[1])).join('L');
/* Endless square grid: a line every foot, a stronger one every four feet */
function gridSVG() {
  const v = ui.vb || planBox(),
    m = 3 * Math.max(v.w, v.h),
    r = `x="${v.x + v.w / 2 - m}" y="${v.y + v.h / 2 - m}" width="${2 * m}" height="${2 * m}"`,
    p = ui.px;
  return `<defs><pattern id="g1" width="12" height="12" patternUnits="userSpaceOnUse"><path d="M12 0H0V12" fill="none" stroke="var(--g1)" stroke-width="${p}"/></pattern><pattern id="g4" width="48" height="48" patternUnits="userSpaceOnUse"><path d="M48 0H0V48" fill="none" stroke="var(--g4)" stroke-width="${p}"/></pattern></defs><rect ${r} fill="var(--paper)"/>${p < 1.8 ? `<rect ${r} fill="url(#g1)"/>` : ''}<rect ${r} fill="url(#g4)"/>`;
}
function wallsSVG(print, F) {
  const R = P.room,
    T = G.WALL;
  let s = print ? '' : gridSVG();
  /* the old room steps back while a new one takes its place */
  if (ui.tool?.cur?.room && !print) s += '<g opacity=".3">';
  if (!R.pts)
    s += `<path d="M${-T} ${-T}H${R.w + T}V${R.d + T}H${-T}ZM0 0V${R.d}H${R.w}V0Z" fill="var(--wall)" fill-rule="evenodd"/>${print ? `<rect width="${R.w}" height="${R.d}" fill="var(--paper)"/>` : ''}`;
  else {
    const p = R.pts,
      n = p.length,
      k = p.findIndex((q) => q.open);
    let d = '';
    if (k < 0) d = `M${poly(p)}Z`;
    else
      for (let j = 1; j <= n; j++) {
        const a = p[(k + j) % n],
          b = p[(k + j + 1) % n];
        if (a.open) continue;
        d += `${p[(k + j - 1) % n].open ? `M${a.x} ${a.y}` : ''}L${b.x} ${b.y}`;
      }
    /* walls are drawn as a thick line, and the floor covers its inner half */
    s += `<path d="${d}" fill="none" stroke="var(--wall)" stroke-width="${2 * T}" stroke-linejoin="miter"/><path d="M${poly(p)}Z" fill="var(--paper)"/>${print ? '' : `<clipPath id="flr"><path d="M${poly(p)}Z"/></clipPath><g clip-path="url(#flr)">${gridSVG().replace(/<defs>.*?<\/defs>/, '')}</g>`}`;
    for (const f of F)
      if (f.open && !freeRoom())
        s += `<path d="M${poly([f.a, f.b])}" stroke="var(--edge)" stroke-width="1.2" stroke-dasharray="6 4" fill="none"/>`;
  }
  /* a floor with an open side shows only in 3D: here it would look like walls that are not there */
  for (const p of G.wallFloors(P))
    if (!p.some((q) => q.open)) s += `<path d="M${poly(p)}Z" fill="var(--floor)"/>`;
  for (const w of P.walls)
    s += `<path d="M${poly(G.wallQuad(w, P.walls))}Z" fill="${w.h && w.h < R.h ? 'var(--half)' : 'var(--wall)'}"/>`;
  if (!simple())
    for (const f of F) {
      if (f.open || f.key.endsWith(':b')) continue;
      const [x, y] = G.at(f, Math.min(9, f.len / 2), -f.t / 2);
      s += `<text x="${x}" y="${y + 1.3}" text-anchor="middle" style="font-size:3.8px;font-weight:700;fill:var(--paper)">${wallName(f, F).replace(/^Wall |,.*/g, '')}</text>`;
    }
  if (ui.tool?.cur?.room && !print) return s + '</g>';
  if (!print)
    for (const f of F) {
      if (f.key.endsWith(':b') || (!f.wall && freeRoom() && P.walls.length)) continue;
      const [a, b] = [0, f.len].map((q) => G.at(f, q, -f.t / 2));
      s += `<path class="wh ${ui.wsel === f.key ? 'on' : ''}" data-w="${f.key}" d="M${poly([a, b])}" stroke-width="${f.t + 2}"/>`;
    }
  return s;
}
/* The places found last: they stay the same while only the view moves */
const sizeSpots = { key: '', spots: [] };
/* Every countertop piece with its size: a row of topRows(), or connected ones as one piece (`one`) */
function topPieces() {
  const pieces = [],
    done = new Set();
  for (const { i, T, items } of topRows()) {
    if (done.has(i)) continue;
    const one = joinedOf(i);
    if (one) {
      const [w, d] = joinSize(one);
      for (const q of one.items) done.add(q);
      pieces.push({ i: one.items[0], T: null, own: true, items: one.items, w, d, one });
      continue;
    }
    const own = !T || T.corner,
      [w, d] = own ? [i.w, i.d] : [T.x1 - T.x0, T.y1 - T.y0];
    pieces.push({ i, T, own, items, w, d });
  }
  return pieces;
}
/* Length and depth of every countertop piece, on the piece. The selected one has its large sizes. */
function topSizesSVG(taken, warnings) {
  const pieces = [];
  for (const { i, T, own, items, w, d, one } of topPieces()) {
    if (
      ui.sel
        ? !ui.more.length && items.some((q) => q.type === 'top' && q.id === ui.sel)
        : items.some((q) => q.id === ui.tsel)
    )
      continue;
    pieces.push({
      x: i.x,
      y: i.y,
      rot: i.rot,
      off: dimmed(i),
      text: `${fmt(w)} × ${fmt(d)}`,
      poly: one
        ? one.rings[0].map(([x, y]) => {
            const [c, s] = [G.cosd(i.rot), G.sind(i.rot)];
            return [(x - i.x) * c + (y - i.y) * s, (y - i.y) * c - (x - i.x) * s];
          })
        : own
          ? counterPoly(i)
          : [
              [T.x0, T.y0],
              [T.x1, T.y0],
              [T.x1, T.y1],
              [T.x0, T.y1],
            ],
    });
  }
  const p = ui.px,
    marks = warnings.map((w) =>
      w.k === 'gap'
        ? quad(
            (w.p[0] + w.q[0]) / 2,
            (w.p[1] + w.q[1]) / 2,
            fmt(w.d).length * 7.5 * p + 9 * p,
            20 * p,
          )
        : quad(...w.at, 19 * p, 19 * p),
    ),
    notes = P.notes.map((n) => {
      const fs = n.fs || 5,
        text = n.k === 'dim' ? fmt(Math.hypot(n.x2 - n.x, n.y2 - n.y)) : String(n.t || ''),
        rows = text.split('\n'),
        w = Math.max(...rows.map((q) => textWidth(q, fs)));
      if (n.k === 'dim') {
        const l = Math.hypot(n.x2 - n.x, n.y2 - n.y) || 1;
        return quad(
          (n.x + n.x2) / 2 - ((n.y2 - n.y) / l) * n.o,
          (n.y + n.y2) / 2 + ((n.x2 - n.x) / l) * n.o,
          w,
          11,
          G.degrees(n.x2 - n.x, n.y2 - n.y),
        );
      }
      const x = n.k === 'arrow' ? n.x2 + (n.x2 < n.x ? -1 : 1) * (1.5 + w / 2) : n.x + w / 2,
        y = n.k === 'arrow' ? n.y2 + 1.6 : n.y,
        h = rows.length * fs * 1.25;
      return quad(x, y - fs + h / 2, w, h);
    }),
    solid = P.items.filter((i) => !M.isMold(i) && !OPEN.has(i.type)),
    edge = solid
      .filter((i) => i.type !== 'top')
      .flatMap((i) => {
        const w = i.w / 2,
          d = i.d / 2,
          l = legOf(i),
          line = !l
            ? [
                [-w, d],
                [w, d],
              ]
            : [[w, l - d], ...(LTYPE[i.type] ? [[l - w, l - d]] : []), [l - w, d]];
        return line
          .map((q) => toWorld(i, ...q))
          .flatMap((q, k, a) => (k ? dashes(a[k - 1], q) : []));
      }),
    around = {
      taken: [...taken, ...marks, ...notes],
      busy: [
        ...solid.filter((i) => layerOf(i) === 'upper').flatMap(worldQuads),
        ...warnings
          .flatMap((w) => w.zones || [])
          .map((z) => z.map((q) => [q.x ?? q[0], q.y ?? q[1]])),
      ],
      lines: [
        ...edge,
        /* a connected countertop has room for its size beside the cabinets */
        ...joined().flatMap((p) =>
          p.polys.flatMap((q) => q.flatMap((a, k) => dashes(a, q[(k + 1) % q.length]))),
        ),
      ],
      solid: [...solid.flatMap(worldQuads), ...P.walls.map((w) => G.wallQuad(w, P.walls))],
    },
    key = JSON.stringify([pieces, around]);
  if (key !== sizeSpots.key) Object.assign(sizeSpots, { key, spots: placeSizes(pieces, around) });
  return pieces
    .map((t, k) => {
      const { x, y, rot, fs } = sizeSpots.spots[k];
      return `<g class="cts ${t.off ? 'off' : ''}" transform="translate(${x} ${y}) rotate(${rot})"><text text-anchor="middle" y="${fs * 0.36}" style="font-size:${fs}px">${t.text}</text></g>`;
    })
    .join('');
}
/* Corner handles, countertop handles, notes and the wall being drawn */
function overSVG() {
  const p = ui.px,
    r = 5.5 * p;
  let s = '';
  if (drag?.to) {
    const [a, b] = [drag.at, drag.to];
    s += `<rect class="mq" x="${Math.min(a[0], b[0])}" y="${Math.min(a[1], b[1])}" width="${Math.abs(a[0] - b[0])}" height="${Math.abs(a[1] - b[1])}"/>`;
  }
  /* on the other tabs only the corners of the wall that was clicked */
  const room = ui.tab === 'room',
    shown = (key) => room || ui.wsel?.split(':')[0] === key;
  if ((room || ui.wsel) && !ui.tool && !ui.placing) {
    /* without outside walls the drawn walls have the handles */
    const own = freeRoom() && P.walls.length ? [] : G.outline(P.room);
    own.forEach((q, k) => {
      if (!shown('s' + k) && !shown('s' + ((k + own.length - 1) % own.length))) return;
      s += `<circle class="vx" data-vx="${k}" cx="${q.x}" cy="${q.y}" r="${r}"/>`;
    });
    for (const w of P.walls.filter((w) => shown(w.id)))
      for (const e of ['a', 'b'])
        s += `<circle class="vx" data-vx="${w.id}:${e}" cx="${w[e + 'x']}" cy="${w[e + 'y']}" r="${r}"/>`;
  }
  const i = sel(),
    T = i ? null : selTop();
  const m = measured();
  /* a window or door in place has its sizes outside the wall */
  if (m && (m === ui.ghost || !OPEN.has(m.type))) s += gapSVG(m, (x, y) => toWorld(m, x, y), p);
  if (gripped())
    s += gripSVG(i, (x, y) => toWorld(i, x, y), p, { rot: i.rot, ends: !M.MOLDS[i.code]?.up });
  s += cutGrips(i, 'lrbf', (x, y) => toWorld(i, x, y), p, i?.rot);
  if (i?.type === 'top' && !ui.more.length)
    s += edges(i, -i.w / 2, i.w / 2, -i.d / 2, i.d / 2, 'rz', 'lrbf');
  if (T?.corner)
    s += `<path class="tsel" d="M${poly(counterPoly(T.i).map((q) => toWorld(T.i, ...q)))}Z"/>`;
  else if (T) s += edges(T.i, T.x0, T.x1, T.y0, T.y1, 'tz', T.wall ? 'lrf' : 'lrbf');
  const t = ui.tool;
  if (!t) return s;
  if (SH.isShape(t.k)) return s + shapeSVG(t);
  const pts = [...t.pts, ...(t.cur ? [t.cur] : [])];
  if (t.k === 'wall') {
    if (pts.length > 1) s += `<path class="dr" d="M${poly(pts)}" stroke-width="${G.WALL}"/>`;
    for (let j = 1; j < pts.length; j++) {
      const a = pts[j - 1],
        b = pts[j],
        l = Math.hypot(b.x - a.x, b.y - a.y);
      if (l < 1) continue;
      s += label((a.x + b.x) / 2, (a.y + b.y) / 2, fmt(l), j === pts.length - 1);
    }
    t.pts.forEach((q, j) => {
      s += `<circle class="vx" cx="${q.x}" cy="${q.y}" r="${j ? r * 0.7 : r * 1.2}" style="pointer-events:none"/>`;
    });
  } else if (pts.length > 1) s += noteSVG(draft(t), true);
  if (t.cur?.snap) s += `<circle class="jn" cx="${t.cur.x}" cy="${t.cur.y}" r="${r * 1.7}"/>`;
  if (t.cur) s += `<circle class="cu" cx="${t.cur.x}" cy="${t.cur.y}" r="${3 * p}"/>`;
  return s;
}
/* An L, U or box before it is placed: its floor, the walls it will get and its sizes */
function shapeSVG(t) {
  const b = t.cur;
  if (!b) return '';
  const W = b.walls.map((w, j) => ({ id: j, t: G.WALL, ...w })),
    m = G.WALL + 14 * ui.px,
    ink = `stroke-width="${1.5 * ui.px}"`;
  return `<g class="sh"><rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.d}" ${ink} stroke-dasharray="${6 * ui.px} ${4 * ui.px}"/>${W.map((w) => `<path d="M${poly(G.wallQuad(w, W))}Z"/>`).join('')}</g>${label(b.x + b.w / 2, b.y - m, fmt(b.w), true)}${label(b.x - G.WALL - 26 * ui.px, b.y + b.d / 2, fmt(b.d), true)}`;
}
/* Outline of a selected countertop with its size. Every side can be dragged. */
function edges(i, x0, x1, y0, y1, k, sides) {
  const p = ui.px,
    at = (x, y) => toWorld(i, x, y),
    c = [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)],
    mx = (x0 + x1) / 2,
    my = (y0 + y1) / 2,
    E = {
      l: [c[3], c[0], at(x0, my)],
      r: [c[1], c[2], at(x1, my)],
      b: [c[0], c[1], at(mx, y0)],
      f: [c[2], c[3], at(mx, y1)],
    };
  let s = `<path class="tsel" d="M${poly(c)}Z"/>`;
  for (const q of sides) {
    /* the pointer shows which way the side moves */
    const [a, b, m] = E[q],
      h = Math.abs(a[0] - b[0]) > Math.abs(a[1] - b[1]);
    s += `<path class="te" data-${k}="${q}" d="M${poly([a, b])}" stroke-width="${14 * p}" style="cursor:${h ? 'ns' : 'ew'}-resize"/><circle class="vx" data-${k}="${q}" cx="${m[0]}" cy="${m[1]}" r="${5.5 * p}" style="cursor:${h ? 'ns' : 'ew'}-resize"/>`;
  }
  const u = at(mx, y1 + 20 * p),
    v = at(x1 + 34 * p, my);
  return s + label(...u, fmt(x1 - x0), true) + label(...v, fmt(y1 - y0), true);
}
/* The gaps of the selected item, or of the one that is being placed, as lines with their size.
   at(x, y): from its own measures to the drawing; p: inches per pixel; up: in an elevation */
function gapSVG(i, at, p, up = false) {
  const { wall } = gapsOf(i),
    inWall = OPEN.has(i.type),
    w = i.w / 2,
    d = up ? i.h / 2 : i.d / 2,
    /* in front of the cabinets, where nothing is written; in an elevation through its middle */
    y = up ? 0 : d + (inWall ? 16 : 14) * p,
    line = (k, a, b) => {
      const g = wall[k];
      if (g === null || g < 0.1) return '';
      const [q, r] = [at(...a), at(...b)],
        dx = r[0] - q[0],
        dy = r[1] - q[1],
        l = Math.hypot(dx, dy) || 1,
        /* a short line at each end */
        n = [(-dy / l) * 5 * p, (dx / l) * 5 * p],
        tick = (e) => `M${e[0] - n[0]} ${e[1] - n[1]}L${e[0] + n[0]} ${e[1] + n[1]}`;
      return `<path class="gap" d="M${q}L${r}${tick(q)}${tick(r)}"/>${label((q[0] + r[0]) / 2, (q[1] + r[1]) / 2, fmt(gap0(g)), false, p)}`;
    };
  let s = line('l', [-w, y], [-w - wall.l, y]) + line('r', [w, y], [w + wall.r, y]);
  if (up) {
    if (i.z > 0.1) {
      wall.f = i.z;
      s += line('f', [0, d], [0, d + i.z]);
    }
    if (i.z > 0.1 || inWall) s += line('t', [0, -d], [0, -d - wall.t]);
  } else if (wall.b > 1)
    s += line('b', [0, -d], [0, -d - wall.b]) + line('f', [0, d], [0, d + wall.f]);
  return `<g class="gaps">${s}</g>`;
}
/* The one item whose gaps are shown */
const measured = () => {
  const i = ui.ghost || (ui.more.length ? null : sel());
  return i && !M.isMold(i) && !ui.tool ? i : null;
};
/* The selected molding, while its ends can be dragged */
const gripped = () => {
  const i = sel();
  return i && M.isMold(i) && ui.grip === i.id && !ui.more.length ? i : null;
};
/* Handles on the ends of a molding, with its size. at(x, y): from its own measures to the drawing;
   p: inches per pixel; rot: its direction in the drawing. An upright piece has its ends at the top and
   the bottom, which only an elevation shows. */
function gripSVG(i, at, p, { rot = 0, ends = true, up = false }) {
  const w = i.w / 2,
    d = i.d / 2,
    side = (turn) => {
      const a = (((rot + turn) % 180) + 180) % 180;
      return a < 23 || a > 157 ? 'ew' : a > 67 && a < 113 ? 'ns' : a < 90 ? 'nwse' : 'nesw';
    },
    lies = side(0) === 'ew',
    H = [];
  if (ends)
    H.push(
      ['l', -w - (i.rl && !up ? i.d : 0), 0, side(0), -1],
      ['r', w + (i.rr && !up ? i.d : 0), 0, side(0), 1],
    );
  if (ends && !up) {
    /* the pieces around the ends */
    if (i.rl || i.cut?.rl === 0) H.push(['al', -w - d, -d - i.rl, side(90)]);
    if (i.rr || i.cut?.rr === 0) H.push(['ar', w + d, -d - i.rr, side(90)]);
  }
  if (up && !ends) H.push(['t', 0, -i.h / 2, 'ns', 1], ['b', 0, i.h / 2, 'ns', -1]);
  const dot = ([k, x, y, cur]) => {
      const [a, b] = at(x, y),
        c = `data-mz="${k}" cx="${a}" cy="${b}"`;
      return `<circle ${c} r="${12 * p}" style="fill:transparent;cursor:${cur}-resize"/><circle class="vx" ${c} r="${5.5 * p}" style="cursor:${cur}-resize"/>`;
    },
    text = (x, y, t, on) => label(...at(x, y), t, on, p),
    live = !!drag?.mz,
    size = drag?.mz === 'al' ? i.rl : drag?.mz === 'ar' ? i.rr : up && !ends ? i.h : i.w;
  let s = H.map(dot).join('');
  if (up && !ends) {
    s += text(46 * p, 0, fmt(size), true);
    if (!live) for (const [, x, y] of H) s += text(x + 54 * p, y, 'Drag here');
    return s;
  }
  if (!ends) return s;
  const off = (up ? i.h / 2 : d) + (lies ? 24 : 54) * p,
    long = i.w / p;
  if (live || long > 150) s += text(0, off, fmt(size), true);
  if (!live)
    for (const [, x, , , out] of H.filter((q) => q[4]))
      s += text(x + (long > 230 ? 0 : out * (lies ? 44 : 14) * p), off, 'Drag here');
  return s;
}
/* Handles just outside the sides of a panel, filler or post, which is cut to size. at(x, y): from its own
   measures to the drawing; on an elevation, y is its height */
function cutGrips(i, keys, at, p, rot = 0) {
  if (!i || !CUT.has(i.type) || ui.more.length || ui.tool || ui.placing) return '';
  const off = 14 * p,
    w = i.w / 2 + off,
    v = (keys.includes('t') ? i.h : i.d) / 2 + off,
    place = { l: [-w, 0], r: [w, 0], b: [0, -v], f: [0, v], t: [0, -v], z: [0, v] },
    live = drag?.cz;
  return RS.cutSides(i, priceMap().get(i.code.toUpperCase()), keys)
    .map((k) => {
      const [x, y] = at(...place[k]),
        a = (((rot + (RS.SIZE[k] === 'w' ? 0 : 90)) % 180) + 180) % 180,
        cur = a < 23 || a > 157 ? 'ew' : a > 67 && a < 113 ? 'ns' : a < 90 ? 'nwse' : 'nesw',
        c = `data-cz="${k}" cx="${x}" cy="${y}"`;
      return (
        `<circle ${c} r="${12 * p}" style="fill:transparent;cursor:${cur}-resize"/><circle class="vx" ${c} r="${5.5 * p}" style="cursor:${cur}-resize"/>` +
        (live === k ? label(x, y - 24 * p, fmt(i[RS.SIZE[k]]), true, p) : '')
      );
    })
    .join('');
}
const label = (x, y, t, on, p = ui.px) => {
  const k = 12 * p,
    w = t.length * k * 0.62 + k * 0.7;
  return `<g style="pointer-events:none"><rect x="${x - w / 2}" y="${y - k * 0.8}" width="${w}" height="${k * 1.6}" rx="${k * 0.3}" fill="${on ? 'var(--blue)' : 'var(--panel)'}" stroke="var(--blue)" stroke-width="${p}"/><text x="${x}" y="${y + k * 0.36}" text-anchor="middle" style="font-size:${k}px;font-weight:600;fill:${on ? 'var(--on)' : 'var(--blue)'}">${t}</text></g>`;
};
/* Notes, arrows and hand-placed dimensions */
const draft = (t) => {
  const [a, b, c] = [...t.pts, t.cur];
  if (t.k === 'arrow') return { k: 'arrow', x: a.x, y: a.y, x2: b.x, y2: b.y, t: '' };
  const n = { k: 'dim', x: a.x, y: a.y, x2: b.x, y2: b.y, o: 0 };
  if (c) n.o = dimOff(n, c.x, c.y);
  return n;
};
const dimOff = (n, x, y) => {
  const l = Math.hypot(n.x2 - n.x, n.y2 - n.y) || 1;
  return Math.round(((x - n.x) * -(n.y2 - n.y) + (y - n.y) * (n.x2 - n.x)) / l);
};
function noteSVG(n, ghost) {
  const on = ui.nsel === n.id && !ghost,
    st = `class="nt ${on ? 'on' : ''}" ${ghost ? 'style="pointer-events:none"' : `data-n="${n.id}"`}`,
    text = (x, y, a = 'start') =>
      String(n.t || '')
        .split('\n')
        .map(
          (l, k) =>
            `<text x="${x}" y="${y + k * (n.fs || 5) * 1.25}" text-anchor="${a}" style="font-size:${n.fs || 5}px">${esc(l)}</text>`,
        )
        .join('');
  if (n.k === 'note') return `<g ${st}>${text(n.x, n.y)}</g>`;
  if (n.k === 'arrow') {
    const a = Math.atan2(n.y - n.y2, n.x - n.x2),
      q = (d) => `${n.x + 5 * Math.cos(a + Math.PI + d)} ${n.y + 5 * Math.sin(a + Math.PI + d)}`;
    return `<g ${st}><path class="hit" d="M${n.x} ${n.y}L${n.x2} ${n.y2}"/><path class="ln" d="M${n.x} ${n.y}L${n.x2} ${n.y2}"/><path class="hd" d="M${n.x} ${n.y}L${q(0.35)}L${q(-0.35)}Z"/>${text(n.x2 + (n.x2 < n.x ? -1.5 : 1.5), n.y2 + 1.6, n.x2 < n.x ? 'end' : 'start')}</g>`;
  }
  const l = Math.hypot(n.x2 - n.x, n.y2 - n.y),
    f = {
      a: { x: n.x, y: n.y },
      b: { x: n.x2, y: n.y2 },
      len: l,
      rot: G.degrees(n.x2 - n.x, n.y2 - n.y),
    },
    back = f.rot >= 90 && f.rot < 270,
    v = back ? -n.o : n.o;
  return `<g ${st}><g transform="translate(${back ? n.x2 : n.x} ${back ? n.y2 : n.y}) rotate(${back ? f.rot - 180 : f.rot})"><path class="ex" d="M0 0V${v}M${l} 0V${v}"/><path class="hit" d="M0 ${v}H${l}"/>${dims([[0, l]], v)}</g></g>`;
}
function planSVG(print) {
  const R = P.room,
    F = faces(),
    bad = print ? new Set() : conflicts(),
    two = twoTone(),
    num = numbers(),
    /* codes and dimensions that the countertop sizes stay away from */
    taken = [];
  let s = wallsSVG(print, F);
  const ord = { open: 0, base: 1, tall: 2, upper: 3 },
    /* a molding is above its cabinet, also when the cabinet came later */
    lay = (i) => (i.type === 'top' ? 1.5 : ord[layerOf(i)] + (M.isMold(i) ? 0.3 : 0)),
    /* quotes show only what is saved in the design */
    own = print ? [] : autoMolds(),
    /* the code and number of these cabinets make room for the line of their toe kick */
    lined = new Set(own.filter((m) => m.z === 0).flatMap((m) => m.on.map((k) => AM.frontOf(k)[0]))),
    its = [...P.items, ...own].sort((a, b) => lay(a) - lay(b));
  if (ui.ghost && !print) its.push(ui.ghost);
  /* bar tops are part of their wall: a click goes to the wall */
  for (const i of barTops())
    s += `<g class="it top cap" style="pointer-events:none" transform="translate(${i.x} ${i.y}) rotate(${i.rot})"><rect class="b" x="${-i.w / 2}" y="${-i.d / 2}" width="${i.w}" height="${i.d}"/></g>`;
  /* connected countertops: the stone in the gaps, and one line around the whole */
  let ones = joined()
    .map((p) => {
      const pick = ui.tab === 'surfaces' && !print,
        gray = !print && dimmed(p.items[0]) ? 'off' : '';
      return `<g class="it ${gray} one">${p.fills.map((q) => `<path class="ctp fill" ${pick ? `data-top="${q.of}"` : 'style="pointer-events:none"'} d="M${poly(q.poly.map(([x, y]) => [q.x + x, q.y + y]))}Z"/>`).join('')}<path class="around" d="${p.rings.map((r) => `M${poly(r)}Z`).join('')}"/></g>`;
    })
    .join('');
  /* every other countertop: one line around it, none between its cabinets */
  ones += topPieces()
    .filter((p) => !p.one && p.i.type !== 'top' && !p.i.poly)
    .map(({ i, items }) => {
      const shapes = items.map((q) => counterPoly(q).map((v) => toWorld(q, ...v))),
        rings = shapes.length > 1 ? CN.union(shapes) : shapes;
      return `<path class="rim ${!print && dimmed(i) ? 'off' : ''}" d="${rings.map((r) => `M${poly(r)}Z`).join('')}"/>`;
    })
    .join('');
  for (const i of its) {
    /* over the cabinets under them, and under the wall cabinets */
    if (lay(i) > 1.5) {
      s += ones;
      ones = '';
    }
    const l = layerOf(i),
      w = i.w / 2,
      d = i.d / 2,
      off = !print && dimmed(i);
    if (M.isMold(i)) {
      const m = moldPlan(i, print, off);
      /* on the Surfaces tab a click on a countertop is not for the toe kick below it */
      s +=
        ui.tab === 'surfaces' && P.opts.counter && i.z < 1 && !isSel(i.id)
          ? `<g style="pointer-events:none">${m}</g>`
          : m;
      continue;
    }
    let g;
    const g0 = legOf(i);
    if (LTYPE[i.type])
      g = `<path class="b" d="M${-w} ${-d}H${w}V${-d + g0}H${-w + g0}V${d}H${-w}Z"/><path class="fr" fill="none" d="M${w} ${-d + g0}H${-w + g0}V${d}"/>`;
    else if (g0)
      g =
        `<path class="b" d="M${-w} ${-d}H${w}V${-d + g0}L${-w + g0} ${d}H${-w}Z"/><path class="fr" d="M${w} ${-d + g0}L${-w + g0} ${d}"/>` +
        (i.type === 'cornersink'
          ? `<rect class="in" x="-11" y="-2" width="22" height="15" rx="2" transform="rotate(-45)"/>`
          : '');
    else {
      g = `<rect class="b" x="${-w}" y="${-d}" width="${i.w}" height="${i.d}"/>`;
      if (i.type === 'door') g += doorArc(i);
      else if (i.type === 'window') g += `<path class="in" d="M${-w} 0H${w}"/>`;
      else if (!['panel', 'backpanel', 'post', 'opening', 'top', 'fall'].includes(i.type))
        g += `<path class="fr" d="M${-w} ${d}H${w}"/>`;
      const ret = returnSide(i, P.items);
      if (ret) {
        const [x0, y0, x1, y1] = returnBoards(i, ret).side;
        g += `<path class="in" d="M${x0} ${y0}V${y1}M${x1} ${y0}V${y1}M${-w} ${y1}H${w}"/>`;
      }
      if (i.type === 'sink' || i.type === 'farmsink' || i.type === 'vanitycombo') {
        const q = i.d <= 21 ? 9 : i.w / 2 - 4;
        g += `<rect class="in" x="${-q}" y="${-d + 4.5}" width="${2 * q}" height="${i.d - (i.type === 'farmsink' ? 4 : 9)}" rx="2"/>`;
      }
      if (i.type === 'range')
        g += [
          [-0.25, -0.22],
          [0.25, -0.22],
          [-0.25, 0.18],
          [0.25, 0.18],
        ]
          .map((p) => `<circle class="in" cx="${p[0] * i.w}" cy="${p[1] * i.d}" r="3.6"/>`)
          .join('');
    }
    const [ew, ed] = ext(i),
      n = num.get(i.id),
      up = l === 'upper',
      lab = i.code,
      vert = ew < lab.length * 2.5 + 1 && ed > ew,
      av = vert ? ed : ew,
      fs = Math.min(i.type === 'corner' ? 3 : 4.2, (av - 1) / (lab.length * 0.62));
    let cx = i.x,
      cy = i.y;
    const nl = OPEN.has(i.type) || i.type === 'panel' || i.type === 'fall' || THIN.has(i.type);
    if (!nl && !up) {
      const q = toWorld(
        i,
        i.type === 'corner' ? 2.5 : 0,
        i.type === 'corner'
          ? 3
          : i.d * 0.25 - (lined.has(i.id) && i.d > 20 && !isCorner(i) ? 1 : 0),
      );
      cx = q[0];
      cy = q[1];
    }
    if (!nl)
      taken.push(
        quad(
          cx + (n && vert ? 0.12 * fs : 0),
          cy + (n && !vert ? 0.12 * fs : 0),
          textWidth(lab, fs) * 1.15,
          fs * (n ? 1.75 : 0.9),
          vert ? 90 : 0,
        ),
      );
    const tx = nl
      ? ''
      : `<g transform="translate(${cx} ${cy})${vert ? ' rotate(-90)' : ''}"><text text-anchor="middle" y="${n ? 0 : fs * 0.35}" style="font-size:${fs}px;font-weight:600">${esc(lab)}</text>${n ? `<text text-anchor="middle" y="${fs * (lined.has(i.id) ? 0.8 : 0.95)}" style="font-size:${fs * 0.8}px;fill:var(--no,var(--blue))">${n}</text>` : ''}</g>`;
    if (i.type !== 'top' && P.opts.counter) {
      /* only the Surfaces tab selects countertops; elsewhere a click goes to the cabinet */
      const c = counterPoly(i),
        pick = ui.tab === 'surfaces' && !print;
      if (c)
        g += `<path class="ctp" ${pick ? `data-top="${i.id}"` : 'style="pointer-events:none"'} d="M${poly(c)}Z"/>`;
    }
    for (const a of accBoxes(i))
      g += `<rect class="ac" x="${-a.w / 2}" y="${i.d / 2 - 1 - a.d}" width="${a.w}" height="${a.d}"/>`;
    if (ui.over === i.id && !print)
      g += `<rect class="over" x="${-w}" y="${-d}" width="${i.w}" height="${i.d}"/>`;
    s += `<g class="it ${two && isCab(i) ? 'tone' : ''} ${l === 'base' ? '' : l} ${i.src === 'app' ? 'app' : ''} ${i.type === 'top' || i.type === 'fall' ? 'top' : ''} ${bad.has(i.id) ? 'bad' : ''} ${isSel(i.id) && !print ? 'sel' : ''} ${off ? 'off' : ''}" data-id="${i.id}" ${i === ui.ghost ? 'style="opacity:.6;pointer-events:none"' : ''}><g ${two && isCab(i) ? tone(i) : ''} transform="translate(${i.x} ${i.y}) rotate(${i.rot})">${g}</g>${tx}</g>`;
  }
  s += ones;
  const up = ui.layer === 'upper' && !print,
    /* walls inside the room have their dimensions where countertops can be */
    keep = (f, segs, at) => {
      for (const [a, b] of segs)
        taken.push(quad(...G.at(f, (a + b) / 2, -at - 3), textWidth(fmt(b - a), 4.4), 5, f.rot));
    };
  for (const f of F) {
    /* only the sizes of the shape that takes the place of this room */
    if (ui.tool?.cur?.room && !print) break;
    const r = runs(f, up),
      t = f.t,
      shown = sel(),
      o =
        print ||
        ui.tab === 'room' ||
        (shown && OPEN.has(shown.type) && opensOn(f, F).includes(shown))
          ? openRuns(f, F)
          : [];
    if (f.wall) {
      /* all sizes of an outside wall are behind it: what stands there, and further out its length */
      const room = G.roomSide(P, f, F),
        rows = r.length ? [r] : [];
      if (room ? room === f && r.length !== 1 : !r.length && f.key.endsWith(':a'))
        rows.push([[0, f.len]]);
      rows.forEach((segs, k) => {
        s += dimsOn(f, segs, t + 4 + 9 * k);
        keep(f, segs, t + 4 + 9 * k);
      });
      continue;
    }
    if (f.open) {
      /* where no wall stands there is nothing to measure */
      if (freeRoom()) continue;
      s += dimsOn(f, [[0, f.len]], 5);
      continue;
    }
    const last = R.pts || f.side === 0 || f.side === 3;
    if (r.length) s += dimsOn(f, r, t + 7);
    if (last) s += dimsOn(f, [[0, f.len]], t + (r.length || !R.pts ? 16 : 7));
    if (o.length)
      s += `<g class="od">${dimsOn(f, o, t + (last && (r.length || !R.pts) ? 25 : 16))}</g>`;
  }
  for (const n of P.notes) s += noteSVG(n);
  if (print) return s;
  const warnings = C.mergeWarnings(allWarnings());
  return s + topSizesSVG(taken, warnings) + stockSVG() + warnSVG(warnings) + overSVG();
}
/* An automatic piece looks like a molding, but it is not an item of the design */
const moldClass = (i) => (AM.isAuto(i.id) ? 'auto' : 'it mold');
/* The part of the selected molding that was right-clicked */
function marked() {
  const i = sel(),
    p = ui.part;
  return i && p?.id === i.id && !ui.more.length && MP.legsOf(i).includes(p.leg) ? p : null;
}
/* That part, and the place where a point would go, in the measures of the molding */
function markSVG(i) {
  const p = marked();
  if (!p) return '';
  const w = i.w / 2,
    at = M.MOLDS[i.code]?.at ?? 0,
    y = -i.d / 2 - (p.s + at),
    [x0, y0] = p.leg === 'f' ? [p.s, 0] : [(p.leg === 'l' ? -1 : 1) * (w + i.d / 2), y];
  return `${MP.legsOf(i).length > 1 ? `<path class="mpart" d="M${poly(MP.legBox(i, p.leg, 0.3))}Z"/>` : ''}${p.s === null ? '' : `<circle class="mpoint" cx="${x0}" cy="${y0}" r="${4 * ui.px}"/>`}`;
}
/* A molding from above: its real outline, and a wider invisible one that is easy to click */
function moldPlan(i, print, off) {
  const on = isSel(i.id) && !print,
    w = i.w / 2,
    line = [...M.sweep(i, 0), ...M.sweep(i, i.d).reverse()],
    { up, slot } = M.MOLDS[i.code] || {},
    /* a quarter round lies against the toe kick: each is easy to click on its free side */
    [back, front] = slot === 'toe' ? [1.5, 0] : slot === 'round' ? [0, 1.5] : [0.75, 0.75],
    a = i.rot > 90 && i.rot <= 270 ? 180 : 0;
  return `<g class="${moldClass(i)} ${on ? 'sel' : ''} ${off ? 'off' : ''}" data-id="${i.id}" ${i === ui.ghost ? 'style="opacity:.75;pointer-events:none"' : ''}><title>${esc(i.code)} ${esc(nm(i))}, ${fmt(M.moldLength(i))}</title><g transform="translate(${i.x} ${i.y}) rotate(${i.rot})"><rect class="hit" x="${-w - 1}" y="${-i.d / 2 - back}" width="${i.w + 2}" height="${i.d + back + front}"/>${MP.legsOf(
    i,
  )
    .slice(1)
    .map((leg) => `<path class="hits" d="M${poly(MP.legBox(i, leg, 0.75))}Z"/>`)
    .join('')}<path class="b" d="M${poly(line)}Z"/>${on ? markSVG(i) : ''}${
    on || i === ui.ghost || (print && !up)
      ? `<text text-anchor="middle" transform="translate(0 ${i.d / 2 + (a ? 1 : 3.2)}) rotate(${a})" style="font-size:3px;font-weight:600">${esc(i.code)}${print ? '' : ' ' + fmt(up ? i.h : i.w)}</text>`
      : ''
  }</g></g>`;
}
/* The part of the plan to show: the room, inner walls and notes, with space for dimensions */
function planBox(print) {
  const X = [0, P.room.w],
    Y = [0, P.room.d];
  for (const w of P.walls) {
    X.push(w.ax, w.bx);
    Y.push(w.ay, w.by);
  }
  for (const q of G.wallFloors(P).flat()) {
    X.push(q.x);
    Y.push(q.y);
  }
  for (const n of P.notes) {
    X.push(n.x, n.x2 ?? n.x + String(n.t || '').length * 2.5);
    Y.push(n.y, n.y2 ?? n.y);
  }
  const x = Math.min(...X),
    y = Math.min(...Y),
    e =
      P.room.pts ||
      (print && P.items.some((i) => OPEN.has(i.type))) ||
      (!print && ui.tab === 'room')
        ? 12
        : 0;
  return {
    x: x - 30 - e,
    y: y - 37 - e / 2,
    w: Math.max(...X) - x + 52 + 2.4 * e,
    h: Math.max(...Y) - y + 62 + 1.6 * e,
  };
}
function elevSVG(f, print) {
  const r = f.rot,
    len = f.len,
    H = f.h,
    u = (i) => G.along(f, i.x, i.y),
    wide = (i) => ext(i, i.rot - r)[0],
    two = twoTone(),
    num = numbers();
  let a = '',
    b = '',
    c = '',
    m = '',
    o = '';
  /* a click on the code is a click on the cabinet below it */
  const t = (i) =>
    `<g style="pointer-events:none"><text text-anchor="middle" x="${u(i)}" y="${H - i.z - i.h / 2 + 1.5}" style="font-size:${Math.min(4.6, (wide(i) - 1) / (i.code.length * 0.62))}px;font-weight:600;paint-order:stroke;stroke:var(--draw);stroke-width:1.4px">${esc(i.code)}</text>` +
    (num.get(i.id)
      ? `<text text-anchor="middle" x="${u(i)}" y="${H - i.z - i.h / 2 + 5.6}" style="font-size:3.6px;fill:var(--blue);paint-order:stroke;stroke:var(--draw);stroke-width:1.2px">${num.get(i.id)}</text>`
      : '') +
    '</g>';
  const g = (i, w, x) =>
    `<g class="it ${two && isCab(i) ? 'tone' : ''} ${isSel(i.id) ? 'sel' : ''}" data-id="${i.id}" style="cursor:pointer" transform="translate(${u(i) - w / 2} ${H - i.z - i.h})">${two && isCab(i) ? `<g ${tone(i)}>${x}</g>` : x}</g>`;
  if (P.style.splash === B.STRIP)
    for (const q of splash())
      if (q.key === f.key)
        a += `<rect class="st strip" x="${q.a}" y="${H - q.y1}" width="${q.b - q.a}" height="${q.y1 - q.y0}"/>`;
  const ops = opensOn(f);
  for (const i of ops) {
    o += g(i, i.w, frontSVG(i));
    c += `<text text-anchor="middle" x="${u(i)}" y="${H - i.z - i.h + 6}" style="font-size:${Math.min(4, i.w / 9)}px;fill:var(--dt);paint-order:stroke;stroke:var(--draw);stroke-width:1.4px">${fmt(i.w)} × ${fmt(i.h)}</text>`;
    if (i.z > 0)
      c += `<text text-anchor="middle" x="${u(i)}" y="${H - i.z - 4}" style="font-size:${Math.min(3.4, i.w / 11)}px;fill:var(--dt);paint-order:stroke;stroke:var(--draw);stroke-width:1.4px">${fmt(i.z)} from floor</text>`;
  }
  /* moldings that stand out further are in front of the others */
  const out = (i) => (M.isMold(i) && M.MOLDS[i.code] ? M.MOLDS[i.code].at + i.d : 0),
    all = [...(print ? [] : autoMolds()), ...P.items].sort((i, j) =>
      M.isMold(i) && M.isMold(j) ? out(i) - out(j) : M.isMold(i) - M.isMold(j),
    );
  for (const i of all) {
    if (M.isMold(i)) {
      /* along cabinets on this wall */
      const q = G.off(f, i.x, i.y);
      /* what goes around the end of a cabinet is seen from its own end */
      const end = !!i.side && !M.MOLDS[i.code]?.up,
        rot = end ? i.rot + (i.side === 'bs' ? 90 : -90) : i.rot;
      if (!sameRot(rot, r) || q < 0 || q > 34 || u(i) < -1 || u(i) > len + 1) continue;
      const x0 = end ? (i.d - i.w) / 2 : i.rl ? i.d : 0,
        w = end ? i.d : i.w + x0 + (i.rr ? i.d : 0),
        mark = isSel(i.id) && !print && !M.MOLDS[i.code]?.up ? marked() : null,
        part = MP.legsOf(i).length > 1 && mark?.leg,
        spot = mark?.leg === 'f' ? mark.s : null,
        P0 = M.profile(i.code, i.h, i.d),
        lines = M.MOLDS[i.code]?.up
          ? []
          : [...new Set(P0.map((p) => p[1]))].filter((y) => y > 0.2 && y < i.h - 0.2);
      m += `<g class="${moldClass(i)} ${isSel(i.id) ? 'sel' : ''}" data-id="${i.id}" style="cursor:pointer" transform="translate(${u(i) - i.w / 2 - x0} ${H - i.z - i.h})"><title>${esc(i.code)}, ${fmt(M.moldLength(i))}</title><rect class="hit" y="-1" width="${w}" height="${i.h + 2}"/><rect class="b" width="${w}" height="${i.h}"/>${[
        lines[0],
        lines.at(-1),
      ]
        .filter((y) => y)
        .map((y) => `<path class="in" d="M0 ${i.h - y}H${w}"/>`)
        .join(
          '',
        )}${part ? `<rect class="mpart" x="${{ f: x0, l: 0, r: x0 + i.w }[part]}" width="${part === 'f' ? i.w : i.d}" height="${i.h}"/>` : ''}${spot === null ? '' : `<circle class="mpoint" cx="${x0 + i.w / 2 + spot}" cy="${i.h / 2}" r="0.9"/>`}${i.h >= 3 && !end && !M.MOLDS[i.code]?.up ? `<text x="${w / 2}" y="${i.h / 2 + 0.9}" text-anchor="middle" style="font-size:2.6px;font-weight:600">${esc(i.code)}</text>` : ''}</g>`;
      continue;
    }
    if (OPEN.has(i.type) || !touches(i, f)) continue;
    const co = isCorner(i);
    if (sameRot(i.rot, r))
      for (const q of accBoxes(i))
        m += `<g style="pointer-events:none" transform="translate(${u(i) - q.w / 2} ${H - i.z - q.y - q.h})"><title>${esc(q.code)}</title><rect class="ac" width="${q.w}" height="${q.h}"/></g>`;
    if (sameRot(i.rot, r)) {
      a += g(i, i.w, frontSVG(i));
      if (i.type !== 'top' && i.type !== 'fall') c += t(i);
    } else if (co && sameRot(i.rot + 270, r)) {
      a += g(i, i.d, frontSVG({ ...i, mir: 1 }));
      c += t(i);
    } else {
      const w = wide(i);
      b += g(
        i,
        w,
        `<rect class="${i.type === 'fall' ? 'st' : 'sideb'}" width="${w}" height="${i.h}"/>`,
      );
      if (i.type !== 'top' && i.type !== 'fall') c += t(i);
    }
    if (P.opts.counter && i.type !== 'top' && counterPoly(i)) {
      const w = wide(i),
        q = sameRot(i.rot, r) && !co ? overhang(i) : { l: 0, r: 0 };
      b += `<rect class="st tp ${selTop()?.items.includes(i) && !ui.sel ? 'on' : ''}" data-top="${i.id}" x="${u(i) - w / 2 - q.l}" y="${H - topOf(i) - topThick()}" width="${w + q.l + q.r}" height="${topThick()}"/>`;
    }
  }
  for (const i of joinFills()) {
    const p = i.poly.map(([x, y]) => [i.x + x, i.y + y]),
      S = p.map((q) => G.along(f, ...q)),
      a = Math.max(0, Math.min(...S)),
      z = Math.min(len, Math.max(...S)),
      near = Math.min(...p.map((q) => G.off(f, ...q)));
    if (Math.abs(near) < 1 && z > a)
      b += `<rect class="st tp" data-top="${i.of}" x="${a}" y="${H - i.z - i.h}" width="${z - a}" height="${i.h}"/>`;
  }
  for (const i of barTops())
    if (i.id === 'cap:' + f.wall)
      b += `<rect class="st tp" style="pointer-events:none" x="${G.along(f, i.x, i.y) - i.w / 2}" y="${H - i.z - i.h}" width="${i.w}" height="${i.h}"/>`;
  return (
    `<rect x="0" y="0" width="${len}" height="${H}" fill="var(--sheet)" stroke="var(--ink)" stroke-width=".7"/>${o}${a}${b}${m}${c}<path d="M-6 ${H}H${len + 6}" stroke="var(--ink)" stroke-width="1.2"/>` +
    dims(runs(f, true), -7) +
    dims(runs(f, false), H + 8, 0, -1) +
    dims([[0, len]], H + 19, 0, -1) +
    dims([[0, H]], -7, 1)
  );
}

/* The wall that the Elevations view shows */
const elevFace = (F = solid()) => F.find((f) => f.key === ui.wall) || F[0];
/* Draws the elevation again, with the handles of a molding on this wall */
function drawElev() {
  const s = $('#svg[data-k=elev]'),
    f = elevFace(),
    i = gripped();
  if (!s || !f) return;
  let h = elevSVG(f);
  const m = measured();
  if (m && sameRot(m.rot, f.rot) && (OPEN.has(m.type) ? opensOn(f).includes(m) : touches(m, f))) {
    const x = G.along(f, m.x, m.y),
      y = f.h - m.z - m.h / 2;
    h += gapSVG(m, (a, b) => [x + a, y + b], 1 / s.getScreenCTM().a, true);
  }
  if (
    i &&
    !(i.side && !M.MOLDS[i.code]?.up) &&
    s.querySelector(`[data-id="${CSS.escape(i.id)}"]`)
  ) {
    const x = G.along(f, i.x, i.y),
      y = f.h - i.z - i.h / 2;
    h += gripSVG(i, (a, b) => [x + a, y + b], 1 / s.getScreenCTM().a, {
      ends: !M.MOLDS[i.code]?.up,
      up: true,
    });
  }
  if (m && sameRot(m.rot, f.rot) && touches(m, f)) {
    const x = G.along(f, m.x, m.y),
      y = f.h - m.z - m.h / 2;
    h += cutGrips(m, 'lrtz', (a, b) => [x + a, y + b], 1 / s.getScreenCTM().a);
  }
  s.innerHTML = h;
}

/* ========== Arayüz ========== */
/* What the 3D view needs from this file */
export const K = {
  get P() {
    return P;
  },
  /* only for the page of a customer, which has no projects of its own (viewer/main.js) */
  open(p) {
    P = p;
  },
  get ui() {
    return ui;
  },
  STYLE,
  MATS,
  matRev: 0,
  OPEN,
  UPPER,
  NOTOE,
  LTYPE,
  DTYPE,
  THIN,
  legOf,
  isCorner,
  topOf,
  crowned,
  doorOf,
  hoodFinish,
  lattice,
  fronts,
  layerOf,
  counterPoly,
  extraTops,
  joined,
  joinSize,
  returnSide: (i) => returnSide(i, P.items),
  knobAt: KN.knobAt,
  /* a click on item id, or on nothing; add: with Ctrl or Shift */
  pick(id, add) {
    if (!add) pick(id ? [id] : []);
    else if (id) pick(GR.toggled(selIds(), id));
  },
  selIds: () => selIds(),
  fallJoint,
  autoMolds,
  splash,
  toWorld,
  box,
  touches,
  faces,
  opensOn,
  overhang,
  coveredBy,
  accBoxes,
  edgeOf,
  workTop,
  topThick,
  ext,
  L,
  toast,
  view: null,
  failed: false,
  /* a promise that ends when the 3D engine is loaded, or failed to load */
  ready: null,
};
const opt = (v, l, s) =>
  `<option value="${esc(v)}" ${v === s ? 'selected' : ''}>${esc(l)}</option>`;
const pair = (x) => (Array.isArray(x) ? L(...x) : x);
function render() {
  document.documentElement.lang = S.lang;
  if (ui.sel || ui.wsel || ui.nsel || ui.placing || ui.tool) ui.tsel = null;
  if (ui.line && (ui.view !== 'plan' || ui.placing || ui.tool || ui.sel !== ui.line.id)) stopLine();
  if (ui.aim && (!sel() || !['plan', 'elev'].includes(ui.view))) ui.aim = null;
  countStock();
  renderTop();
  renderRibbon();
  renderLib();
  renderMain();
  renderProps();
}
function renderTop() {
  const v = [
    ['plan', ['Plan', 'Plan']],
    ['elev', ['Duvar görünüşü', 'Elevations']],
    ['3d', ['3D', '3D']],
    ['list', ['Fiyat listesi', 'Price list']],
    ['catalog', ['Katalog', 'Catalog']],
  ];
  $('#top').innerHTML =
    `<span class="brand"><img src="/favicon.svg" alt="" width="26" height="26"><b>Cabinet Studio</b></span><input class="name" aria-label="${L('Proje adı', 'Project name')}" data-set="name" value="${esc(P.name)}"><button data-act="projects">${L('Projeler', 'Projects')}</button>
 <button class="bare" data-act="undo" ${undoS.length ? '' : 'disabled'} title="Ctrl+Z">${L('Geri al', 'Undo')}</button><button class="bare" data-act="redo" ${redoS.length ? '' : 'disabled'} title="Ctrl+Y">${L('Yinele', 'Redo')}</button>
 <nav class="tabs">${v.map(([k, l]) => `<button data-act="view" data-v="${k}" class="${ui.view === k ? 'on' : ''}" ${ui.view === k ? 'aria-current="page"' : ''}>${pair(l)}</button>`).join('')}</nav>
 <button class="pri" data-act="render">${L('Render al', 'Render')}</button><button class="theme" data-act="theme" aria-label="${S.theme === 'dark' ? 'Light mode' : 'Dark mode'}" title="${S.theme === 'dark' ? 'Light mode' : 'Dark mode'}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="${S.theme === 'dark' ? 'M10 6.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM10 1.5v2M10 16.5v2M1.5 10h2M16.5 10h2M4 4l1.4 1.4M14.6 14.6L16 16M16 4l-1.4 1.4M5.4 14.6L4 16' : 'M16.5 12A7 7 0 0 1 8 3.5a7 7 0 1 0 8.5 8.5z'}"/></svg></button>`;
}
const IC = {
  link: 'M8.5 11.5a3.5 3.5 0 0 0 5 0l3-3a3.5 3.5 0 0 0-5-5L10 5M11.5 8.5a3.5 3.5 0 0 0-5 0l-3 3a3.5 3.5 0 0 0 5 5L10 15',
  open: 'M3 16V5h5l2 2h7v2M3 16l2.5-7H19l-2.5 7z',
  save: 'M4 3h10l3 3v11H4zM7 3v5h6V3M7 17v-5h7v5',
  fromplan: 'M10 17H3V3h9l3 3v3M6 7h4M6 10h3M12 17l.5-2.5L17 10l2 2-4.5 4.5z',
  copy: 'M7 7h10v10H7zM13 7V3H3v10h4',
  paste: 'M6 4H4v13h12V4h-2M7 2.5h6v3H7zM7 10h6M7 13h4',
  dup: 'M3 5h6v10H3zM11 5h6v10h-6zM14 8v4M12 10h4',
  rot: 'M16 10a6 6 0 1 1-2-4.5M14 2v4h-4',
  mirror: 'M10 2v16M8 5L2.5 15H8zM12 5l5.5 10H12z',
  del: 'M4 6h12M8 6V3.5h4V6M5.5 6l1 11h7l1-11',
  fit: 'M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4M7 7h6v6H7z',
  quote: 'M5 2.5h7l3 3v12H5zM8 9h4M8 12h4M8 15h2',
  list: 'M3 4h2v2H3zM3 9h2v2H3zM3 14h2v2H3zM8 5h9M8 10h9M8 15h9',
  sheet: 'M3 3h14v14H3zM3 8h14M3 12.5h14M8 3v14',
  wall: 'M2 8h16v4H2z',
  wallL: 'M3 3h14v4H7v10H3z',
  wallU: 'M3 3h14v14h-4V7H7v10H3z',
  wallBox: 'M3 3h14v14H3zM7 7h6v6H7z',
  window: 'M3 3h14v14H3zM10 3v14M3 10h14',
  door: 'M5 17V3h10v14M2 17h16M12.3 10v1',
  opening: 'M4 17V4h12v13M1.5 17H4M16 17h2.5',
  base: 'M3 6h14v11H3zM2 4h16v2H2zM10 8v9M3 9h14',
  wallc: 'M3 3h14v10H3zM10 3v10M8.5 9.5v2M11.5 9.5v2',
  tall: 'M6 2h8v16H6zM6 11h8M12.5 8v2M12.5 13v2',
  vanity: 'M3 8h14v9H3zM2 6h16v2H2zM7 6q3 3.5 6 0M10 3v2',
  trim: 'M4 3h3v14H4zM10 3h6v14h-6zM12 5h2v10h-2z',
  acc: 'M3 15q5 0 6-5t8-5v4q-5 0-6 5t-8 5z',
  crown: 'M3 17V3h13v3q-7 1-8 8H5v3z',
  rail: 'M4 2v9h12V2M6 11v5h8v-5',
  toe: 'M3 3h14v9H3zM5 12v5h12v-5',
  fbase: 'M3 3h14v7H3zM2 10h16v7H2z',
  scribe: 'M3 2v16M6 3h11v14H6zM6 3h2.5v14H6z',
  ocorner: 'M4 3h9v10H4zM16 6v10H7',
  drawer: 'M3 3h14v5H3zM5 8l-2 6h14l-2-6M3 14v3h14v-3M8.5 5.5h3M8.5 15.5h3',
  dooropen: 'M3 3h14v14H3zM3 3l7 3v14l-7-3',
  doorshut: 'M3 3h14v14H3zM10 3v14M8 9v2M12 9v2',
  batten: 'M2 4h16v12H2zM8.5 4v12M11.5 4v12',
  round: 'M4 3v14h12q0-12-12-14z',
  app: 'M3 4h14v13H3zM3 8h14M5.5 11h9v4h-9zM6 6h.5M9 6h.5M12 6h.5',
  hood: 'M7 2h6v5q1 4 5 6H2q4-2 5-6zM2 13h16v3.5H2z',
  photo: 'M3 5h3l1.5-2h5L14 5h3v11H3zM10 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  waterfall: 'M2 5h13l3 2.5M15 5v3l3 2.5M18 7.5V18l-3-2.5V8M2 5v3h13M4 8v8',
  barwall: 'M1 6h18v2.5H1zM5 8.5h10V17H5z',
  piece: 'M2 8l5-4h11l-5 4zM2 8v2.5h11V8M13 10.5l5-4V4',
  connect: 'M2 7h6v6H2zM12 7h6v6h-6zM8 8.5h4M8 11.5h4',
  cutapart: 'M2 7h5v6H2zM13 7h5v6h-5zM10 4v2.5M10 8.8v2.4M10 13.5V16',
  note: 'M4 4h12M10 4v12M7.5 16h5',
  arrow: 'M16 4L4 16M4 10v6h6',
  dim: 'M3 4v12M17 4v12M3 10h14M6 7l-3 3 3 3M14 7l3 3-3 3',
  cube: 'M10 2.5l7 4v7l-7 4-7-4v-7zM3 6.5l7 4 7-4M10 10.5v7',
  eye: 'M2 10q8-9 16 0-8 9-16 0zM10 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  keep: 'M3 4h14v12H3zM8 4v7l2-1.6 2 1.6V4',
  down: 'M4 3h12v5H4zM10 10v7M7 14l3 3 3-3',
  render:
    'M10 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM10 2v2M10 16v2M2 10h2M16 10h2M4.5 4.5L6 6M14 14l1.5 1.5M15.5 4.5L14 6M6 14l-1.5 1.5',
};
const tb = (act, text, icon, { v = '', on, dis, tip = '' } = {}) =>
  `<button class="tb ${on ? 'on' : ''}" data-act="${act}" data-v="${v}" ${on == null ? '' : `aria-pressed="${!!on}"`} ${dis ? 'disabled' : ''} ${tip ? `title="${tip}"` : ''}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="${IC[icon]}"/></svg><span>${text}</span></button>`;
const grp = (name, h) => `<div class="grp"><div>${h}</div><small>${name}</small></div>`;
const uin = (text, p, v) =>
  `<label class="ui"><span>${text}</span><input data-ui="${p}" value="${esc(fmt(v))}"></label>`;
const usel = (text, attr, o) =>
  `<label class="ui"><span>${text}</span><select ${attr}>${o}</select></label>`;
const TABS = {
  home: 'Home',
  room: 'Room layout',
  items: 'Items',
  surfaces: 'Surfaces',
  notes: 'Annotations',
  show: 'Presentation',
};
const CATI = {
  base: ['Base', 'base'],
  wall: ['Wall', 'wallc'],
  tall: ['Tall', 'tall'],
  vanity: ['Vanity', 'vanity'],
  trim: ['Panels', 'trim'],
  acc: ['Moldings', 'acc'],
  app: ['Appliances', 'app'],
  hood: ['Hoods', 'hood'],
  open: ['Openings', 'window'],
};
const CROWNS = { CM: 'Cove 3-3/4"', CM4R: 'Crown 4-3/4"' };
/* The moldings that go on a cabinet with one click */
const CABMOLDS = {
  ...CROWNS,
  LRM8: 'Light rail',
  TK8: 'Toe kick',
  FBM8: 'Furniture base',
  QR8: 'Quarter round',
  SM8: 'Scribe',
  OCM8: 'Outside corner',
  BM8: 'Batten',
};
function ribbonHTML() {
  const i = sel(),
    many = ui.more.length > 0,
    k = ui.tool?.k,
    any = i || ui.nsel || ui.tsel || ui.wsel,
    mat = (q) =>
      grouped(q)
        .map(([name, a]) => {
          const o = a.map((x) => opt(x[0], pair(x[1]), styleOf(q)[0])).join('');
          return name ? `<optgroup label="${name}">${o}</optgroup>` : o;
        })
        .join(''),
    /* a picture of what is chosen; a click shows all of them */
    pic = (q) =>
      `<button class="pk" data-act="choices" data-v="${q}" title="Show all with names" aria-label="Show all with names: ${pair(STYLE_L[q]).toLowerCase()}" ${q === 'hshape' ? '' : `style="background:${swatch(q, styleOf(q))}"`}>${q === 'hshape' ? shapePic(HD.shapeOf(P.style)) : ''}</button>`;
  const own = (q) =>
    P.style[q].startsWith('u:') && MATS.has(P.style[q].slice(2))
      ? tb('photo', 'Edit photo', 'photo', { v: P.style[q] })
      : '';
  return {
    home: () =>
      grp(
        'File',
        tb('openfile', 'Open file', 'open') +
          tb('saveas', 'Save file', 'save', {
            tip: 'The design, the quote or the layout. Ctrl+S',
          }) +
          tb('fromplan', 'New from a plan', 'fromplan'),
      ) +
      grp(
        'Edit',
        tb('copy', 'Copy', 'copy', {
          dis: !i || many,
          tip: many ? 'Copies one item. For several, use Duplicate' : 'Ctrl+C',
        }) +
          tb('paste', 'Paste', 'paste', { dis: !clip, tip: 'Ctrl+V' }) +
          tb('dup', 'Duplicate', 'dup', { dis: !i, tip: 'Ctrl+D' }) +
          tb('rot', 'Rotate', 'rot', {
            dis: !i || many,
            tip: many ? 'Turns one item at a time' : 'R',
          }) +
          tb('del', 'Delete', 'del', { dis: !any, tip: 'Delete' }),
      ) +
      grp(
        'Room',
        tb('mirror', 'Mirror room', 'mirror', {
          tip: 'The whole design as in a mirror: left becomes right',
        }),
      ) +
      grp('View', tb('fit', 'Fit plan', 'fit', { tip: 'Or press the mouse wheel twice' })) +
      grp('Quote', tb('print', 'Print or PDF', 'quote')),
    room: () =>
      grp(
        'Walls',
        tb('tool', 'Straight wall', 'wall', {
          v: 'wall',
          on: k === 'wall' && !ui.tool.bar,
          tip: 'A wall inside the room, or outside it with its own floor',
        }) +
          [
            ['l', 'L shape', 'wallL', 'Two walls that meet in a corner'],
            ['u', 'U shape', 'wallU', 'Three walls, open on one side'],
            ['box', 'Box', 'wallBox', 'A closed room with four walls'],
          ]
            .map(([v, text, icon, tip]) => tb('tool', text, icon, { v, on: k === v, tip }))
            .join('') +
          usel(
            'Angles',
            'data-ui="step" data-k="num"',
            [
              [90, 'Every 90°'],
              [45, 'Every 45°'],
              [15, 'Every 15°'],
              [5, 'Every 5°'],
              [0, 'Any angle'],
            ]
              .map((q) => opt(q[0], q[1], ui.step))
              .join(''),
          ),
      ) +
      grp(
        'Bar wall',
        uin('Height', 'bar.h', ui.bar.h) +
          uin('Top depth', 'bar.d', ui.bar.d) +
          tb('tool', 'Draw bar wall', 'barwall', {
            v: 'bar',
            on: k === 'wall' && !!ui.tool.bar,
            tip: 'A low wall with a bar top on it',
          }),
      ) +
      grp(
        'Window',
        uin('Width', 'win.w', ui.win.w) +
          uin('Height', 'win.h', ui.win.h) +
          uin('From floor', 'win.z', ui.win.z) +
          tb('addopen', 'Add window', 'window', {
            v: 'window',
            on: ui.placing?.type === 'window',
          }) +
          tb('winpic', 'Picture outside', 'photo', { tip: 'Your own photo behind the windows' }),
      ) +
      grp(
        'Door',
        uin('Width', 'door.w', ui.door.w) +
          uin('Height', 'door.h', ui.door.h) +
          tb('addopen', 'Add door', 'door', { v: 'door', on: ui.placing?.type === 'door' }) +
          tb('addopen', 'No door, only opening', 'opening', {
            v: 'opening',
            on: ui.placing?.type === 'opening',
          }),
      ),
    items: () =>
      grp(
        'Show in the list on the left',
        Object.entries(CATI)
          .map(([q, [text, icon]]) => tb('cat', text, icon, { v: q, on: ui.cat === q && !ui.q }))
          .join(''),
      ) +
      grp(
        'Add along all cabinets',
        usel(
          'Crown',
          'data-ui="crown" data-k="text"',
          Object.entries(CROWNS)
            .map(([q, text]) => opt(q, text, ui.crown))
            .join(''),
        ) +
          [
            [ui.crown, 'Crown', 'crown'],
            ['LRM8', 'Light rail', 'rail'],
            ['TK8', 'Toe kick', 'toe'],
            ['FBM8', 'Furniture base', 'fbase'],
            ['QR8', 'Quarter round', 'round'],
          ]
            .filter(([q]) => activeCat().items.some((i) => i.code === q))
            .map(([q, text, icon]) =>
              tb('moldall', text, icon, {
                v: q,
                on: moldedAll(q),
                tip: moldedAll(q) ? 'Take it off all cabinets' : q + ' on every cabinet it fits',
              }),
            )
            .join(''),
      ) +
      grp(
        'Add at ends and joints',
        [
          ['SM8', 'Scribe', 'scribe', 'where cabinets end at a wall'],
          ['OCM8', 'Outside corner', 'ocorner', 'on every open end of the cabinets'],
          ['BM8', 'Batten', 'batten', 'on the joint of cabinets back to back, or click a joint'],
        ]
          .filter(([q]) => activeCat().items.some((i) => i.code === q))
          .map(([q, text, icon, tip]) =>
            tb('moldall', text, icon, {
              v: q,
              on: moldedAll(q),
              tip: moldedAll(q) ? 'Take it off all cabinets' : q + ' ' + tip,
            }),
          )
          .join(''),
      ),
    surfaces: () =>
      grp(
        'Countertop',
        pic('counter') +
          usel('Material', 'data-set="style.counter"', mat('counter')) +
          tb('photo', 'From photo', 'photo', { v: 'counter' }) +
          own('counter') +
          `<label class="ui"><span>Edge</span>${edgeSel('data-set="opts.edge"', EDGES[P.opts.edge] ? P.opts.edge : 'eased')}</label>${edgePic(EDGES[P.opts.edge] ? P.opts.edge : 'eased', P.opts.ctT)}<label class="ui"><span>Overhang</span><input data-ctg="ctO" value="${esc(fmt(P.opts.ctO))}"></label><label class="ui"><span>Thickness</span><input data-ctg="ctT" value="${esc(fmt(P.opts.ctT))}"></label>`,
      ) +
      grp(
        'Own countertop piece',
        uin('Length', 'top.w', ui.top.w) +
          uin('Depth', 'top.d', ui.top.d) +
          tb('addtop', 'Add piece', 'piece', { on: ui.placing?.type === 'top' }),
      ) +
      grp(
        'Several countertops',
        tb('ctjoin', 'Connect countertops', 'connect', {
          tip: 'Click a countertop, then hold Ctrl and click another. They become one piece',
        }) +
          tb('ctsplit', 'Disconnect', 'cutapart', {
            dis: !pickedTops().some((i) => i.join || joinedOf(i)),
            tip: 'Separate countertops again',
          }),
      ) +
      grp(
        'Waterfall',
        tb('addfall', 'Add waterfall', 'waterfall', {
          on: ui.placing?.type === 'fall',
          tip: 'A stone side from the countertop down to the floor',
        }),
      ) +
      grp(
        'Backsplash tile',
        pic('splash') +
          usel('Tile', 'data-set="style.splash"', mat('splash')) +
          tileTools('splash') +
          tb('photo', 'From photo', 'photo', { v: 'splash' }) +
          own('splash'),
      ) +
      grp(
        'Flooring',
        pic('floor') +
          usel('Floor', 'data-set="style.floor"', mat('floor')) +
          tileTools('floor') +
          tb('photo', 'From photo', 'photo', { v: 'floor' }) +
          own('floor'),
      ) +
      grp(
        'Handles',
        (P.style.handle === 'none'
          ? ''
          : pic('hshape') + usel('Shape', 'data-set="style.hshape"', mat('hshape'))) +
          pic('handle') +
          usel('Finish', 'data-set="style.handle"', mat('handle')),
      ) +
      grp(
        'Wall paint',
        pic('paint') +
          usel(
            'Color',
            'data-set="style.paint"',
            mat('paint') +
              (isColor(P.style.paint) ? opt(P.style.paint, 'Custom color', P.style.paint) : ''),
          ) +
          `<label class="ui"><span>Any other</span><input type="color" data-set="style.paint" value="${paintOf(P.style.paint)[2]}"></label>`,
      ),
    notes: () =>
      grp(
        'Add to the plan',
        tb('tool', 'Text', 'note', { v: 'note', on: k === 'note' }) +
          tb('tool', 'Arrow with text', 'arrow', { v: 'arrow', on: k === 'arrow' }) +
          tb('tool', 'Dimension', 'dim', { v: 'dim', on: k === 'dim' }),
      ) +
      grp('Edit', tb('del', 'Delete', 'del', { dis: !any })) +
      grp(
        'Clearance warnings',
        `<label class="row"><input type="checkbox" data-set="opts.warn" data-k="bool" ${P.opts.warn === false ? '' : 'checked'}>Show warnings</label><label class="ui lim" title="The least free floor in front of cabinets and appliances"><span>Walkway at least</span><input data-clr="walk" value="${esc(fmt(P.opts.walk ?? C.WALK))}"></label><label class="ui lim" title="How far handles stand out from the fronts"><span>Handles stick out</span><input data-clr="pull" value="${esc(fmt(P.opts.pull ?? C.PULL))}"></label>`,
      ),
    show: () =>
      grp(
        '3D view',
        tb('cam3', 'Whole room', 'cube', { v: 'auto' }) +
          tb('cam3', 'Eye level', 'eye', { v: 'eye' }) +
          tb('cam3', 'From above', 'down', { v: 'top' }) +
          tb('viewadd', 'Save this view', 'keep', { dis: ui.view !== '3d' }),
      ) +
      grp(
        selItems().some(hasDoors) ? 'Doors of the selected cabinets' : 'Doors of all cabinets',
        `<label class="ui lim"><span>Open to</span><input data-angle aria-label="Open to angle" inputmode="decimal" value="${ui.angle}\u00b0"></label>` +
          tb('doors', 'Open doors', 'dooropen', { v: 'open', dis: !doorCabs().length }) +
          tb('doors', 'Close doors', 'doorshut', { v: '', dis: !doorCabs().some((i) => i.open) }) +
          tb(
            'drawers',
            drawerCabs().some((i) => i.slid) ? 'Close drawers' : 'Open drawers',
            'drawer',
            {
              dis: !drawerCabs().length,
            },
          ),
      ) +
      grp(
        'Photo',
        tb('render', 'Realistic photo', 'render') +
          (P.renders && ui.view !== '3d' ? tb('rnshow', 'Saved renders', 'photo') : ''),
      ) +
      grp(
        'Customer',
        tb('link3d', '3D link', 'link', { tip: 'Your customer walks around in this kitchen' }) +
          tb('print', 'Print quote', 'quote'),
      ) +
      grp(
        'Order and installer list, no prices',
        tb('orderprint', 'Print list', 'list') + tb('ordercsv', 'List for Excel', 'sheet'),
      ),
  }[ui.tab]();
}
/* Rows that get this molding with one click: no light rail high up, over a refrigerator */
const oneClick = (s, runs) => runs.filter((r) => s !== 'rail' || r.z < 66);
/* What molding `code` needs: [{ at, has }], at: its place, has: the one that is already there. On all
   cabinets, or only on the row of cabinet i. */
function moldPlaces(code, i) {
  const { up, slot } = M.MOLDS[code],
    mine = (r) => !i || r.keys.some((k) => k.startsWith(i.id + ':')),
    there = (f) =>
      [...P.items, ...(AM.AUTO[slot] ? autoMolds() : [])].find(
        (m) => M.isMold(m) && m.code === code && f(m),
      );
  if (!up)
    return oneClick(slot, moldRows(slot))
      .filter(mine)
      .map((r) => {
        const E = i ? r.edges.filter((e) => AM.frontOf(e.key)[0] === i.id) : r.edges;
        return { at: alongRun(code, r), has: there((m) => M.covers(m, E, slot)) };
      });
  const runs = moldRuns('up'),
    keys = new Set(runs.filter(mine).flatMap((r) => r.keys)),
    ends = i ? edgesOf(i).flatMap((e) => [e.a, e.b]) : [],
    beside = (q) => ends.some((e) => Math.hypot(e[0] - q.p[0], e[1] - q.p[1]) < 0.4);
  return M.uprightPlaces(code, runs, around())
    .filter((q) => (q.auto && keys.has(q.on[0])) || (slot === 'seam' && q.joint && beside(q)))
    .map((q) => ({ at: M.standing(q), has: there((m) => M.sameSpot(m, { ...q, code })) }));
}
const moldedAll = (code) => {
  if (M.MOLDS[code].up) {
    const a = moldPlaces(code);
    return a.length > 0 && a.every((q) => q.has);
  }
  const s = M.MOLDS[code].slot,
    R = oneClick(s, moldRows(s));
  return (
    R.length > 0 &&
    R.every((r) => P.items.some((m) => m.code === code && M.isMold(m) && M.covers(m, r.edges, s)))
  );
};
function renderRibbon() {
  const h = `<div class="rt" role="tablist">${Object.entries(TABS)
    .map(
      ([k, l]) =>
        `<button role="tab" data-act="tab" data-v="${k}" aria-selected="${ui.tab === k}">${l}</button>`,
    )
    .join('')}</div><div class="rb">${ribbonHTML()}</div>`;
  /* leave it alone when nothing changed, so that typing is not interrupted */
  if (renderRibbon.h !== h) $('#ribbon').innerHTML = renderRibbon.h = h;
}
function libItems() {
  const c = ui.cat;
  let a =
    { app: APPL, hood: WHOODS, open: OPENS }[c] ?? activeCat().items.filter((i) => catOf(i) === c);
  const q = ui.q.trim().toUpperCase();
  if (q)
    a = [...activeCat().items, ...EXTRAS].filter((i) =>
      (i.code + ' ' + (i.name || '') + ' ' + (i.tr || '')).toUpperCase().includes(q),
    );
  return a;
}
/* On the card of an item that is out of stock in the kitchen's door style */
function outCard(i) {
  const q = !i.src && stock.list && lineCraft() && stockOf(stock.list, i.code, P.style.color);
  if (!q || q[0]) return '';
  const day = backText(q[1], Date.now());
  return `<small class="out">Out of stock${day ? `, back ${day}` : ''}</small>`;
}
function renderLib() {
  const n = document.activeElement?.id === 'q';
  if (!n)
    $('#libtop').innerHTML =
      `<select data-act="setcat" aria-label="${L('Katalog', 'Catalog')}">${CATALOGS.map((c) => opt(c.id, c.name, activeCat().id)).join('')}</select>
 <input id="q" type="search" placeholder="${L('Kod ara: W3030, SB36', 'Search code: W3030, SB36')}" value="${esc(ui.q)}">
 <select id="libcat" aria-label="${L('Tür', 'Type')}">${Object.entries(CATS)
   .map(([k, l]) => opt(k, pair(l), ui.cat))
   .join('')}</select>`;
  const a = libItems();
  $('#cards').innerHTML =
    a
      .slice(0, 240)
      .map(
        (i) =>
          `<button class="card ${ui.placing?.code === i.code ? 'on' : ''}" data-code="${esc(i.code)}" title="${esc(nm(i))}">${thumb(i)}<b>${esc(i.code)}</b><small>${esc(nm(i))}</small>${i.src || priceOf(i) == null ? '' : `<small>${usd(priceOf(i))}</small>`}${outCard(i)}</button>`,
      )
      .join('') ||
    `<p class="mut" style="grid-column:1/-1">${L('Bu katalogda burada ürün yok.', 'Nothing here in this catalog.')}</p>`;
}
function renderMain() {
  const m = $('#main');
  m.className = ['list', 'catalog'].includes(ui.view) ? 'scroll' : '';
  if (ui.view !== '3d') K.view?.detach();
  if (ui.view === 'plan') {
    if (!$('#svg[data-k=plan]'))
      m.innerHTML = `<svg id="svg" data-k="plan"></svg><div class="float tl" id="lay"></div><div class="float tr"><button data-act="fit" title="Or press the mouse wheel twice">${L('Sığdır', 'Fit')}</button></div><div class="float bl" id="hint"></div><div class="float bc" id="draw"></div><div class="float" id="key" role="group" aria-label="Colors on the plan"></div>`;
    renderDraw();
    $('#lay').innerHTML = [
      ['all', L('Hepsi', 'All')],
      ['lower', L('Alt', 'Lower')],
      ['upper', L('Üst', 'Upper')],
    ]
      .map(
        ([k, l]) =>
          `<button data-act="layer" data-v="${k}" class="${ui.layer === k ? 'on' : ''}">${l}</button>`,
      )
      .join('');
    drawPlan();
  } else if (ui.view === 'elev') {
    const F = solid(),
      r = elevFace(F);
    if (!r) {
      m.innerHTML = '<div class="offline">This room has no walls yet.</div>';
      return;
    }
    m.innerHTML = `<svg id="svg" data-k="elev" viewBox="-22 -26 ${r.len + 34} ${r.h + 56}">${elevSVG(r)}</svg><div class="float tl wl">${F.map(
      (f) =>
        `<button data-act="wall" data-v="${f.key}" class="${r === f ? 'on' : ''}">${wallName(f, F)}</button>`,
    ).join('')}</div>`;
    if (sel()) drawElev();
  } else if (ui.view === '3d') {
    if (!$('#gl'))
      m.innerHTML = `<div id="gl"></div><div id="views" role="region" aria-label="Saved views"></div><div class="float tl">${[
        ['auto', L('Genel', 'Overview')],
        ['eye', L('İçeriden', 'Inside')],
        ['top', L('Kuşbakışı', 'Top')],
      ]
        .map(
          ([k, l]) =>
            `<button data-act="cam" data-v="${k}" ${k === 'auto' ? 'title="Or press the mouse wheel twice"' : ''}>${l}</button>`,
        )
        .join(
          '',
        )}<button data-act="ceil" title="Show or hide the ceiling">Ceiling</button></div><div class="float tr"><button data-act="viewadd">Save this view</button><button data-act="shot">${L('Resmi indir', 'Download picture')}</button></div><div class="float bl">${L('Sol tuş: çevir. Sağ tuş: kaydır. Tekerlek: yaklaş. Dolaba tıkla: seç.', 'Left drag: orbit. Right drag: pan. Wheel: zoom. Click a cabinet: select.')}</div>`;
    const roof = $('#main [data-act=ceil]');
    roof.classList.toggle('on', P.opts.ceil !== false);
    roof.setAttribute('aria-pressed', P.opts.ceil !== false);
    renderViews();
    if (K.view) K.view.attach($('#gl'));
    else
      $('#gl').innerHTML =
        `<div class="offline"><div><b>${K.failed ? L('3D motoru yüklenemedi', '3D engine could not load') : L('3D motoru yükleniyor', 'Loading 3D engine')}</b><p>${K.failed ? L('3D ve render için internet bağlantısı gerekiyor. Bağlanıp sayfayı yenile (F5).', '3D and rendering need an internet connection. Connect, then reload (F5).') : ''}</p></div></div>`;
  } else if (ui.view === 'list') m.innerHTML = listHTML();
  else m.innerHTML = catalogHTML();
}
/* ========== Saved 3D views ========== */
/* The project keeps only the cameras (views.js). Small pictures are made when the strip is shown.
   Saved photo renders (renders.js) stand before them in the same strip. */
const viewPics = { key: '', src: {}, timer: 0 };
const viewsHTML = () =>
  rendersHTML() +
  (P.views || [])
    .map(
      (v) =>
        `<div class="vw" data-id="${esc(v.id)}"><button class="vp" data-act="viewgo" aria-label="Go to this view" title="Go to this view"><img alt=""></button><div><input data-vset="name" aria-label="Name of the view" maxlength="60" value="${esc(v.name)}"><label class="row"><input type="checkbox" data-vset="quote" ${v.quote ? 'checked' : ''}>Show in quote</label><div class="row"><button data-act="viewset" title="Change this view to the angle on the screen">Update</button><button class="dan" data-act="viewdel">Delete</button></div></div></div>`,
    )
    .join('');
function renderViews() {
  const e = $('#views'),
    h = viewsHTML();
  /* leave it alone when nothing changed, so that typing is not interrupted */
  if (e.h !== h) e.innerHTML = e.h = h;
  showViewPics();
  loadThumbs();
  const key = JSON.stringify([
    P.id,
    (P.views || []).map((v) => [v.id, v.pos, v.target, v.fov, v.asp]),
    [P.items, P.room, P.walls, P.style, P.opts, K.matRev, S.theme],
  ]);
  if (!K.view || !P.views || key === viewPics.key) return;
  viewPics.key = key;
  clearTimeout(viewPics.timer);
  viewPics.timer = setTimeout(makeViewPics, 150, key);
}
function showViewPics() {
  for (const e of document.querySelectorAll('#views .vw')) {
    const src = viewPics.src[e.dataset.id] ?? thumbs.get(e.dataset.id);
    if (src) e.querySelector('img').src = src;
  }
}
async function makeViewPics(key) {
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--scene').trim();
  /* at once, and again when the photos of wood and stone have arrived */
  for (const wait of [0, 30000]) {
    const a = await K.view.pictures(() => P.views || [], 256, 144, { bg, wait });
    if (viewPics.key !== key) return;
    viewPics.src = Object.fromEntries(a.map((q) => [q.id, q.src]));
    showViewPics();
    if (!K.view.loading) return;
  }
}
const viewOf = (e) =>
  [...(P.renders || []), ...(P.views || [])].find((v) => v.id === e.closest('.vw').dataset.id);
function viewChange(k, t) {
  const v = viewOf(t);
  if (!v) return;
  if (k === 'quote') v.quote = t.checked;
  else t.value = v.name = t.value.trim() || v.name;
  /* the strip already shows it: a new one would swallow the click that ended the typing */
  $('#views').h = viewsHTML();
  commit();
}
/* Large pictures of the ticked views, made new for every print. null: do not print. */
async function quotePictures() {
  const views = () => (P.views || []).filter((v) => v.quote),
    id = P.id;
  if (!views().length) return [];
  toast('Making the pictures for the quote.');
  clearTimeout(toast.t);
  try {
    await Promise.race([K.ready, new Promise((ok) => setTimeout(ok, 20000))]);
    if (!K.view) throw new Error('The 3D engine is not loaded.');
    const a = await K.view.pictures(views, 1600, 900, { wait: 10000 });
    return P.id === id ? a : null;
  } catch (e) {
    console.error(e);
    return confirm(
      'The 3D pictures could not be made, so your saved views will be missing in the quote. Print anyway?',
    )
      ? []
      : null;
  } finally {
    $('#toast').classList.remove('on');
  }
}
function quotePicturesHTML(a) {
  const n = a.filter((q) => q.render).length,
    { big, tight } = quoteLayout(n, a.length - n);
  return a.length
    ? `<div class="vs${tight ? ' tight' : ''}">${a.map((q, n) => `<figure${big[n] ? ' class="big"' : ''}><img src="${q.src}" alt=""><figcaption>${esc(q.name)}</figcaption></figure>`).join('')}</div>`
    : '';
}
/* ========== Photo renders saved in the quote ========== */
/* The render in the Render window. look: the design when it was started; picture: gives the finished
   picture, null until it is ready; state: '', 'saving' or 'saved' */
let shot = null;
/* Small pictures by id; null: the picture is not on this computer */
const thumbs = new Map();
const lookNow = () => lookOf(P, usedMaterials());
const rendersHTML = () => {
  if (!P.renders) return '';
  const now = lookNow();
  return P.renders
    .map((r) => {
      const mark =
        thumbs.get(r.id) === null
          ? [
              'Picture not found',
              'This picture is not on this computer, so the quote cannot show it.',
            ]
          : r.look !== now
            ? [
                'Older than the design',
                'The design changed after this render was made. This is not shown on the quote.',
              ]
            : null;
      return `<div class="vw" data-id="${esc(r.id)}"><button class="vp" data-act="rnopen" aria-label="Show this render" title="Show this render"><img alt="">${mark ? `<span title="${mark[1]}">${mark[0]}</span>` : ''}</button><div><input data-vset="name" aria-label="Name of the render" maxlength="60" value="${esc(r.name)}"><label class="row"><input type="checkbox" data-vset="quote" ${r.quote ? 'checked' : ''}>Show in quote</label><div class="row"><button class="dan" data-act="rndel">Delete</button></div></div></div>`;
    })
    .join('');
};
async function loadThumbs() {
  const ids = (P.renders || []).map((r) => r.id).filter((id) => !thumbs.has(id));
  if (!ids.length) return;
  try {
    const a = await loadPictures(ids);
    ids.forEach((id, n) => thumbs.set(id, a[n]?.thumb ?? null));
  } catch (e) {
    console.error(e);
    return;
  }
  /* again, because a missing picture changes the strip */
  if ($('#views')) renderViews();
}
const NO_ROOM =
  'This computer has no room left for the picture, so it was not saved. Your project is safe. Free some space, then try again.';
/* Puts the finished render into the quote */
async function saveRender() {
  const my = shot,
    project = P.id;
  if (!my?.picture || my.state) return;
  my.state = 'saving';
  showSaved();
  try {
    const id = uid(),
      { src, thumb } = cutPhoto(
        await loadImage(my.picture()),
        { x: 0, y: 0, w: 1, h: 1 },
        1920,
        320,
      );
    await savePictures([{ id, src, thumb }]);
    if (P.id !== project) return;
    thumbs.set(id, thumb);
    const all = P.renders || [],
      r = { id, name: nextName(all, 'Render'), quote: true, look: my.look };
    P.renders = [...all, r];
    if (!commit()) {
      ACT.undo();
      throw new DOMException('', 'QuotaExceededError');
    }
    my.state = 'saved';
    showSaved();
    toast(`${r.name} is saved in the quote.`);
  } catch (e) {
    my.state = '';
    showSaved();
    toast(isFull(e) ? NO_ROOM : 'The picture could not be saved. Your project is safe.');
  }
}
function showSaved() {
  const b = $('#rnsave');
  if (!b) return;
  const { picture, state } = shot;
  b.disabled = !picture || state !== '';
  b.textContent =
    { saving: 'Saving\u2026', saved: 'Saved to quote \u2713' }[state] || 'Save to quote';
  if (picture)
    $('#pts').textContent =
      state === 'saved'
        ? 'Done. This picture is in the quote.'
        : 'Done. Press "Save to quote" to show this picture in the quote.';
}
/* The ticked renders for the printed quote. null: do not print. */
async function quoteRenders() {
  const all = (P.renders || []).filter((r) => r.quote),
    id = P.id,
    a = await loadPictures(all.map((r) => r.id)).catch(() => []),
    found = all.flatMap(({ name }, n) => (a[n] ? [{ render: true, name, src: a[n].src }] : []));
  if (P.id !== id) return null;
  return found.length === all.length ||
    confirm(
      'Some saved renders are not on this computer, so they will be missing in the quote. Print anyway?',
    )
    ? found
    : null;
}
/* Pictures that no project uses any more. Undo can still bring back those of this session. */
const inUse = () => [
  JSON.stringify(store.get('projects', {})),
  JSON.stringify(P),
  ...undoS,
  ...redoS,
];
const tidyPictures = () => dropUnused(inUse()).catch(() => {});
/* The same for pictures outside a window. Countertops, tiles and floors stay for other projects. */
const tidyOutside = () => {
  const texts = inUse();
  for (const m of [...MATS.values()])
    if (m.kind === 'view' && !texts.some((t) => t.includes(`"u:${m.id}"`)))
      removeMaterial(m.id).catch(() => {});
};
/* What the colours of the plan mean: only what stands on it */
function planKey() {
  const kinds = new Set(
    P.items.map((i) => {
      const l = layerOf(i);
      if (M.isMold(i)) return 'mold';
      if (i.type === 'top' || i.type === 'fall') return 'top';
      return l === 'open' || i.src !== 'app' ? l : 'app';
    }),
  );
  if (P.opts.counter && P.items.some((i) => counterPoly(i))) kinds.add('top');
  if (autoMolds().length) kinds.add('mold');
  return [
    ['base', 'Base cabinets'],
    ['upper', 'Wall cabinets'],
    ['tall', 'Tall cabinets'],
    ['app', 'Appliances'],
    ['top', 'Countertop'],
    ['mold', 'Moldings'],
    ['open', 'Windows and doors'],
  ]
    .filter(([k]) => kinds.has(k))
    .map(([k, l]) => `<span><i class="${k}"></i>${l}</span>`)
    .join('');
}
function drawPlan() {
  const s = $('#svg[data-k=plan]');
  if (!s) return;
  const v = ui.vb || planBox();
  s.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`);
  s.classList.toggle('tool', !!ui.tool);
  /* inches per screen pixel, so that handles and grid lines keep their size when zooming */
  ui.px = Math.max(v.w / (s.clientWidth || 800), v.h / (s.clientHeight || 600));
  s.classList.toggle('placing', !!ui.placing || !!ui.tool || !!ui.line || !!ui.aim);
  s.innerHTML = planSVG();
  $('#key').innerHTML = planKey();
  const T = ui.tool;
  $('#hint').textContent = ui.line
    ? 'Click where the line ends. It goes square to the molding or on in line with it. Esc: done.'
    : ui.aim
      ? `Click the place on the molding where the ${ui.aim} ${ui.aim === 'line' ? 'starts' : 'goes'}. Esc to cancel.`
      : T
        ? {
            l: 'Click to place it at this size, or press and drag from corner to corner. R: turn. Esc to cancel.',
            u: 'Click to place it at this size, or press and drag from corner to corner. R: turn. Esc to cancel.',
            box: 'Click to place it at this size, or press and drag from corner to corner. Esc to cancel.',
            wall: T.bar
              ? 'Click where the bar wall starts and ends. Enter finishes. Then you can change its size on the right.'
              : 'Click where the wall starts and ends. Start or end on another wall to connect them. Enter finishes. Shift: any angle.',
            note: 'Click where the text goes.',
            arrow: 'Click what the arrow points at, then where the text goes.',
            dim: [
              'Click the first point.',
              'Click the second point.',
              'Click where the dimension line goes.',
            ][Math.min(2, T.pts.length)],
          }[T.k]
        : ui.tab === 'room' && !ui.placing
          ? 'Drag a wall to move it. Drag a corner to change the size, or click a wall and type it. Right drag: move the view.'
          : ui.placing?.type === 'accessory'
            ? M.MOLDS[ui.placing.code]
              ? M.MOLDS[ui.placing.code].up
                ? `${ui.placing.code}: click the end or the joint of a cabinet. It stays on that cabinet. Esc to cancel.`
                : `${ui.placing.code}: point at a row of cabinets and click. It takes the length of the whole row. Esc to cancel.`
              : `${ui.placing.code}: click the cabinet that gets it. Esc to cancel.`
            : ui.tab === 'surfaces' && !ui.placing
              ? selTop()
                ? 'Drag a side of the countertop to make it bigger or smaller, or type the size on the right.'
                : 'Click a countertop, then drag its sides to resize it.'
              : ui.placing?.type === 'fall'
                ? 'Point at the end of a countertop and click. The waterfall takes its width. Esc to cancel.'
                : ui.placing
                  ? L(
                      `${ui.placing.code}: koymak istediğin yere tıkla. Vazgeçmek için Esc.`,
                      `${ui.placing.code}: click where you want it. Esc to cancel.`,
                    )
                  : gripped()
                    ? 'Drag an end of the molding to make it longer or shorter. Delete: remove the blue part. Esc: done.'
                    : ui.more.length
                      ? 'Drag one of them to move them all. Shift+click: add or take out one. Delete: remove all. Esc: done.'
                      : L(
                          'Soldan dolap seç, plana tıkla. Taşı: sürükle. R: döndür. Delete: sil. Ctrl+D: çoğalt.',
                          'Drag a cabinet or a wall to move it. Drag over the floor: select several. Right drag: move the view. R: rotate. Delete: remove.',
                        );
}
/* Exact length and angle for the wall being drawn */
function renderDraw() {
  const d = $('#draw'),
    t = ui.tool;
  if (!d) return;
  d.style.display = t ? '' : 'none';
  if (!t) return;
  if (SH.isShape(t.k)) {
    d.innerHTML = `<label class="ui"><span>Width</span><input id="dw" data-shape="w" autocomplete="off"></label><label class="ui"><span>Depth</span><input id="dd" data-shape="d" autocomplete="off"></label>${t.k === 'box' ? '' : '<button data-act="toolturn">Turn (R)</button>'}<button data-act="toolstop">Cancel</button>`;
    liveDraw();
    return;
  }
  const w = t.k === 'wall';
  d.innerHTML = `${w && t.pts.length ? `<label class="ui"><span>Length</span><input id="dl" autocomplete="off"></label>${t.pts.length > 1 ? '<label class="ui"><span>Corner angle</span><input id="da" autocomplete="off"></label>' : ''}<button data-act="tooladd">Add wall</button>` : ''}${t.pts.length ? '<button data-act="toolback">Undo corner</button>' : ''}${w && t.pts.length > 1 ? '<button class="pri" data-act="toolend">Finish</button>' : ''}<button data-act="toolstop">Cancel</button>`;
  liveDraw();
}
function liveDraw() {
  const t = ui.tool,
    a = t?.pts.at(-1),
    put = (id, v) => {
      const e = $(id);
      if (e && document.activeElement !== e) e.value = v;
    };
  if (t && SH.isShape(t.k)) {
    put('#dw', fmt((t.cur || ui.shape).w));
    put('#dd', fmt((t.cur || ui.shape).d));
  }
  if (!a || !t.cur) return;
  put('#dl', fmt(Math.hypot(t.cur.x - a.x, t.cur.y - a.y)));
  const z = t.pts.at(-2);
  if (z) {
    const q = G.cornerAngle([z, a, t.cur], 1);
    put('#da', Math.round((q > 180 ? 360 - q : q) * 10) / 10 + '°');
  }
}
const len = (l, p, v, a = 'set') =>
  `<span>${l}</span><input data-${a}="${p}" data-k="len" aria-label="${esc(l)}" value="${esc(fmt(v))}">`;
const numf = (l, p, v) =>
  `<span>${l}</span><input data-set="${p}" data-k="num" inputmode="decimal" aria-label="${esc(l)}" value="${v}">`;
function renderProps() {
  const i = sel(),
    bad = conflicts();
  let h = placeProps() || noteProps() || wallProps() || (i ? '' : runProps());
  if (i && ui.more.length) h = groupProps(bad);
  else if (i && M.isMold(i)) h = moldProps(i);
  else if (i) {
    const F = faces(),
      same = isCab(i)
        ? activeCat().items.filter((c) => c.type === i.type)
        : (i.src === 'app' ? APPL : OPENS).filter((c) => c.type === i.type),
      wood = WH.isWoodHood(i);
    h = `<section><h3>${esc(i.code)} <span class="mut" style="font-weight:400">${esc(nm(i))}</span></h3>${bad.has(i.id) ? `<div class="warn">${L('Başka bir parçayla çakışıyor ya da odaya sığmıyor.', 'Overlaps another item or does not fit the room.')}</div>` : ''}${shortProps(i)}${warnProps(i)}${wood ? hoodColors(i) : ''}
  <div class="f">${wood ? hoodStyles(i) : `<span>${L('Değiştir', 'Swap to')}</span><select data-act="swap" aria-label="${L('Değiştir', 'Swap to')}">${same.some((c) => c.code === i.code) ? '' : opt(i.code, i.code, i.code)}${same.map((c) => opt(c.code, c.code, i.code)).join('')}</select>`}
  ${
    i.type === 'filler' && isCab(i)
      ? `<span>Used at</span><select data-act="fillpos" aria-label="Used at">${[
          ['base', 'Base'],
          ['wall', 'Wall'],
          ['tall', 'Full height'],
        ]
          .map((q) => opt(q[0], q[1], i.z >= 36 ? 'wall' : i.h > 40 ? 'tall' : 'base'))
          .join('')}</select>`
      : ''
  }
  ${i.type === 'fall' ? len('Width', 'd', i.d, 'iset') + len('Height', 'h', i.h, 'iset') + len('Thickness', 'w', i.w, 'iset') : i.type === 'top' ? len('Length', 'w', i.w, 'iset') + len('Depth', 'd', i.d, 'iset') + len('Thickness', 'h', i.h, 'iset') : isCab(i) && !CUT.has(i.type) ? `<span>${L('Ölçü', 'Size')}</span><div>${fmt(i.w)} × ${fmt(i.h)} × ${fmt(i.d)}</div>` : len(L('Genişlik', 'Width'), 'w', i.w, 'iset') + len(L('Yükseklik', 'Height'), 'h', i.h, 'iset') + (OPEN.has(i.type) ? '' : len(L('Derinlik', 'Depth'), 'd', i.d, 'iset'))}
  ${wood ? hoodReach(i) : ''}${gapRows(i)}${len(L('Yerden', 'From floor'), 'z', i.z, 'iset')}${OPEN.has(i.type) ? `<span>Top at</span><div>${fmt(topOf(i))}</div>` : !simple() || i.rot % 90 ? `<span>Turned</span><input data-iset="rot" data-k="deg" aria-label="Turned" value="${Math.round(i.rot * 10) / 10}°">` : ''}
  ${hingeKind(i) ? `<span>${hingeKind(i) === 'blind' ? L('Kör taraf', 'Blind side') : L('Menteşe', 'Hinge')}</span><select data-iset="hinge" aria-label="hinge">${opt('L', L('Sol', 'Left'), i.hinge)}${opt('R', L('Sağ', 'Right'), i.hinge)}</select>` : ''}
  ${withKnobs(i) ? `<span>Handles</span><select data-iset="knob" aria-label="Handles">${knobOpts(i.knob || '')}</select>` : ''}
  ${returnSide(i, P.items) ? `<span>Side panel</span><select data-iset="ret" aria-label="Side panel">${opt('L', 'Left', returnSide(i, P.items))}${opt('R', 'Right', returnSide(i, P.items))}</select>` : ''}
  ${i.type === 'door' ? `<span>Opens</span><select data-iset="swing" aria-label="Opens">${opt('', 'Into the room', i.swing || '')}${opt('out', 'Out of the room', i.swing || '')}${opt('slide', 'Slides', i.swing || '')}</select>${i.swing === 'slide' ? '' : `<span>Hinge side</span><select data-iset="hinge" aria-label="Hinge side">${opt('L', 'Left', i.hinge || 'L')}${opt('R', 'Right', i.hinge || 'L')}</select>`}` : ''}
  ${isCab(i) ? `<span>Cabinet color</span>${doorSel(i, 'Same as kitchen')}` : ''}
  ${OPEN.has(i.type) || i.src === 'top' ? '' : `<span>${L('Özel fiyat $', 'Price override $')}</span><input data-iset="price" data-k="price" inputmode="decimal" placeholder="${isCab(i) ? L('katalogdan', 'from catalog') : wood ? 'type your price' : '0'}" value="${i.price ?? ''}">`}
  ${isCab(i) ? `<span>${L('Not', 'Note')}</span><input data-iset="note" value="${esc(i.note)}">` : ''}</div><p class="mut" style="font-size:12.5px;margin:8px 0 0">Left and right are as you see it from the front. Type a gap to move it.</p>${doorRow(i)}
  <div class="row" style="margin-top:14px">${centerBtn(i)}<button data-act="rot">${L('Döndür', 'Rotate')}</button><button data-act="dup">${L('Çoğalt', 'Duplicate')}</button><button class="dan" data-act="del">${L('Sil', 'Delete')}</button></div>${touchBtn(i)}</section>${viewProps(i, F)}${openProps(i)}${drawerProps(i)}${accProps(i)}${cabMolds(i)}${topProps(i)}${joinProps()}`;
  } else if (!h) {
    const R = P.room;
    h = `${bad.size ? `<div class="warn">${L(`${bad.size} parça çakışıyor ya da odaya sığmıyor. Planda kırmızı görünüyorlar.`, `${bad.size} items overlap or do not fit. They are red on the plan.`)}</div>` : ''}${warnProps()}
  <section><h3>${L('Oda', 'Room')}</h3><div class="f">${R.pts ? `<span>Walls</span><div>${freeRoom() ? P.walls.length : solid().filter((f) => !f.wall).length}</div>` : len(L('Genişlik', 'Width'), 'room.w', R.w) + len(L('Derinlik', 'Depth'), 'room.d', R.d)}${len(L('Tavan', 'Ceiling'), 'room.h', R.h)}<span>Cabinet top</span><select data-set="room.top" data-k="num" aria-label="Cabinet top line">${[84, 90, 96].map((v) => opt(v, v + '"', R.top)).join('')}</select></div><p class="mut" style="font-size:12.5px;margin:8px 0 0">${L(`12'6" ya da 34 1/2 gibi yazabilirsin.`, `You can type 12'6" or 34 1/2.`)}</p>${ui.tab === 'room' ? `<div class="row" style="margin-top:12px">${R.pts ? '<button data-act="rectroom" title="Four square walls around the room">Back to a rectangle</button>' : ''}${delRoomBtn()}</div>` : ''}</section>
  <section><h3>${L('Görünüm', 'Finishes')}</h3><div style="display:grid;gap:11px">${Object.keys(
    STYLE,
  )
    .map(styleRow)
    .join('')}</div></section>
  <section><h3>${L('Otomatik ekle', 'Add automatically')}</h3><div style="display:grid;gap:8px">${[
    ['counter', L('Tezgâh', 'Countertop')],
    ['toe', L('Süpürgelik', 'Toe kick')],
    ['crown', L('Taç profil', 'Crown molding')],
    ['ceil', 'Ceiling in 3D'],
  ]
    .map(
      ([k, l]) =>
        `<label class="row"><input type="checkbox" data-set="opts.${k}" data-k="bool" ${P.opts[k] || (k === 'ceil' && P.opts.ceil !== false) ? 'checked' : ''}>${l}</label>`,
    )
    .join('')}</div></section>`;
    /* first when there is something to do or to know */
    h = short.size || stock.state === 'signin' ? stockHTML() + h : h + stockHTML();
  }
  const c = calc();
  h += `<section><div class="row" style="justify-content:space-between"><span>${P.items.filter(isCab).length} ${L('kabinet', 'cabinets')}</span><b class="num" style="font-size:18px">${hasPrices(activeCat()) || c.total ? usd(c.total) : ''}</b></div>${!hasPrices(activeCat()) ? `<p class="mut" style="font-size:13px;margin:4px 0 0">No prices loaded yet. Add them on the Catalog tab.</p>` : c.missing ? `<p style="color:var(--red);font-size:13px;margin:4px 0 0">${L(`${c.missing} ürünün fiyatı bu katalogda yok.`, `${c.missing} items have no price in this catalog.`)}</p>` : ''}</section>`;
  $('#props').innerHTML = h;
}
/* The choice for the handles of the doors */
const withKnobs = (i) => hasDoors(i) && P.style.handle !== 'none';
const knobOpts = (v) =>
  Object.entries({ '': 'Automatic', ...KN.KNOBS })
    .map(([k, t]) => opt(k, t, v))
    .join('');
function knobRow() {
  const a = selItems().filter(withKnobs),
    v = a[0]?.knob || '',
    same = a.every((i) => (i.knob || '') === v);
  return a.length
    ? `<div class="f" style="margin-top:12px"><span>Handles</span><select data-act="knobs" aria-label="Handles">${same ? '' : '<option value="-" selected disabled>Different</option>'}${knobOpts(same ? v : null)}</select></div>`
    : '';
}
/* One colour for all selected cabinets, panels and moldings */
function colorRow() {
  const a = selItems().filter((i) => isCab(i) || WH.isWoodHood(i)),
    v = a[0]?.color || '',
    same = !WH.isStain(v) && !isColor(v) && a.every((i) => (i.color || '') === v);
  return a.length
    ? `<div class="f" style="margin-top:12px"><span>Cabinet color</span><select data-act="colors" aria-label="Cabinet color">${same ? '' : '<option value="-" selected disabled>Different</option>'}${opt('', 'Same as kitchen', same ? v : null)}${STYLE.color.map((x) => opt(x[0], x[1], same ? v : null)).join('')}</select></div>`
    : '';
}
/* Several items: move them together by a typed distance */
function groupProps(bad) {
  const a = selItems(),
    red = a.filter((i) => bad.has(i.id)).length,
    fixed = a.filter(isOpening).length,
    move = (v, t) => `<button data-act="nudge" data-v="${v}">${t}</button>`;
  return `<section><h3>${a.length} items selected</h3>${red ? `<div class="warn">${red === 1 ? '1 of them overlaps another item or does not fit the room.' : `${red} of them overlap another item or do not fit the room.`}</div>` : ''}${
    movers().length
      ? `<div class="f"><span>Distance</span><input id="by" autocomplete="off" aria-label="Distance to move" value="${esc($('#by')?.value ?? ui.by)}"></div><div class="pad" role="group" aria-label="Move the selected items">${move('back', '↑ Back')}${move('left', '← Left')}${move('right', 'Right →')}${move('forward', '↓ Forward')}</div><p class="mut" style="font-size:12.5px;margin:10px 0 0">Type a distance, such as 3, 1 1/2 or 2'6", then click a direction. The directions are as you see them on the plan.</p>`
      : ''
  }${fixed ? `<div class="note" style="margin-top:12px">${fixed === 1 ? 'The window, door or opening stays' : `The ${fixed} windows, doors and openings stay`} where ${fixed === 1 ? 'it is' : 'they are'} in the wall.</div>` : ''}${colorRow()}${knobRow()}<div class="row" style="margin-top:14px"><button data-act="dup">Duplicate</button><button data-act="unpick">Clear selection</button><button class="dan" data-act="del">Delete all ${a.length}</button></div></section>${joinProps()}`;
}
/* The gaps of an item: to the walls (l, r, b, f), to the ceiling (t) and to what stands beside it */
function gapsOf(i) {
  const F = faces(),
    inWall = OPEN.has(i.type),
    host = inWall && G.hostOf(i, F),
    beside = inWall
      ? host
        ? opensOn(host, F)
        : []
      : P.items.filter(
          (q) => !M.isMold(q) && !OPEN.has(q.type) && (q.type === 'top') === (i.type === 'top'),
        );
  return {
    wall: { ...GAP.wallGaps(i, F, inWall), t: P.room.h - topOf(i) },
    next: GAP.nextTo(
      i,
      beside.filter((q) => q.id !== i.id && zHit(q, i)),
    ),
  };
}
const gap0 = (v) => (Math.abs(v) < 0.03 ? 0 : v);
/* Typing one of these moves the item */
function gapRows(i) {
  const { wall, next } = gapsOf(i),
    row = (k, label) => (wall[k] === null ? '' : len(label, 'gap.' + k, gap0(wall[k]), 'iset')),
    /* not when they touch */
    beside = (k, label) =>
      next[k]?.gap > 0.05 && !(wall[k] !== null && wall[k] < next[k].gap)
        ? len(`${label} to ${next[k].i.code}`, 'next.' + k, next[k].gap, 'iset')
        : '';
  return (
    row('l', 'Left to wall') +
    beside('l', 'Left') +
    row('r', 'Right to wall') +
    beside('r', 'Right') +
    row('b', 'Back to wall') +
    (wall.b === null || wall.b > 1 ? row('f', 'Front to wall') : '') +
    (i.z > 0 || OPEN.has(i.type) ? row('t', 'Top to ceiling') : '')
  );
}
/* Moves item i so that the gap named k ('gap.l', 'next.r' ...) becomes v. Returns why it cannot. */
function setGap(i, k, v) {
  const { wall, next } = gapsOf(i),
    [what, side] = k.split('.');
  if (side === 't') {
    if (v > P.room.h - i.h)
      return `The most is ${fmt(P.room.h - i.h)}: then it stands on the floor.`;
    i.z = P.room.h - i.h - v;
    return '';
  }
  const now = what === 'gap' ? wall[side] : next[side]?.gap,
    rest = wall[GAP.OTHER[side]];
  if (now == null) return 'There is nothing to measure to on this side.';
  if (rest !== null && v > now + rest + 0.01)
    return `There is only ${fmt(now + Math.max(0, rest))} of room here.`;
  Object.assign(i, GAP.moved(i, side, now, v));
  return '';
}
const centerBtn = (i) => {
  const { l, r } = gapsOf(i).wall;
  return l !== null && r !== null && Math.abs(l - r) > 0.05
    ? '<button data-act="center" title="The same gap to the wall on the left and on the right">Center between walls</button>'
    : '';
};
const touchBtn = (i) =>
  isCab(i) || i.src === 'app'
    ? '<div class="row" style="margin-top:8px"><button data-act="touching" title="The whole row or island">Select touching cabinets</button></div>'
    : '';
const doorSel = (i, same) =>
  `<select data-door aria-label="Cabinet color">${opt('', same, i.color || '')}${STYLE.color.map((x) => opt(x[0], x[1], i.color || '')).join('')}</select>`;
/* One click gives a whole island or row the style of the selected cabinet */
function doorRow(i) {
  const row = isCab(i) ? rowOf(i) : [];
  return row.some((q) => doorOf(q) !== doorOf(i))
    ? `<div class="row" style="margin-top:10px"><button data-act="doorrow">Use this color for all ${row.length} connected cabinets</button></div>`
    : '';
}
/* Upright pieces on all cabinets, or off again */
function endsAll(code) {
  const c = activeCat().items.find((i) => i.code === code),
    a = moldPlaces(code);
  if (!a.length) {
    if (code === 'BM8') {
      startPlacing(c);
      toast('Click the joint between two cabinets that gets the batten.');
    } else
      toast(
        code === 'SM8'
          ? 'No cabinets end at a wall here. Pick SM8 in the list to place one by hand.'
          : 'There is no open cabinet end here.',
      );
    return;
  }
  if (a.every((q) => q.has)) P.items = P.items.filter((m) => !(M.isMold(m) && m.code === code));
  else {
    const fresh = a.filter((q) => !q.has);
    for (const { at } of fresh) addMold({ ...newMold(c), ...at });
    toast(`${code} added in ${fresh.length === 1 ? 'one place' : fresh.length + ' places'}.`);
  }
  commit();
}
/* One molding on or off the row of cabinet i */
function moldOn(i, code, on) {
  const c = activeCat().items.find((q) => q.code === code),
    a = moldPlaces(code, i);
  if (on) for (const { at, has } of a) has || addMold({ ...newMold(c), ...at });
  else {
    const gone = new Set(a.map((q) => q.has));
    for (const m of [...gone]) if (m) for (const q of piecesOf(m)) gone.add(q);
    for (const m of gone) m && leaveFronts(m);
    P.items = P.items.filter((m) => !gone.has(m));
  }
  commit();
}
/* The moldings that fit the selected cabinet, each with a check mark */
function cabMolds(i) {
  if (!isCab(i) || TRIM.has(i.type)) return '';
  const h = Object.entries(CABMOLDS)
    .filter(([q]) => activeCat().items.some((c) => c.code === q))
    .map(([q, text]) => [q, text, moldPlaces(q, i)])
    .filter((q) => q[2].length)
    .map(
      ([q, text, a]) =>
        `<label class="row"><input type="checkbox" data-mold="${q}" ${a.every((k) => k.has) ? 'checked' : ''}>${text}</label>`,
    )
    .join('');
  return h
    ? `<section><h3>Moldings</h3><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${h}</div><p class="mut" style="font-size:12.5px;margin:8px 0 0">They go along the whole row and follow the cabinets when you move them.</p></section>`
    : '';
}
/* While a molding or accessory is on the pointer it can also go to the price list alone */
function placeProps() {
  const c = ui.placing;
  if (c?.type !== 'accessory') return '';
  return `<section><h3>${esc(c.code)} <span class="mut" style="font-weight:400">${esc(nm(c))}</span></h3><p style="margin:0 0 12px">${M.MOLDS[c.code] ? 'Click a row of cabinets on the plan to put it there.' : 'Click a cabinet on the plan to put it in.'}</p><button data-act="extra">Only add to the price list</button></section>`;
}
function moldProps(i) {
  const k = M.MOLDS[i.code] || {},
    b = box(i),
    same = activeCat().items.filter((c) => M.MOLDS[c.code]?.slot === k.slot);
  return `<section><h3>${esc(i.code)} <span class="mut" style="font-weight:400">${esc(nm(i))}</span></h3>${shortProps(i)}<div class="f"><span>Swap to</span><select data-act="swap" aria-label="Swap to">${same.some((c) => c.code === i.code) ? '' : opt(i.code, i.code, i.code)}${same.map((c) => opt(c.code, c.code, i.code)).join('')}</select>${
    k.up
      ? len('Length', 'h', i.h, 'iset')
      : len('Length', 'w', i.w, 'iset') +
        len('Height', 'h', i.h, 'iset') +
        len('Stands out', 'd', i.d, 'iset') +
        len('Around left end', 'rl', i.rl || 0, 'iset') +
        len('Around right end', 'rr', i.rr || 0, 'iset')
  }${i.rot % 90 ? '' : len('From left', 'px', b.x0, 'iset') + len('From back', 'py', b.y0, 'iset')}${len('From floor', 'z', i.z, 'iset')}<span>Cabinet color</span>${doorSel(i, 'Same as its cabinets')}</div><p class="mut" style="font-size:12.5px;margin:8px 0 0">${
    AM.isAuto(i.id)
      ? 'It was added automatically. When you change it, it stays as you made it. '
      : ''
  }${
    i.on
      ? 'It follows its cabinets when you move or change them. After you type a size it stays as you set it.'
      : 'Drag it onto a row of cabinets to fit it to them.'
  } To resize it with the mouse, right-click it${k.up ? ' in Elevations' : ''} and drag its ends.</p><div class="row" style="margin-top:14px"><button data-act="moldsize">Resize by dragging</button>${i.cut ? '<button data-act="moldfit" title="The whole length of its cabinets">Fit to cabinets</button>' : ''}</div><div class="row" style="margin-top:8px"><button data-act="rot">Rotate</button><button data-act="dup">Duplicate</button><button class="dan" data-act="del">Delete</button></div></section>${k.up ? '' : partProps(i)}`;
}
const LEGS = { f: 'Front', l: 'Left side', r: 'Right side' };
/* The parts of a molding on the right: the same as the menu of a right-click */
function partProps(i) {
  const p = marked(),
    legs = MP.legsOf(i),
    here = p && p.s !== null;
  return `<section><h3>Parts</h3>${
    legs.length > 1
      ? `<div class="row" role="group" aria-label="Part">${legs.map((l) => `<button data-act="partmark" data-v="${l}" aria-pressed="${p?.leg === l}">${LEGS[l]}</button>`).join('')}</div><div class="row" style="margin-top:8px"><button class="dan" data-act="partdel" ${p ? '' : 'disabled title="Click the part first"'}>Delete this part</button></div>`
      : ''
  }<div class="row" style="margin-top:8px"><button data-act="pointadd">${here ? 'Add a point here' : 'Add a point'}</button><button data-act="lineadd">${here ? 'Add a line from here' : 'Add a line'}</button></div>${
    MP.isPiece(i)
      ? '<div class="row" style="margin-top:8px"><button class="dan" data-act="molddel">Delete the whole molding</button></div>'
      : ''
  }<p class="mut" style="font-size:12.5px;margin:8px 0 0">A point divides the molding into two pieces, so that you can delete or change only one of them. Right-click the molding for the same choices.</p></section>`;
}
/* ----- Parts, points and lines of a molding (moldparts.js) ----- */
/* The pieces that were one molding with m, and m itself */
function piecesOf(m) {
  if (!MP.isPiece(m) || !m.on) return [m];
  const { slot } = M.MOLDS[m.code],
    runs = moldRuns(slot),
    row = MP.rowOf(m, runs)?.row;
  return P.items.filter(
    (q) =>
      q === m ||
      (M.isMold(q) &&
        M.MOLDS[q.code]?.slot === slot &&
        MP.isPiece(q) &&
        q.on &&
        !!q.part === !!m.part &&
        MP.rowOf(q, runs)?.row === row),
  );
}
const moldRow = (i) => (i.on ? MP.rowOf(i, moldRows(M.MOLDS[i.code].slot, i)) : null);
/* Puts these pieces in the place of molding i, which can be an automatic one */
function pieces(i, list) {
  if (AM.isAuto(i.id)) {
    const id = uid();
    twins.set(id, i.id).set(i.id, id);
    leaveFronts(i);
    P.items.push(...list.map((m) => (m.id === i.id ? { ...m, id } : m)));
    if (ui.sel === i.id) ui.sel = id;
  } else P.items = P.items.flatMap((q) => (q === i ? list : [q]));
}
/* The part and the place on molding i at p, a point of the drawing. The point goes to the end of a cabinet
   when that is near, or else to half an inch. */
function markAt(i, p) {
  const f = ui.view === 'elev' && elevFace();
  let at;
  if (f) {
    const x = p[0] - G.along(f, i.x, i.y);
    if (i.side) return { id: i.id, leg: 'f', s: null };
    const leg = x < -i.w / 2 && i.rl ? 'l' : x > i.w / 2 && i.rr ? 'r' : 'f';
    /* how far back it is does not show here */
    if (leg !== 'f') return { id: i.id, leg, s: null };
    at = { leg, s: Math.max(-i.w / 2, Math.min(i.w / 2, x)) };
  } else {
    const [dx, dy] = [p[0] - i.x, p[1] - i.y],
      [c, s] = [G.cosd(i.rot), G.sind(i.rot)];
    at = MP.legAt(i, dx * c + dy * s, dy * c - dx * s);
  }
  const { leg, s } = at,
    half = i.w / 2,
    tol = Math.min(3, Math.max(1, 8 * (f ? 1 / $('#svg').getScreenCTM().a : ui.px)));
  return {
    id: i.id,
    leg,
    s:
      leg === 'f'
        ? Math.max(
            -half,
            Math.min(half, MP.snapTo(s, [-half, half, ...moldStops(i).at], tol, -half)),
          )
        : MP.snapTo(s, [], 0),
  };
}
/* The menu of a right-click on a molding */
/* The molding under the pointer or a few pixels beside it: seen from above it is only a thin line */
function moldNear({ clientX: x, clientY: y }) {
  for (const r of [0, 3, 6])
    for (const [a, b] of [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ]) {
      const g = document
        .elementFromPoint(x + a * r, y + b * r)
        ?.closest('#svg :is(.mold, .auto)[data-id]');
      if (g) return g.dataset.id;
    }
}
function moldMenu(x, y) {
  const i = sel(),
    p = marked();
  closeMenu();
  if (!i || !p || M.MOLDS[i.code]?.up) return;
  const one = MP.legsOf(i).length < 2,
    b = (act, text, cls = '') =>
      `<button role="menuitem" class="${cls}" data-act="${act}">${text}</button>`,
    m = document.createElement('div');
  m.id = 'mmenu';
  m.setAttribute('role', 'menu');
  m.innerHTML =
    (one && !MP.isPiece(i) ? '' : b('partdel', 'Delete this part')) +
    (p.s === null ? '' : b('pointadd', 'Add a point here') + b('lineadd', 'Add a line from here')) +
    b('molddel', 'Delete the whole molding', 'dan');
  document.body.append(m);
  /* beside the pointer, so that the handles stay free */
  const { width, height } = m.getBoundingClientRect();
  m.style.left = Math.max(4, Math.min(x + 14, innerWidth - width - 6)) + 'px';
  m.style.top = Math.max(4, y + 18 + height > innerHeight ? y - height - 14 : y + 18) + 'px';
}
const closeMenu = () => $('#mmenu')?.remove();
/* A right-click on molding id at p */
function markMold(id, e, p) {
  pick([id]);
  ui.grip = id;
  ui.part = markAt(sel(), p);
}
const stopLine = () => {
  ui.line = ui.ghost = null;
};
/* Lines start from a copy of the molding: the design changes only when the first one is placed */
function startLine(i, leg, s) {
  const b = MP.bendAt(i, leg, s, moldRow(i), newPiece);
  if (!b) {
    toast('There is no room for a line here. Try a place further from the end.');
    return;
  }
  ui.line = { id: i.id, leg, s, m: b.m, end: b.end };
  ui.part = ui.aim = ui.grip = null;
  ui.sel = i.id;
  ui.view = 'plan';
  if (dimmed(i)) ui.layer = 'all';
  render();
}
/* How long a line is that goes from a point in direction u: to the end of a cabinet or a molding, or in
   steps of half an inch, and never through a wall */
function lineLength(from, u, n) {
  const t = ([x, y]) => (x - from[0]) * u[0] + (y - from[1]) * u[1],
    at = P.items
      .filter((q) => !isOpening(q))
      .flatMap((q) => (M.isMold(q) ? MP.moldEnds(q) : worldQuads(q).flat()))
      .map(t)
      .filter((v) => v > 1);
  let hi = Infinity;
  for (const f of solid()) {
    const k = u[0] * f.n[0] + u[1] * f.n[1];
    if (k > -0.1) continue;
    const s = ((f.c[0] - from[0]) * f.n[0] + (f.c[1] - from[1]) * f.n[1]) / k,
      a = G.along(f, from[0] + u[0] * s, from[1] + u[1] * s);
    if (s > -0.1 && a > -0.1 && a < f.len + 0.1) hi = Math.min(hi, s);
  }
  const tol = Math.min(3, Math.max(0.75, 8 * ui.px));
  return Math.min(hi, MP.snapTo(n, isFinite(hi) ? [...at, hi] : at, tol));
}
function ghostLine(p) {
  const { m, end } = ui.line,
    at = MP.lineFrom(m, end, p, lineLength),
    n = { ...m, ...at, id: 'line', line: true };
  for (const k of ['on', 'from', 'to', 'side', 'cut', 'part']) delete n[k];
  ui.ghost = at.w >= 1 ? n : null;
}
/* The line stays where it is now, and the next one goes on from its end */
function placeLine() {
  const { id, leg, s, end } = ui.line,
    n = ui.ghost,
    i = itemOf(id);
  if (!n || !i) return;
  const b = MP.bendAt(i, leg, s, moldRow(i), newPiece),
    style = doorOf(i),
    line = { ...n, id: uid() };
  if (!b.m.on) b.m.line = true;
  /* it keeps the color of its molding, also away from the cabinets */
  if (style !== P.style.color) line.color = style;
  pieces(i, b.list);
  P.items.push(line);
  /* an automatic piece that it reaches becomes a saved one: their corner is mitered */
  for (const q of autoMolds())
    if (
      M.MOLDS[q.code].slot === M.MOLDS[line.code]?.slot &&
      MP.moldEnds(q).some((a) =>
        MP.moldEnds(line).some((c) => Math.hypot(a[0] - c[0], a[1] - c[1]) < 0.05),
      )
    )
      pieces(q, [{ ...q }]);
  stopLine();
  ui.sel = line.id;
  commit();
  const now = itemOf(line.id);
  if (now && ui.view === 'plan') startLine(now, 'f', ((end === 'r' ? 1 : -1) * now.w) / 2);
}
/* The next click on the selected molding says where */
function aimFor(what) {
  ui.aim = what;
  ui.part = null;
  if (!['plan', 'elev'].includes(ui.view)) ui.view = 'plan';
  if (ui.view === 'plan' && dimmed(sel())) ui.layer = 'all';
  render();
  if (ui.view === 'elev') toast('Click the place on the molding.');
}
/* A click on the selected molding while a point or a line waits for its place */
function aimAt(p) {
  const k = ui.aim;
  ui.part = markAt(sel(), p);
  ACT[k + 'add']();
}
/* The choices for a wood hood */
const hoodStyles = (i) =>
    `<span>Hood style</span><select data-hood="hood" aria-label="Hood style">${Object.entries(
      WH.STYLES,
    )
      .map(([k, [name]]) => opt(k, name, i.hood))
      .join('')}</select>`,
  hoodReach = (i) => {
    const v = WH.reachOf(i, P.room);
    return `<span>Goes up to</span><select data-hood="reach" aria-label="Goes up to">${v === 'own' ? opt('own', fmt(topOf(i)) + ' from floor', v) : ''}${opt('ceil', 'Ceiling', v)}${opt('cabs', 'Top of cabinets', v)}</select>`;
  },
  /* The colors of its body ('color') or its trim ('band') as buttons */
  hoodPick = (i, k, first) => {
    const v = i[k] ?? '',
      f = hoodFinish(i),
      own = isColor(v) && !hoodPaint(v),
      one = (id, name, look) =>
        `<button data-act="hoodcolor" data-k="${k}" data-v="${id}" class="${id.toLowerCase() === v.toLowerCase() ? 'on' : ''}" style="background:${look}" title="${esc(name)}" aria-label="${esc(name)}"></button>`,
      row = (name, list) =>
        `<div><small class="mut">${name}</small><div class="sw">${list.join('')}</div></div>`;
    return `<div class="sws"><div><button data-act="hoodcolor" data-k="${k}" data-v="" class="first ${v ? '' : 'on'}">${first}</button></div>${row(
      'Cabinet colors',
      STYLE.color.map((x) => one(x[0], pair(x[1]), x[2])),
    )}${row(
      'Wood stains',
      Object.entries(WH.STAINS).map(([id, [name, c]]) => one(id, name, c)),
    )}${row(
      'Paint',
      HOOD_PAINTS.map((p) => one(p[2], p[1], p[2])),
    )}<div class="sw"><input type="color" class="${own ? 'on' : ''}" data-hood="${k}" value="${finishHex(k === 'color' ? f.body : f.band)}" title="Any other color" aria-label="Any other color"><span class="mut" style="font-size:12.5px">Any other color</span></div></div>`;
  },
  hoodColors = (i) => {
    const f = hoodFinish(i),
      trim = WH.trimName(i),
      head = (name, v, more = '') =>
        `<div class="swh"><span><span class="mut">${name} color:</span> ${esc(finishName(v))}</span>${more}</div>`;
    return `<div class="hoodc"><div role="group" aria-label="Hood color">${head('Hood', f.body)}${hoodPick(i, 'color', 'Same as kitchen')}</div><div role="group" aria-label="${trim} color">${head(
      trim,
      f.band,
      `<button class="bare all" data-act="hoodtrim" aria-expanded="${!!ui.hoodTrim}">${ui.hoodTrim ? 'Done' : 'Change'}</button>`,
    )}${ui.hoodTrim ? hoodPick(i, 'band', 'Same as hood') : ''}</div></div>`;
  };
function hoodChange(k, v) {
  const i = sel();
  if (!WH.isWoodHood(i)) return;
  if (k === 'reach') Object.assign(i, WH.reachTo(i, v, P.room));
  else if (k === 'hood') {
    /* its trim starts with the finish of the new style, unless the user chose one */
    const [before, after] = [i.hood, v].map((q) => WH.STYLES[q][2]);
    i.hood = v;
    if ((i.band ?? '') === (before ?? '')) setOr(i, 'band', after);
    Object.assign(i, WH.named(v, i.w));
  } else setOr(i, k, v);
  commit();
}
const setOr = (i, k, v) => {
  if (v) i[k] = v;
  else delete i[k];
};
/* What is inside or under the selected cabinet */
/* The user's own picture outside the selected window */
function viewProps(i, F) {
  const f = i.type === 'window' && G.outsideFace(P, i, F);
  if (!f) return '';
  const set = O.outsideOf(i, P.opts),
    m = set && MATS.get(set.pic.slice(2)),
    title = '<h3>Picture outside the window</h3>';
  if (!m)
    return `<section>${title}<p class="mut" style="font-size:13px;margin:0 0 8px">${set ? 'The picture is not on this computer. Choose it again.' : 'Show your own photo outside, such as the garden or the street.'}</p><button data-act="outpick">Choose picture</button></section>`;
  const ops = opensOn(f, F).map((q) => {
      const { s0, s1 } = G.span(q, f);
      return { i: q, a: s0, b: s1, y0: q.z, y1: q.z + q.h };
    }),
    o = ops.find((q) => q.i === i),
    r = O.preview(O.standing(o, ops, P.opts, m.ratio), o),
    /* the picture and its mirror images around it */
    img = [-1, 0, 1].flatMap((x) =>
      [-1, 0, 1].map(
        (y) =>
          `<img src="${m.src}" alt="${x || y ? '' : esc(m.name)}" draggable="false" style="left:${r.left + x * r.w}%;top:${r.top + y * r.h}%;width:${r.w}%;height:${r.h}%;transform:scale(${x ? -1 : 1},${y ? -1 : 1})">`,
      ),
    ),
    bar = (k, label, lo, hi) =>
      `<span>${label}</span><input type="range" data-out="${k}" aria-label="Picture: ${label.toLowerCase()}" min="${lo}" max="${hi}" step="0.05" value="${set[k]}">`;
  return `<section>${title}<div class="outv" style="aspect-ratio:${i.w}/${i.h}">${img.join('')}</div><div class="f"><span>Use for</span><select data-out="for" aria-label="Use picture for">${opt('all', 'All windows', i.out ? 'one' : 'all')}${opt('one', 'Only this window', i.out ? 'one' : 'all')}</select>${bar('k', 'Size', 0.5, 3)}${bar('x', 'Left, right', -0.5, 0.5)}${bar('y', 'Down, up', -0.5, 0.5)}</div><div class="row" style="margin-top:10px"><button data-act="outpick">Replace</button><button class="dan" data-act="outdel">Remove</button></div></section>`;
}
function setOutside(i, v) {
  if (i.out) i.out = v;
  else P.opts.outside = v;
}
function outChange(k, t) {
  const i = sel(),
    set = i && O.outsideOf(i, P.opts);
  if (!set) return;
  if (k !== 'for') setOutside(i, { ...set, [k]: +t.value });
  else if (t.value === 'one') i.out = { ...set };
  else {
    P.opts.outside = i.out;
    delete i.out;
  }
  commit();
}
async function useOutside(file, { id }) {
  const project = P.id;
  let m;
  try {
    const url = URL.createObjectURL(file),
      img = await loadImage(url).finally(() => URL.revokeObjectURL(url));
    if (!img.naturalWidth) throw new Error('empty');
    m = {
      id: uid(),
      kind: 'view',
      name: file.name.replace(/\.\w+$/, '').slice(0, 40) || 'My picture',
      w: 1,
      ...cutPhoto(img, { x: 0, y: 0, w: 1, h: 1 }, 2048),
    };
  } catch {
    toast('This picture could not be read.');
    return;
  }
  try {
    await saveMaterial(m);
  } catch {
    toast('The picture could not be saved on this computer.');
    return;
  }
  /* the window or the project may have changed meanwhile */
  const i = P.id === project && P.items.find((q) => q.id === id);
  if (!i) return;
  setOutside(i, { pic: 'u:' + m.id, x: 0, y: 0, k: 1 });
  commit();
}
function accProps(i) {
  if (!isCab(i)) return '';
  const fit = activeCat().items.filter((c) => c.type === 'accessory' && M.holds(i, c.code)),
    has = i.acc || [];
  if (!fit.length && !has.length) return '';
  const more = fit.filter((c) => !accCount(i, c.code)),
    inside = accBoxes(i).some((a) => a.kind !== 'rack'),
    tray = more.find((c) => M.accessoryKind(c.code).kind === 'tray');
  return `<section><h3>Accessories</h3>${has
    .map(
      (a) =>
        `<div class="row" style="justify-content:space-between;margin-bottom:6px"><span>${esc(a.code)}</span><span class="row"><button data-act="acc" data-v="${esc(a.code)}" data-n="-1" aria-label="One less ${esc(a.code)}">−</button><b class="num">${a.q}</b><button data-act="acc" data-v="${esc(a.code)}" data-n="1" aria-label="One more ${esc(a.code)}">+</button></span></div>`,
    )
    .join(
      '',
    )}${tray ? `<div class="row" style="margin-bottom:8px"><button data-act="acc" data-v="${esc(tray.code)}" data-n="1">Add roll-out tray</button></div>` : ''}${more.length ? `<select data-accadd aria-label="Add accessory">${opt('', 'Add accessory', '')}${more.map((c) => opt(c.code, c.code + ' ' + nm(c), '')).join('')}</select>` : ''}${inside ? `<label class="row" style="margin-top:8px"><input type="checkbox" data-show ${i.show ? 'checked' : ''}>Show it without doors in 3D</label>` : ''}</section>`;
}
/* Countertop over the selected cabinet, or the selected countertop piece */
function topProps(i) {
  const top = i.type === 'top';
  if (i.type === 'fall')
    return `<section><h3>Waterfall</h3><div class="f"><span>Material</span><select data-cmat aria-label="Waterfall material">${opt('', 'Same as kitchen', i.cmat || '')}${styles(
      'counter',
    )
      .map((x) => opt(x[0], pair(x[1]), i.cmat || ''))
      .join(
        '',
      )}</select></div><p class="mut" style="font-size:12.5px;margin:8px 0 0">${fallJoint(i) ? 'Joined to the countertop with a mitered corner.' : 'Drag it to the end of a countertop. They join with a mitered corner.'}</p></section>`;
  if (!top && !(P.opts.counter && canTop(i) && !coveredBy(i))) return '';
  const h = overhang(i),
    ct = (l, k) =>
      `<span>${l}</span><input data-ct="${k}" aria-label="${l}" value="${esc(fmt(h[k]))}">`;
  return `<section><h3>Countertop${top ? '' : ' here'}</h3><div class="f">${top ? '' : i.ct?.off ? '' : ct('Front overhang', 'f') + (isCorner(i) ? '' : ct('Extra on left', 'l') + ct('Extra on right', 'r') + (topRun(i)?.wall ? '' : ct('Extra at the back', 'b')))}<span>Material</span><select data-cmat aria-label="Countertop material">${opt('', 'Same as kitchen', i.cmat || '')}${styles(
    'counter',
  )
    .map((x) => opt(x[0], pair(x[1]), i.cmat || ''))
    .join(
      '',
    )}</select><span>Edge</span><div class="row">${edgeSel('data-cedge', i.edge || '', 'Same as kitchen')}${edgePic(edgeOf(i), top ? i.h : topThick())}</div></div>${top ? '' : `<label class="row" style="margin-top:8px"><input type="checkbox" data-ct="off" ${i.ct?.off ? 'checked' : ''}>No countertop on this cabinet</label>${i.ct?.off || isCorner(i) ? '' : '<div class="row" style="margin-top:10px"><button data-act="toprun">Resize by dragging</button></div>'}`}</section>`;
}
/* The countertop selected on the plan or an elevation: one size for the whole piece */
function runProps() {
  const t = selTop();
  if (!t) return '';
  const { i } = t,
    o = overhang(i),
    row = (l, k, v) =>
      `<span>${l}</span><input data-tt="${k}" aria-label="${l}" value="${esc(fmt(v))}">`,
    mats = new Set(t.items.map((q) => q.cmat || ''));
  return `<section><h3>${joinedOf(i) ? 'This part of the countertop' : 'Countertop'}</h3><div class="f">${
    t.corner
      ? row('Front overhang', 'f', o.f)
      : row('Length', 'w', t.x1 - t.x0) +
        row('Depth', 'd', t.y1 - t.y0) +
        row('Front overhang', 'f', t.y1 - Math.max(...t.row.map((r) => r.y1))) +
        row('Extra on left', 'l', t.c0 - t.x0) +
        row('Extra on right', 'r', t.x1 - t.c1) +
        (t.wall ? '' : row('Extra at the back', 'b', t.b0 - t.y0))
  }<span>Material</span><select data-tt="mat" aria-label="Countertop material">${opt('', 'Same as kitchen', mats.size === 1 ? [...mats][0] : '')}${styles(
    'counter',
  )
    .map((x) => opt(x[0], pair(x[1]), mats.size === 1 ? [...mats][0] : ''))
    .join(
      '',
    )}</select><span>Edge</span><div class="row">${edgeSel('data-tt="edge"', new Set(t.items.map((q) => q.edge || '')).size === 1 ? i.edge || '' : '', 'Same as kitchen')}${edgePic(edgeOf(i), topThick())}</div></div>${
    t.corner
      ? ''
      : '<p class="mut" style="font-size:12.5px;margin:8px 0 0">It follows its cabinets when you move them. A free piece can be put anywhere.</p>'
  }<div class="row" style="margin-top:12px"><button data-act="addfall">Add waterfall</button>${t.corner ? '' : '<button data-act="topfree">Make it a free piece</button>'}<button class="dan" data-act="topoff">Remove</button></div></section>${joinProps()}`;
}
function runChange(k, el) {
  const t = selTop();
  if (!t) return;
  if (k === 'mat') {
    for (const q of matesOf(t.i).concat(t.items))
      if (el.value) q.cmat = el.value;
      else delete q.cmat;
    commit();
    return;
  }
  if (k === 'edge') {
    for (const q of matesOf(t.i).concat(t.items)) setEdge(q, el.value);
    commit();
    return;
  }
  const v = parseLen(el.value),
    size = k === 'w' || k === 'd';
  if (!isFinite(v) || v > 600 || (size ? v < 4 : v < -120)) {
    toast(size ? 'Enter a size from 4" up.' : 'Enter a valid size.');
    renderProps();
    return;
  }
  if (t.corner) setCt(t.i, 'f', v);
  else if (k === 'w') moveTop(t, 'r', t.x0 + v);
  else if (k === 'd') moveTop(t, 'f', t.y0 + v);
  else if (k === 'l') moveTop(t, 'l', t.c0 - v);
  else if (k === 'r') moveTop(t, 'r', t.c1 + v);
  else if (k === 'b') moveTop(t, 'b', t.b0 - v);
  else moveTop(t, 'f', Math.max(...t.row.map((r) => r.y1)) + v);
  commit();
}
function noteProps() {
  const n = P.notes.find((x) => x.id === ui.nsel);
  if (!n) return '';
  return `<section><h3>${{ note: 'Text', arrow: 'Arrow', dim: 'Dimension' }[n.k]}</h3>${
    n.k === 'dim'
      ? `<p style="margin:0">${fmt(Math.hypot(n.x2 - n.x, n.y2 - n.y))}</p>`
      : `<textarea id="ntext" data-nset="t" rows="4" aria-label="Text">${esc(n.t)}</textarea><div class="f" style="margin-top:8px"><span>Size</span><select data-nset="fs" aria-label="Text size">${[
          [4, 'Small'],
          [5, 'Normal'],
          [8, 'Large'],
        ]
          .map((q) => opt(q[0], q[1], n.fs || 5))
          .join('')}</select></div>`
  }<div class="row" style="margin-top:14px"><button class="dan" data-act="del">Delete</button></div></section>`;
}
const delRoomBtn = () =>
  freeRoom()
    ? ''
    : '<button class="dan" data-act="delroom" title="Takes the outside walls away. Other walls you drew stay and become the room.">Delete this room</button>';
/* The bar top on a low wall; the sides are named from the side that was clicked */
function capProps(w, f) {
  if (!w.h || w.h >= P.room.h) return '';
  const c = w.cap,
    [here, there] = f.key.endsWith(':a') ? ['a', 'b'] : ['b', 'a'],
    row = (l, k) =>
      `<span>${l}</span><input data-wset="c${k}" aria-label="${l}" value="${esc(fmt(c[k]))}">`;
  return `<label class="row" style="margin-top:10px"><input type="checkbox" data-wset="cap" ${c ? 'checked' : ''}>Bar top on this wall</label>${
    c
      ? `<div class="f" style="margin-top:8px"><span>Top depth</span><div>${fmt(w.t + c.a + c.b)}</div>${row('Out on this side', here)}${row('Out on the other side', there)}${row('Past the ends', 'e')}<span>Material</span><select data-wset="cmat" aria-label="Bar top material">${opt('', 'Same as kitchen', c.cmat || '')}${styles(
          'counter',
        )
          .map((x) => opt(x[0], pair(x[1]), c.cmat || ''))
          .join('')}</select></div>`
      : ''
  }`;
}
function capChange(w, k, t) {
  if (k === 'cap') {
    if (t.checked) w.cap = newCap(ui.bar.d);
    else delete w.cap;
  } else if (k === 'cmat') {
    w.cap = { ...w.cap, cmat: t.value };
    if (!t.value) delete w.cap.cmat;
  } else {
    const v = parseLen(t.value);
    if (!(v >= 0 && v <= 48)) {
      toast('Enter 0" to 48".');
      renderProps();
      return;
    }
    w.cap = { ...w.cap, [k[1]]: v };
  }
  commit();
}
function wallProps() {
  const F = faces(),
    f = ui.wsel && F.find((q) => q.key === ui.wsel);
  if (!f) return '';
  const w = P.walls.find((q) => q.id === f.wall),
    p = G.outline(P.room),
    n = p.length,
    row = (l, k, v) =>
      `<span>${l}</span><input data-wset="${k}" aria-label="${l}" value="${esc(v)}">`,
    deg = (k) => Math.round(G.cornerAngle(p, k) * 10) / 10 + '°';
  return `<section><h3>${f.open ? 'Open side' : w ? wallName(f, F).replace(/,.*/, '') : f.plain ? wallName(f, F) + ' wall' : wallName(f, F)}</h3><div class="f">${row('Length', 'len', fmt(w ? Math.hypot(w.bx - w.ax, w.by - w.ay) : f.len))}${
    w
      ? row('Height', 'h', fmt(w.h || P.room.h)) + row('Thickness', 't', fmt(w.t))
      : row('Left corner', 'al', deg(f.side)) + row('Right corner', 'ar', deg((f.side + 1) % n))
  }</div>${
    w
      ? `<p class="mut" style="font-size:12.5px;margin:8px 0 0">A lower height makes a half wall.</p>${capProps(w, f)}<div class="row" style="margin-top:14px">${[
          'a',
          'b',
        ]
          .map((s) => F.find((q) => q.key === w.id + ':' + s))
          .map(
            (q) =>
              `<button data-act="showwall" data-v="${q.key}">Elevation${wallName(q, F).replace(/^[^,]*/, '')}</button>`,
          )
          .join('')}<button class="dan" data-act="del">Delete</button></div>`
      : `<p class="mut" style="font-size:12.5px;margin:8px 0 0">Seen from inside the room. 90° is a square corner.</p><label class="row" style="margin-top:10px"><input type="checkbox" data-wset="open" ${f.open ? 'checked' : ''}>No wall here, open side</label><div class="row" style="margin-top:12px">${f.open ? '' : `<button data-act="showwall" data-v="${f.key}">Elevation</button>`}<button data-act="wsplit">Add a corner</button>${n > 3 ? '<button data-act="wjoin">Remove left corner</button>' : ''}${f.open ? '' : '<button class="dan" data-act="del">Delete this wall</button>'}${delRoomBtn()}</div>`
  }</section>`;
}
/* The door styles in the price list, by name */
const doorNames = (c) => c.styles.map(doorName).join(', ');
const edgeText = () => {
  const a = edgeNames();
  return a.length ? `, ${a.join(' and ').toLowerCase()} edge` : '';
};
/* What the countertop and tile lines say in the price list, the quote and the file for Excel */
const counterText = (c) =>
    c.sqft.toFixed(1) + ' sq ft' + (c.low ? ', with 4" backsplash' : '') + edgeText(),
  /* a photo that is gone is drawn as plain tile */
  tileText = (c) => {
    const t = TL.tileOf(P.style, 'splash'),
      name = styleOf('splash')[0] === 'none' ? 'Tile' : pair(styleOf('splash')[1]);
    return `${t?.own ? `${TL.colorName(t.tile)} ${name.toLowerCase()}` : name} backsplash, ${c.tileSqft.toFixed(1)} sq ft`;
  };
function rowsHTML(c, pub) {
  /* a column for the door style, only when there is something to tell apart */
  const two = c.styles.length > 1,
    gap = two ? '<td></td>' : '';
  return `<table><thead><tr><th>${L('No', 'No')}</th><th>${L('Kod', 'Code')}</th><th>${L('Açıklama', 'Description')}</th>${two ? '<th>Cabinet color</th>' : ''}<th>${L('Ölçü (G×Y×D)', 'Size (W×H×D)')}</th><th class="num">${L('Adet', 'Qty')}</th>${pub ? '' : `<th class="num">${L('Liste', 'List')}</th>`}<th class="num">${L('Birim', 'Unit')}</th><th class="num">${L('Toplam', 'Total')}</th>${pub ? '' : '<th></th>'}</tr></thead><tbody>${c.rows.map((r) => `<tr><td class="mut">${r.nums.join(', ')}</td><td><b>${esc(r.code)}</b></td><td>${esc(nm(r))}${r.note ? `<br><small class="mut">${esc(r.note)}</small>` : ''}</td>${two ? `<td>${r.style ? esc(doorName(r.style)) : ''}</td>` : ''}<td>${r.size ? r.size.map(fmt).join(' × ') : ''}</td><td class="num">${r.qty}</td>${pub ? '' : `<td class="num">${r.list == null ? '' : usd(r.list)}</td>`}<td class="num">${r.unit == null ? (pub || !hasPrices(activeCat()) ? '' : `<span style="color:var(--red)">no price</span>`) : usd(r.unit)}</td><td class="num">${r.unit == null ? '' : usd(r.total)}</td>${pub ? '' : `<td>${r.key.startsWith('x|') ? `<button class="bare dan" data-act="unextra" data-v="${esc(r.code)}" aria-label="${L('Çıkar', 'Remove')}">✕</button>` : ''}</td>`}</tr>`).join('')}
 ${c.sqft && (!pub || P.price.counter) ? `<tr><td></td><td><b>${L('TEZGÂH', 'COUNTER')}</b></td><td>${esc(pair(styleOf('counter')[1]))}, ${counterText(c)}</td>${gap}<td></td><td class="num">1</td>${pub ? '' : '<td></td>'}<td class="num">${usd(P.price.counter)}/sq ft</td><td class="num">${usd(c.counter)}</td>${pub ? '' : '<td></td>'}</tr>` : ''}
 ${c.tileSqft && (!pub || P.price.splash) ? `<tr><td></td><td><b>TILE</b></td><td>${esc(tileText(c))}</td>${gap}<td></td><td class="num">1</td>${pub ? '' : '<td></td>'}<td class="num">${usd(P.price.splash || 0)}/sq ft</td><td class="num">${usd(c.tile)}</td>${pub ? '' : '<td></td>'}</tr>` : ''}
 ${c.apps
   .filter((a) => a.price || WH.isWoodHood(a))
   .map(
     (a) =>
       `<tr><td></td><td><b>${esc(a.code)}</b></td><td>${esc(appText(a))}</td>${gap}<td>${WH.isWoodHood(a) ? [a.w, a.h, a.d].map(fmt).join(' × ') : ''}</td><td class="num">1</td>${pub ? '' : '<td></td>'}<td class="num">${a.price ? usd(a.price) : pub ? '' : '<span style="color:var(--red)">no price</span>'}</td><td class="num">${a.price ? usd(a.price) : ''}</td>${pub ? '' : '<td></td>'}</tr>`,
   )
   .join('')}</tbody></table>`;
}
const discText = () => `Discount ${Math.min(100, P.price.disc)}%`;
/* The lines under the item list of the quote; the last one is the total */
const totRows = (c) => [
  [L('Ürünler', 'Products'), usd(c.goods)],
  ...(c.disc ? [[discText(), '−' + usd(c.disc)]] : []),
  ...c.costs.taxed.map((q) => [q.text, usd(q.amt)]),
  ...(P.price.tax ? [[`${L('Vergi', 'Tax')} ${P.price.tax}%`, usd(c.tax)]] : []),
  ...(P.price.delivery ? [[L('Teslimat', 'Delivery'), usd(P.price.delivery)]] : []),
  ...(P.price.install ? [[L('Montaj', 'Installation'), usd(P.price.install)]] : []),
  ...c.costs.free.map((q) => [q.text, usd(q.amt)]),
  [L('Toplam', 'Total'), usd(c.total)],
];
const totHTML = (c) =>
  `<table class="tot">${totRows(c)
    .map(
      ([text, amount], n, a) =>
        `<tr${n === a.length - 1 ? ' class="g"' : ''}><td>${esc(text)}</td><td class="num">${amount}</td></tr>`,
    )
    .join('')}</table>`;
function listHTML() {
  const c = calc(),
    p = P.price,
    cat = activeCat();
  return `<div class="page"><div class="row" style="justify-content:space-between;margin-bottom:14px"><h2 style="margin:0;font-size:21px">${L('Fiyat listesi', 'Price list')}</h2><div class="row"><button data-act="csv">${L('Excel için indir (CSV)', 'Download for Excel (CSV)')}</button><button class="pri" data-act="print">${L('Teklifi yazdır / PDF', 'Print quote / PDF')}</button><button class="pri" data-act="slides" title="A presentation with your pictures and drawings">PowerPoint</button></div></div>
 <p style="margin:0 0 12px">Cabinet color: <b>${esc(doorNames(c))}</b>${cat.items.some((i) => i.asm) ? `, <b>${P.opts.asm ? 'assembled' : 'flat pack'}</b>` : ''}</p>${finishHTML()}
 ${!hasPrices(cat) ? `<div class="note" style="margin-bottom:14px">No prices loaded yet, so this list shows codes, sizes and quantities only. LineCraft shows prices to partners after login. Paste your price list on the Catalog tab and it fills in here.</div>` : c.missing ? `<div class="warn">${c.missing} items have no price for ${esc(doorNames(c))}. The total is incomplete.</div>` : ''}${c.apps.some((a) => WH.isWoodHood(a) && !a.price) ? '<div class="warn">A wood hood has no price yet, so the total is without it. Select it on the plan and type its price.</div>' : ''}${[...short.values()].map((q) => `<div class="warn">${esc(shortText(q))}</div>`).join('')}
 <div class="sheet">${rowsHTML(c)}</div><div class="two"><div class="sheet"><h3>${L('Müşteri ve firma', 'Customer and company')}</h3><div class="f"><span>${L('Müşteri', 'Customer')}</span><input data-set="customer" value="${esc(P.customer)}"><span>${L('Adres', 'Address')}</span><input data-set="address" value="${esc(P.address)}"><span>${L('Firma adın', 'Your company')}</span><input data-sset="company" value="${esc(S.company)}"><span>${L('Telefonun', 'Your phone')}</span><input data-sset="phone" value="${esc(S.phone)}"><span>Logo</span><div class="logo">${logoHTML()}<button data-act="logo">${logoHTML() ? 'Change' : 'Choose a logo'}</button>${logoHTML() ? '<button class="dan" data-act="unlogo">Remove logo</button>' : ''}</div><span>Text on the quote</span><textarea data-sset="terms" aria-label="Text on the quote" rows="3" maxlength="3000" placeholder="Under the total, for example payment terms">${esc(S.terms)}</textarea></div>
 <h3 style="margin-top:20px">${L('Fiyat ayarları', 'Pricing')}</h3>${cat.items.some((i) => i.asm) ? `<label class="row" style="margin-bottom:10px"><input type="checkbox" data-set="opts.asm" data-k="bool" ${P.opts.asm ? 'checked' : ''}>Order cabinets assembled (adds $25 or $50 each)</label>` : ''}<div class="f">${numf(L('Alış çarpanı', 'Cost multiplier'), 'price.mult', p.mult)}${numf('Style upcharge %', 'price.styleUp', p.styleUp)}${numf(L('Kâr %', 'Markup %'), 'price.markup', p.markup)}${numf('Discount %', 'price.disc', p.disc || 0)}${numf(L('Vergi %', 'Tax %'), 'price.tax', p.tax)}${numf(L('Tezgâh $/sq ft', 'Counter $/sq ft'), 'price.counter', p.counter)}${numf('Backsplash tile $/sq ft', 'price.splash', p.splash || 0)}${numf(L('Teslimat $', 'Delivery $'), 'price.delivery', p.delivery)}${numf(L('Montaj $', 'Installation $'), 'price.install', p.install)}</div>
 <p class="mut" style="font-size:12.5px;margin:10px 0 0">${L('Alış çarpanı: liste fiyatının yüzde kaçını ödediğin. Yarı fiyata alıyorsan 0.5 yaz. Vergi, teslimat ve montaja uygulanmaz.', 'Cost multiplier: what you pay relative to list. At half price, enter 0.5. Tax is not applied to delivery or installation.')}${cat.id === 'linecraft' ? ' LineCraft prices here are already your partner prices, so keep it at 1.' : ''}</p>
 <h3 style="margin-top:20px">Other costs</h3>${costsHTML()}</div>
 <div class="sheet">${totHTML(c)}<div style="border-top:1px solid var(--line);margin-top:12px;padding-top:10px" class="mut"><small>${L('Sadece sen görürsün, teklifte çıkmaz', 'Only you see this; not on the quote')}</small><table class="tot"><tr><td>${L('Kabinet alış maliyeti', 'Cabinet cost')}</td><td class="num">${usd(c.cost)}</td></tr><tr><td>${L('Kabinet kârı', 'Cabinet profit')}</td><td class="num">${usd(c.cab - c.cost)}</td></tr>${c.disc ? `<tr><td>Discount you give</td><td class="num">−${usd(c.disc)}</td></tr>` : ''}</table></div></div></div>${c.rows.length ? `<div class="two">${compareHTML()}${orderHTML()}</div>` : ''}</div>`;
}
/* ========== The PowerPoint presentation ========== */
/* slides/window.js makes it and is loaded on the first click; this tells it what is in the design. Of
   the prices it only knows the lines that a customer sees on the quote. */
let slidesWin = null;
const openSlides = async (what) => {
  try {
    slidesWin ??= (await import('./slides/window.js')).slidesWindow({
      modal,
      close: closeModal,
      toast,
      esc,
      download,
      get: (k) => store.get(k, null),
      set: (k, v) => store.set(k, v),
      ready: () => K.ready,
      view: () => K.view,
      load: loadPictures,
      about: () => ({
        file: fileName(P.name),
        name: P.name,
        customer: P.customer,
        company: S.company,
        phone: S.phone,
        logo: isPicture(S.logo) ? S.logo : null,
        missing: calc().missing,
      }),
      pictures: slidePictures,
      drawings: slideDrawings,
      finishes: finishList,
      cabinets: slideCabinets,
      totals: () => totRows(calc()),
    });
  } catch (e) {
    console.warn('slides', e);
    toast('This window could not be opened. Please try again.');
    return;
  }
  return slidesWin(what);
};
/* Saved renders and views, as they stand in the strip under the 3D view */
function slidePictures() {
  const now = P.renders && lookNow();
  return [
    ...(P.renders || []).map((r) => ({
      id: r.id,
      name: r.name,
      render: true,
      on: r.quote,
      old: r.look !== now,
    })),
    ...(P.views || []).map(({ id, name, quote, ...camera }) => ({ id, name, on: quote, camera })),
  ];
}
const slideDrawings = () =>
  unselected(() => {
    const v = planBox(true),
      F = solid();
    return {
      plan: { svg: planSVG(true), box: [v.x, v.y, v.w, v.h] },
      walls: usedWalls(F).map((f) => ({
        name: wallName(f, F) + (f.plain ? ' wall' : ''),
        svg: elevSVG(f),
        box: [-22, -20, f.len + 34, f.h + 46],
      })),
    };
  });
/* The rows of the quote without what they cost */
function slideCabinets() {
  const c = calc(),
    two = c.styles.length > 1;
  return c.rows.map((r) => ({
    nums: r.nums.join(', '),
    code: r.code,
    name: nm(r),
    style: two && r.style ? doorName(r.style) : '',
    size: r.size ? r.size.map(fmt).join(' × ') : '',
    qty: r.qty,
  }));
}
/* What the kitchen is made of. look: how it looks, as a CSS background */
function finishList() {
  const out = [],
    cabs = P.items.filter(isCab),
    look = (k, v) => {
      const x = styleOf(k, v),
        p = TL.PATTERNS[k] && TL.tileOf({ ...P.style, [k]: x[0] }, k),
        m = x[0].startsWith('u:') && MATS.get(x[0].slice(2));
      if (m) return `center/cover url(${m.src})`;
      return p ? tileArea(p, 340, 144, (k === 'floor' ? 64 : 24) / 340) : swatch(k, x, 340);
    },
    /* the colours of a tile; a grout that is worked out from the tile has no name */
    tile = (k) => {
      const p = TL.tileOf(P.style, k),
        grout = p && TL.GROUTS.find((g) => g[0] === p.grout);
      return p ? TL.colorName(p.tile) + (grout ? `, ${grout[1].toLowerCase()} grout` : '') : '';
    },
    add = (part, k, v, detail) =>
      out.push({ part, name: pair(styleOf(k, v)[1]), detail, look: look(k, v) });
  const doors = [...new Set(cabs.map(doorOf))].sort(
    (a, b) => (b === P.style.color) - (a === P.style.color),
  );
  for (const v of doors)
    add(
      STYLE_L.color,
      'color',
      v,
      doors.length > 1 ? count(cabs.filter((i) => doorOf(i) === v).length, 'cabinet') : '',
    );
  /* every countertop material with its thickness and edges */
  const tops = new Map(),
    top = (i, thick, edge) => {
      const v = styleOf('counter', i.cmat || P.style.counter)[0],
        t = tops.get(v) ?? { thick: new Set(), edges: new Set() };
      t.thick.add(fmt(thick));
      if (edge) t.edges.add(EDGES[edge].toLowerCase());
      tops.set(v, t);
    };
  for (const { i, items } of topPieces())
    for (const q of items) top(q, i.type === 'top' ? i.h : topThick(), edgeOf(q));
  for (const i of P.items) if (i.type === 'fall') top(i, i.w);
  for (const [v, { thick, edges }] of tops)
    add(
      pair(STYLE_L.counter),
      'counter',
      v,
      `${[...thick].join(' and ')} thick${edges.size ? `, ${[...edges].join(' and ')} edge` : ''}`,
    );
  const s = P.style.splash,
    part = pair(STYLE_L.splash);
  if (splash().length)
    if (s === 'slab') add(part, 'counter', P.style.counter, 'Same as the countertop');
    else if (s === B.STRIP)
      add(part, 'counter', P.style.counter, '4" high, same as the countertop');
    else add(part, 'splash', s, tile('splash'));
  add(pair(STYLE_L.floor), 'floor', P.style.floor, tile('floor'));
  const paint = styleOf('paint');
  add(pair(STYLE_L.paint), 'paint', paint[0], isColor(paint[0]) ? paint[2] : '');
  if (cabs.length && P.style.handle !== 'none')
    add(pair(STYLE_L.handle), 'handle', P.style.handle, HD.SHAPES[HD.shapeOf(P.style)].name);
  for (const i of P.items.filter(WH.isWoodHood)) {
    const { body, band } = hoodFinish(i),
      trim = band === body ? '' : `, ${WH.trimName(i).toLowerCase()} in ${finishName(band)}`,
      detail = WH.STYLES[i.hood][0] + trim;
    if (
      !out.some((q) => q.part === 'Wood hood' && q.name === finishName(body) && q.detail === detail)
    )
      out.push({ part: 'Wood hood', name: finishName(body), detail, look: finishHex(body) });
  }
  return out;
}
/* The user's own lines on the quote */
const costsHTML = () =>
  `${(P.costs || [])
    .map(
      (q) =>
        `<div class="cost" data-id="${q.id}"><input data-cost="text" aria-label="Name of the cost" maxlength="200" placeholder="For example: remove the old kitchen" value="${esc(q.text)}"><input data-cost="amt" aria-label="Amount in dollars" inputmode="decimal" placeholder="$" value="${q.amt || ''}"><label><input type="checkbox" data-cost="tax" ${q.tax ? 'checked' : ''}>Taxed</label><button class="bare dan" data-act="delcost" data-v="${q.id}" aria-label="Remove this cost">✕</button></div>`,
    )
    .join(
      '',
    )}<button data-act="addcost">Add a cost</button><p class="mut" style="font-size:12.5px;margin:10px 0 0">Each one gets its own line on the quote. The discount does not lower them. An amount below zero, such as -200, is a credit.</p>`;
/* The same kitchen in every door style: what the quote says after switching. No cost here. */
function compareHTML() {
  if (!hasPrices(activeCat())) return '<div></div>';
  return `<div class="sheet"><h3>This kitchen in every cabinet color</h3><table class="cmp"><tbody>${STYLE.color
    .map(([st, name, color]) => {
      const c = calcIn(st),
        no = [...new Set(c.rows.filter((r) => r.unit == null).map((r) => r.code))];
      return `<tr><td><i style="background:${color}"></i>${esc(name)}</td><td class="num">${
        c.missing
          ? `<small>${c.missing} ${c.missing > 1 ? 'items have' : 'item has'} no price: ${esc(no.slice(0, 5).join(', '))}${no.length > 5 ? ` and ${no.length - 5} more` : ''}</small>`
          : `<b>${usd(c.total)}</b>`
      }</td><td>${st === P.style.color ? '<span class="mut">In use</span>' : `<button data-act="style" data-k="color" data-v="${st}" aria-label="Use ${esc(name)}">Use this</button>`}</td></tr>`;
    })
    .join(
      '',
    )}</tbody></table><p class="mut" style="font-size:12.5px;margin:10px 0 0">What your customer pays: the same total as on the quote, with your markup, tax, delivery and installation.${P.items.some((i) => isDoor(i.color)) ? ' Cabinets with their own color keep it.' : ''}</p></div>`;
}
const orderHTML = () =>
  `<div class="sheet"><h3>Order and installer list</h3><p style="margin:0 0 12px">Cabinets, hinge sides, accessories, moldings and notes, without any prices.</p><div class="row"><button data-act="orderprint">Print order list / PDF</button><button data-act="ordercsv">Order list for Excel</button></div><h3 style="margin-top:20px">Countertop list</h3><p style="margin:0 0 12px">For the countertop shop: every piece with its size, material and sink, and the plan. No prices.</p><div class="row"><button data-act="topprint">Print countertop list / PDF</button></div></div>`;
function catalogHTML() {
  const c = activeCat();
  return `<div class="page"><div class="row" style="justify-content:space-between;margin-bottom:12px"><h2 style="margin:0;font-size:21px">${L('Katalog', 'Catalog')}</h2><button class="pri" data-act="import">Load prices</button></div>
 <div class="sheet"><div class="row" style="margin-bottom:12px"><select data-act="setcat" style="width:230px" aria-label="${L('Katalog', 'Catalog')}">${CATALOGS.map((x) => opt(x.id, x.name, c.id)).join('')}</select><button data-act="rencat">${L('Adını değiştir', 'Rename')}</button><button data-act="bulk">${L('Toplu zam / indirim', 'Change all prices')}</button><button data-act="catcsv">${L('İndir (CSV)', 'Download (CSV)')}</button><button data-act="addrow">${L('Ürün ekle', 'Add item')}</button>${c.id !== 'linecraft' ? `<button class="dan" data-act="delcat">${L('Kataloğu sil', 'Delete catalog')}</button>` : ''}</div>
 ${c.id === 'linecraft' ? `<div class="note" style="margin-bottom:12px">${c.items.length} LineCraft items with your partner prices as of ${LC_DATE}, flat pack, shown for ${esc(finish())}. If LineCraft changes its prices, load the new list or type them in the last column.</div>` : ''}
 <table class="cat"><thead><tr><th>${L('Kod', 'Code')}</th><th>${L('Açıklama', 'Description')}</th><th>${L('Tür', 'Type')}</th><th>${L('Gen.', 'W')}</th><th>${L('Yük.', 'H')}</th><th>${L('Der.', 'D')}</th><th>${L('Liste $', 'List $')}</th><th></th></tr></thead><tbody>${c.items
   .map(
     (i, n) =>
       `<tr data-n="${n}"><td><input data-c="code" aria-label="${L('Kod', 'Code')}" value="${esc(i.code)}" style="width:104px;font-weight:600"></td><td><input data-c="name" aria-label="${L('Açıklama', 'Description')}" value="${esc(nm(i))}"></td><td><select data-c="type" aria-label="${L('Tür', 'Type')}" style="width:158px">${Object.entries(
         TYPES,
       )
         .map(([k, l]) => opt(k, l, i.type))
         .join(
           '',
         )}</select></td>${['w', 'h', 'd'].map((k) => `<td><input data-c="${k}" aria-label="${k}" value="${i[k] || ''}" style="width:58px"></td>`).join('')}<td><input data-c="price" aria-label="${L('Fiyat', 'Price')}" class="num" value="${priceOf(i) ?? ''}" style="width:88px"></td><td><button class="bare dan" data-act="delrow" data-v="${n}" aria-label="${L('Sil', 'Delete')}">✕</button></td></tr>`,
   )
   .join('')}</tbody></table></div></div>`;
}

/* ========== Pencereler ========== */
function modal(h, wide) {
  $('#modal').innerHTML =
    `<div class="box ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">${h}</div>`;
  $('#modal').classList.add('on');
}
function closeModal() {
  K.view?.stopRender();
  $('#modal').classList.remove('on');
  $('#modal').innerHTML = '';
  imp = ph = null;
}
function saveModal() {
  const b = (v, name, text) =>
    `<button data-act="savepart" data-v="${v}"><b>${name}</b><br><span class="mut">${text}</span></button>`;
  modal(`<h2>Save</h2><div class="saves">${b('file', 'Design file', 'To open and change later, here or on another computer.')}${b('quote', 'Quote only', 'The item list with prices and your pictures. No plan.')}${b('layout', 'Layout', 'The plan and the walls with sizes. No prices.')}${b('all', 'Quote and layout', 'Everything together.')}</div>
 <p class="mut" style="font-size:13px">For a quote or a layout the print window opens. Choose <b>Save as PDF</b> there to get a file, or your printer.</p><div class="row" style="justify-content:flex-end"><button data-act="close">Close</button></div>`);
}
function projectsModal() {
  const a = Object.values(store.get('projects', {})).sort((x, y) => y.updated - x.updated);
  modal(`<h2>${L('Projeler', 'Projects')}</h2><div class="row" style="margin-bottom:12px"><button class="pri" data-act="newp">${L('Boş proje aç', 'New blank project')}</button><button data-act="fromplan">New from a plan</button><button data-act="demo">${L('Örnek mutfağı aç', 'Open sample kitchen')}</button><button data-act="savefile">${L('Bu projeyi dosyaya kaydet', 'Save this project to a file')}</button><button data-act="openfile">${L('Dosyadan aç', 'Open from file')}</button><button data-act="backup">Back up all projects</button></div>
 <table>${a.map((p) => `<tr><td><b>${esc(p.name)}</b>${p.id === P.id ? ` <span class="mut">${L('(açık)', '(open)')}</span>` : ''}<br><small class="mut">${esc(p.customer || '')} ${new Date(p.updated).toLocaleString(S.lang === 'tr' ? 'tr-TR' : 'en-US')}</small></td><td class="num">${p.items.length} ${L('parça', 'items')}</td><td class="num"><button data-act="openp" data-v="${p.id}">${L('Aç', 'Open')}</button> <button data-act="copyp" data-v="${p.id}">${L('Kopyala', 'Copy')}</button> <button class="dan" data-act="delp" data-v="${p.id}">${L('Sil', 'Delete')}</button></td></tr>`).join('')}</table>
 <p class="mut" style="font-size:13px">${L('Projeler bu bilgisayarda, bu tarayıcıda saklanır. Tarayıcı verisini silersen gider; önemli işleri dosyaya da kaydet.', 'Projects are kept in this browser on this computer. Clearing browser data removes them, so save important work to a file too.')} <b>Back up all projects</b> puts everything into one file, and <b>Open from file</b> brings it back, here or in Cabinet Studio on another computer. The file has your prices and customers in it, so keep it to yourself.</p><div class="row" style="justify-content:flex-end"><button data-act="close">${L('Kapat', 'Close')}</button></div>`);
}
/* New from a plan: planwindow.js does the work, this lends it the rules of the app. The new kitchen
   is made while P is a new project, so the open project is never touched. */
function fromPlan(b, work) {
  const was = P;
  try {
    P = blank();
    /* what the app changes in the new kitchen must not change the plan that it comes from */
    P.room = structuredClone(b.room);
    if (b.color) P.style.color = b.color;
    P.items = b.items.map(({ c, x, y, rot, z, over }) => ({
      ...make({ ...c, ...over }, x, y, rot, z),
      ...over,
    }));
    if (b.drawn) {
      P.walls = structuredClone(b.drawn);
      P.opts.crown = b.crown;
      followWalls();
    }
    return work();
  } finally {
    P = was;
  }
}
const linkWin = /* @__PURE__ */ linkWindow({
  modal,
  toast,
  esc,
  get: (k) => store.get(k, null),
  set: (k, v) => store.set(k, v),
  project: () => P.id,
  kitchen: () => shareable(P, MATS.values(), accBoxes),
});
const planWin = /* @__PURE__ */ planWindow({
  reader: localReader,
  show(h, cls) {
    modal(h);
    $('#modal .box').className = 'box ' + cls;
  },
  hide: closeModal,
  esc,
  fmt,
  parseLen,
  usd,
  toast,
  getKey: () => store.get('aikey', null),
  setKey: (k) => (k ? store.set('aikey', k) : localStorage.removeItem('kd.aikey')),
  kit: () => ({
    items: activeCat().items,
    appliances: APPL,
    openings: OPENS,
    find: codeFinder(activeCat()),
    size: cutSize,
    fmt,
  }),
  preview: (b) =>
    fromPlan(b, () => {
      const bad = conflicts();
      return {
        svg: planSVG(true),
        box: planBox(true),
        clashes: new Set(b.items.flatMap((q, k) => (bad.has(P.items[k].id) ? [q.ref] : []))),
      };
    }),
  create(b, r, texts) {
    const p = fromPlan(b, () => P);
    Object.assign(p, { name: r.name || p.name, customer: r.customer, address: r.address });
    p.notes = [
      ...b.notes,
      ...texts.map((t, k) => ({
        k: 'note',
        x: 0,
        y: p.room.d + 48 + 7 * (b.notes.length + k),
        t,
        fs: 5,
      })),
    ].map((n) => ({ id: uid(), ...n }));
    ui.view = 'plan';
    openProject(p);
  },
});
let imp = null;
function parseTable(t) {
  t = t.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const f = t.split('\n').find((x) => x.trim()) || '',
    n = (c) => f.split(c).length - 1,
    sep = n('\t') ? '\t' : n(';') > n(',') ? ';' : ',';
  const R = [];
  let r = [],
    c = '',
    q = false;
  for (let i = 0; i < t.length; i++) {
    const h = t[i];
    if (q) {
      if (h === '"') {
        if (t[i + 1] === '"') {
          c += '"';
          i++;
        } else q = false;
      } else c += h;
    } else if (h === '"' && c === '') q = true;
    else if (h === sep) {
      r.push(c.trim());
      c = '';
    } else if (h === '\n') {
      r.push(c.trim());
      c = '';
      if (r.some((x) => x)) R.push(r);
      r = [];
    } else c += h;
  }
  r.push(c.trim());
  if (r.some((x) => x)) R.push(r);
  return R;
}
function parsePrice(s) {
  s = String(s ?? '').replace(/[^\d.,-]/g, '');
  if (!/\d/.test(s)) return null;
  const c = s.lastIndexOf(','),
    d = s.lastIndexOf('.');
  if (c > d) s = /,\d{3}$/.test(s) ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(/,/g, '');
  const v = Number(s);
  return isFinite(v) ? v : null;
}
function readImport(t) {
  const R = parseTable(t);
  if (!R.length) return null;
  const w = Math.max(...R.map((r) => r.length)),
    norm = (x) =>
      String(x || '')
        .toLowerCase()
        .replace(/[^a-zçğıöşü$ ]/g, '')
        .trim();
  const K1 = {
    code: /^(code|sku|kod|item|item code|item no|item number|model|ürün kodu|part|cabinet)$/,
    price: /(price|fiyat|list|msrp|cost|\$|tutar)/,
    name: /(desc|name|açıklama|ad$|product)/,
    w: /^(w|width|genişlik|en|gen)$/,
    h: /^(h|height|yükseklik|boy|yük)$/,
    d: /^(d|depth|derinlik|der)$/,
  };
  let hi = R.slice(0, 15).findIndex((r) => r.some((x) => K1.code.test(norm(x)))),
    m = { code: -1, price: -1, name: -1, w: -1, h: -1, d: -1 };
  if (hi >= 0)
    for (const k in K1)
      m[k] = R[hi].findIndex((x, i) => K1[k].test(norm(x)) && !Object.values(m).includes(i));
  const body = R.slice(hi + 1);
  if (m.code < 0) {
    let b = -1;
    for (let c = 0; c < w; c++) {
      const s = body.filter((r) => infer(r[c] || '').w > 0).length;
      if (s > b) {
        b = s;
        m.code = c;
      }
    }
  }
  if (m.price < 0) {
    for (let c = w - 1; c >= 0; c--)
      if (c !== m.code && body.filter((r) => parsePrice(r[c]) != null).length > body.length / 2) {
        m.price = c;
        break;
      }
  }
  return { head: hi >= 0 ? R[hi] : [], body, w, m, text: t };
}
function importRows() {
  const { body, m } = imp,
    o = [],
    seen = new Set();
  for (const r of body) {
    const code = (r[m.code] || '').trim();
    if (!code || !/\d|^[A-Z]{2,6}$/i.test(code) || code.length > 28 || seen.has(code.toUpperCase()))
      continue;
    seen.add(code.toUpperCase());
    const i = infer(code),
      g = (k, d) => {
        if (m[k] < 0) return d;
        const v = parseLen(r[m[k]] || '');
        return v > 0 ? v : d;
      };
    o.push({
      code,
      name: (m.name >= 0 && r[m.name]) || (i.type === 'accessory' ? code : TYPES[i.type]),
      type: i.type,
      w: g('w', i.w),
      h: g('h', i.h),
      d: g('d', i.d),
      price: m.price >= 0 ? parsePrice(r[m.price]) : null,
    });
  }
  return o;
}
function importMatch() {
  const f = codeFinder(activeCat()),
    hit = [],
    miss = [];
  for (const r of importRows()) {
    const [i, st] = f(r.code);
    if (i && r.price != null)
      hit.push({ i, st: st || imp.style || null, price: r.price, code: r.code });
    else if (!i) miss.push(r.code);
  }
  return { hit, miss };
}
function importModal() {
  let b = '',
    ok = 0;
  if (imp) {
    imp.mode ??= importMatch().hit.length ? 'update' : 'new';
    const col = (k) =>
        `<select data-map="${k}">${opt('-1', '(none)', String(imp.m[k]))}${Array.from({ length: imp.w }, (_, c) => opt(String(c), (imp.head[c] || 'Column ' + (c + 1)) + (imp.body[0]?.[c] ? ' · ' + String(imp.body[0][c]).slice(0, 22) : ''), String(imp.m[k]))).join('')}</select>`,
      up = imp.mode === 'update';
    let body;
    if (up) {
      const { hit, miss } = importMatch();
      ok = hit.length;
      body = `<p><b>${hit.length}</b> prices match ${esc(activeCat().name)}${miss.length ? `. <span style="color:var(--red)">${miss.length} not found:</span> ${esc(miss.slice(0, 12).join(', '))}${miss.length > 12 ? ' ...' : ''}` : '.'}</p><table>${hit
        .slice(0, 6)
        .map(
          (h) =>
            `<tr><td>${esc(h.code)}</td><td><b>${esc(h.i.code)}</b></td><td>${esc(h.i.name)}</td><td>${h.st || 'All styles'}</td><td class="num">${usd(h.price)}</td></tr>`,
        )
        .join('')}</table>`;
    } else {
      const o = importRows(),
        dr = o.filter((i) => i.type !== 'accessory').length;
      ok = o.length;
      body = `<p><b>${o.length}</b> items found, <b>${dr}</b> can be drawn. The rest come in as accessories; you can change their type in the table.</p><table>${o
        .slice(0, 6)
        .map(
          (i) =>
            `<tr><td><b>${esc(i.code)}</b></td><td>${esc(i.name)}</td><td>${TYPES[i.type]}</td><td>${i.w ? [i.w, i.h, i.d].map(fmt).join(' × ') : ''}</td><td class="num">${i.price == null ? '' : usd(i.price)}</td></tr>`,
        )
        .join('')}</table>`;
    }
    b = `<section><div class="f"><span>What to do</span><select data-imp="mode">${opt('update', 'Update prices in ' + activeCat().name, imp.mode)}${opt('new', 'Create a new catalog', imp.mode)}</select><span>Code column</span>${col('code')}<span>Price column</span>${col('price')}${up ? `<span>Cabinet color</span><select data-imp="style">${opt('', 'Same price for all styles', imp.style || '')}${STYLE.color.map((x) => opt(x[0], x[1], imp.style || '')).join('')}</select>` : `<span>Description column</span>${col('name')}<span>Catalog name</span><input id="impname" value="${esc(imp.name || '')}" placeholder="Supplier name">`}</div>${body}</section>`;
  }
  modal(`<h2>Load prices</h2><p style="margin-top:0">Copy the price table from Excel or from the website (Ctrl+C) and paste it here (Ctrl+V). A CSV file works too. It needs a code column and a price column. If prices differ by cabinet color, load each color separately.</p>
 <textarea id="imptext" rows="6" placeholder="B24&#9;250.00&#10;W3030&#9;185.00">${esc(imp?.text || '')}</textarea><div class="row" style="margin-top:8px"><button data-act="impfile">Choose CSV file</button></div>${b}
 <div class="row" style="justify-content:flex-end;margin-top:16px"><button data-act="close">Cancel</button><button class="pri" data-act="impsave" ${ok ? '' : 'disabled'}>${imp?.mode === 'new' ? 'Save catalog' : 'Update prices'}</button></div>`);
}
function renderModal() {
  if (!K.view) {
    toast(
      K.failed
        ? L(
            'Render için internet gerekiyor. Bağlanıp sayfayı yenile.',
            'Rendering needs internet. Connect and reload.',
          )
        : L(
            '3D motoru hâlâ yükleniyor, birazdan tekrar dene.',
            '3D engine is still loading, try again shortly.',
          ),
    );
    return;
  }
  if (ui.view !== '3d') {
    ui.view = '3d';
    render();
  }
  const o = (ui.rnd = Object.assign(
    { view: 'best', time: 'day', decor: true, plants: false, q: 'good' },
    store.get('render', {}),
  ));
  modal(
    `<div class="row" style="justify-content:space-between;margin-bottom:10px"><h2 style="margin:0">Render</h2><div class="row"><select data-rnd="view" style="width:auto" aria-label="View">${opt('best', 'Best angle', o.view)}${opt('wall', 'Straight on', o.view)}${opt('mine', 'My 3D view', o.view)}</select><select data-rnd="time" style="width:auto" aria-label="Light">${opt('day', 'Daylight', o.time)}${opt('night', 'Evening', o.time)}</select><select data-rnd="q" style="width:auto" aria-label="Quality">${opt('fast', 'Fast', o.q)}${opt('good', 'Good', o.q)}${opt('best', 'Best', o.q)}</select><label class="row" style="gap:6px"><input type="checkbox" data-rnd="decor" ${o.decor ? 'checked' : ''}>Decor</label><label class="row" style="gap:6px" title="A big plant in an empty corner"><input type="checkbox" data-rnd="plants" ${o.plants ? 'checked' : ''} ${o.decor ? '' : 'disabled'}>Floor plants</label><button class="pri" id="rnsave" data-act="rnsave" disabled>Save to quote</button><button data-act="ptsave">Download picture</button><button data-act="close">Close</button></div></div><div id="pt"></div><div style="margin-top:10px"><progress id="ptp" max="1" value="0"></progress><div class="mut" id="pts" style="font-size:13px"></div></div>`,
    true,
  );
  setTimeout(runRender, 60);
}
function download(name, data, type) {
  const u = data.startsWith?.('data:') ? data : URL.createObjectURL(new Blob([data], { type })),
    a = document.createElement('a');
  a.href = u;
  a.download = name;
  a.click();
  if (!data.startsWith?.('data:')) setTimeout(() => URL.revokeObjectURL(u), 4000);
}
const count = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`;
/* A project from a file, with everything that an older or shorter file does not have */
function readProject(o) {
  const b = blank(),
    p = {
      ...b,
      ...o,
      room: { ...b.room, ...o.room },
      style: { ...b.style, ...o.style },
      opts: { ...b.opts, ...o.opts },
      price: { ...b.price, ...o.price },
    };
  if (p.views) p.views = readViews(p.views);
  if (p.renders) p.renders = readRenders(p.renders);
  if (!p.renders?.length) delete p.renders;
  if (p.costs) p.costs = readCosts(p.costs, uid);
  if (!p.costs?.length) delete p.costs;
  return O.cleanOutside(p);
}
/* What comes with projects from a file. Returns false when there is no room for the pictures. */
async function takeParts(catalogs, materials, renders) {
  const list = (a) => (Array.isArray(a) ? a : []);
  for (const c of list(catalogs))
    if (c?.items && !CATALOGS.some((q) => q.id === c.id)) {
      CATALOGS.push(c);
      saveCats();
    }
  for (const m of list(materials)) if (isMaterial(m) && !MATS.has(m.id)) await saveMaterial(m);
  K.matRev++;
  const pictures = list(renders).filter(isRenderPicture),
    kept = await savePictures(pictures).then(
      () => true,
      () => false,
    );
  for (const { id, thumb } of kept ? pictures : []) thumbs.set(id, thumb);
  return kept;
}
/* The user's own company, on every quote */
const COMPANY = ['company', 'phone', 'logo', 'terms'];
async function openBackup(o) {
  const r = addProjects(
      store.get('projects', {}),
      o.projects.filter((p) => Array.isArray(p?.items)),
      uid,
    ),
    here = store.get('projects', {});
  for (const [id, p] of Object.entries(r.projects))
    if (!Object.hasOwn(here, id)) r.projects[id] = readProject(p);
  /* without room nothing has changed, and store.set has said so */
  if (!store.set('projects', r.projects)) return;
  for (const k of COMPANY) if (!S[k] && typeof o.company?.[k] === 'string') S[k] = o.company[k];
  store.set('settings', S);
  const kept = await takeParts(o.catalogs, o.materials, o.renders);
  render();
  projectsModal();
  toast(
    `${count(r.added + r.copies, 'project')} added.${r.same ? ` ${r.same} ${r.same === 1 ? 'was' : 'were'} already here.` : ''}${kept ? '' : ' There was no room for the saved renders, so keep the file.'}`,
  );
}
const fileName = (s) => (s || 'proje').replace(/[\\/:*?"<>|]/g, '-').slice(0, 60);
function runRender() {
  if (!$('#pt')) return;
  const o = ui.rnd,
    my = (shot = { look: lookNow(), picture: null, state: '' });
  showSaved();
  $('#ptp').value = 0;
  K.view.startRender($('#pt'), o, (s, n, e) => {
    const t = $('#pts');
    if (!t || shot !== my) return;
    $('#ptp').value = n;
    if (s === 'done') {
      my.picture = () => K.view.renderImage();
      showSaved();
      return;
    }
    t.textContent =
      s === 'load'
        ? 'Loading real materials and objects. The first time takes longer.'
        : s === 'light'
          ? n
            ? `Calculating light: ${Math.floor(n * 100)}%.${e ? ' This is a preview, it gets sharper.' : ''}`
            : 'Setting up the lights. The first photo on a computer takes longer to start.'
          : s === 'clean'
            ? 'Cleaning up the photo.'
            : 'Could not render: ' + e;
  });
}
const csv = (R) =>
  '\uFEFF' +
  R.map((r) =>
    r
      .map((x) => {
        let s = String(x ?? '');
        if (/^[=+@]/.test(s)) s = "'" + s;
        return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      })
      .join(','),
  ).join('\r\n');
function pickFile(accept, cb) {
  const i = document.createElement('input');
  i.type = 'file';
  i.accept = accept;
  i.onchange = async () => {
    if (i.files[0]) cb(await i.files[0].text(), i.files[0].name);
  };
  i.click();
}
/* ========== Materials from a photo ========== */
let ph = null;
const PHK = { counter: 'Countertop', splash: 'Backsplash tile', floor: 'Flooring' },
  PHW = { counter: 60, splash: 24, floor: 48 };
const pickImage = () => {
  const i = document.createElement('input');
  i.type = 'file';
  i.accept = 'image/*';
  i.onchange = () => i.files[0] && usePhoto(i.files[0]);
  i.click();
};
async function usePhoto(file) {
  try {
    if (!file.type.startsWith('image/')) throw new Error('This file is not a picture.');
    const src = await new Promise((ok, no) => {
      const r = new FileReader();
      r.onload = () => ok(r.result);
      r.onerror = () => no(r.error);
      r.readAsDataURL(file);
    });
    const img = await loadImage(src),
      kind = ph?.kind || 'counter';
    ph = {
      id: uid(),
      kind,
      lay: 'sheet',
      grout: '#d9d7d1',
      w: PHW[kind],
      name: file.name.replace(/\.\w+$/, '').slice(0, 40) || 'My ' + PHK[kind].toLowerCase(),
      ...ph,
      img,
      src: null,
      crop: { x: 0, y: 0, w: 1, h: 1 },
    };
    photoModal();
  } catch (e) {
    toast(e.message || 'This picture could not be read.');
  }
}
const phTall = () => (ph.w * ph.img.naturalHeight * ph.crop.h) / (ph.img.naturalWidth * ph.crop.w);
function photoModal() {
  const c = ph.crop,
    pc = (v) => (v * 100).toFixed(3) + '%',
    tile = ph.lay !== 'sheet';
  modal(
    `<h2>${ph.old ? 'Edit' : 'New'} material from a photo</h2>${
      ph.img
        ? `<div class="ph"><div><div id="phc"><img src="${ph.img.src}" alt="Your photo" draggable="false"><i style="left:${pc(c.x)};top:${pc(c.y)};width:${pc(c.w)};height:${pc(c.h)}"></i></div><p class="mut" style="font-size:13px;margin:6px 0 0">Drag over the photo to use only a part of it. ${c.w < 1 || c.h < 1 ? '<button class="bare" data-act="phall">Use the whole photo</button>' : ''}</p></div><div class="f" style="align-content:start"><span>Use for</span><select data-ph="kind" aria-label="Use for">${Object.entries(
            PHK,
          )
            .map(([k, l]) => opt(k, l, ph.kind))
            .join(
              '',
            )}</select><span>Name</span><input data-ph="name" aria-label="Name" value="${esc(ph.name)}"><span>Photo shows</span><select data-ph="lay" aria-label="Photo shows">${opt('sheet', ph.kind === 'counter' ? 'A stone or wood surface' : 'Several tiles or boards', ph.lay)}${opt('grid', 'One tile, straight rows', ph.lay)}${opt('brick', 'One tile, brick pattern', ph.lay)}</select><span>${tile ? 'Tile width' : 'Real width of the photo'}</span><input data-ph="w" aria-label="Real width" value="${esc(fmt(ph.w))}"><span>Height</span><div>${fmt(phTall())}</div>${
            tile
              ? `<span>Grout</span><select data-ph="grout" aria-label="Grout">${[
                  ['#f1f0ec', 'White'],
                  ['#d9d7d1', 'Light gray'],
                  ['#8f8d88', 'Gray'],
                  ['#3a3a3a', 'Dark'],
                ]
                  .map((q) => opt(q[0], q[1], ph.grout))
                  .join('')}</select>`
              : ''
          }</div></div>`
        : `<button class="drop" data-act="phpick"><b>Choose a photo</b><span class="mut">You can also drag a photo here or paste it with Ctrl+V.</span></button>`
    }<div class="row" style="justify-content:flex-end;margin-top:16px">${ph.old ? '<button class="dan" data-act="phdel" style="margin-right:auto">Delete material</button>' : ''}${ph.img ? '<button data-act="phpick">Other photo</button>' : ''}<button data-act="close">Cancel</button>${ph.img ? '<button class="pri" data-act="phsave">Use in this kitchen</button>' : ''}</div>`,
  );
}
function usedMaterials() {
  const s = JSON.stringify([P.style, P.opts.outside, P.items.map((i) => [i.cmat, i.out])]);
  return [...MATS.values()].filter((m) => s.includes(`"u:${m.id}"`));
}
const logoHTML = () => (isPicture(S.logo) ? `<img src="${S.logo}" alt="Logo">` : '');
/* A picture file as a small logo. PNG keeps it transparent. */
async function useLogo(file) {
  try {
    const url = URL.createObjectURL(file),
      img = await loadImage(url).finally(() => URL.revokeObjectURL(url)),
      k = Math.min(1, 600 / img.naturalWidth, 300 / img.naturalHeight),
      c = document.createElement('canvas');
    if (!img.naturalWidth) throw new Error('This picture could not be read.');
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const old = S.logo;
    S.logo = c.toDataURL('image/png');
    if (!store.set('settings', S)) S.logo = old;
    render();
  } catch {
    toast('This picture could not be read.');
  }
}
const printHead = (title) =>
  `<div class="hd"><div>${logoHTML()}<h1>${esc(S.company || title)}</h1>${esc(S.phone)}</div><div style="text-align:right"><b>${esc(P.name)}</b><br>${esc(P.customer)}<br>${esc(P.address)}<br>${new Date().toLocaleDateString(S.lang === 'tr' ? 'tr-TR' : 'en-US')}</div></div>`;
function buildOrderPrint() {
  const { cabinets, parts, finish, two } = orderRows(),
    door = (v) => (two ? [v] : []),
    cell = (r) => (two ? `<td>${esc(r.style)}</td>` : ''),
    table = (head, rows) =>
      `<table><thead><tr>${head.map((h) => `<th${h === 'Qty' ? ' class="num"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
  $('#print').innerHTML =
    `${printHead('Order list')}<h2>Order and installer list: ${esc(finish)}</h2>${table(
      [
        'No',
        'Code',
        'Description',
        ...door('Cabinet color'),
        'Size (W×H×D)',
        'Qty',
        'Hinge',
        'Accessories inside',
        'Notes',
      ],
      cabinets.map(
        (r) =>
          `<tr><td>${r.nums.join(', ')}</td><td><b>${esc(r.code)}</b></td><td>${esc(r.name)}</td>${cell(r)}<td>${r.size ? r.size.map(fmt).join(' × ') : ''}</td><td class="num">${r.qty}</td><td>${r.hinge}</td><td>${esc(accessoryText(r.acc))}</td><td>${esc(r.note)}</td></tr>`,
      ),
    )}${
      parts.length
        ? `<h2>Moldings and accessories</h2>${table(
            ['For cabinet', 'Code', 'Description', ...door('Cabinet color'), 'Sold as', 'Qty'],
            parts.map(
              (r) =>
                `<tr><td>${r.nums.join(', ')}</td><td><b>${esc(r.code)}</b></td><td>${esc(r.name)}</td>${cell(r)}<td>${r.stock ? '8 ft pieces' : ''}</td><td class="num">${r.qty}</td></tr>`,
            ),
          )}${cabinets.some((r) => r.acc.length) ? '<p>The accessories inside the cabinets above are counted in this table.</p>' : ''}`
        : ''
    }${
      short.size
        ? `<h2>Not enough in stock at LineCraft</h2>${table(
            ['Code', 'Cabinet color', 'Needed', 'In stock', 'Expected back'],
            shortRows().map(
              (q) =>
                `<tr><td><b>${esc(q.code)}</b></td><td>${esc(q.door)}</td><td class="num">${q.need}</td><td class="num">${q.left}</td><td>${q.day || 'No date yet'}</td></tr>`,
            ),
          )}<p>Checked ${stockTime()}.</p>`
        : ''
    }`;
}
/* What `draw` gives when nothing is selected, as on paper */
function unselected(draw) {
  const { sel, more, tsel, nsel, wsel } = ui;
  Object.assign(ui, { sel: null, more: [], tsel: null, nsel: null, wsel: null });
  try {
    return draw();
  } finally {
    Object.assign(ui, { sel, more, tsel, nsel, wsel });
  }
}
function planPrint() {
  const v = planBox(true);
  return unselected(
    () => `<svg class="dw" viewBox="${v.x} ${v.y} ${v.w} ${v.h}">${planSVG(true)}</svg>`,
  );
}
/* The walls with something on them, for drawings on paper */
const usedWalls = (F) =>
  F.filter((f) => P.items.some((i) => sameRot(i.rot, f.rot) && !OPEN.has(i.type) && touches(i, f)));
/* For the countertop shop: every piece with its size, material and sink, without any price */
function buildTopPrint() {
  const c = calc(),
    num = numbers(),
    name = (q) => pair(styleOf('counter', q.cmat || P.style.counter)[1]),
    feet = (n) => (Math.round(n * 10) / 10).toFixed(1),
    rows = topPieces().map(({ i, items, w, d, one }, k) => {
      const sinks = items.filter((q) => /sink/.test(q.type) || q.type === 'vanitycombo'),
        sqft = (one?.area ?? items.reduce((a, q) => a + area(counterPoly(q)), 0)) / 144,
        /* an L is not cut from its overall size alone */
        shape =
          one && (one.rings.length > 1 || one.rings[0].length !== 4)
            ? `<br>connected, sides ${one.rings.map((r) => r.map((a, k) => fmt(Math.hypot(a[0] - r[(k + 1) % r.length][0], a[1] - r[(k + 1) % r.length][1]))).join(', ')).join('; opening ')}`
            : '';
      return `<tr><td>${k + 1}</td><td><b>${esc(`${fmt(w)} × ${fmt(d)}`)}</b>${shape}${isCorner(i) && !one ? ' corner' : ''}</td><td>${fmt(i.type === 'top' ? i.h : topThick())}</td><td>${esc([...new Set(items.map(name))].join(', '))}</td><td>${[...new Set(items.map((q) => EDGES[edgeOf(q)]))].join(', ')}</td><td>${items
        .filter((q) => num.has(q.id))
        .map((q) => num.get(q.id))
        .sort((a, b) => a - b)
        .join(
          ', ',
        )}</td><td>${esc(sinks.map((q) => `${fmt(q.w)} ${q.type === 'farmsink' ? 'farm sink' : 'sink'} base`).join(', '))}</td><td class="num">${feet(sqft)}</td></tr>`;
    });
  for (const i of P.items.filter((q) => q.type === 'fall'))
    rows.push(
      `<tr><td>${rows.length + 1}</td><td><b>${esc(`${fmt(i.d)} × ${fmt(i.h)}`)}</b> waterfall side</td><td>${fmt(i.w)}</td><td>${esc(name(i))}</td><td>${fallJoint(i) ? `Mitered. Add ${esc(fmt(i.w))} to the length of the countertop it joins` : ''}</td><td></td><td></td><td class="num">${feet(fallArea(i) / 144)}</td></tr>`,
    );
  if (!rows.length) return false;
  $('#print').innerHTML =
    `${printHead('Countertop list')}<h2>Countertops</h2><table><thead><tr>${['Piece', 'Length × depth', 'Thickness', 'Material', 'Edge', 'On cabinets', 'Sink'].map((h) => `<th>${h}</th>`).join('')}<th class="num">Sq ft</th></tr></thead><tbody>${rows.join('')}${
      c.low
        ? `<tr><td></td><td><b>4" backsplash</b></td><td></td><td>${esc(name({}))}</td><td></td><td></td><td>${feet((c.low * 144) / 4 / 12)} ft long in total</td><td class="num">${feet(c.low)}</td></tr>`
        : ''
    }<tr><td></td><td><b>Total</b></td><td></td><td></td><td></td><td></td><td></td><td class="num"><b>${feet(c.sqft)}</b></td></tr></tbody></table><p>The cabinet numbers are the ones on the plan. These sizes come from the design: measure on site before cutting.</p><div class="nb"><h2>Plan</h2>${planPrint()}</div>`;
  return true;
}
/* The plan and every wall with something on it. full: the plan gets most of a page */
function buildPrint(pictures = [], part = 'all') {
  const c = calc(),
    full = part === 'layout',
    v = planBox(true),
    F = solid(),
    walls = usedWalls(F);
  const { sel, more } = ui;
  ui.sel = null;
  const list = () =>
      `${quotePicturesHTML(pictures)}<h2>${L('Ürün listesi', 'Item list')}: ${esc(doorNames(c))}</h2>${finishHTML()}${rowsHTML(c, true)}<div class="nb" style="margin:14px 0 0 auto;width:300px">${totHTML(c)}</div>${S.terms?.trim() ? `<div class="terms">${esc(S.terms.trim())}</div>` : ''}`,
    drawings = () =>
      `<div class="${full ? 'nb' : 'pb'}"><h2>${L('Plan', 'Floor plan')}</h2><svg class="dw${full ? ' full' : ''}" viewBox="${v.x} ${v.y} ${v.w} ${v.h}">${planSVG(true)}</svg></div>${walls.map((r) => `<div class="nb"><h2>${wallName(r, F)}${r.plain ? ' wall' : ''}</h2><svg class="dw" viewBox="-22 -20 ${r.len + 34} ${r.h + 46}">${elevSVG(r, true)}</svg></div>`).join('')}`;
  $('#print').innerHTML =
    printHead(full ? 'Layout' : L('Teklif', 'Quote')) +
    (full ? '' : list()) +
    (part === 'quote' ? '' : drawings());
  ui.sel = sel;
  ui.more = more;
}

/* ========== Eylemler ========== */
const itemOf = (id) =>
    P.items.find((i) => i.id === id) ??
    (AM.isAuto(id) ? autoMolds().find((i) => i.id === id) : undefined),
  sel = () => itemOf(ui.sel);
const isOpening = (i) => OPEN.has(i.type);
/* ----- Several items at once ----- */
const selIds = () => (ui.sel ? [...ui.more, ui.sel] : []);
const isSel = (id) => ui.sel === id || ui.more.includes(id);
const selItems = () => [
  ...P.items.filter((i) => isSel(i.id)),
  ...(selIds().some(AM.isAuto) ? autoMolds().filter((i) => isSel(i.id)) : []),
];
/* The selected items that a group move takes along */
const movers = () => GR.movers(selItems(), isOpening);
/* Grey on the plan because only base or only wall cabinets are shown */
const dimmed = (i) =>
  (ui.layer === 'lower' && layerOf(i) === 'upper') ||
  (ui.layer === 'upper' && layerOf(i) === 'base');
function pick(ids) {
  ui.sel = ids.at(-1) ?? null;
  ui.more = ids.slice(0, -1);
  if (ui.sel) ui.wsel = ui.nsel = ui.tsel = null;
}
/* Takes items that no longer exist out of the selection */
function pickLeft() {
  const ids = selIds(),
    left = ids.map((id) => (itemOf(id) ? id : twins.get(id))).filter(itemOf);
  if (left.join() !== ids.join()) pick(left);
}
function showPick() {
  renderRibbon();
  drawPlan();
  renderProps();
}
function moveGroup(dx, dy) {
  const a = movers();
  GR.moveAll(GR.starts(a), dx, dy);
  if (a.length) commit();
}
/* Copies next to the originals, on the side where they fit best */
function copyGroup() {
  const a = GR.copies(
      selItems().filter((i) => !isOpening(i)),
      uid,
    ),
    from = GR.starts(GR.movers(a, isOpening));
  if (!from.length) {
    toast('Windows, doors and moldings on cabinets are not copied by themselves.');
    return;
  }
  const { w, d } = GR.sizeOf(from.flatMap((s) => worldQuads(s.i))),
    before = conflicts().size;
  P.items.push(...a);
  let best = null;
  for (const [dx, dy] of [
    [w, 0],
    [-w, 0],
    [0, d],
    [0, -d],
  ]) {
    GR.moveAll(from, dx, dy);
    const n = conflicts().size;
    if (!best || n < best.n) best = { dx, dy, n };
  }
  GR.moveAll(from, best.dx, best.dy);
  pick(a.map((i) => i.id));
  commit();
  if (best.n > before)
    toast('There is no free place for the copy next to it. Drag it to its place.');
}
/* What a drag of the group holds on to: the item under the pointer, or the nearest one that moves */
function grabGroup(id, p) {
  const a = movers(),
    dist = (i) => (i.id === id ? -1 : Math.hypot(i.x - p[0], i.y - p[1])),
    near = (list) => list.toSorted((i, j) => dist(i) - dist(j))[0],
    lead = near(a.filter((i) => !M.isMold(i))) ?? near(a);
  return { hit: id, at: p, from: GR.starts(a), lead: lead && { ...lead } };
}
/* The held item snaps as usual, but not to its own group and without turning. The rest follows. */
function dragGroup({ at, from, lead }, p) {
  if (!lead) return;
  const x = lead.x + p[0] - at[0],
    y = lead.y + p[1] - at[1],
    ids = from.map((s) => s.i.id),
    step = (v) => Math.round(v * 4) / 4;
  let q = { x: lead.x + step(x - lead.x), y: lead.y + step(y - lead.y) };
  if (!M.isMold(lead)) {
    q = clampSnap(lead, x, y, ids);
    /* a post does not turn to the nearest wall */
    if (!sameRot(q.rot, lead.rot)) q = clampSnap({ ...lead, type: 'post' }, x, y, ids);
  }
  GR.moveAll(from, q.x - lead.x, q.y - lead.y);
}
/* Drag on the floor: everything the box touches is selected; with Shift it is added */
function dragBox(d, p) {
  d.to = p;
  const hit = P.items.filter((i) => !dimmed(i) && GR.inBox(worldQuads(i), d.at, p));
  pick([...new Set([...d.ids, ...hit.map((i) => i.id)])]);
}
let clip = null;
/* Puts the room back at the origin and keeps plain rectangles plain */
function tidyRoom() {
  const R = P.room;
  if (!R.pts) return;
  let p = R.pts.map((q) => ({
    ...q,
    x: Math.round(q.x * 1e4) / 1e4,
    y: Math.round(q.y * 1e4) / 1e4,
  }));
  if (p.length === 4)
    for (let k = 0; k < 4; k++) {
      const q = [...p.slice(k), ...p.slice(0, k)];
      if (G.isRect(q)) p = q;
    }
  const x = Math.min(...p.map((q) => q.x)),
    y = Math.min(...p.map((q) => q.y));
  R.w = Math.max(...p.map((q) => q.x)) - x;
  R.d = Math.max(...p.map((q) => q.y)) - y;
  if (G.isRect(p)) delete R.pts;
  else R.pts = p.map((q) => ({ ...q, x: q.x - x, y: q.y - y }));
  if (!x && !y) return;
  for (const i of P.items) {
    i.x -= x;
    i.y -= y;
  }
  for (const w of P.walls) {
    w.ax -= x;
    w.bx -= x;
    w.ay -= y;
    w.by -= y;
  }
  if (P.views) P.views = moveViews(P.views, x, y);
  for (const n of P.notes) {
    n.x -= x;
    n.y -= y;
    if (n.x2 != null) {
      n.x2 -= x;
      n.y2 -= y;
    }
  }
  if (ui.vb) ui.vb = { ...ui.vb, x: ui.vb.x - x, y: ui.vb.y - y };
}
/* Changes walls and carries along what stands on them. fn gets the corners and returns new ones,
   or nothing when it only changed inner walls. */
function editWalls(fn) {
  const list = onWalls(),
    p = fn(G.outline(P.room).map((q) => ({ ...q })));
  if (p && G.tangled(p)) {
    toast('The walls would run through each other. Nothing was changed.');
    renderProps();
    return;
  }
  if (p) P.room.pts = p;
  G.reattach(P, list);
  tidyRoom();
  commit();
}
function startTool(k, bar = false) {
  ui.vb ??= ui.view === 'plan' ? planBox() : null;
  ui.view = 'plan';
  ui.placing = ui.ghost = ui.sel = ui.wsel = ui.nsel = null;
  ui.tool = ui.tool?.k === k && !!ui.tool.bar === bar ? null : { k, pts: [], cur: null, bar };
  render();
  if (!ui.tool || !SH.isShape(k)) return;
  const v = (ui.vb ??= planBox());
  showShape([v.x + v.w / 2, v.y + v.h / 2]);
}
/* ----- L, U and box ----- */
/* The new walls become the room of the project while that is still the empty one it began with, or
   when they go all around an empty room. Otherwise they are added, and nothing disappears. */
function takesRoom(b) {
  const R = P.room,
    o = G.outline(R),
    first = blank().room;
  if (P.items.some((i) => G.inside(o, i.x, i.y) || G.edgeDist(o, i.x, i.y) < 12)) return false;
  if (freeRoom() && !P.walls.length) return true;
  return (
    (!R.pts &&
      R.w === first.w &&
      R.d === first.d &&
      !P.items.length &&
      !P.walls.length &&
      !P.notes.length) ||
    SH.covers(b, o)
  );
}
/* The shape for the pointer at `at`: dragged there from the corner `from`, or in its typed size */
function shapeAt(at, from) {
  const t = ui.tool,
    solidOn = SH.solidSides(t.k, t.turn),
    fit = (F) => {
      const o = { solid: solidOn, F, tol: 12 * ui.px };
      return from ? SH.dragShape(from, at, o) : SH.moveShape(ui.shape, ...at, o);
    };
  let b = fit(solid());
  const room = takesRoom(b);
  if (room) b = fit([]);
  t.at = at;
  t.from = from;
  return { ...b, room, walls: SH.shapeWalls(b, solidOn, room ? [] : solid()) };
}
function showShape(at = ui.tool.at, from = ui.tool.from) {
  ui.tool.cur = shapeAt(at, from);
  liveDraw();
  drawPlan();
}
function placeShape() {
  const t = ui.tool,
    b = t.cur;
  if (b.room) {
    P.room.pts = SH.shapeRoom(b, SH.solidSides(t.k, t.turn));
    ui.tool = null;
    tidyRoom();
    ui.vb = null;
    commit();
    return;
  }
  if (!b.walls.length) {
    toast('There are walls here already. Place it somewhere else.');
    showShape(t.at, null);
    return;
  }
  const add = b.walls.map((w) => ({ id: uid(), ...w, t: G.WALL, h: null }));
  P.walls.push(...add);
  G.joinWalls(
    P.walls,
    add.map((w) => w.id),
  );
  ui.tool = null;
  commit();
}
/* The pointer was released: a click places the shape, a drag has given it its size */
function dropShape(d) {
  if (!ui.tool?.cur) return;
  const { w, d: depth } = ui.tool.cur;
  if (d.mv && Math.min(w, depth) < SH.LEAST) {
    showShape(ui.tool.at, null);
    if (Math.max(w, depth) >= SH.LEAST) {
      toast('Drag from one corner to the opposite corner.');
      return;
    }
  }
  placeShape();
}
/* A typed width or depth. The preview follows while typing. */
function sizeShape(t, done) {
  const v = parseLen(t.value),
    k = t.dataset.shape;
  if (!(v >= SH.LEAST && v <= 2400)) {
    if (done) {
      toast(`Enter a size from ${SH.LEAST}" to 200'.`);
      t.value = fmt(ui.shape[k]);
    }
    return;
  }
  ui.shape[k] = v;
  if (done) t.value = fmt(v);
  /* a large shape needs a wider view */
  const z = Math.max((ui.shape.w * 1.3) / ui.vb.w, (ui.shape.d * 1.3) / ui.vb.h),
    { x, y, w, h } = ui.vb;
  if (z > 1) ui.vb = { x: x - (w * (z - 1)) / 2, y: y - (h * (z - 1)) / 2, w: w * z, h: h * z };
  showShape(z > 1 ? [x + w / 2, y + h / 2] : ui.tool.at, null);
}
/* Where a click would land, with snapping */
function toolPoint(e) {
  if (SH.isShape(ui.tool.k)) return shapeAt(pt(e));
  const [x, y] = pt(e),
    t = ui.tool,
    a = t.pts.at(-1),
    tol = 12 * ui.px,
    close = (ps) =>
      ps
        .map((q) => [q, Math.hypot(q.x - x, q.y - y)])
        .filter((q) => q[1] < tol)
        .sort((p, q) => p[1] - q[1])[0]?.[0],
    ends = P.walls.flatMap((w) => [
      { x: w.ax, y: w.ay },
      { x: w.bx, y: w.by },
    ]),
    corners = [...ends, ...G.outline(P.room)];
  if (t.k !== 'wall') {
    if (t.k === 'dim' && t.pts.length === 2) return { x, y };
    const c =
      t.k === 'note'
        ? null
        : close([
            ...G.outline(P.room),
            ...ends,
            ...P.items.flatMap((i) =>
              worldQuads(i)
                .flat()
                .map(([x, y]) => ({ x, y })),
            ),
          ]);
    return c ? { x: c.x, y: c.y } : { x: Math.round(x * 2) / 2, y: Math.round(y * 2) / 2 };
  }
  if (!a) {
    const c = close(corners);
    if (c) return { x: c.x, y: c.y, snap: true };
    for (const f of solid()) {
      const s = G.along(f, x, y),
        o = G.off(f, x, y);
      if (s > 0 && s < f.len && o < tol && o > -Math.max(tol, f.t)) {
        const q = G.at(f, Math.round(s), 0);
        return { x: q[0], y: q[1] };
      }
    }
    return { x: Math.round(x), y: Math.round(y) };
  }
  /* the corner of another wall: the two become connected */
  const c = close([...corners, ...t.pts.slice(0, -1)]);
  if (c && Math.hypot(c.x - a.x, c.y - a.y) > 1) return { x: c.x, y: c.y, snap: true };
  const z = t.pts.at(-2);
  return G.aim(a, x, y, {
    step: e.shiftKey ? 0 : ui.step,
    dir: z ? G.degrees(a.x - z.x, a.y - z.y) : null,
    guides: [...ends, ...G.outline(P.room)],
    F: solid(),
    tol,
  });
}
function toolClick(q) {
  const t = ui.tool,
    a = t.pts.at(-1),
    twice = a && Math.hypot(q.x - a.x, q.y - a.y) < 1;
  if (t.k === 'wall') {
    if (twice) return t.pts.length > 1 ? finishWalls() : undefined;
    t.pts.push({ x: q.x, y: q.y });
  } else {
    if (twice && t.pts.length < 2) return;
    t.pts.push({ x: q.x, y: q.y });
    if (t.pts.length === { note: 1, arrow: 2, dim: 3 }[t.k]) {
      const n =
        t.k === 'note'
          ? { k: 'note', x: q.x, y: q.y, t: 'Text' }
          : { ...draft({ ...t, cur: null }), ...(t.k === 'arrow' ? { t: 'Text' } : {}) };
      n.id = uid();
      P.notes.push(n);
      ui.tool = null;
      ui.nsel = n.id;
      commit();
      $('#ntext')?.focus();
      $('#ntext')?.select();
      return;
    }
  }
  renderDraw();
  drawPlan();
}
const newCap = (depth) => {
  const o = Math.max(0, (depth - G.WALL) / 2);
  return { a: o, b: o, e: 1 };
};
function finishWalls() {
  const p = ui.tool.pts;
  const { bar } = ui.tool;
  if (p.length < 2) return;
  ui.tool = null;
  if (!bar && goOn(p)) return;
  const ids = [];
  for (let j = 1; j < p.length; j++) {
    ids.push(uid());
    P.walls.push({
      id: ids.at(-1),
      ax: p[j - 1].x,
      ay: p[j - 1].y,
      bx: p[j].x,
      by: p[j].y,
      t: G.WALL,
      h: bar ? ui.bar.h : null,
      ...(bar && { cap: newCap(ui.bar.d) }),
    });
  }
  G.joinWalls(P.walls, ids);
  if (bar) ui.wsel = ids.at(-1) + ':a';
  commit();
}
/* Walls drawn from an open end of the room go on from that wall and become part of the room */
function goOn(p) {
  if (!P.room.pts) return false;
  const E = G.openEnds(P.room.pts),
    at = (q) => E.find((o) => Math.hypot(o.x - q.x, o.y - q.y) < 0.6);
  let q = p,
    e = at(q[0]);
  if (!e) {
    q = [...p].reverse();
    e = at(q[0]);
  }
  const out = e && G.extendOutline(P.room.pts, e, q.slice(1));
  if (!out) return false;
  /* the walls that were there keep their numbers */
  const [o] = P.room.pts,
    k = Math.max(
      0,
      out.findIndex((v) => v.x === o.x && v.y === o.y),
    );
  P.room.pts = [...out.slice(k), ...out.slice(0, k)];
  tidyRoom();
  ui.vb = null;
  commit();
  return true;
}
function keepCorner(i, fn) {
  const a = toWorld(i, -i.w / 2, -i.d / 2);
  fn();
  const b = toWorld(i, -i.w / 2, -i.d / 2);
  i.x += a[0] - b[0];
  i.y += a[1] - b[1];
}
/* A waterfall that is joined stays at its countertop when it gets another size */
function sizeFall(i, k, v) {
  const j = fallJoint(i);
  if (j?.side === -1 && k === 'w') {
    const [x, y] = toWorld(i, (i.w - v) / 2, 0);
    Object.assign(i, { x, y, w: v });
  } else keepCorner(i, () => (i[k] = v));
}
function rotate(i) {
  if (OPEN.has(i.type) && !simple()) {
    const F = solid(),
      f = F[(F.indexOf(G.hostOf(i, F)) + 1) % F.length];
    if (f) Object.assign(i, clampSnap(i, f.c[0] + f.n[0], f.c[1] + f.n[1]));
    return;
  }
  i.rot = (i.rot + 90) % 360;
  setLoose(i);
  if (OPEN.has(i.type)) {
    const R = P.room,
      c = { 0: [R.w / 2, 0], 90: [R.w, R.d / 2], 180: [R.w / 2, R.d], 270: [0, R.d / 2] }[i.rot];
    Object.assign(i, clampSnap(i, ...c));
  }
}
function setPath(o, p, v) {
  const k = p.split('.');
  while (k.length > 1) o = o[k.shift()];
  o[k[0]] = v;
}
function reseat(old) {
  const F = G.faces({ ...P, room: old });
  for (const i of P.items) {
    if (P.walls.length && OPEN.has(i.type) && G.hostOf(i, F)?.wall) continue;
    if (OPEN.has(i.type)) {
      if (i.rot === 90) i.x = P.room.w + i.d / 2;
      if (i.rot === 180) i.y = P.room.d + i.d / 2;
    }
  }
}
const ACT = {
  stockcheck() {
    checkStock();
  },
  stocksign: stockSignIn,
  link3d(b) {
    if (!P.items.some((i) => isCab(i) || i.src === 'app') && !b.dataset.v) {
      toast('Put cabinets in the kitchen first.');
      return;
    }
    linkWin(b.dataset.v);
  },
  slides(b) {
    if (!P.items.some((i) => isCab(i) || i.src === 'app')) {
      toast('Put cabinets in the kitchen first.');
      return;
    }
    return openSlides(b.dataset.v);
  },
  view(b) {
    ui.view = b.dataset.v;
    ui.placing = ui.ghost = ui.tool = ui.wsel = ui.nsel = null;
    render();
    $('#main').scrollTop = 0;
  },
  undo() {
    travel(undoS, redoS);
  },
  redo() {
    travel(redoS, undoS);
  },
  render: renderModal,
  theme() {
    S.theme = S.theme === 'dark' ? 'light' : 'dark';
    store.set('settings', S);
    setTheme();
    render();
  },
  projects: projectsModal,
  close: closeModal,
  layer(b) {
    ui.layer = b.dataset.v;
    render();
  },
  wall(b) {
    ui.wall = b.dataset.v;
    renderMain();
  },
  toprun() {
    ui.tsel = ui.sel;
    ui.tab = 'surfaces';
    ui.view = 'plan';
    ui.sel = null;
    render();
  },
  center() {
    const i = sel();
    if (!i) return;
    const { l, r } = gapsOf(i).wall;
    if (l === null || r === null) return;
    Object.assign(i, GAP.moved(i, 'l', l, (l + r) / 2));
    commit();
  },
  /* The same as a right-click on the molding */
  moldsize() {
    const i = sel();
    if (!i || !M.isMold(i)) return;
    ui.grip = i.id;
    if (M.MOLDS[i.code]?.up) {
      const f = solid().find((q) => {
        const o = G.off(q, i.x, i.y),
          a = G.along(q, i.x, i.y);
        return sameRot(q.rot, i.rot) && o >= 0 && o <= 34 && a > -1 && a < q.len + 1;
      });
      if (!f) {
        toast('Type its length above: this piece is not along a wall.');
        return;
      }
      ui.wall = f.key;
      ui.view = 'elev';
    } else if (ui.view !== 'elev') {
      ui.view = 'plan';
      if (dimmed(i)) ui.layer = 'all';
    }
    render();
  },
  partmark(b) {
    const i = sel(),
      leg = b.dataset.v;
    if (!i) return;
    ui.part = marked()?.leg === leg ? null : { id: i.id, leg, s: null };
    if (!['plan', 'elev'].includes(ui.view)) ui.view = 'plan';
    render();
  },
  /* The part that was right-clicked goes; the others stay */
  partdel() {
    const i = sel(),
      p = marked();
    if (!i || !p) return;
    const list = MP.takeLeg(i, p.leg, newPiece);
    if (p.leg === 'f' && !AM.isAuto(i.id)) leaveFronts(i);
    pieces(i, list);
    if (p.leg === 'f') ui.sel = null;
    ui.grip = null;
    commit();
  },
  pointadd() {
    const i = sel(),
      p = marked();
    if (!i) return;
    if (!p || p.s === null) {
      aimFor('point');
      return;
    }
    const list = MP.addPoint(i, p.leg, p.s, moldRow(i), newPiece);
    if (!list) {
      ui.aim = null;
      toast('There is no room for a point here. Try a place further from the end.');
      render();
      return;
    }
    pieces(i, list);
    ui.grip = null;
    commit();
    toast(
      'Two pieces now. Click one of them to delete it, or right-click it to drag its ends.',
      5000,
    );
  },
  lineadd() {
    const i = sel(),
      p = marked();
    if (!i) return;
    if (!p || p.s === null) aimFor('line');
    else startLine(i, p.leg, p.s);
  },
  /* All pieces of a molding that was divided */
  molddel() {
    const i = sel();
    if (!i) return;
    const all = new Set(piecesOf(i));
    for (const m of all) leaveFronts(m);
    P.items = P.items.filter((m) => !all.has(m));
    ui.sel = null;
    commit();
  },
  moldfit() {
    const i = sel();
    if (!i?.cut) return;
    delete i.cut;
    commit();
  },
  ctjoin: connectTops,
  ctsplit: disconnectTops,
  topoff() {
    for (const q of selTop()?.items || []) q.ct = { ...q.ct, off: true };
    ui.tsel = null;
    commit();
  },
  topfree() {
    const t = selTop();
    if (!t) return;
    const [x, y] = toWorld(t.i, (t.x0 + t.x1) / 2, (t.y0 + t.y1) / 2),
      n = {
        ...make(
          {
            src: 'top',
            type: 'top',
            code: 'TOP',
            name: 'Countertop piece',
            w: t.x1 - t.x0,
            d: t.y1 - t.y0,
            h: P.opts.ctT,
          },
          x,
          y,
          t.i.rot,
          topOf(t.i),
        ),
        ...(t.i.cmat ? { cmat: t.i.cmat } : {}),
        ...(t.i.edge ? { edge: t.i.edge } : {}),
        ...(joinedOf(t.i) ? { join: t.items.find((q) => q.join)?.join } : {}),
      };
    P.items.push(n);
    ui.tsel = null;
    ui.sel = n.id;
    commit();
  },
  moldall(b) {
    if (M.MOLDS[b.dataset.v].up) {
      endsAll(b.dataset.v);
      return;
    }
    const code = b.dataset.v,
      s = M.MOLDS[code].slot,
      R = oneClick(s, moldRuns(s)),
      c = activeCat().items.find((i) => i.code === code);
    if (!R.length) {
      toast('There are no cabinets for this molding yet.');
      return;
    }
    if (moldedAll(code)) {
      P.items = P.items.filter((m) => !(M.isMold(m) && m.code === code));
      if (P.opts[s])
        toast(
          `The automatic ${s === 'toe' ? 'toe kick' : 'crown'} is back. Turn it off under Add automatically.`,
          6000,
        );
    } else {
      P.items = P.items.filter((m) => !(M.isMold(m) && M.MOLDS[m.code]?.slot === s && m.on));
      for (const r of R) addMold({ ...newMold(c), ...alongRun(code, r) });
      toast(
        `${code} added along ${R.length === 1 ? 'the cabinets' : R.length + ' rows of cabinets'}.`,
      );
    }
    commit();
  },
  extra() {
    const i = ui.placing,
      x = P.extras.find((x) => x.code === i.code);
    x ? x.qty++ : P.extras.push({ code: i.code, qty: 1 });
    ui.placing = ui.ghost = ui.over = null;
    commit();
    toast(`${i.code} added to the price list.`);
  },
  warnsel(b) {
    ui.sel = b.dataset.v;
    render();
  },
  doorrow() {
    const i = sel(),
      row = rowOf(i);
    for (const q of row) setDoor(q, i.color);
    commit();
    toast(`${doorName(doorOf(i))} is now on ${row.length} cabinets.`);
  },
  drawers() {
    const a = drawerCabs(),
      shut = a.some((i) => i.slid);
    for (const i of a) setSlid(i, shut ? [] : drawersOf(i).map((f) => f.n));
    commit();
    if (!shut && ui.view !== '3d') toast('The drawers are open in 3D and in photos.');
  },
  doors(b) {
    for (const i of doorCabs()) setOpen(i, b.dataset.v ? ui.angle : 0);
    commit();
    if (b.dataset.v && ui.view !== '3d') toast('The doors are open in 3D and in photos.');
  },
  acc(b) {
    const i = sel(),
      code = b.dataset.v;
    setAcc(i, code, accCount(i, code) + +b.dataset.n);
    commit();
  },
  showwall(b) {
    ui.wall = b.dataset.v;
    ui.view = 'elev';
    ui.wsel = ui.sel = null;
    render();
  },
  fit() {
    ui.vb = null;
    if (ui.view === 'plan') drawPlan();
    else {
      ui.view = 'plan';
      render();
    }
  },
  tab(b) {
    ui.tab = b.dataset.v;
    ui.tool = ui.placing = ui.ghost = ui.wsel = ui.nsel = null;
    if (['room', 'notes'].includes(ui.tab)) ui.view = 'plan';
    render();
  },
  tool(b) {
    const bar = b.dataset.v === 'bar';
    startTool(bar ? 'wall' : b.dataset.v, bar);
  },
  tooladd() {
    const t = ui.tool,
      a = t.pts.at(-1),
      z = t.pts.at(-2),
      l = parseLen($('#dl').value),
      g = parseFloat($('#da')?.value);
    if (!(l > 0 && l < 5000) || (z && !(g > 0 && g <= 180))) {
      toast(l > 0 ? 'Enter a corner angle between 1 and 180.' : 'Enter a valid length.');
      return;
    }
    const c = t.cur || { x: a.x + 1, y: a.y };
    let r = G.degrees(c.x - a.x, c.y - a.y);
    if (z) {
      const d = G.degrees(a.x - z.x, a.y - z.y),
        s = (a.x - z.x) * (c.y - a.y) - (a.y - z.y) * (c.x - a.x) < 0 ? -1 : 1;
      r = d + s * (180 - g);
    }
    toolClick({ x: a.x + G.cosd(r) * l, y: a.y + G.sind(r) * l });
    document.activeElement?.blur?.();
  },
  toolback() {
    ui.tool.pts.pop();
    renderDraw();
    drawPlan();
  },
  toolend() {
    if (SH.isShape(ui.tool.k)) placeShape();
    else if (ui.tool.k === 'wall') finishWalls();
  },
  toolturn() {
    ui.tool.turn = ((ui.tool.turn || 0) + 1) % 4;
    showShape();
  },
  toolstop() {
    ui.tool = null;
    render();
  },
  rectroom() {
    editWalls(() => [
      { x: 0, y: 0 },
      { x: P.room.w, y: 0 },
      { x: P.room.w, y: P.room.d },
      { x: 0, y: P.room.d },
    ]);
    ui.vb = null;
    render();
  },
  wsplit() {
    const k = +ui.wsel.slice(1);
    P.room.pts = G.splitSide(G.outline(P.room), k);
    ui.wsel = 's' + (k + 1);
    commit();
  },
  wjoin() {
    const k = +ui.wsel.slice(1),
      n = G.outline(P.room).length,
      m = k ? k - 1 : n - 2,
      list = onWalls(),
      p = G.outline(P.room).map((q) => ({ ...q }));
    p.splice(k, 1);
    if (G.tangled(p)) {
      toast('This corner cannot be removed.');
      return;
    }
    P.room.pts = p;
    const f = faces()[m];
    for (const a of list) {
      const j = /^s\d+$/.test(a.key) ? +a.key.slice(1) : -1;
      if (j === k || j === (k + n - 1) % n)
        Object.assign(a, { key: 's' + m, s: G.along(f, a.i.x, a.i.y) });
      else if (j > k) a.key = 's' + (j - 1);
    }
    G.reattach(P, list);
    ui.wsel = 's' + m;
    tidyRoom();
    commit();
  },
  addopen(b) {
    const k = b.dataset.v,
      o = OPENS.find((x) => x.type === k),
      s = k === 'window' ? ui.win : ui.door;
    startPlacing({
      ...o,
      code: { window: 'WIN', door: 'DOOR', opening: 'OPEN' }[k] + fmt(s.w).replace(/"/, ''),
      name: { window: 'Window', door: 'Door', opening: 'Opening without door' }[k],
      tr: '',
      w: s.w,
      h: s.h,
      z0: k === 'window' ? s.z : 0,
    });
  },
  /* On the free end of the selected countertop, or else wherever it is put */
  addfall() {
    const own = sel(),
      T = selTop(),
      last = own?.type === 'fall' ? fallJoint(own)?.end.item : null,
      from = last ? topRun(last) : T || topRun(own),
      list = from?.items || [last || own].filter(Boolean),
      e = freeEnds()
        .filter((q) => list.includes(q.item))
        .sort((p, q) => q.n[0] - p.n[0])[0];
    if (!e) {
      if (list.length && topEnds().some((q) => list.includes(q.item)))
        toast('This countertop has no free end. Click another place for the waterfall.');
      startPlacing(newFall());
      return;
    }
    const c = newFall(),
      i = { ...make(c, 0, 0, 0, 0), ...WF.standAt(e, c.w) };
    if (e.item.cmat) i.cmat = e.item.cmat;
    P.items.push(i);
    ui.tsel = null;
    ui.sel = i.id;
    commit();
  },
  addtop() {
    startPlacing({
      src: 'top',
      type: 'top',
      code: 'TOP',
      name: 'Countertop piece',
      w: ui.top.w,
      d: ui.top.d,
      h: P.opts.ctT,
      z0: 34.5,
    });
  },
  cat(b) {
    ui.cat = b.dataset.v;
    ui.q = '';
    if ($('#q')) $('#q').value = '';
    renderLib();
    renderRibbon();
  },
  nudge(b) {
    const v = parseLen($('#by').value);
    if (!(v > 0 && v <= 1200)) {
      toast('Type a distance first, such as 3 or 1 1/2.');
      $('#by').focus();
      return;
    }
    ui.by = $('#by').value;
    const [x, y] = { left: [-1, 0], right: [1, 0], back: [0, -1], forward: [0, 1] }[b.dataset.v];
    moveGroup(x * v, y * v);
  },
  touching() {
    const i = sel(),
      a = GR.touching(
        P.items.filter((q) => !isOpening(q) && !M.isMold(q)),
        i,
        worldQuads,
      );
    if (a.length < 2) {
      toast(`Nothing touches this ${i.code}.`);
      return;
    }
    pick([...a.slice(1), i].map((q) => q.id));
    render();
  },
  unpick() {
    ui.sel = null;
    render();
  },
  copy() {
    if (ui.more.length) {
      toast('Copy takes one item. Press Ctrl+D to duplicate all of them.');
      return;
    }
    if (sel()) clip = JSON.stringify(sel());
    renderRibbon();
  },
  paste() {
    if (!clip) return;
    const i = { ...JSON.parse(clip), id: uid() };
    delete i.join;
    ui.placing = { ...i, z0: i.z, paste: i };
    ui.ghost = ui.tool = ui.sel = null;
    ui.view = 'plan';
    render();
  },
  cam3(b) {
    ui.view = '3d';
    ui.tool = ui.placing = ui.wsel = ui.nsel = null;
    render();
    K.view?.camera(b.dataset.v);
  },
  photo(b) {
    const v = b.dataset.v,
      m = v.startsWith('u:') && MATS.get(v.slice(2));
    if (!m) {
      ph = { kind: v };
      photoModal();
      return;
    }
    loadImage(m.src).then((img) => {
      ph = { ...m, old: true, img, crop: { x: 0, y: 0, w: 1, h: 1 } };
      photoModal();
    });
  },
  /* The same as Choose picture on the right, also when no window is selected */
  winpic() {
    const F = faces(),
      ok = (i) => i?.type === 'window' && G.outsideFace(P, i, F),
      w = ok(sel()) ? sel() : P.items.find(ok);
    if (!w) {
      toast('Add a window in an outside wall first.');
      return;
    }
    ui.placing = ui.ghost = ui.tool = ui.wsel = ui.nsel = null;
    ui.sel = w.id;
    render();
    ACT.outpick();
  },
  outpick() {
    const w = sel(),
      i = document.createElement('input');
    i.type = 'file';
    i.accept = 'image/jpeg,image/png,image/webp';
    i.onchange = () => i.files[0] && useOutside(i.files[0], w);
    i.click();
  },
  outdel() {
    const i = sel();
    if (i.out) delete i.out;
    else delete P.opts.outside;
    commit();
  },
  phpick: pickImage,
  phall() {
    ph.crop = { x: 0, y: 0, w: 1, h: 1 };
    photoModal();
  },
  async phsave() {
    const { img, crop, old, src, ...m } = ph,
      whole = crop.w === 1 && crop.h === 1;
    Object.assign(m, old && src && whole ? { src } : cutPhoto(img, crop));
    m.name = m.name.trim() || PHK[m.kind];
    try {
      await saveMaterial(m);
    } catch {
      toast('The photo could not be saved on this computer.');
      return;
    }
    K.matRev++;
    P.style[m.kind] = 'u:' + m.id;
    closeModal();
    commit();
    toast(`${m.name} is now the ${PHK[m.kind].toLowerCase()} in this kitchen.`);
  },
  async phdel() {
    if (!confirm(`Delete "${ph.name}"? Projects that use it go back to a standard material.`))
      return;
    await removeMaterial(ph.id);
    K.matRev++;
    closeModal();
    render();
  },
  cam(b) {
    K.view?.camera(b.dataset.v);
  },
  ceil() {
    P.opts.ceil = P.opts.ceil === false;
    commit();
  },
  viewadd() {
    if (ui.view !== '3d' || !K.view) return;
    const v = { id: uid(), name: nextName(P.views || []), ...K.view.getView(), quote: true };
    P.views = [...(P.views || []), v];
    commit();
    $('#views').scrollLeft = 1e6;
    toast(`${v.name} is saved. Click its picture to come back to this angle.`);
  },
  viewgo(b) {
    const v = viewOf(b);
    if (v) K.view?.setView(v);
  },
  viewset(b) {
    const v = viewOf(b);
    if (!v || !K.view) return;
    Object.assign(v, K.view.getView());
    commit();
    toast(`${v.name} now has the angle on the screen.`);
  },
  viewdel(b) {
    const v = viewOf(b);
    if (!v) return;
    P.views = P.views.filter((q) => q !== v);
    if (!P.views.length) delete P.views;
    commit();
    toast(`${v.name} is deleted. Undo brings it back.`);
  },
  shot() {
    if (!K.view) return;
    download(fileName(P.name) + '-3d.jpg', K.view.snapshot());
  },
  ptsave() {
    const d = K.view?.renderImage();
    if (d) download(fileName(P.name) + '-render.png', d);
  },
  rnsave: saveRender,
  /* the strip with the saved renders is under the 3D view */
  rnshow() {
    ui.view = '3d';
    render();
  },
  async rnopen(b) {
    const { id, name } = viewOf(b),
      [p] = await loadPictures([id]).catch(() => []);
    if (p)
      modal(
        `<div class="row" style="justify-content:space-between;margin-bottom:10px"><h2 style="margin:0">${esc(name)}</h2><button data-act="close">Close</button></div><img class="rn" src="${p.src}" alt="${esc(name)}">`,
        true,
      );
    else toast('This picture is not on this computer.');
  },
  rndel(b) {
    const r = viewOf(b);
    if (!r) return;
    P.renders = P.renders.filter((q) => q !== r);
    if (!P.renders.length) delete P.renders;
    commit();
    toast(`${r.name} is deleted. Undo brings it back.`);
  },
  rot() {
    if (ui.more.length) {
      toast('Rotate turns one item at a time.');
      return;
    }
    const i = sel();
    if (i) {
      rotate(i);
      commit();
    }
  },
  mirror() {
    P = mirrored(P, isCorner, (id) => !!LTYPE[P.items.find((i) => i.id === id)?.type]);
    ui.wsel = ui.nsel = ui.tool = ui.placing = null;
    commit();
    toast('Mirrored: left is now right. Undo brings it back.');
  },
  del() {
    if (!ui.sel && selTop()) {
      ACT.topoff();
      return;
    }
    if (ui.nsel) {
      P.notes = P.notes.filter((n) => n.id !== ui.nsel);
      ui.nsel = null;
      commit();
      return;
    }
    const w = ui.wsel?.split(':')[0];
    if (!ui.sel && P.walls.some((q) => q.id === w)) {
      const F = faces();
      P.items = P.items.filter((i) => !(OPEN.has(i.type) && G.hostOf(i, F)?.wall === w));
      P.walls = P.walls.filter((q) => q.id !== w);
      ui.wsel = null;
      commit();
      return;
    }
    if (!ui.sel && /^s\d+$/.test(w || '')) {
      const F = faces(),
        f = F.find((q) => q.key === w);
      if (!f || f.open) return;
      P.items = P.items.filter((i) => !(isOpening(i) && G.hostOf(i, F) === f));
      P.room.pts = G.outline(P.room).map((q, k) =>
        k === f.side ? { ...q, open: true } : { ...q },
      );
      if (P.room.pts.every((q) => q.open)) P.room.free = true;
      ui.wsel = null;
      commit();
      return;
    }
    if (ui.sel) {
      for (const i of selItems()) if (M.isMold(i)) leaveFronts(i);
      P.items = P.items.filter((i) => !isSel(i.id));
      ui.sel = null;
      commit();
    }
  },
  /* Takes the outside walls away. Two or more connected walls that were drawn become the room. */
  delroom() {
    const F = faces(),
      old = G.outline(P.room),
      floors = G.floorsOfWalls(P),
      isNew = floors.some((p) => p.filter((q) => q.open).length < 3),
      onOld = (i) => /^s\d+$/.test(G.hostOf(i, F)?.key || ''),
      out = (x, y) => isNew && !floors.some((p) => G.inside(p, x, y)),
      /* its windows and doors go with the walls; the rest only when there is another room */
      items = P.items.filter((i) => (isOpening(i) ? !onOld(i) : !out(i.x, i.y))),
      notes = P.notes.filter((n) => !(out(n.x, n.y) && G.inside(old, n.x, n.y))),
      n = P.items.length - items.length + P.notes.length - notes.length;
    if (n && !confirm(`Delete this room and ${count(n, 'thing')} in it? Undo brings it back.`))
      return;
    P.items = items;
    P.notes = notes;
    P.room.pts = old.map(({ x, y }) => ({ x, y, open: true }));
    P.room.free = true;
    ui.sel = ui.wsel = ui.nsel = ui.tsel = null;
    ui.more = [];
    ui.vb = null;
    commit();
    toast(
      isNew
        ? 'The old room is gone. The walls you drew are the room now.'
        : 'The walls are gone. Draw new ones, or place an L, U or box.',
    );
  },
  dup() {
    const i = sel();
    if (!i) return;
    if (ui.more.length) {
      copyGroup();
      return;
    }
    if (AM.isAuto(i.id)) {
      /* the copy would push it away, so it stays as a saved one */
      leaveFronts(i);
      P.items.push({ ...i, id: uid() });
    }
    const n = { ...i, id: uid() };
    delete n.join;
    setLoose(n);
    const w = toWorld(i, M.isMold(i) ? 0 : i.w, M.isMold(i) ? 6 : 0);
    n.x = w[0];
    n.y = w[1];
    const [a, b] = ext(n);
    if (!simple()) {
      if (OPEN.has(n.type)) Object.assign(n, clampSnap(n, n.x, n.y));
    } else if (!OPEN.has(n.type)) {
      n.x = Math.max(a / 2, Math.min(P.room.w - a / 2, n.x));
      n.y = Math.max(b / 2, Math.min(P.room.d - b / 2, n.y));
    } else if (n.rot % 180) n.y = Math.min(P.room.d - n.w / 2, Math.max(n.w / 2, n.y));
    else n.x = Math.min(P.room.w - n.w / 2, Math.max(n.w / 2, n.x));
    P.items.push(n);
    ui.sel = n.id;
    commit();
  },
  hoodtrim() {
    ui.hoodTrim = !ui.hoodTrim;
    renderProps();
  },
  hoodcolor(b) {
    hoodChange(b.dataset.k, b.dataset.v);
  },
  style(b) {
    P.style[b.dataset.k] = b.dataset.v;
    commit();
  },
  choices(b) {
    choicesModal(b.dataset.v);
  },
  pickstyle(b) {
    closeModal();
    ACT.style(b);
  },
  addcost() {
    const q = { id: uid(), text: '', amt: 0, tax: false };
    P.costs = [...(P.costs || []), q];
    commit();
    $(`.cost[data-id="${q.id}"] input`)?.focus();
  },
  delcost(b) {
    P.costs = P.costs.filter((q) => q.id !== b.dataset.v);
    if (!P.costs.length) delete P.costs;
    commit();
  },
  unextra(b) {
    P.extras = P.extras.filter((e) => e.code !== b.dataset.v);
    commit();
  },
  saveas() {
    saveModal();
  },
  savepart(b) {
    closeModal();
    return b.dataset.v === 'file' ? ACT.savefile() : ACT.print(b, b.dataset.v);
  },
  /* part: 'quote' or 'layout' alone; without it the two together */
  async print(_b, part = 'all') {
    if (ACT.print.busy) return;
    const c = calc();
    if (
      part !== 'layout' &&
      c.missing &&
      !confirm(
        `${c.missing} items have no price, so the quote will not have a complete total. Print anyway?`,
      )
    )
      return;
    ACT.print.busy = true;
    try {
      const views = part === 'layout' ? [] : await quotePictures(),
        renders = part === 'layout' ? [] : views && (await quoteRenders());
      if (!renders) return;
      buildPrint([...renders, ...views], part);
      /* paper does not wait for a picture that is still being read */
      await Promise.allSettled([...document.querySelectorAll('#print img')].map((i) => i.decode()));
      /* a PDF gets the title of the page as its name */
      const title = document.title;
      document.title = `${fileName(P.name)} - ${part === 'layout' ? 'Layout' : 'Quote'}`;
      try {
        window.print();
      } finally {
        document.title = title;
      }
    } finally {
      ACT.print.busy = false;
    }
  },
  async orderprint() {
    buildOrderPrint();
    await Promise.allSettled([...document.querySelectorAll('#print img')].map((i) => i.decode()));
    window.print();
  },
  async topprint() {
    if (!buildTopPrint()) {
      toast('This design has no countertops.');
      return;
    }
    await Promise.allSettled([...document.querySelectorAll('#print img')].map((i) => i.decode()));
    window.print();
  },
  logo() {
    const i = document.createElement('input');
    i.type = 'file';
    i.accept = 'image/*';
    i.onchange = () => i.files[0] && useLogo(i.files[0]);
    i.click();
  },
  unlogo() {
    delete S.logo;
    store.set('settings', S);
    render();
  },
  ordercsv() {
    const { cabinets, parts, finish, two } = orderRows(),
      door = (v) => (two ? [v] : []);
    download(
      fileName(P.name) + ' - order list.csv',
      csv([
        ['Project', P.name],
        ['Customer', P.customer],
        ['Address', P.address],
        ['Cabinet color', finish],
        [],
        [
          'No',
          'Code',
          'Description',
          ...door('Cabinet color'),
          'Width',
          'Height',
          'Depth',
          'Qty',
          'Hinge',
          'Accessories inside',
          'Notes',
        ],
        ...cabinets.map((r) => [
          r.nums.join(' '),
          r.code,
          r.name,
          ...door(r.style),
          ...(r.size || ['', '', '']),
          r.qty,
          r.hinge,
          accessoryText(r.acc),
          r.note,
        ]),
        ...parts.map((r) => [
          r.nums.join(' '),
          r.code,
          r.name,
          ...door(r.style),
          '',
          '',
          '',
          r.qty,
          '',
          '',
          r.stock ? '8 ft pieces' : '',
        ]),
        ...(short.size ? [[], ['Not enough in stock at LineCraft']] : []),
        ...shortRows().map((q) => ['', q.code, shortText(q)]),
      ]),
      'text/csv',
    );
  },
  csv() {
    const c = calc(),
      /* a column for the door style, only when there is something to tell apart */
      door = (v) => (c.styles.length > 1 ? [v] : []),
      cost = (q) => ['', q.text, ...door(''), '', '', '', '', '', '', q.amt.toFixed(2)];
    download(
      fileName(P.name) + '.csv',
      csv([
        [
          L('No', 'No'),
          L('Kod', 'Code'),
          L('Açıklama', 'Description'),
          ...door('Cabinet color'),
          L('Genişlik', 'Width'),
          L('Yükseklik', 'Height'),
          L('Derinlik', 'Depth'),
          L('Adet', 'Qty'),
          L('Birim', 'Unit'),
          L('Toplam', 'Total'),
          L('Not', 'Note'),
        ],
        ...c.rows.map((r) => [
          r.nums.join(' '),
          r.code,
          nm(r),
          ...door(r.style ? doorName(r.style) : ''),
          ...(r.size || ['', '', '']),
          r.qty,
          r.unit == null ? '' : r.unit.toFixed(2),
          r.total.toFixed(2),
          r.note,
        ]),
        ...(c.sqft
          ? [
              [
                '',
                L('TEZGÂH', 'COUNTER'),
                counterText(c),
                ...door(''),
                '',
                '',
                '',
                1,
                '',
                c.counter.toFixed(2),
                '',
              ],
            ]
          : []),
        ...(c.tileSqft
          ? [['', 'TILE', tileText(c), ...door(''), '', '', '', 1, '', c.tile.toFixed(2), '']]
          : []),
        ...c.apps
          .filter((a) => a.price || WH.isWoodHood(a))
          .map((a) => {
            const p = a.price ?? '';
            return ['', a.code, appText(a), ...door(''), a.w, a.h, a.d, 1, p, p, ''];
          }),
        [],
        ...(c.disc
          ? [['', discText(), ...door(''), '', '', '', '', '', '', (-c.disc).toFixed(2)]]
          : []),
        ...c.costs.taxed.map(cost),
        ['', L('Vergi', 'Tax'), ...door(''), '', '', '', '', '', '', c.tax.toFixed(2)],
        ['', L('Teslimat', 'Delivery'), ...door(''), '', '', '', '', '', '', P.price.delivery],
        ['', L('Montaj', 'Installation'), ...door(''), '', '', '', '', '', '', P.price.install],
        ...c.costs.free.map(cost),
        ['', L('TOPLAM', 'TOTAL'), ...door(''), '', '', '', '', '', '', c.total.toFixed(2)],
      ]),
      'text/csv',
    );
  },
  newp() {
    closeModal();
    ui.view = 'plan';
    openProject(blank());
  },
  fromplan() {
    planWin.open();
  },
  demo() {
    closeModal();
    openProject(demo());
  },
  openp(b) {
    const p = store.get('projects', {})[b.dataset.v];
    closeModal();
    if (p) openProject(p);
  },
  copyp(b) {
    const p = store.get('projects', {})[b.dataset.v];
    closeModal();
    openProject({ ...structuredClone(p), id: uid(), name: p.name + L(' (kopya)', ' (copy)') });
  },
  delp(b) {
    const a = store.get('projects', {}),
      p = a[b.dataset.v];
    if (
      p &&
      confirm(
        L(`"${p.name}" silinsin mi? Geri alınamaz.`, `Delete "${p.name}"? This cannot be undone.`),
      )
    ) {
      delete a[p.id];
      store.set('projects', a);
      /* the open one makes room for the last one that was worked on, or for an empty one */
      if (p.id === P.id)
        openProject(Object.values(a).sort((x, y) => y.updated - x.updated)[0] || blank());
      tidyPictures();
      tidyOutside();
      projectsModal();
    }
  },
  async savefile() {
    const project = structuredClone(P),
      ids = (P.renders || []).map((r) => r.id),
      file = { kabinet: 1, project, catalog: activeCat(), materials: usedMaterials() };
    if (ids.length) {
      file.renders = (await loadPictures(ids).catch(() => [])).filter((p) => p);
      if (file.renders.length < ids.length)
        toast('Some saved renders are not on this computer, so the file does not have them.');
    }
    download(
      fileName(project.name) + '.cabinet.json',
      JSON.stringify(file, null, 1),
      'application/json',
    );
  },
  async backup() {
    const projects = Object.values(store.get('projects', {})),
      text = JSON.stringify(projects),
      ids = [...new Set(projects.flatMap((p) => (p.renders || []).map((r) => r.id)))],
      renders = (await loadPictures(ids).catch(() => [])).filter((p) => p);
    download(
      `Cabinet Studio backup ${new Date().toLocaleDateString('sv-SE')}.json`,
      JSON.stringify(
        makeBackup({
          made: Date.now(),
          company: Object.fromEntries(COMPANY.map((k) => [k, S[k]])),
          projects,
          catalogs: CATALOGS,
          materials: [...MATS.values()].filter((m) => text.includes('"u:' + m.id + '"')),
          renders,
        }),
      ),
      'application/json',
    );
    toast(
      `${count(projects.length, 'project')} saved in one file.${renders.length < ids.length ? ' Some saved renders are not on this computer, so the file does not have them.' : ''}`,
    );
  },
  openfile() {
    pickFile('.json', async (t) => {
      try {
        const o = JSON.parse(t);
        if (isBackup(o)) {
          await openBackup(o);
          return;
        }
        if (!o.kabinet || !Array.isArray(o.project?.items)) throw 0;
        const p = readProject(o.project),
          mine = store.get('projects', {})[p.id];
        /* the same project with later work here: replace it, or keep both */
        if (
          losesWork(mine, o.project) &&
          !confirm(
            `"${mine.name}" is already here with newer changes (${new Date(mine.updated).toLocaleString('en-US')}).\n\nOK: open the older one from the file in its place.\nCancel: keep both.`,
          )
        )
          Object.assign(p, { id: uid(), name: p.name + ' (from file)' });
        const kept = await takeParts([o.catalog], o.materials, o.renders);
        closeModal();
        openProject(p);
        if (!kept)
          toast(
            'The project is open, but this computer has no room for its saved renders. Keep the file.',
          );
      } catch {
        toast(L('Bu dosya bir kabinet projesi değil.', 'This file is not a cabinet project.'));
      }
    });
  },
  import() {
    imp = null;
    importModal();
  },
  impfile() {
    pickFile('.csv,.txt,.tsv', (t, n) => {
      imp = readImport(t);
      if (imp) imp.name = n.replace(/\.\w+$/, '');
      importModal();
    });
  },
  impsave() {
    if (imp.mode === 'update') {
      const { hit } = importMatch();
      for (const h of hit) setPrice(h.i, h.price, h.st);
      saveCats();
      closeModal();
      render();
      toast(hit.length + ' prices updated.');
      return;
    }
    const o = importRows(),
      c = {
        id: uid(),
        name: $('#impname').value.trim() || L('Yeni katalog', 'New catalog'),
        items: o,
      };
    CATALOGS.push(c);
    if (!saveCats()) {
      CATALOGS.pop();
      return;
    }
    P.catalogId = c.id;
    closeModal();
    commit();
    toast(L(`${o.length} ürün yüklendi.`, `${o.length} items loaded.`));
  },
  rencat() {
    const c = activeCat(),
      n = prompt(L('Katalog adı', 'Catalog name'), c.name);
    if (n?.trim()) {
      c.name = n.trim();
      saveCats();
      render();
    }
  },
  bulk() {
    const v = prompt(
      L(
        'Tüm fiyatlar yüzde kaç değişsin? Zam için 5, indirim için -5 yaz.',
        'Change all prices by what percent? 5 to raise, -5 to lower.',
      ),
    );
    const n = parsePrice(v);
    if (n) {
      for (const i of activeCat().items) {
        const q = (v) => Math.round(v * (100 + n)) / 100;
        if (i.price != null) i.price = q(i.price);
        for (const k in i.prices || {}) i.prices[k] = q(i.prices[k]);
      }
      saveCats();
      render();
      toast(L(`Fiyatlar %${n} değişti.`, `Prices changed by ${n}%.`));
    }
  },
  catcsv() {
    const c = activeCat();
    download(
      fileName(c.name) + '.csv',
      csv([
        ['Code', 'Description', 'W', 'H', 'D', 'Price'],
        ...c.items.map((i) => [i.code, nm(i), i.w, i.h, i.d, priceOf(i)]),
      ]),
      'text/csv',
    );
  },
  addrow() {
    activeCat().items.unshift({
      code: 'B24-' + uid().slice(0, 3).toUpperCase(),
      name: 'New item',
      tr: 'Yeni ürün',
      type: 'base',
      w: 24,
      h: 34.5,
      d: 24,
      price: 0,
    });
    saveCats();
    render();
  },
  delrow(b) {
    activeCat().items.splice(+b.dataset.v, 1);
    saveCats();
    render();
  },
  delcat() {
    const c = activeCat();
    if (
      confirm(
        L(
          `"${c.name}" kataloğu silinsin mi? Geri alınamaz.`,
          `Delete catalog "${c.name}"? This cannot be undone.`,
        ),
      )
    ) {
      CATALOGS = CATALOGS.filter((x) => x !== c);
      saveCats();
      P.catalogId = CATALOGS[0].id;
      commit();
    }
  },
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-act]');
  if (b?.closest('#mmenu')) closeMenu();
  if (b && !b.disabled) ACT[b.dataset.act]?.(b);
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'q') {
    ui.q = e.target.value;
    renderLib();
  }
  if (e.target.dataset.shape) sizeShape(e.target);
  if (e.target.id === 'impname') imp.name = e.target.value;
  if (e.target.id === 'imptext') {
    const t = e.target,
      n = imp?.name;
    imp = readImport(t.value);
    if (imp) imp.name = n || '';
    importModal();
    const x = $('#imptext');
    x.focus();
    x.setSelectionRange(x.value.length, x.value.length);
  }
});
document.addEventListener('change', (e) => {
  const t = e.target,
    d = t.dataset;
  const val = () => {
    if (d.k === 'bool') return t.checked;
    if (d.k === 'len') return parseLen(t.value);
    if (d.k === 'deg') return ((parseFloat(t.value) % 360) + 360) % 360;
    if (d.k === 'num') return parsePrice(t.value) ?? 0;
    if (d.k === 'price') return parsePrice(t.value);
    return t.value;
  };
  if (d.shape) {
    if (ui.tool) sizeShape(t, true);
    return;
  }
  if (d.rnd) {
    ui.rnd[d.rnd] = t.type === 'checkbox' ? t.checked : t.value;
    if (d.rnd === 'decor') document.querySelector('[data-rnd=plants]').disabled = !t.checked;
    store.set('render', ui.rnd);
    runRender();
    return;
  }
  if (d.ph) {
    const v = d.ph === 'w' ? parseLen(t.value) : t.value;
    if (d.ph === 'w' && !(v >= 0.5 && v <= 600)) toast('Enter a width between 1/2" and 600".');
    else {
      if (d.ph === 'lay' && (v === 'sheet') !== (ph.lay === 'sheet'))
        ph.w = v === 'sheet' ? PHW[ph.kind] : ph.kind === 'floor' ? 12 : 6;
      if (d.ph === 'kind' && ph.lay === 'sheet' && ph.w === PHW[ph.kind]) ph.w = PHW[v];
      ph[d.ph] = v;
    }
    photoModal();
    return;
  }
  if (d.ui) {
    const v = d.k === 'num' ? +t.value : parseLen(t.value);
    if (d.k !== 'num' && !(v > 0 && v <= 600) && !(d.ui === 'win.z' && v === 0))
      toast('Enter a valid size.');
    else setPath(ui, d.ui, v);
    renderRibbon.h = '';
    if (ui.placing && d.k !== 'num') {
      const k = {
        win: 'window',
        door: ui.placing.type === 'opening' ? 'opening' : 'door',
        top: 'top',
      }[d.ui.split('.')[0]];
      if (!k) {
        renderRibbon();
        return;
      }
      if (k === 'top') ACT.addtop();
      else ACT.addopen({ dataset: { v: k } });
      return;
    }
    renderRibbon();
    return;
  }
  if (d.ctg) {
    const v = parseLen(t.value);
    if (!(d.ctg === 'ctO' ? v >= 0 && v <= 24 : v >= 0.25 && v <= 6))
      toast(
        d.ctg === 'ctO'
          ? 'Enter an overhang from 0" to 24".'
          : 'Enter a thickness from 1/4" to 6".',
      );
    else {
      /* a separate piece stays as thick as what it is connected to */
      if (d.ctg === 'ctT')
        for (const i of P.items) if (i.type === 'top' && i.join && i.h === P.opts.ctT) i.h = v;
      P.opts[d.ctg] = v;
    }
    renderRibbon.h = '';
    commit();
    return;
  }
  if (d.clr) {
    const v = parseLen(t.value),
      top = d.clr === 'walk' ? 120 : 6;
    if (!(v >= 0 && v <= top)) toast(`Enter a size from 0" to ${top}".`);
    else P.opts[d.clr] = v;
    renderRibbon.h = '';
    commit();
    return;
  }
  if (d.tt) {
    runChange(d.tt, t);
    return;
  }
  if (d.accadd != null) {
    if (t.value) setAcc(sel(), t.value, 1);
    commit();
    return;
  }
  if (d.open) {
    openChange(d.open, t);
    return;
  }
  if (d.angle != null) {
    const v = parseFloat(t.value);
    if (v >= 5 && v <= MAXOPEN) ui.angle = Math.round(v);
    else toast(`Enter an angle from 5 to ${MAXOPEN}.`);
    renderRibbon.h = '';
    renderRibbon();
    return;
  }
  if (d.cedge != null) {
    for (const i of matesOf(sel())) setEdge(i, t.value);
    commit();
    return;
  }
  if (d.mold) {
    moldOn(sel(), d.mold, t.checked);
    return;
  }
  if (d.show != null) {
    if (t.checked) sel().show = true;
    else delete sel().show;
    commit();
    return;
  }
  if (d.ct) {
    const i = sel(),
      v = d.ct === 'off' ? t.checked : parseLen(t.value);
    if (d.ct !== 'off' && !(v > -i.w && v <= 120)) toast('Enter a size up to 120".');
    else {
      i.ct = { ...i.ct, [d.ct]: v };
      if (d.ct === 'f' && v === P.opts.ctO) delete i.ct.f;
      if (!i.ct.off) delete i.ct.off;
      if (!Object.keys(i.ct).length) delete i.ct;
    }
    commit();
    renderProps();
    return;
  }
  if (d.out) {
    outChange(d.out, t);
    return;
  }
  if (d.hood) {
    hoodChange(d.hood, t.value);
    return;
  }
  if (d.door != null) {
    setDoor(sel(), t.value);
    commit();
    return;
  }
  if (d.cmat != null) {
    for (const i of matesOf(sel()))
      if (t.value) i.cmat = t.value;
      else delete i.cmat;
    commit();
    return;
  }
  if (d.nset) {
    const n = P.notes.find((x) => x.id === ui.nsel);
    if (!n) return;
    n[d.nset] = d.nset === 'fs' ? +t.value : t.value;
    commit();
    return;
  }
  if (d.vset) {
    viewChange(d.vset, t);
    return;
  }
  if (d.wset) {
    wallChange(d.wset, t);
    return;
  }
  if (t.id === 'libcat') {
    ui.cat = t.value;
    ui.q = '';
    renderLib();
    renderRibbon();
    return;
  }
  if (d.map) {
    imp.m[d.map] = +t.value;
    importModal();
    return;
  }
  if (d.imp) {
    imp[d.imp] = t.value;
    importModal();
    return;
  }
  if (d.act === 'setcat') {
    P.catalogId = t.value;
    commit();
    const m = calc().missing;
    if (m) toast(L(`${m} ürün bu katalogda yok.`, `${m} items are not in this catalog.`));
    return;
  }
  if (d.act === 'swap') {
    const i = sel(),
      c = [...activeCat().items, ...EXTRAS].find((x) => x.code === t.value);
    if (i && M.isMold(i) && c) {
      const { h, d } = M.MOLDS[c.code] || i;
      Object.assign(
        i,
        { code: c.code, name: c.name, tr: c.tr || '', d },
        M.MOLDS[c.code]?.up ? {} : { h },
      );
      commit();
      return;
    }
    if (i && c) {
      keepCorner(i, () =>
        Object.assign(i, { code: c.code, name: c.name, tr: c.tr || '', cfg: c.cfg }, cutSize(c)),
      );
      if (UPPER.has(i.type)) i.z = zDefault(i);
      commit();
    }
    return;
  }
  if (d.act === 'colors') {
    const a = selItems().filter((i) => isCab(i) || M.isMold(i) || WH.isWoodHood(i));
    for (const i of a) setDoor(i, t.value);
    commit();
    return;
  }
  if (d.act === 'knobs') {
    for (const i of selItems().filter(withKnobs)) i.knob = t.value;
    commit();
    return;
  }
  if (d.act === 'fillpos') {
    const i = sel(),
      up = t.value === 'wall';
    keepCorner(i, () => {
      i.d = up ? 12 : 24;
      i.h = t.value === 'base' ? 34.5 : up ? 30 : Math.min(P.room.top, P.room.h);
    });
    i.z = up ? 54 : 0;
    commit();
    return;
  }
  if (d.sset) {
    S[d.sset] = t.value;
    store.set('settings', S);
    return;
  }
  if (d.cost) {
    const q = P.costs?.find((q) => q.id === t.closest('.cost').dataset.id);
    if (!q) return;
    q[d.cost] = d.cost === 'tax' ? t.checked : d.cost === 'amt' ? amount(t.value) : t.value;
    commit();
    return;
  }
  if (d.set) {
    const v = val();
    if (d.k === 'len' && !(v >= 24 && v <= 1200)) {
      toast(L('24" ile 1200" arası bir ölçü yaz.', 'Enter a size between 24" and 1200".'));
      renderProps();
      return;
    }
    const old = { ...P.room };
    setPath(P, d.set, v);
    if (v && AM.AUTO[d.set.replace('opts.', '')]) allAutos(d.set.replace('opts.', ''));
    if (d.set === 'room.top')
      for (const i of P.items)
        if (isCab(i) && UPPER.has(i.type) && i.z !== 54 && Math.abs(topOf(i) - old.top) < 0.1)
          i.z = v - i.h;
    if (d.set === 'room.h' || d.set === 'room.top')
      for (const i of P.items.filter(WH.isWoodHood)) {
        const to = WH.reachOf(i, old);
        if (to !== 'own') Object.assign(i, WH.reachTo(i, to, P.room));
      }
    if (d.set.startsWith('room.')) {
      reseat(old);
      ui.vb = null;
    }
    commit();
    return;
  }
  if (d.iset) {
    const i = sel(),
      v = val();
    if (!i) return;
    if (d.k === 'len' && (!isFinite(v) || (['w', 'h', 'd'].includes(d.iset) && v <= 0) || v < 0)) {
      toast(L('Geçerli bir ölçü yaz.', 'Enter a valid size.'));
      renderProps();
      return;
    }
    /* from now on this molding is as the user set it */
    if (M.isMold(i)) setLoose(i);
    if (/^(gap|next)\./.test(d.iset)) {
      const why = setGap(i, d.iset, v);
      if (why) {
        toast(why);
        renderProps();
        return;
      }
    } else if (d.iset === 'px') i.x += v - box(i).x0;
    else if (d.iset === 'py') i.y += v - box(i).y0;
    else if (i.type === 'fall' && 'whd'.includes(d.iset)) sizeFall(i, d.iset, v);
    else if (WH.isWoodHood(i) && 'zh'.includes(d.iset) && WH.reachOf(i, P.room) !== 'own') {
      /* it still goes up to the ceiling or to the top of the cabinets */
      const top = topOf(i),
        h = Math.min(top, d.iset === 'h' ? v : Math.max(WH.LEAST, top - v));
      Object.assign(i, { h, z: top - h });
    } else if ('whd'.includes(d.iset)) {
      keepCorner(i, () => (i[d.iset] = v));
      if (WH.isWoodHood(i)) Object.assign(i, WH.named(i.hood, i.w));
    } else i[d.iset] = v;
    commit();
    return;
  }
  if (d.c) {
    const i = activeCat().items[+t.closest('tr').dataset.n];
    if (d.c === 'price')
      setPrice(i, parsePrice(t.value), i.prices?.[P.style.color] != null ? P.style.color : null);
    else if ('whd'.includes(d.c)) i[d.c] = parseLen(t.value) || 0;
    else if (d.c === 'name') {
      i.name = t.value;
      i.tr = '';
    } else i[d.c] = t.value;
    saveCats();
    renderLib();
    renderProps();
  }
});
function wallChange(k, t) {
  const f = faces().find((q) => q.key === ui.wsel);
  if (!f) return;
  const w = P.walls.find((q) => q.id === f.wall);
  if (['cap', 'cmat', 'ca', 'cb', 'ce'].includes(k)) {
    capChange(w, k, t);
    return;
  }
  const v =
      k === 'open' ? t.checked : k === 'al' || k === 'ar' ? parseFloat(t.value) : parseLen(t.value),
    n = G.outline(P.room).length,
    ok = {
      len: v >= 3 && v <= 5000,
      al: v >= 10 && v <= 350,
      ar: v >= 10 && v <= 350,
      h: v >= 6 && v <= 600,
      t: v >= 1 && v <= 36,
    };
  if (k !== 'open' && !ok[k]) {
    toast(k[0] === 'a' ? 'Enter an angle between 10° and 350°.' : 'Enter a valid size.');
    renderProps();
    return;
  }
  editWalls((p) => {
    if (w) {
      if (k === 'len') {
        const l = Math.hypot(w.bx - w.ax, w.by - w.ay),
          far = G.endsAt(P.walls, { x: w.bx, y: w.by }, w.id)[0]?.w,
          rest = P.walls.filter((q) => q.id !== w.id),
          loop =
            far &&
            G.endsAt(P.walls, { x: w.ax, y: w.ay }, w.id).some((q) =>
              W.connected({ ...P, walls: rest }, far.id).walls.has(q.w.id),
            );
        if (
          !loop ||
          !W.pullCorner(
            P.walls,
            w.id,
            'b',
            ((w.bx - w.ax) * (v - l)) / l,
            ((w.by - w.ay) * (v - l)) / l,
          )
        )
          G.stretchWall(P.walls, w.id, v);
      } else if (k === 'h') w.h = v >= P.room.h ? null : v;
      else {
        /* windows and doors in the wall get its new depth */
        const F = faces();
        for (const i of P.items) if (OPEN.has(i.type) && G.hostOf(i, F)?.wall === w.id) i.d = v;
        w.t = v;
      }
      return null;
    }
    if (k === 'open') {
      if (v) p[f.side].open = true;
      else delete p[f.side].open;
      return p;
    }
    return k === 'len'
      ? G.setLength(p, f.side, v)
      : k === 'al'
        ? G.setAngle(p, f.side, v)
        : G.setAngleEnd(p, f.side, v, n);
  });
}
let cropAt = null;
const cropPt = (e) => {
  const b = $('#phc img').getBoundingClientRect(),
    c = (v) => Math.max(0, Math.min(1, v));
  return [c((e.clientX - b.left) / b.width), c((e.clientY - b.top) / b.height)];
};
$('#modal').addEventListener('pointerdown', (e) => {
  if (e.target.id === 'modal') closeModal();
  if (e.target.closest('#phc')) {
    e.preventDefault();
    cropAt = cropPt(e);
  }
});
document.addEventListener('pointermove', (e) => {
  if (!cropAt || !$('#phc')) return;
  const q = cropPt(e),
    c = {
      x: Math.min(q[0], cropAt[0]),
      y: Math.min(q[1], cropAt[1]),
      w: Math.abs(q[0] - cropAt[0]),
      h: Math.abs(q[1] - cropAt[1]),
    };
  if (c.w < 0.03 || c.h < 0.03) return;
  ph.crop = c;
  const s = $('#phc i').style;
  for (const [k, v] of [
    ['left', c.x],
    ['top', c.y],
    ['width', c.w],
    ['height', c.h],
  ])
    s[k] = v * 100 + '%';
});
document.addEventListener('pointerup', () => {
  if (cropAt && $('#phc')) photoModal();
  cropAt = null;
});
/* A photo can also be pasted, or dropped anywhere on the window */
const photoIn = (l) => [...(l || [])].find((f) => f.type.startsWith('image/'));
document.addEventListener('paste', (e) => {
  const f = photoIn(e.clipboardData?.files);
  if (f) usePhoto(f);
});
document.addEventListener('dragover', (e) => {
  if ([...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault();
});
document.addEventListener('drop', (e) => {
  if (!e.dataTransfer?.files.length) return;
  e.preventDefault();
  const f = photoIn(e.dataTransfer.files);
  if (f) usePhoto(f);
});

/* Dolap koyma ve sürükleme */
let drag = null;
const pt = (e) => {
  const s = $('#svg'),
    m = s.getScreenCTM().inverse(),
    p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
  return [p.x, p.y];
};
const overPlan = (e) => {
  const s = $('#svg[data-k=plan]');
  if (!s) return false;
  const r = s.getBoundingClientRect();
  return e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom;
};
function startPlacing(c) {
  ui.vb ??= ui.view === 'plan' ? planBox() : null;
  ui.view = 'plan';
  ui.tool = ui.ghost = ui.sel = ui.wsel = ui.nsel = null;
  ui.placing = c;
  render();
}
function ghostAt(e) {
  const c = ui.placing;
  if (c.type === 'accessory' && !M.MOLDS[c.code]) {
    ui.over = holderAt(c.code, ...pt(e))?.id ?? null;
    return;
  }
  if (!ui.ghost && M.MOLDS[c.code] && !c.paste) ui.ghost = newMold(c);
  if (!ui.ghost) ui.ghost = c.paste ? { ...c.paste } : make(c, 0, 0, 0, c.z0);
  Object.assign(ui.ghost, clampSnap(ui.ghost, ...pt(e)));
}
function place(e) {
  ghostAt(e);
  const i = ui.ghost,
    c = ui.placing;
  if (!i) {
    /* an accessory goes into the cabinet that was clicked; more can be added with more clicks */
    const q = P.items.find((x) => x.id === ui.over);
    if (!q || !M.holds(q, c.code)) {
      toast(
        q
          ? `${c.code} does not fit in ${q.code}. It is made for a ${M.accessoryKind(c.code).w}" ${M.accessoryKind(c.code).kind === 'rack' ? 'wall' : 'base'} cabinet.`
          : `Click the cabinet that gets the ${c.code}.`,
      );
      return;
    }
    setAcc(q, c.code, accCount(q, c.code) + 1);
    ui.placing = ui.over = null;
    ui.sel = q.id;
    commit();
    return;
  }
  if (M.isMold(i)) addMold(i);
  else P.items.push(i);
  if (i.type === 'fall') {
    const mat = fallJoint(i)?.end.item.cmat;
    if (mat) i.cmat = mat;
  }
  ui.ghost = null;
  ui.placing = null;
  ui.sel = i.id;
  if (
    (ui.layer === 'upper' && layerOf(i) === 'base') ||
    (ui.layer === 'lower' && layerOf(i) === 'upper')
  )
    ui.layer = 'all';
  commit();
}
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#mmenu')) closeMenu();
  const c = e.target.closest('.card');
  if (c && e.button === 0) {
    const i = [...activeCat().items, ...EXTRAS].find((x) => x.code === c.dataset.code);
    if (!i) return;
    if (i.type === 'accessory' && (M.MOLDS[i.code] || M.accessoryKind(i.code))) {
      startPlacing(i);
      drag = { card: 1 };
      return;
    }
    if (i.type === 'accessory' || !i.w) {
      const x = P.extras.find((x) => x.code === i.code);
      x ? x.qty++ : P.extras.push({ code: i.code, qty: 1 });
      commit();
      toast(L(`${i.code} fiyat listesine eklendi.`, `${i.code} added to the price list.`));
      return;
    }
    ui.placing = i;
    ui.ghost = ui.tool = null;
    if (ui.view !== 'plan') ui.view = 'plan';
    drag = { card: 1 };
    render();
    return;
  }
  const s = e.target.closest('#svg');
  if (!s) return;
  document.activeElement?.blur?.();
  if (e.button === 0 && ui.aim && sel()) {
    aimAt(pt(e));
    return;
  }
  if (e.button === 0 && ui.line) {
    ghostLine(pt(e));
    placeLine();
    return;
  }
  if (e.button === 0 && !e.target.closest('[data-mz]')) ui.part = null;
  if (s.dataset.k === 'elev') {
    if (e.button === 0 && (grabMold(e, pt(e)) || grabCut(e, pt(e)))) return;
    ui.wsel = ui.nsel = null;
    const was = ui.tsel,
      hit = e.target.closest('[data-top]')?.dataset.top;
    ui.tsel = hit ?? null;
    const g = e.target.closest('[data-id]') || (hit && { dataset: { id: hit } });
    if (g && e.button === 0 && (e.shiftKey || e.ctrlKey || e.metaKey))
      pick(GR.toggled(was ? [was] : selIds(), g.dataset.id));
    else pick(g && !ui.tsel ? [g.dataset.id] : []);
    const menu = e.button === 2 && sel() && M.isMold(sel());
    if (menu) markMold(ui.sel, e, pt(e));
    renderMain();
    renderProps();
    if (menu) moldMenu(e.clientX, e.clientY);
    return;
  }
  if (e.button === 0 && ui.placing) {
    place(e);
    return;
  }
  if (e.button === 0 && ui.tool && SH.isShape(ui.tool.k)) {
    const p = pt(e);
    showShape(p, null);
    drag = { draw: p, sx: e.clientX, sy: e.clientY };
    return;
  }
  if (e.button === 0 && ui.tool) {
    toolClick(toolPoint(e));
    return;
  }
  const g = e.target.closest('[data-id]'),
    p = pt(e),
    add = e.shiftKey || e.ctrlKey || e.metaKey;
  /* the stone between two connected countertops belongs to one of them */
  const hit = g?.dataset.id ?? e.target.closest('[data-top]')?.dataset.top;
  if (e.button === 0 && hit && add) {
    pick(GR.toggled(ui.tsel ? [ui.tsel] : selIds(), hit));
    showPick();
    return;
  }
  if (e.button === 0 && grab(e, p)) return;
  if (ui.wsel || ui.nsel || (ui.tsel && e.button === 0)) {
    ui.wsel = ui.nsel = ui.tsel = null;
    drawPlan();
    renderProps();
  }
  if (g && e.button === 0 && ui.more.length && isSel(g.dataset.id)) {
    drag = { ...grabGroup(g.dataset.id, p), sx: e.clientX, sy: e.clientY };
  } else if (!g && e.button === 0 && (add || e.pointerType !== 'touch')) {
    /* a box around several items; a finger moves the view, because it has no right button */
    drag = { at: p, ids: add ? selIds() : [], add, sx: e.clientX, sy: e.clientY };
  } else if (g && e.button === 0) {
    const q = itemOf(g.dataset.id),
      /* automatic pieces lie on the cabinets: a drag there still moves the cabinet, a click selects the
         piece, and one that is selected can be dragged itself */
      under = AM.isAuto(q.id) && ui.sel !== q.id ? cabinetAt(e) : null,
      i = under ?? q;
    ui.sel = q.id;
    renderRibbon();
    drag = { i, under, dx: p[0] - i.x, dy: p[1] - i.y, sx: e.clientX, sy: e.clientY };
    drawPlan();
    renderProps();
  } else {
    /* what is selected stays so while the right button moves the view; a click on the floor ends it */
    const many = ui.more.length > 0 || e.button === 2;
    if (ui.sel && !many) {
      ui.sel = null;
      drawPlan();
      renderProps();
    }
    drag = { pan: 1, many, x: e.clientX, y: e.clientY, vb: { ...(ui.vb || planBox()) } };
    /* a right-click on a molding, if the view is not moved with it */
    if (e.button === 2) drag.mold = moldNear(e);
  }
});
/* What stands under the pointer, below an automatic piece */
function cabinetAt(e) {
  const ids = document
    .elementsFromPoint(e.clientX, e.clientY)
    .map((q) => q.closest('#svg [data-id]')?.dataset.id);
  return P.items.find((i) => i.id === ids.find((id) => id && !AM.isAuto(id)));
}
/* The side of a panel, filler or post under the pointer */
function grabCut(e, p) {
  const cz = e.target.closest('[data-cz]')?.dataset.cz,
    i = cz && sel();
  if (!i) return false;
  const { wall, next } = gapsOf(i),
    /* what it can be even with: the sides of everything next to it */
    [a, b] = [G.cosd(i.rot), G.sind(i.rot)],
    others = P.items.filter((q) => q.id !== i.id && !M.isMold(q) && !OPEN.has(q.type)),
    beside = others.filter(
      (q) => zHit(q, i) && Math.hypot(q.x - i.x, q.y - i.y) < (q.w + q.d + i.w + i.d) / 2 + 2,
    ),
    side = beside.flatMap(worldQuads).flatMap((q) =>
      q.map(([x, y]) => {
        const [u, v] = [(x - i.x) * a + (y - i.y) * b, (y - i.y) * a - (x - i.x) * b];
        return { l: -u - i.w / 2, r: u - i.w / 2, b: -v - i.d / 2, f: v - i.d / 2 }[cz];
      }),
    ),
    up = { t: (v) => v - topOf(i), z: (v) => i.z - v }[cz],
    most = up ? up(cz === 't' ? P.room.h : 0) : (wall[cz] ?? Infinity),
    at = up
      ? others.flatMap((q) => [up(q.z), up(topOf(q))]).concat(up(P.room.top || 84))
      : [...side, next[cz]?.gap ?? NaN, most];
  drag = {
    p,
    sx: e.clientX,
    sy: e.clientY,
    cz,
    i,
    i0: { ...i },
    even: at.filter(Number.isFinite),
    most: Math.max(0, most),
    elev: ui.view === 'elev',
  };
  return true;
}
/* The end of a molding under the pointer */
function grabMold(e, p) {
  const mz = e.target.closest('[data-mz]')?.dataset.mz,
    i = mz && gripped();
  if (!i) return false;
  drag = {
    p,
    sx: e.clientX,
    sy: e.clientY,
    mz,
    i,
    i0: { ...i },
    full: wholeMold(i),
    stops: moldStops(i),
    elev: ui.view === 'elev',
  };
  return true;
}
/* The end follows the pointer in steps of half an inch, also past the cabinets, up to a wall */
function moveMold({ mz, i, i0, full, stops, elev }, dx, dy) {
  const c = G.cosd(i0.rot),
    s = G.sind(i0.rot),
    by = elev ? dx : dx * c + dy * s,
    out = dy * c - dx * s,
    /* smaller than a step: an end never sticks to a cabinet, but it can be exactly even with it */
    tol = 0.26,
    half = (v) => Math.round(v * 2) / 2,
    near = (v, list) => {
      const q = list.toSorted((a, b) => Math.abs(a - v) - Math.abs(b - v))[0];
      return q !== undefined && Math.abs(q - v) < tol ? q : null;
    };
  if (mz === 't' || mz === 'b') {
    const at = P.items.filter((q) => isCab(q)).flatMap((q) => [q.z, topOf(q)]),
      top = mz === 't',
      v = (top ? topOf(i0) : i0.z) - dy,
      /* the length is in steps, also when the other end is not on one */
      w = top ? i0.z + half(v - i0.z) : topOf(i0) - half(topOf(i0) - v),
      q = Math.max(0, Math.min(P.room.h, near(v, [0, P.room.h, ...at]) ?? w));
    if (top) i.h = Math.max(3, q - i0.z);
    else {
      i.z = Math.min(q, topOf(i0) - 3);
      i.h = topOf(i0) - i.z;
    }
    if (full) i.cut = M.pullTall(full, i.z, i.h);
    return;
  }
  if (mz === 'al' || mz === 'ar') {
    const k = 'r' + mz[1],
      n = Math.max(0, Math.min(stops.back, i0[k] - out));
    if (full) {
      const cut = M.pullAround(full, i0.cut, mz[1], near(n, [full[k]]) ?? half(n));
      Object.assign(i, M.cutTo(full, cut));
    } else i[k] = half(n);
    return;
  }
  const left = mz === 'l',
    { at, lo, hi } = stops,
    x = (left ? -1 : 1) * (i0.w / 2) + by,
    w = (left ? -1 : 1) * (half((left ? -x : x) + i0.w / 2) - i0.w / 2),
    /* from the middle of the molding to the middle of its whole row */
    m = full ? (i0.x - full.x) * c + (i0.y - full.y) * s : 0,
    ends = full ? [-full.w / 2 - m, full.w / 2 - m] : [],
    q = Math.max(lo, Math.min(hi, near(x, [...ends, ...at, lo, hi]) ?? w));
  Object.assign(
    i,
    M.cutTo(full || i0, M.pullEnd(full || i0, full ? i0.cut : undefined, mz, q + m)),
    full ? {} : { cut: undefined },
  );
}
/* Handles, walls and notes on the plan */
function grab(e, p) {
  if (grabMold(e, p) || grabCut(e, p)) return true;
  const at = (k) => e.target.closest(`[data-${k}]`)?.dataset[k],
    vx = at('vx'),
    w = at('w'),
    rz = at('rz'),
    n = at('n');
  const base = { p, sx: e.clientX, sy: e.clientY };
  if (rz) {
    const i = sel();
    drag = { ...base, rz, i0: { ...i }, top: i };
    return true;
  }
  const tz = at('tz'),
    top = at('top');
  if (tz) {
    drag = { ...base, tz, run: selTop() };
    return true;
  }
  if (top) {
    ui.tsel = top;
    ui.sel = ui.wsel = ui.nsel = null;
    drag = { ...base, still: true };
    renderRibbon();
    drawPlan();
    renderProps();
    return true;
  }
  if (n) {
    const q = P.notes.find((x) => x.id === n);
    ui.nsel = n;
    ui.sel = ui.wsel = ui.tsel = null;
    drag = { ...base, note: q, n0: { ...q } };
    drawPlan();
    renderProps();
    return true;
  }
  if (vx == null && w == null) return false;
  ui.sel = ui.nsel = ui.tsel = null;
  if (w != null) ui.wsel = w;
  ui.vb ??= planBox();
  const group = vx == null && W.connected(P, w.includes(':') ? w.split(':')[0] : 'room');
  drag = {
    ...base,
    vx,
    w,
    group,
    snaps: group && W.snapPoints(P, group),
    pts: G.outline(P.room).map((q) => ({ ...q })),
    walls: structuredClone(P.walls),
    list: onWalls(),
  };
  drawPlan();
  renderProps();
  return true;
}
function moveGrabbed(e) {
  const d = drag,
    p = pt(e),
    dx = p[0] - d.p[0],
    dy = p[1] - d.p[1],
    tol = 8 * ui.px;
  if (d.still) return;
  if (d.mz) {
    moveMold(d, dx, dy);
    return;
  }
  if (d.cz) {
    const by = RS.outward(d.i0, d.cz, dx, dy, d.elev);
    Object.assign(d.i, RS.pulled(d.i0, d.cz, by, { at: d.even, most: d.most }));
    return;
  }
  if (d.tz) {
    /* the side follows the pointer in steps of half an inch */
    const { i, x0, x1, y0, y1 } = d.run,
      side = d.tz === 'l' || d.tz === 'r',
      by = side ? dx * G.cosd(i.rot) + dy * G.sind(i.rot) : dy * G.cosd(i.rot) - dx * G.sind(i.rot),
      from = { l: x0, r: x1, b: y0, f: y1 }[d.tz],
      size = { l: x1 - x0 - by, r: x1 - x0 + by, b: y1 - y0 - by, f: y1 - y0 + by }[d.tz],
      snap = Math.round(size * 2) / 2 - { l: x1 - x0, r: x1 - x0, b: y1 - y0, f: y1 - y0 }[d.tz];
    moveTop(d.run, d.tz, from + ('lb'.includes(d.tz) ? -snap : snap));
    return;
  }
  if (d.rz) {
    const i = d.i0,
      c = G.cosd(i.rot),
      s = G.sind(i.rot),
      x = (p[0] - i.x) * c + (p[1] - i.y) * s,
      y = (p[1] - i.y) * c - (p[0] - i.x) * s,
      [k, v] = { l: ['w', -x], r: ['w', x], b: ['d', -y], f: ['d', y] }[d.rz],
      size = Math.max(3, Math.round((v + i[k] / 2) * 2) / 2),
      m = ((size - i[k]) / 2) * ('lb'.includes(d.rz) ? -1 : 1);
    d.top[k] = size;
    [d.top.x, d.top.y] = toWorld(i, k === 'w' ? m : 0, k === 'd' ? m : 0);
    return;
  }
  if (d.note) {
    const n = d.n0;
    if (n.k === 'dim') d.note.o = dimOff(n, ...p);
    else
      for (const k of ['x', 'x2', 'y', 'y2'])
        if (n[k] != null) d.note[k] = Math.round((n[k] + (k[0] === 'x' ? dx : dy)) * 2) / 2;
    return;
  }
  const near = (v, a) => a.find((q) => Math.abs(q - v) < tol) ?? Math.round(v);
  const id = (d.vx ?? d.w).split(':')[0],
    w0 = d.walls.find((q) => q.id === id);
  if (d.group) {
    /* everything that is connected moves as it is: no wall gets another size */
    const [x, y] = W.snapMove(d.snaps, dx, dy, tol);
    P.walls = d.walls.map((v) =>
      d.group.walls.has(v.id)
        ? { ...v, ax: v.ax + x, bx: v.bx + x, ay: v.ay + y, by: v.by + y }
        : { ...v },
    );
    if (d.group.room) P.room.pts = d.pts.map((q) => ({ ...q, x: q.x + x, y: q.y + y }));
  } else if (w0) {
    /* a room of drawn walls has no corners of its own to snap to */
    const corners = freeRoom() ? [] : d.pts,
      end = d.vx.endsWith(':a') ? 'a' : 'b',
      o = end === 'a' ? 'b' : 'a',
      /* everything connected at this corner moves together */
      with0 = G.endsAt(d.walls, { x: w0[end + 'x'], y: w0[end + 'y'] }, id),
      near0 = [
        ...corners,
        ...d.walls
          .filter((v) => v.id !== id && !with0.some((n) => n.w === v))
          .flatMap((v) => [
            { x: v.ax, y: v.ay },
            { x: v.bx, y: v.by },
          ]),
      ].find((v) => Math.hypot(v.x - p[0], v.y - p[1]) < tol),
      q =
        near0 ??
        G.aim({ x: w0[o + 'x'], y: w0[o + 'y'] }, ...p, {
          step: e.shiftKey ? 0 : ui.step,
          guides: corners,
          F: solid().filter((f) => f.wall !== id && !with0.some((n) => n.w.id === f.wall)),
          tol,
        });
    if (Math.hypot(q.x - w0[o + 'x'], q.y - w0[o + 'y']) < 3) return;
    /* a square corner stays square; Shift: any angle */
    const all = structuredClone(d.walls),
      by = near0
        ? [q.x - w0[end + 'x'], q.y - w0[end + 'y']]
        : [Math.round(p[0] - w0[end + 'x']), Math.round(p[1] - w0[end + 'y'])];
    if (!e.shiftKey && W.pullCorner(all, id, end, ...by)) {
      if (all.some((v) => Math.hypot(v.bx - v.ax, v.by - v.ay) < 3)) return;
      P.walls = all;
      stayPut(d.list);
      if (freeRoom()) P.room.pts = floorNow() ?? P.room.pts;
      return;
    }
    P.walls = structuredClone(d.walls);
    for (const n of [{ w: w0, e: end }, ...with0]) {
      const v = P.walls.find((x) => x.id === n.w.id);
      v[n.e + 'x'] = q.x;
      v[n.e + 'y'] = q.y;
    }
  } else {
    const k = +d.vx,
      n = d.pts.length,
      a = d.pts[(k + 1) % n],
      z = d.pts[(k + n - 1) % n],
      to = [near(p[0], [a.x, z.x]), near(p[1], [a.y, z.y])];
    /* a square room stays square; Shift: only this corner moves */
    let q =
      !e.shiftKey &&
      W.pullRoomCorner(
        { pts: d.pts },
        k,
        Math.round(p[0] - d.pts[k].x),
        Math.round(p[1] - d.pts[k].y),
      );
    if (q && q.some((v, j) => Math.hypot(v.x - q[(j + 1) % n].x, v.y - q[(j + 1) % n].y) < 3))
      return;
    const square = !!q;
    if (!q) {
      q = d.pts.map((v) => ({ ...v }));
      [q[k].x, q[k].y] = to;
    }
    if (G.tangled(q)) return;
    P.room.pts = q;
    if (square) {
      stayPut(d.list);
      return;
    }
  }
  G.reattach(P, d.list);
  if (freeRoom()) P.room.pts = floorNow() ?? P.room.pts;
}
document.addEventListener('pointermove', (e) => {
  if (ui.tool && ui.view === 'plan' && !drag && overPlan(e)) {
    ui.tool.cur = toolPoint(e);
    liveDraw();
    drawPlan();
  }
  if (ui.line && ui.view === 'plan' && !drag && overPlan(e)) {
    ghostLine(pt(e));
    drawPlan();
  }
  if (ui.placing && ui.view === 'plan') {
    if (overPlan(e)) {
      ghostAt(e);
      drawPlan();
    } else if (ui.ghost || ui.over) {
      ui.ghost = ui.over = null;
      drawPlan();
    }
  }
  if (!drag) return;
  if (drag.draw) {
    if (!ui.tool || (!drag.mv && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 4)) return;
    drag.mv = 1;
    showShape(pt(e), drag.draw);
  } else if (drag.p) {
    if (!drag.mv && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 4) return;
    drag.mv = 1;
    moveGrabbed(e);
    if (drag.elev) drawElev();
    else drawPlan();
  } else if (drag.at) {
    if (!drag.mv && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 4) return;
    drag.mv = 1;
    if (drag.from) dragGroup(drag, pt(e));
    else dragBox(drag, pt(e));
    drawPlan();
  } else if (drag.i) {
    if (!drag.mv && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 4) return;
    if (!drag.mv && drag.under) {
      ui.sel = drag.under.id;
      renderRibbon();
      renderProps();
    }
    /* it leaves its cabinets for good, also when it comes to stand on others */
    if (!drag.mv && M.isMold(drag.i) && !AM.isAuto(drag.i.id)) drag.old = { ...drag.i };
    drag.mv = 1;
    const p = pt(e);
    /* a molding jumps from one row of cabinets to the next under the pointer */
    Object.assign(
      drag.i,
      M.isMold(drag.i) ? moldAt(drag.i, ...p) : clampSnap(drag.i, p[0] - drag.dx, p[1] - drag.dy),
    );
    drawPlan();
  } else if (drag.pan) {
    const m = $('#svg').getScreenCTM();
    ui.vb = {
      ...drag.vb,
      x: drag.vb.x - (e.clientX - drag.x) / m.a,
      y: drag.vb.y - (e.clientY - drag.y) / m.d,
    };
    drawPlan();
  }
});
document.addEventListener('pointerup', (e) => {
  const d = drag;
  drag = null;
  if (!d) return;
  if (d.draw) dropShape(d);
  else if (d.card && ui.placing && overPlan(e)) place(e);
  else if (d.ids) {
    if (!d.mv && !d.add) ui.sel = null;
    if (d.mv || !d.add) showPick();
  } else if (d.from && !d.mv) {
    pick([d.hit]);
    showPick();
  } else if (d.mold && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) {
    stopLine();
    markMold(d.mold, e, pt(e));
    showPick();
    moldMenu(e.clientX, e.clientY);
  } else if (d.many && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) {
    ui.sel = null;
    showPick();
  } else if (d.mv) {
    if (d.list) {
      const id = (d.vx ?? d.w).split(':')[0];
      if (!d.group && P.walls.some((w) => w.id === id)) {
        const list = onWalls();
        G.joinWalls(P.walls, [id]);
        G.reattach(P, list);
      }
      tidyRoom();
    }
    if (d.old?.on && d.i.on?.join() !== d.old.on.join()) leaveFronts(d.old);
    commit();
  }
});
/* The right button moves the view and resizes moldings, so the browser's own menu stays away */
document.addEventListener('contextmenu', (e) => {
  if (e.target.closest('#svg')) e.preventDefault();
});
/* Pressing the wheel twice shows everything. Elevations always do, so there is nothing to change. */
const wheel = wheelClicks(),
  onDrawing = (e) => e.button === 1 && e.target.closest('#svg, #gl');
/* before the listener above, which draws the plan again and so removes what was pressed */
document.addEventListener(
  'pointerdown',
  (e) => {
    if (onDrawing(e)) wheel.down(e.timeStamp, e.clientX, e.clientY);
    else wheel.reset();
  },
  true,
);
document.addEventListener('pointerup', (e) => {
  if (e.button !== 1 || !wheel.up(e.clientX, e.clientY)) return;
  if (ui.view === 'plan') ACT.fit();
  else if (ui.view === '3d') ACT.cam({ dataset: { v: 'auto' } });
});
/* keeps the browser's own scroll mode of this button away from the drawings */
document.addEventListener('mousedown', (e) => {
  if (!onDrawing(e)) return;
  e.preventDefault();
  /* a press still ends typing in a field */
  document.activeElement?.blur?.();
});
$('#main').addEventListener(
  'wheel',
  (e) => {
    if (!e.target.closest('#svg[data-k=plan]')) return;
    e.preventDefault();
    const v = ui.vb || planBox(),
      p = pt(e),
      k = e.deltaY > 0 ? 1.12 : 1 / 1.12;
    if (v.w * k < 20 || v.w * k > 30000) return;
    ui.vb = { x: p[0] - (p[0] - v.x) * k, y: p[1] - (p[1] - v.y) * k, w: v.w * k, h: v.h * k };
    drawPlan();
  },
  { passive: false },
);
/* A field that was typed in draws the page again when it is left. The next field or button is then a
   new one, and the browser gives neither the focus nor the click to it. So the field is left first, and
   what was pressed is found again. */
const isField = (e) => /^(INPUT|SELECT|TEXTAREA)$/.test(e?.tagName);
function leaveField(field, next = field) {
  const like =
      next.tagName +
      [...next.attributes]
        .filter((q) => q.name.startsWith('data-') || q.name === 'id')
        .map((q) => `[${q.name}="${CSS.escape(q.value)}"]`)
        .join(''),
    n = [...document.querySelectorAll(like)].indexOf(next);
  field.blur();
  return next.isConnected ? next : document.querySelectorAll(like)[n];
}
let pressed = null;
document.addEventListener(
  'pointerdown',
  (e) => {
    pressed = null;
    const field = document.activeElement,
      next =
        e.target.closest?.('label')?.control ?? e.target.closest?.('input,select,textarea,button');
    if (e.button || !next || !isField(field) || next === field) return;
    const now = leaveField(field, next);
    /* a finger presses after it is lifted, so it already meets the new one */
    if (now && now !== next && e.pointerType === 'mouse')
      pressed = { now, x: e.clientX, y: e.clientY };
  },
  true,
);
document.addEventListener('pointerup', (e) => {
  const p = pressed;
  pressed = null;
  if (!p?.now.isConnected || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 6) return;
  p.now.focus();
  p.now.click();
  if (p.now.tagName === 'SELECT') p.now.showPicker?.();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Tab' && isField(e.target)) {
    /* the browser goes to the next field from here */
    leaveField(e.target)?.focus();
    return;
  }
  if (e.key === 'Escape') {
    if ($('#modal').classList.contains('on')) closeModal();
    else if ($('#mmenu')) closeMenu();
    else if (ui.line || ui.aim) {
      /* the molding stays selected */
      stopLine();
      ui.aim = null;
      render();
    } else {
      ui.placing = ui.ghost = ui.tool = ui.over = null;
      ui.sel = ui.wsel = ui.nsel = ui.tsel = null;
      render();
    }
    return;
  }
  if ($('#modal').classList.contains('on')) return;
  if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) {
    if (e.key === 'Enter' && ui.tool && /^d[la]$/.test(e.target.id)) ACT.tooladd();
    else if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.target.blur();
    else if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey && e.target.dataset.shape) {
      e.preventDefault();
      ACT.toolturn();
    }
    return;
  }
  if (ui.tool) {
    if (e.key === 'Enter') ACT.toolend();
    else if (e.key === 'Backspace') ACT.toolback();
    else if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey && $('#dw')) ACT.toolturn();
    /* typing a number goes straight into the length box */ else if (
      /^\d$/.test(e.key) &&
      $('#dl,#dw')
    ) {
      $('#dl,#dw').value = '';
      $('#dl,#dw').focus();
      return;
    } else return;
    e.preventDefault();
    return;
  }
  const k = e.key.toLowerCase(),
    c = e.ctrlKey || e.metaKey;
  if (c && k === 'z') {
    e.preventDefault();
    e.shiftKey ? ACT.redo() : ACT.undo();
  } else if (c && k === 'y') {
    e.preventDefault();
    ACT.redo();
  } else if (c && k === 's') {
    e.preventDefault();
    ACT.saveas();
  } else if (c && k === 'd') {
    e.preventDefault();
    ACT.dup();
  } else if (c && k === 'a' && ui.view === 'plan' && !ui.placing) {
    e.preventDefault();
    pick(P.items.filter((i) => !dimmed(i)).map((i) => i.id));
    render();
  } else if (c && k === 'c' && sel() && !String(getSelection())) ACT.copy();
  else if (c && k === 'v') ACT.paste();
  else if (c) return;
  else if (k === 'delete' || k === 'backspace') {
    closeMenu();
    marked() ? ACT.partdel() : ACT.del();
  } else if (k === 'r') {
    if (ui.ghost) {
      rotate(ui.ghost);
      ui.placing && drawPlan();
    } else ACT.rot();
  } else if (k.startsWith('arrow') && sel() && ['plan', 'elev'].includes(ui.view)) {
    e.preventDefault();
    const i = sel(),
      s = e.shiftKey ? 1 : 0.25;
    if (ui.more.length) {
      moveGroup(
        k === 'arrowleft' ? -s : k === 'arrowright' ? s : 0,
        k === 'arrowup' ? -s : k === 'arrowdown' ? s : 0,
      );
      return;
    }
    if (i.rot % 90 && OPEN.has(i.type)) {
      const q = /left|up/.test(k) ? -s : s;
      i.x += G.cosd(i.rot) * q;
      i.y += G.sind(i.rot) * q;
      commit();
      return;
    }
    setLoose(i);
    if (k === 'arrowleft') i.x -= s;
    if (k === 'arrowright') i.x += s;
    if (k === 'arrowup') i.y -= s;
    if (k === 'arrowdown') i.y += s;
    commit();
  }
});
save();
render();
used = usedNow();
if (canAsk()) {
  setTimeout(checkStock, 2500);
  setInterval(() => {
    if (!document.hidden && Date.now() - stock.tried > STOCK_AGE) checkStock();
  }, 60 * 1000);
}
tidyPictures();
loadMaterials()
  .then(() => {
    tidyOutside();
    if (!MATS.size) return;
    K.matRev++;
    render();
  })
  .catch(() => {});
/* the page of a customer has no panels */
if ($('.pane'))
  panes($('#app'), {
    get: () => store.get('panes', {}),
    set: (v) => store.set('panes', v),
    changed: () => (ui.view === 'elev' ? drawElev() : drawPlan()),
  });
window.addEventListener('kd3d', () => render());
window.addEventListener('kdsel', () => renderProps());
/* Shows the offline message when the 3D view could not be loaded */
export function engineFailed() {
  if (ui.view === '3d') render();
}
