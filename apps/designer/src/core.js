import { LC_DATE, LC_REV, lineCraftItems } from './linecraft.js';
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
const L = (tr, en) => (S.lang === 'tr' ? tr : en);
const nm = (o) => L(o.tr || o.name, o.name || o.tr) || '';
const usd = (v) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(v || 0);
function toast(m) {
  const t = $('#toast');
  t.textContent = m;
  t.classList.add('on');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('on'), 3200);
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
  accessory: 'Accessory (not drawn)',
};
const CATS = {
  base: 'Base cabinets',
  wall: 'Wall cabinets',
  tall: 'Tall cabinets',
  vanity: 'Vanity cabinets',
  trim: 'Fillers, panels, doors',
  acc: 'Moldings and accessories',
  app: 'Appliances',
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
const OPEN = new Set(['window', 'door']),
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
  ['DW24', 'Bulaşık makinesi', 'Dishwasher', 'dish', 24, 34.5, 24],
  ['REF36', 'Buzdolabı 36"', 'Refrigerator 36"', 'fridge', 36, 70, 30],
  ['REF33', 'Buzdolabı 33"', 'Refrigerator 33"', 'fridge', 33, 69, 30],
  ['HOOD30', 'Davlumbaz 30"', 'Hood 30"', 'hood', 30, 30, 20],
  ['HOOD36', 'Davlumbaz 36"', 'Hood 36"', 'hood', 36, 30, 20],
  ['OTR30', 'Ocak üstü mikrodalga', 'Over-range microwave', 'micro', 30, 16.5, 16],
].map(([code, tr, name, type, w, h, d]) => ({ code, tr, name, type, w, h, d, src: 'app' }));
const OPENS = [
  ['WIN30', 'Pencere 30"', 'Window 30"', 'window', 30, 36],
  ['WIN36', 'Pencere 36"', 'Window 36"', 'window', 36, 42],
  ['WIN48', 'Pencere 48"', 'Window 48"', 'window', 48, 42],
  ['WIN72', 'Pencere 72"', 'Window 72"', 'window', 72, 42],
  ['DOOR32', 'Kapı 32"', 'Door 32"', 'door', 32, 80],
  ['DOOR36', 'Kapı 36"', 'Door 36"', 'door', 36, 80],
].map(([code, tr, name, type, w, h]) => ({ code, tr, name, type, w, h, d: 4.5, src: 'open' }));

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
/* A price can be the same for every door style, or set per style (SW, SD, SG, SE) */
const priceOf = (i, st = P.style.color) => i.prices?.[st] ?? i.price ?? null;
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
function migrate(p) {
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
  color: [
    ['SW', 'Shaker White (SW)', '#f4f5f6'],
    ['SD', 'Shaker Dove (SD)', '#e0e0df'],
    ['SG', 'Shaker Grain (SG)', '#ac7944'],
    ['SE', 'Shaker Evergreen (SE)', '#848f6b'],
  ],
  counter: [
    ['quartz', ['Beyaz kuvars', 'White quartz'], '#ebeae6'],
    ['marble', ['Mermer', 'Marble'], 'linear-gradient(120deg,#f2f1ee 45%,#aeb0b3 50%,#f2f1ee 56%)'],
    ['granite', ['Siyah granit', 'Black granite'], '#2a2b2d'],
    ['butcher', ['Ahşap tezgâh', 'Butcher block'], '#b98550'],
  ],
  handle: [
    ['black', ['Siyah', 'Black'], '#1b1c1e'],
    ['brass', ['Pirinç', 'Brass'], '#b8934a'],
    ['nickel', ['Nikel', 'Nickel'], '#b9bcbe'],
    ['none', ['Kulpsuz', 'None'], '#fff'],
  ],
  floor: [
    ['oak', ['Meşe', 'Oak'], '#c4a27a'],
    ['dark', ['Koyu ahşap', 'Dark wood'], '#6a4a34'],
    ['tile', ['Seramik', 'Tile'], '#d3d2cd'],
    ['concrete', ['Beton', 'Concrete'], '#a4a5a3'],
  ],
  paint: [
    ['white', ['Beyaz', 'White'], '#f1efea'],
    ['greige', ['Bej gri', 'Greige'], '#d4cdc2'],
    ['mist', ['Mavi gri', 'Mist'], '#c0cad0'],
    ['moss', ['Açık yeşil', 'Moss'], '#c0c8b6'],
  ],
  splash: [
    ['none', ['Yok', 'None']],
    ['subway', ['Metro fayans', 'Subway tile']],
    ['slab', ['Tezgâhla aynı', 'Same as counter']],
  ],
};
const STYLE_L = {
  color: 'Door style',
  counter: ['Tezgâh', 'Countertop'],
  handle: ['Kulp', 'Handles'],
  floor: ['Zemin', 'Floor'],
  paint: ['Duvar', 'Wall paint'],
  splash: ['Tezgâh arası', 'Backsplash'],
};
const finish = () => STYLE.color.find((x) => x[0] === P.style.color)[1];
function blank(name) {
  return {
    id: uid(),
    v: 4,
    name: name || 'New project',
    customer: '',
    address: '',
    room: { w: 144, d: 120, h: 96, top: 84 },
    items: [],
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
    opts: { counter: true, toe: true, crown: false },
    price: { styleUp: 0, mult: 1, markup: 0, tax: 0, counter: 0, delivery: 0, install: 0 },
    updated: Date.now(),
  };
}
function zDefault(c) {
  const top = P.room.top || 84,
    up = c.h >= 29 ? 54 : top - c.h;
  if (c.type === 'hood') return Math.max(60, P.room.h - c.h);
  if (c.type === 'micro') return top - 31.5;
  if (c.type === 'window') return 80 - c.h;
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
const ui = {
  view: 'plan',
  cat: 'base',
  q: '',
  sel: null,
  layer: 'all',
  wall: 0,
  placing: null,
  vb: null,
  ghost: null,
};
const undoS = [],
  redoS = [];
let snap0 = JSON.stringify(P);
function save() {
  P.updated = Date.now();
  const a = store.get('projects', {});
  a[P.id] = P;
  store.set('projects', a);
  store.set('last', P.id);
}
function commit() {
  const s = JSON.stringify(P);
  if (s !== snap0) {
    undoS.push(snap0);
    if (undoS.length > 80) undoS.shift();
    redoS.length = 0;
  }
  save();
  snap0 = JSON.stringify(P);
  render();
}
function travel(a, b) {
  if (!a.length) return;
  b.push(snap0);
  P = JSON.parse(a.pop());
  snap0 = JSON.stringify(P);
  if (!P.items.some((i) => i.id === ui.sel)) ui.sel = null;
  save();
  render();
}
function openProject(p) {
  P = migrate(p);
  ui.sel = null;
  ui.vb = null;
  undoS.length = redoS.length = 0;
  save();
  snap0 = JSON.stringify(P);
  K.shot = null;
  K.view?.reset();
  render();
}

/* ========== Geometri (inç; x sağa, y arkadan öne) ========== */
const COS = { 0: 1, 90: 0, 180: -1, 270: 0 },
  SIN = { 0: 0, 90: 1, 180: 0, 270: -1 };
const toWorld = (i, lx, ly) => [
  i.x + lx * COS[i.rot] - ly * SIN[i.rot],
  i.y + lx * SIN[i.rot] + ly * COS[i.rot],
];
const ext = (i, r = i.rot) => (r % 180 ? [i.d, i.w] : [i.w, i.d]);
function box(i) {
  const [a, b] = ext(i);
  return { x0: i.x - a / 2, x1: i.x + a / 2, y0: i.y - b / 2, y1: i.y + b / 2 };
}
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
const zHit = (a, b) => a.z < b.z + b.h - 0.2 && b.z < a.z + a.h - 0.2;
function conflicts() {
  const bad = new Set(),
    R = P.items.map(worldRects),
    E = 0.2;
  P.items.forEach((a, i) => {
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
    for (let j = i + 1; j < P.items.length; j++) {
      const b = P.items[j];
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
function layerOf(i) {
  if (OPEN.has(i.type)) return 'open';
  if (i.z >= 36) return 'upper';
  return i.z + i.h >= 54 ? 'tall' : 'base';
}
function clampSnap(i, px, py) {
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
    for (const q of P.items)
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
  for (const q of P.items) {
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
function counterPoly(i) {
  if (!TOP.has(i.type) || (i.z > 0 && i.type !== 'knee') || topOf(i) < 30 || topOf(i) > 36)
    return null;
  const w = i.w / 2,
    d = i.d / 2,
    o = 1.5,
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
    [-w, -d],
    [w, -d],
    [w, d + o],
    [-w, d + o],
  ];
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
          hp,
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
const numbers = () => new Map(P.items.filter(isCab).map((i, n) => [i.id, n + 1]));

/* ========== Hesap ========== */
function calc() {
  const map = priceMap(),
    pr = P.price,
    f = (1 + pr.styleUp / 100) * pr.mult,
    s = f * (1 + pr.markup / 100),
    num = numbers(),
    g = new Map(),
    rows = [];
  let list = 0,
    cost = 0,
    missing = 0,
    cab = 0;
  const add = (key, code, o, qty, n, over, note, auto) => {
    let r = g.get(key);
    if (!r) {
      const m = map.get(code.toUpperCase()),
        lp = m ? priceOf(m) : null,
        z = m || o,
        asm = (P.opts.asm && m?.asm) || 0;
      r = {
        key,
        code,
        name: m?.name || o.name || '',
        tr: m?.tr || (m?.name && m.name !== o.name ? m.name : o.tr) || '',
        size: z.w && z.type !== 'accessory' ? [z.w, z.h, z.d] : null,
        qty: 0,
        nums: [],
        list: lp,
        unit: over ?? (lp == null ? null : lp * s + asm * (1 + pr.markup / 100)),
        cu: lp == null ? 0 : lp * f + asm,
        note,
        auto,
      };
      g.set(key, r);
      rows.push(r);
    }
    r.qty += qty;
    if (n) r.nums.push(n);
  };
  for (const i of P.items.filter(isCab))
    add([i.code, i.price, i.note].join('|'), i.code, i, 1, num.get(i.id), i.price, i.note);
  for (const e of P.extras)
    add('x|' + e.code, e.code, { name: e.code, type: 'accessory' }, e.qty, 0, null, '');
  const cabs = P.items.filter(isCab),
    toeLF = cabs.reduce((a, i) => a + toeLen(i), 0) / 12,
    crownLF = cabs.filter(crowned).reduce((a, i) => a + (isCorner(i) ? 17 : i.w), 0) / 12,
    stock = (re, d) =>
      activeCat().items.find((i) => i.type === 'accessory' && re.test(i.code)) || {
        code: d,
        name: d,
        type: 'accessory',
      },
    TK = stock(/^TK/i, 'TK8'),
    CM = stock(/^CM/i, 'CM');
  const pcs = (l) => Math.ceil((l * 1.1) / 8);
  if (P.opts.toe && toeLF) add('a|TK', TK.code, TK, pcs(toeLF), 0, null, '', true);
  if (P.opts.crown && crownLF) add('a|CM', CM.code, CM, pcs(crownLF), 0, null, '', true);
  for (const r of rows) {
    r.total = (r.unit || 0) * r.qty;
    cab += r.total;
    list += (r.list || 0) * r.qty;
    cost += r.cu * r.qty;
    if (r.unit == null) missing += r.qty;
  }
  const sqft = P.opts.counter
      ? P.items.reduce((a, i) => {
          const p = counterPoly(i);
          return a + (p ? area(p) : 0);
        }, 0) / 144
      : 0,
    counter = sqft * pr.counter;
  const apps = P.items.filter((i) => i.src === 'app'),
    appT = apps.reduce((a, i) => a + (i.price || 0), 0),
    goods = cab + counter + appT,
    tax = (goods * pr.tax) / 100;
  return {
    rows,
    list,
    cost,
    cab,
    missing,
    sqft,
    counter,
    apps,
    appT,
    goods,
    tax,
    total: goods + tax + pr.delivery + pr.install,
    toeLF,
    crownLF,
  };
}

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
function frontSVG(i) {
  const { w, h, type: t } = i,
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
      `<circle class="dk" cx="${w - 3.5}" cy="${h - 36}" r="1.2"/>`
    );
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
      (up ? '' : R('dk', m ? dw - 1.5 : x + 1, h - 8, 0.6, 5))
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
        R(
          'dk',
          f.hinge === 'L' ? f.x + f.w - 1.7 : f.x + 1,
          f.hp === 'top' ? f.y + f.h - 8 : f.y + 3,
          0.7,
          5,
        );
    } else if (f.k !== 'false' && f.k !== 'blankx')
      s += R(
        'dk',
        f.x + f.w / 2 - 2.5,
        f.k === 'pull' ? f.y + f.h - 3 : f.y + f.h / 2 - 0.35,
        5,
        0.7,
      );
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
function touches(i, r) {
  const b = box(i),
    R = P.room;
  return r === 0 ? b.y0 < 1 : r === 90 ? b.x1 > R.w - 1 : r === 180 ? b.y1 > R.d - 1 : b.x0 < 1;
}
function runs(r, upper) {
  const v = r % 180,
    len = v ? P.room.d : P.room.w,
    iv = [];
  for (const i of P.items) {
    if (OPEN.has(i.type) || !touches(i, r)) continue;
    const l = layerOf(i);
    if (upper ? l === 'base' : l === 'upper') continue;
    const b = box(i);
    iv.push(v ? [b.y0, b.y1] : [b.x0, b.x1]);
  }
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
function planSVG(print) {
  const R = P.room,
    T = 4.5,
    bad = print ? new Set() : conflicts(),
    num = numbers();
  let s = `<defs><pattern id="gr" width="12" height="12" patternUnits="userSpaceOnUse"><path d="M12 0H0V12" fill="none" stroke="#e3e8eb" stroke-width=".35"/></pattern></defs>
 <path d="M${-T} ${-T}H${R.w + T}V${R.d + T}H${-T}ZM0 0V${R.d}H${R.w}V0Z" fill="#6c7a85" fill-rule="evenodd"/><rect width="${R.w}" height="${R.d}" fill="#fff"/><rect width="${R.w}" height="${R.d}" fill="url(#gr)"/>`;
  const ord = { open: 0, base: 1, tall: 2, upper: 3 },
    its = [...P.items].sort((a, b) => ord[layerOf(a)] - ord[layerOf(b)]);
  if (ui.ghost && !print) its.push(ui.ghost);
  for (const i of its) {
    const l = layerOf(i),
      w = i.w / 2,
      d = i.d / 2,
      off =
        ui.layer !== 'all' &&
        !print &&
        ((ui.layer === 'lower' && l === 'upper') || (ui.layer === 'upper' && l === 'base'));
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
      if (i.type === 'door')
        g += `<path class="hg" fill="none" d="M${-w} ${d}V${d + i.w}A${i.w} ${i.w} 0 0 0 ${w} ${d}"/>`;
      else if (i.type === 'window') g += `<path class="in" d="M${-w} 0H${w}"/>`;
      else if (!['panel', 'backpanel', 'post'].includes(i.type))
        g += `<path class="fr" d="M${-w} ${d}H${w}"/>`;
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
    const nl = OPEN.has(i.type) || i.type === 'panel' || THIN.has(i.type);
    if (!nl && !up) {
      const q = toWorld(i, i.type === 'corner' ? 2.5 : 0, i.type === 'corner' ? 3 : i.d * 0.25);
      cx = q[0];
      cy = q[1];
    }
    const tx = nl
      ? ''
      : `<g transform="translate(${cx} ${cy})${vert ? ' rotate(-90)' : ''}"><text text-anchor="middle" y="${n ? 0 : fs * 0.35}" style="font-size:${fs}px;font-weight:600">${esc(lab)}</text>${n ? `<text text-anchor="middle" y="${fs * 0.95}" style="font-size:${fs * 0.8}px;fill:#1d4ed8">${n}</text>` : ''}</g>`;
    s += `<g class="it ${l === 'open' ? 'open' : up ? 'upper' : ''} ${i.src === 'app' ? 'app' : ''} ${bad.has(i.id) ? 'bad' : ''} ${ui.sel === i.id && !print ? 'sel' : ''} ${off ? 'off' : ''}" data-id="${i.id}" ${i === ui.ghost ? 'style="opacity:.6;pointer-events:none"' : ''}><g transform="translate(${i.x} ${i.y}) rotate(${i.rot})">${g}</g>${tx}</g>`;
  }
  const up = ui.layer === 'upper' && !print,
    a = -T - 7,
    b = -T - 16;
  s +=
    dims(runs(0, up), a) + dims([[0, R.w]], b) + dims(runs(270, up), a, 1) + dims([[0, R.d]], b, 1);
  const e = runs(90, up),
    so = runs(180, up);
  if (e.length) s += dims(e, R.w + T + 7, 1, -1);
  if (so.length) s += dims(so, R.d + T + 7, 0, -1);
  return s;
}
const planBox = () => ({ x: -30, y: -37, w: P.room.w + 52, h: P.room.d + 62 });
function elevSVG(r) {
  const R = P.room,
    len = r % 180 ? R.d : R.w,
    H = R.h,
    u = (i) => (r === 0 ? i.x : r === 90 ? i.y : r === 180 ? R.w - i.x : R.d - i.y),
    num = numbers();
  let a = '',
    b = '',
    c = '',
    o = '';
  const t = (i) =>
    `<text text-anchor="middle" x="${u(i)}" y="${H - i.z - i.h / 2 + 1.5}" style="font-size:${Math.min(4.6, (ext(i, (i.rot - r + 360) % 360)[0] - 1) / (i.code.length * 0.62))}px;font-weight:600;paint-order:stroke;stroke:#fff;stroke-width:1.4px">${esc(i.code)}</text>` +
    (num.get(i.id)
      ? `<text text-anchor="middle" x="${u(i)}" y="${H - i.z - i.h / 2 + 5.6}" style="font-size:3.6px;fill:#1d4ed8;paint-order:stroke;stroke:#fff;stroke-width:1.2px">${num.get(i.id)}</text>`
      : '');
  for (const i of P.items) {
    const g = (w, x) =>
      `<g class="it ${ui.sel === i.id ? 'sel' : ''}" data-id="${i.id}" style="cursor:pointer" transform="translate(${u(i) - w / 2} ${H - i.z - i.h})">${x}</g>`;
    if (OPEN.has(i.type)) {
      if (i.rot === r) o += g(i.w, frontSVG(i));
      continue;
    }
    if (!touches(i, r)) continue;
    const co = isCorner(i);
    if (i.rot === r) {
      a += g(i.w, frontSVG(i));
      c += t(i);
    } else if (co && (i.rot + 270) % 360 === r) {
      a += g(i.d, frontSVG({ ...i, mir: 1 }));
      c += t(i);
    } else {
      const w = ext(i, (i.rot - r + 360) % 360)[0];
      b += g(w, `<rect class="sideb" width="${w}" height="${i.h}"/>`);
      c += t(i);
    }
    if (P.opts.counter && counterPoly(i)) {
      const w = ext(i, (i.rot - r + 360) % 360)[0];
      b += `<rect class="st" x="${u(i) - w / 2}" y="${H - topOf(i) - 1.5}" width="${w}" height="1.5"/>`;
    }
  }
  const fl = (q) => (r === 180 || r === 270 ? q.map(([x, y]) => [len - y, len - x]) : q);
  return (
    `<rect x="0" y="0" width="${len}" height="${H}" fill="#f7f9fa" stroke="#17212a" stroke-width=".7"/>${o}${a}${b}${c}<path d="M-6 ${H}H${len + 6}" stroke="#17212a" stroke-width="1.2"/>` +
    dims(fl(runs(r, true)), -7) +
    dims(fl(runs(r, false)), H + 8, 0, -1) +
    dims([[0, len]], H + 19, 0, -1) +
    dims([[0, H]], -7, 1)
  );
}

/* ========== Arayüz ========== */
/* What the 3D view needs from this file */
export const K = {
  get P() {
    return P;
  },
  get ui() {
    return ui;
  },
  STYLE,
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
  lattice,
  fronts,
  layerOf,
  counterPoly,
  toWorld,
  box,
  touches,
  L,
  toast,
  shot: null,
  view: null,
  failed: false,
};
const opt = (v, l, s) =>
  `<option value="${esc(v)}" ${v === s ? 'selected' : ''}>${esc(l)}</option>`;
const pair = (x) => (Array.isArray(x) ? L(...x) : x);
function render() {
  document.documentElement.lang = S.lang;
  renderTop();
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
 <button class="pri" data-act="render">${L('Render al', 'Render')}</button>`;
}
function libItems() {
  const c = ui.cat;
  let a =
    c === 'app' ? APPL : c === 'open' ? OPENS : activeCat().items.filter((i) => catOf(i) === c);
  const q = ui.q.trim().toUpperCase();
  if (q)
    a = [...activeCat().items, ...APPL, ...OPENS].filter((i) =>
      (i.code + ' ' + (i.name || '') + ' ' + (i.tr || '')).toUpperCase().includes(q),
    );
  return a;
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
          `<button class="card ${ui.placing?.code === i.code ? 'on' : ''}" data-code="${esc(i.code)}" title="${esc(nm(i))}">${thumb(i)}<b>${esc(i.code)}</b><small>${esc(nm(i))}</small>${i.src || priceOf(i) == null ? '' : `<small>${usd(priceOf(i))}</small>`}</button>`,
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
      m.innerHTML = `<svg id="svg" data-k="plan"></svg><div class="float tl" id="lay"></div><div class="float tr"><button data-act="fit">${L('Sığdır', 'Fit')}</button></div><div class="float bl" id="hint"></div>`;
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
    const r = ui.wall,
      len = r % 180 ? P.room.d : P.room.w;
    m.innerHTML = `<svg id="svg" data-k="elev" viewBox="-22 -26 ${len + 34} ${P.room.h + 56}">${elevSVG(r)}</svg><div class="float tl">${[
      [0, L('Arka', 'Back')],
      [90, L('Sağ', 'Right')],
      [180, L('Ön', 'Front')],
      [270, L('Sol', 'Left')],
    ]
      .map(
        ([k, l]) =>
          `<button data-act="wall" data-v="${k}" class="${r === k ? 'on' : ''}">${l}</button>`,
      )
      .join('')}</div>`;
  } else if (ui.view === '3d') {
    if (!$('#gl'))
      m.innerHTML = `<div id="gl"></div><div class="float tl">${[
        ['auto', L('Genel', 'Overview')],
        ['eye', L('İçeriden', 'Inside')],
        ['top', L('Kuşbakışı', 'Top')],
      ]
        .map(([k, l]) => `<button data-act="cam" data-v="${k}">${l}</button>`)
        .join(
          '',
        )}</div><div class="float tr"><button data-act="shot">${L('Ekranı kaydet', 'Save view')}</button></div><div class="float bl">${L('Sol tuş: çevir. Sağ tuş: kaydır. Tekerlek: yaklaş. Dolaba tıkla: seç.', 'Left drag: orbit. Right drag: pan. Wheel: zoom. Click a cabinet: select.')}</div>`;
    if (K.view) K.view.attach($('#gl'));
    else
      $('#gl').innerHTML =
        `<div class="offline"><div><b>${K.failed ? L('3D motoru yüklenemedi', '3D engine could not load') : L('3D motoru yükleniyor', 'Loading 3D engine')}</b><p>${K.failed ? L('3D ve render için internet bağlantısı gerekiyor. Bağlanıp sayfayı yenile (F5).', '3D and rendering need an internet connection. Connect, then reload (F5).') : ''}</p></div></div>`;
  } else if (ui.view === 'list') m.innerHTML = listHTML();
  else m.innerHTML = catalogHTML();
}
function drawPlan() {
  const s = $('#svg[data-k=plan]');
  if (!s) return;
  const v = ui.vb || planBox();
  s.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`);
  s.classList.toggle('placing', !!ui.placing);
  s.innerHTML = planSVG();
  $('#hint').textContent = ui.placing
    ? L(
        `${ui.placing.code}: koymak istediğin yere tıkla. Vazgeçmek için Esc.`,
        `${ui.placing.code}: click where you want it. Esc to cancel.`,
      )
    : L(
        'Soldan dolap seç, plana tıkla. Taşı: sürükle. R: döndür. Delete: sil. Ctrl+D: çoğalt.',
        'Pick a cabinet, click the plan. Drag to move. R: rotate. Delete: remove. Ctrl+D: duplicate.',
      );
}
const len = (l, p, v, a = 'set') =>
  `<span>${l}</span><input data-${a}="${p}" data-k="len" aria-label="${esc(l)}" value="${esc(fmt(v))}">`;
const numf = (l, p, v) =>
  `<span>${l}</span><input data-set="${p}" data-k="num" inputmode="decimal" aria-label="${esc(l)}" value="${v}">`;
function renderProps() {
  const i = P.items.find((x) => x.id === ui.sel),
    bad = conflicts();
  let h;
  if (i) {
    const b = box(i),
      same = isCab(i)
        ? activeCat().items.filter((c) => c.type === i.type)
        : (i.src === 'app' ? APPL : OPENS).filter((c) => c.type === i.type);
    h = `<section><h3>${esc(i.code)} <span class="mut" style="font-weight:400">${esc(nm(i))}</span></h3>${bad.has(i.id) ? `<div class="warn">${L('Başka bir parçayla çakışıyor ya da odaya sığmıyor.', 'Overlaps another item or does not fit the room.')}</div>` : ''}
  <div class="f"><span>${L('Değiştir', 'Swap to')}</span><select data-act="swap" aria-label="${L('Değiştir', 'Swap to')}">${same.some((c) => c.code === i.code) ? '' : opt(i.code, i.code, i.code)}${same.map((c) => opt(c.code, c.code, i.code)).join('')}</select>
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
  ${isCab(i) && !CUT.has(i.type) ? `<span>${L('Ölçü', 'Size')}</span><div>${fmt(i.w)} × ${fmt(i.h)} × ${fmt(i.d)}</div>` : len(L('Genişlik', 'Width'), 'w', i.w, 'iset') + len(L('Yükseklik', 'Height'), 'h', i.h, 'iset') + (OPEN.has(i.type) ? '' : len(L('Derinlik', 'Depth'), 'd', i.d, 'iset'))}
  ${len(L('Soldan', 'From left'), 'px', b.x0, 'iset')}${len(L('Arkadan', 'From back'), 'py', b.y0, 'iset')}${len(L('Yerden', 'From floor'), 'z', i.z, 'iset')}
  ${isCab(i) && (/blind/.test(i.type) || DTYPE[i.type] || (['base', 'basefull', 'wall', 'wallglass', 'tall'].includes(i.type) && i.w <= 22)) ? `<span>${/blind/.test(i.type) ? L('Kör taraf', 'Blind side') : L('Menteşe', 'Hinge')}</span><select data-iset="hinge" aria-label="hinge">${opt('L', L('Sol', 'Left'), i.hinge)}${opt('R', L('Sağ', 'Right'), i.hinge)}</select>` : ''}
  ${OPEN.has(i.type) ? '' : `<span>${L('Özel fiyat $', 'Price override $')}</span><input data-iset="price" data-k="price" inputmode="decimal" placeholder="${isCab(i) ? L('katalogdan', 'from catalog') : '0'}" value="${i.price ?? ''}">`}
  ${isCab(i) ? `<span>${L('Not', 'Note')}</span><input data-iset="note" value="${esc(i.note)}">` : ''}</div>
  <div class="row" style="margin-top:14px"><button data-act="rot">${L('Döndür', 'Rotate')}</button><button data-act="dup">${L('Çoğalt', 'Duplicate')}</button><button class="dan" data-act="del">${L('Sil', 'Delete')}</button></div></section>`;
  } else {
    const R = P.room;
    h = `${bad.size ? `<div class="warn">${L(`${bad.size} parça çakışıyor ya da odaya sığmıyor. Planda kırmızı görünüyorlar.`, `${bad.size} items overlap or do not fit. They are red on the plan.`)}</div>` : ''}
  <section><h3>${L('Oda', 'Room')}</h3><div class="f">${len(L('Genişlik', 'Width'), 'room.w', R.w)}${len(L('Derinlik', 'Depth'), 'room.d', R.d)}${len(L('Tavan', 'Ceiling'), 'room.h', R.h)}<span>Cabinet top</span><select data-set="room.top" data-k="num" aria-label="Cabinet top line">${[84, 90, 96].map((v) => opt(v, v + '"', R.top)).join('')}</select></div><p class="mut" style="font-size:12.5px;margin:8px 0 0">${L(`12'6" ya da 34 1/2 gibi yazabilirsin.`, `You can type 12'6" or 34 1/2.`)}</p></section>
  <section><h3>${L('Görünüm', 'Finishes')}</h3><div style="display:grid;gap:11px">${Object.entries(
    STYLE,
  )
    .map(([k, o]) => {
      const cur = o.find((x) => x[0] === P.style[k]);
      return `<div><div style="font-size:13px;margin-bottom:5px"><span class="mut">${pair(STYLE_L[k])}:</span> ${pair(cur[1])}</div>${o[0][2] ? `<div class="sw">${o.map((x) => `<button data-act="style" data-k="${k}" data-v="${x[0]}" class="${x[0] === P.style[k] ? 'on' : ''}" style="background:${x[2]}" title="${pair(x[1])}" aria-label="${pair(x[1])}"></button>`).join('')}</div>` : `<select data-set="style.${k}" aria-label="${pair(STYLE_L[k])}">${o.map((x) => opt(x[0], pair(x[1]), P.style[k])).join('')}</select>`}</div>`;
    })
    .join('')}</div></section>
  <section><h3>${L('Otomatik ekle', 'Add automatically')}</h3><div style="display:grid;gap:8px">${[
    ['counter', L('Tezgâh', 'Countertop')],
    ['toe', L('Süpürgelik', 'Toe kick')],
    ['crown', L('Taç profil', 'Crown molding')],
  ]
    .map(
      ([k, l]) =>
        `<label class="row"><input type="checkbox" data-set="opts.${k}" data-k="bool" ${P.opts[k] ? 'checked' : ''}>${l}</label>`,
    )
    .join('')}</div></section>`;
  }
  const c = calc();
  h += `<section><div class="row" style="justify-content:space-between"><span>${P.items.filter(isCab).length} ${L('kabinet', 'cabinets')}</span><b class="num" style="font-size:18px">${hasPrices(activeCat()) || c.total ? usd(c.total) : ''}</b></div>${!hasPrices(activeCat()) ? `<p class="mut" style="font-size:13px;margin:4px 0 0">No prices loaded yet. Add them on the Catalog tab.</p>` : c.missing ? `<p style="color:var(--red);font-size:13px;margin:4px 0 0">${L(`${c.missing} ürünün fiyatı bu katalogda yok.`, `${c.missing} items have no price in this catalog.`)}</p>` : ''}</section>`;
  $('#props').innerHTML = h;
}
function rowsHTML(c, pub) {
  return `<table><thead><tr><th>${L('No', 'No')}</th><th>${L('Kod', 'Code')}</th><th>${L('Açıklama', 'Description')}</th><th>${L('Ölçü (G×Y×D)', 'Size (W×H×D)')}</th><th class="num">${L('Adet', 'Qty')}</th>${pub ? '' : `<th class="num">${L('Liste', 'List')}</th>`}<th class="num">${L('Birim', 'Unit')}</th><th class="num">${L('Toplam', 'Total')}</th>${pub ? '' : '<th></th>'}</tr></thead><tbody>${c.rows.map((r) => `<tr><td class="mut">${r.nums.join(', ')}</td><td><b>${esc(r.code)}</b></td><td>${esc(nm(r))}${r.note ? `<br><small class="mut">${esc(r.note)}</small>` : ''}</td><td>${r.size ? r.size.map(fmt).join(' × ') : ''}</td><td class="num">${r.qty}</td>${pub ? '' : `<td class="num">${r.list == null ? '' : usd(r.list)}</td>`}<td class="num">${r.unit == null ? (pub || !hasPrices(activeCat()) ? '' : `<span style="color:var(--red)">no price</span>`) : usd(r.unit)}</td><td class="num">${r.unit == null ? '' : usd(r.total)}</td>${pub ? '' : `<td>${r.key.startsWith('x|') ? `<button class="bare dan" data-act="unextra" data-v="${esc(r.code)}" aria-label="${L('Çıkar', 'Remove')}">✕</button>` : ''}</td>`}</tr>`).join('')}
 ${c.sqft && (!pub || P.price.counter) ? `<tr><td></td><td><b>${L('TEZGÂH', 'COUNTER')}</b></td><td>${pair(STYLE.counter.find((x) => x[0] === P.style.counter)[1])}, ${c.sqft.toFixed(1)} sq ft</td><td></td><td class="num">1</td>${pub ? '' : '<td></td>'}<td class="num">${usd(P.price.counter)}/sq ft</td><td class="num">${usd(c.counter)}</td>${pub ? '' : '<td></td>'}</tr>` : ''}
 ${c.apps
   .filter((a) => a.price)
   .map(
     (a) =>
       `<tr><td></td><td><b>${esc(a.code)}</b></td><td>${esc(nm(a))}</td><td></td><td class="num">1</td>${pub ? '' : '<td></td>'}<td class="num">${usd(a.price)}</td><td class="num">${usd(a.price)}</td>${pub ? '' : '<td></td>'}</tr>`,
   )
   .join('')}</tbody></table>`;
}
const totHTML = (c) =>
  `<table class="tot"><tr><td>${L('Ürünler', 'Products')}</td><td class="num">${usd(c.goods)}</td></tr>${P.price.tax ? `<tr><td>${L('Vergi', 'Tax')} %${P.price.tax}</td><td class="num">${usd(c.tax)}</td></tr>` : ''}${P.price.delivery ? `<tr><td>${L('Teslimat', 'Delivery')}</td><td class="num">${usd(P.price.delivery)}</td></tr>` : ''}${P.price.install ? `<tr><td>${L('Montaj', 'Installation')}</td><td class="num">${usd(P.price.install)}</td></tr>` : ''}<tr class="g"><td>${L('Toplam', 'Total')}</td><td class="num">${usd(c.total)}</td></tr></table>`;
function listHTML() {
  const c = calc(),
    p = P.price,
    cat = activeCat();
  return `<div class="page"><div class="row" style="justify-content:space-between;margin-bottom:14px"><h2 style="margin:0;font-size:21px">${L('Fiyat listesi', 'Price list')}</h2><div class="row"><button data-act="csv">${L('Excel için indir (CSV)', 'Download for Excel (CSV)')}</button><button class="pri" data-act="print">${L('Teklifi yazdır / PDF', 'Print quote / PDF')}</button></div></div>
 <p style="margin:0 0 12px">Door style: <b>${esc(finish())}</b>${cat.items.some((i) => i.asm) ? `, <b>${P.opts.asm ? 'assembled' : 'flat pack'}</b>` : ''}</p>
 ${!hasPrices(cat) ? `<div class="note" style="margin-bottom:14px">No prices loaded yet, so this list shows codes, sizes and quantities only. LineCraft shows prices to partners after login. Paste your price list on the Catalog tab and it fills in here.</div>` : c.missing ? `<div class="warn">${c.missing} items have no price for ${esc(finish())}. The total is incomplete.</div>` : ''}
 <div class="sheet">${rowsHTML(c)}</div><div class="two"><div class="sheet"><h3>${L('Müşteri ve firma', 'Customer and company')}</h3><div class="f"><span>${L('Müşteri', 'Customer')}</span><input data-set="customer" value="${esc(P.customer)}"><span>${L('Adres', 'Address')}</span><input data-set="address" value="${esc(P.address)}"><span>${L('Firma adın', 'Your company')}</span><input data-sset="company" value="${esc(S.company)}"><span>${L('Telefonun', 'Your phone')}</span><input data-sset="phone" value="${esc(S.phone)}"></div>
 <h3 style="margin-top:20px">${L('Fiyat ayarları', 'Pricing')}</h3>${cat.items.some((i) => i.asm) ? `<label class="row" style="margin-bottom:10px"><input type="checkbox" data-set="opts.asm" data-k="bool" ${P.opts.asm ? 'checked' : ''}>Order cabinets assembled (adds $25 or $50 each)</label>` : ''}<div class="f">${numf(L('Alış çarpanı', 'Cost multiplier'), 'price.mult', p.mult)}${numf('Style upcharge %', 'price.styleUp', p.styleUp)}${numf(L('Kâr %', 'Markup %'), 'price.markup', p.markup)}${numf(L('Vergi %', 'Tax %'), 'price.tax', p.tax)}${numf(L('Tezgâh $/sq ft', 'Counter $/sq ft'), 'price.counter', p.counter)}${numf(L('Teslimat $', 'Delivery $'), 'price.delivery', p.delivery)}${numf(L('Montaj $', 'Installation $'), 'price.install', p.install)}</div>
 <p class="mut" style="font-size:12.5px;margin:10px 0 0">${L('Alış çarpanı: liste fiyatının yüzde kaçını ödediğin. Yarı fiyata alıyorsan 0.5 yaz. Vergi, teslimat ve montaja uygulanmaz.', 'Cost multiplier: what you pay relative to list. At half price, enter 0.5. Tax is not applied to delivery or installation.')}${cat.id === 'linecraft' ? ' LineCraft prices here are already your partner prices, so keep it at 1.' : ''}</p></div>
 <div class="sheet">${totHTML(c)}<div style="border-top:1px solid var(--line);margin-top:12px;padding-top:10px" class="mut"><small>${L('Sadece sen görürsün, teklifte çıkmaz', 'Only you see this; not on the quote')}</small><table class="tot"><tr><td>${L('Kabinet alış maliyeti', 'Cabinet cost')}</td><td class="num">${usd(c.cost)}</td></tr><tr><td>${L('Kabinet kârı', 'Cabinet profit')}</td><td class="num">${usd(c.cab - c.cost)}</td></tr></table></div></div></div></div>`;
}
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
  imp = null;
}
function projectsModal() {
  const a = Object.values(store.get('projects', {})).sort((x, y) => y.updated - x.updated);
  modal(`<h2>${L('Projeler', 'Projects')}</h2><div class="row" style="margin-bottom:12px"><button class="pri" data-act="newp">${L('Boş proje aç', 'New blank project')}</button><button data-act="demo">${L('Örnek mutfağı aç', 'Open sample kitchen')}</button><button data-act="savefile">${L('Bu projeyi dosyaya kaydet', 'Save this project to a file')}</button><button data-act="openfile">${L('Dosyadan aç', 'Open from file')}</button></div>
 <table>${a.map((p) => `<tr><td><b>${esc(p.name)}</b>${p.id === P.id ? ` <span class="mut">${L('(açık)', '(open)')}</span>` : ''}<br><small class="mut">${esc(p.customer || '')} ${new Date(p.updated).toLocaleString(S.lang === 'tr' ? 'tr-TR' : 'en-US')}</small></td><td class="num">${p.items.length} ${L('parça', 'items')}</td><td class="num"><button data-act="openp" data-v="${p.id}">${L('Aç', 'Open')}</button> <button data-act="copyp" data-v="${p.id}">${L('Kopyala', 'Copy')}</button> ${p.id === P.id ? '' : `<button class="dan" data-act="delp" data-v="${p.id}">${L('Sil', 'Delete')}</button>`}</td></tr>`).join('')}</table>
 <p class="mut" style="font-size:13px">${L('Projeler bu bilgisayarda, bu tarayıcıda saklanır. Tarayıcı verisini silersen gider; önemli işleri dosyaya da kaydet.', 'Projects are kept in this browser on this computer. Clearing browser data removes them, so save important work to a file too.')}</p><div class="row" style="justify-content:flex-end"><button data-act="close">${L('Kapat', 'Close')}</button></div>`);
}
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
    b = `<section><div class="f"><span>What to do</span><select data-imp="mode">${opt('update', 'Update prices in ' + activeCat().name, imp.mode)}${opt('new', 'Create a new catalog', imp.mode)}</select><span>Code column</span>${col('code')}<span>Price column</span>${col('price')}${up ? `<span>Door style</span><select data-imp="style">${opt('', 'Same price for all styles', imp.style || '')}${STYLE.color.map((x) => opt(x[0], x[1], imp.style || '')).join('')}</select>` : `<span>Description column</span>${col('name')}<span>Catalog name</span><input id="impname" value="${esc(imp.name || '')}" placeholder="Supplier name">`}</div>${body}</section>`;
  }
  modal(`<h2>Load prices</h2><p style="margin-top:0">Copy the price table from Excel or from the website (Ctrl+C) and paste it here (Ctrl+V). A CSV file works too. It needs a code column and a price column. If prices differ by door style, load each style separately.</p>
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
    { view: 'best', time: 'day', decor: true, q: 'good' },
    store.get('render', {}),
  ));
  modal(
    `<div class="row" style="justify-content:space-between;margin-bottom:10px"><h2 style="margin:0">Render</h2><div class="row"><select data-rnd="view" style="width:auto" aria-label="View">${opt('best', 'Best angle', o.view)}${opt('wall', 'Straight on', o.view)}${opt('mine', 'My 3D view', o.view)}</select><select data-rnd="time" style="width:auto" aria-label="Light">${opt('day', 'Daylight', o.time)}${opt('night', 'Evening', o.time)}</select><select data-rnd="q" style="width:auto" aria-label="Quality">${opt('fast', 'Fast', o.q)}${opt('good', 'Good', o.q)}${opt('best', 'Best', o.q)}</select><label class="row" style="gap:6px"><input type="checkbox" data-rnd="decor" ${o.decor ? 'checked' : ''}>Decor</label><button class="pri" data-act="ptsave">Save image</button><button data-act="close">Close</button></div></div><div id="pt"></div><div style="margin-top:10px"><progress id="ptp" max="1" value="0"></progress><div class="mut" id="pts" style="font-size:13px"></div></div>`,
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
const fileName = (s) => (s || 'proje').replace(/[\\/:*?"<>|]/g, '-').slice(0, 60);
function runRender() {
  if (!$('#pt')) return;
  const o = ui.rnd;
  $('#ptp').value = 0;
  K.view.startRender($('#pt'), o, (s, n, e) => {
    const t = $('#pts');
    if (!t) return;
    $('#ptp').value = n;
    t.textContent =
      s === 'load'
        ? 'Loading real materials and objects. The first time takes longer.'
        : s === 'light'
          ? n
            ? `Calculating light: ${Math.floor(n * 100)}%.${e ? ' This is a preview, it gets sharper.' : ''}`
            : 'Setting up the lights. The first render on a computer takes about a minute to start. After that it starts in seconds.'
          : s === 'clean'
            ? 'Cleaning up the photo.'
            : s === 'done'
              ? 'Done. This photo is also added to the quote.'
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
function buildPrint() {
  const c = calc(),
    v = planBox(),
    walls = [0, 90, 180, 270].filter((r) =>
      P.items.some((i) => i.rot === r && !OPEN.has(i.type) && touches(i, r)),
    ),
    N = {
      0: L('Arka duvar', 'Back wall'),
      90: L('Sağ duvar', 'Right wall'),
      180: L('Ön duvar', 'Front wall'),
      270: L('Sol duvar', 'Left wall'),
    };
  const sel = ui.sel;
  ui.sel = null;
  $('#print').innerHTML =
    `<div class="hd"><div><h1>${esc(S.company || L('Teklif', 'Quote'))}</h1>${esc(S.phone)}</div><div style="text-align:right"><b>${esc(P.name)}</b><br>${esc(P.customer)}<br>${esc(P.address)}<br>${new Date().toLocaleDateString(S.lang === 'tr' ? 'tr-TR' : 'en-US')}</div></div>
 ${K.shot ? `<img src="${K.shot}" alt="">` : ''}<h2>${L('Ürün listesi', 'Item list')}: ${esc(finish())}</h2>${rowsHTML(c, true)}<div class="nb" style="margin:14px 0 0 auto;width:300px">${totHTML(c)}</div>
 <div class="pb"><h2>${L('Plan', 'Floor plan')}</h2><svg class="dw" viewBox="${v.x} ${v.y} ${v.w} ${v.h}">${planSVG(true)}</svg></div>${walls.map((r) => `<div class="nb"><h2>${N[r]}</h2><svg class="dw" viewBox="-22 -20 ${(r % 180 ? P.room.d : P.room.w) + 34} ${P.room.h + 46}">${elevSVG(r)}</svg></div>`).join('')}`;
  ui.sel = sel;
}

/* ========== Eylemler ========== */
const sel = () => P.items.find((i) => i.id === ui.sel);
function keepCorner(i, fn) {
  const a = toWorld(i, -i.w / 2, -i.d / 2);
  fn();
  const b = toWorld(i, -i.w / 2, -i.d / 2);
  i.x += a[0] - b[0];
  i.y += a[1] - b[1];
}
function rotate(i) {
  i.rot = (i.rot + 90) % 360;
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
  for (const i of P.items) {
    if (OPEN.has(i.type)) {
      if (i.rot === 90) i.x = P.room.w + i.d / 2;
      if (i.rot === 180) i.y = P.room.d + i.d / 2;
      continue;
    }
    if (i.rot === 90 && Math.abs(i.x + i.d / 2 - old.w) < 1) i.x = P.room.w - i.d / 2;
    if (i.rot === 180 && Math.abs(i.y + i.d / 2 - old.d) < 1) i.y = P.room.d - i.d / 2;
  }
}
const ACT = {
  view(b) {
    ui.view = b.dataset.v;
    ui.placing = ui.ghost = null;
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
  projects: projectsModal,
  close: closeModal,
  layer(b) {
    ui.layer = b.dataset.v;
    render();
  },
  wall(b) {
    ui.wall = +b.dataset.v;
    renderMain();
  },
  fit() {
    ui.vb = null;
    drawPlan();
  },
  cam(b) {
    K.view?.camera(b.dataset.v);
  },
  shot() {
    if (!K.view) return;
    const d = K.view.snapshot();
    K.shot = d;
    download(fileName(P.name) + '-3d.jpg', d);
  },
  ptsave() {
    const d = K.view?.renderImage();
    if (d) {
      K.shot = K.view.renderImage('image/jpeg');
      download(fileName(P.name) + '-render.png', d);
    }
  },
  rot() {
    const i = sel();
    if (i) {
      rotate(i);
      commit();
    }
  },
  del() {
    if (ui.sel) {
      P.items = P.items.filter((i) => i.id !== ui.sel);
      ui.sel = null;
      commit();
    }
  },
  dup() {
    const i = sel();
    if (!i) return;
    const n = { ...i, id: uid() };
    const w = toWorld(i, i.w, 0);
    n.x = w[0];
    n.y = w[1];
    const [a, b] = ext(n);
    if (!OPEN.has(n.type)) {
      n.x = Math.max(a / 2, Math.min(P.room.w - a / 2, n.x));
      n.y = Math.max(b / 2, Math.min(P.room.d - b / 2, n.y));
    } else if (n.rot % 180) n.y = Math.min(P.room.d - n.w / 2, Math.max(n.w / 2, n.y));
    else n.x = Math.min(P.room.w - n.w / 2, Math.max(n.w / 2, n.x));
    P.items.push(n);
    ui.sel = n.id;
    commit();
  },
  style(b) {
    P.style[b.dataset.k] = b.dataset.v;
    commit();
  },
  unextra(b) {
    P.extras = P.extras.filter((e) => e.code !== b.dataset.v);
    commit();
  },
  print() {
    const c = calc();
    if (
      c.missing &&
      !confirm(
        `${c.missing} items have no price, so the quote will not have a complete total. Print anyway?`,
      )
    )
      return;
    buildPrint();
    window.print();
  },
  csv() {
    const c = calc();
    download(
      fileName(P.name) + '.csv',
      csv([
        [
          L('No', 'No'),
          L('Kod', 'Code'),
          L('Açıklama', 'Description'),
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
                c.sqft.toFixed(1) + ' sq ft',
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
        ...c.apps
          .filter((a) => a.price)
          .map((a) => ['', a.code, nm(a), a.w, a.h, a.d, 1, a.price, a.price, '']),
        [],
        ['', L('Vergi', 'Tax'), '', '', '', '', '', '', c.tax.toFixed(2)],
        ['', L('Teslimat', 'Delivery'), '', '', '', '', '', '', P.price.delivery],
        ['', L('Montaj', 'Installation'), '', '', '', '', '', '', P.price.install],
        ['', L('TOPLAM', 'TOTAL'), '', '', '', '', '', '', c.total.toFixed(2)],
      ]),
      'text/csv',
    );
  },
  newp() {
    closeModal();
    ui.view = 'plan';
    openProject(blank());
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
      projectsModal();
    }
  },
  savefile() {
    download(
      fileName(P.name) + '.cabinet.json',
      JSON.stringify({ kabinet: 1, project: P, catalog: activeCat() }, null, 1),
      'application/json',
    );
  },
  openfile() {
    pickFile('.json', (t) => {
      try {
        const o = JSON.parse(t);
        if (!o.kabinet || !Array.isArray(o.project?.items)) throw 0;
        const b = blank(),
          p = {
            ...b,
            ...o.project,
            room: { ...b.room, ...o.project.room },
            style: { ...b.style, ...o.project.style },
            opts: { ...b.opts, ...o.project.opts },
            price: { ...b.price, ...o.project.price },
          };
        if (o.catalog?.items && !CATALOGS.some((c) => c.id === o.catalog.id)) {
          CATALOGS.push(o.catalog);
          saveCats();
        }
        closeModal();
        openProject(p);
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
  if (b && !b.disabled) ACT[b.dataset.act]?.(b);
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'q') {
    ui.q = e.target.value;
    renderLib();
  }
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
    if (d.k === 'num') return parsePrice(t.value) ?? 0;
    if (d.k === 'price') return parsePrice(t.value);
    return t.value;
  };
  if (d.rnd) {
    ui.rnd[d.rnd] = d.rnd === 'decor' ? t.checked : t.value;
    store.set('render', ui.rnd);
    runRender();
    return;
  }
  if (t.id === 'libcat') {
    ui.cat = t.value;
    ui.q = '';
    renderLib();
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
      c = [...activeCat().items, ...APPL, ...OPENS].find((x) => x.code === t.value);
    if (i && c) {
      keepCorner(i, () =>
        Object.assign(i, { code: c.code, name: c.name, tr: c.tr || '', cfg: c.cfg }, cutSize(c)),
      );
      if (UPPER.has(i.type)) i.z = zDefault(i);
      commit();
    }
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
  if (d.set) {
    const v = val();
    if (d.k === 'len' && !(v >= 24 && v <= 1200)) {
      toast(L('24" ile 1200" arası bir ölçü yaz.', 'Enter a size between 24" and 1200".'));
      renderProps();
      return;
    }
    const old = { ...P.room };
    setPath(P, d.set, v);
    if (d.set === 'room.top')
      for (const i of P.items)
        if (isCab(i) && UPPER.has(i.type) && i.z !== 54 && Math.abs(topOf(i) - old.top) < 0.1)
          i.z = v - i.h;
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
    if (d.iset === 'px') i.x += v - box(i).x0;
    else if (d.iset === 'py') i.y += v - box(i).y0;
    else if ('whd'.includes(d.iset)) keepCorner(i, () => (i[d.iset] = v));
    else i[d.iset] = v;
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
$('#modal').addEventListener('pointerdown', (e) => {
  if (e.target.id === 'modal') closeModal();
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
function ghostAt(e) {
  if (!ui.ghost) ui.ghost = make(ui.placing, 0, 0, 0);
  Object.assign(ui.ghost, clampSnap(ui.ghost, ...pt(e)));
}
function place(e) {
  ghostAt(e);
  const i = ui.ghost;
  P.items.push(i);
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
  const c = e.target.closest('.card');
  if (c && e.button === 0) {
    const i = [...activeCat().items, ...APPL, ...OPENS].find((x) => x.code === c.dataset.code);
    if (!i) return;
    if (i.type === 'accessory' || !i.w) {
      const x = P.extras.find((x) => x.code === i.code);
      x ? x.qty++ : P.extras.push({ code: i.code, qty: 1 });
      commit();
      toast(L(`${i.code} fiyat listesine eklendi.`, `${i.code} added to the price list.`));
      return;
    }
    ui.placing = i;
    ui.ghost = null;
    if (ui.view !== 'plan') ui.view = 'plan';
    drag = { card: 1 };
    render();
    return;
  }
  const s = e.target.closest('#svg');
  if (!s) return;
  if (s.dataset.k === 'elev') {
    const g = e.target.closest('[data-id]');
    ui.sel = g ? g.dataset.id : null;
    renderMain();
    renderProps();
    return;
  }
  if (e.button === 0 && ui.placing) {
    place(e);
    return;
  }
  const g = e.target.closest('[data-id]'),
    p = pt(e);
  if (g && e.button === 0) {
    const i = P.items.find((x) => x.id === g.dataset.id);
    ui.sel = i.id;
    drag = { i, dx: p[0] - i.x, dy: p[1] - i.y, sx: e.clientX, sy: e.clientY };
    drawPlan();
    renderProps();
  } else {
    if (ui.sel) {
      ui.sel = null;
      drawPlan();
      renderProps();
    }
    drag = { pan: 1, x: e.clientX, y: e.clientY, vb: { ...(ui.vb || planBox()) } };
  }
});
document.addEventListener('pointermove', (e) => {
  if (ui.placing && ui.view === 'plan') {
    if (overPlan(e)) {
      ghostAt(e);
      drawPlan();
    } else if (ui.ghost) {
      ui.ghost = null;
      drawPlan();
    }
  }
  if (!drag) return;
  if (drag.i) {
    if (!drag.mv && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 4) return;
    drag.mv = 1;
    const p = pt(e);
    Object.assign(drag.i, clampSnap(drag.i, p[0] - drag.dx, p[1] - drag.dy));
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
  if (d.card && ui.placing && overPlan(e)) place(e);
  else if (d.mv) commit();
});
$('#main').addEventListener(
  'wheel',
  (e) => {
    if (!e.target.closest('#svg[data-k=plan]')) return;
    e.preventDefault();
    const v = ui.vb || planBox(),
      p = pt(e),
      k = e.deltaY > 0 ? 1.12 : 1 / 1.12;
    if (v.w * k < 30 || v.w * k > 3000) return;
    ui.vb = { x: p[0] - (p[0] - v.x) * k, y: p[1] - (p[1] - v.y) * k, w: v.w * k, h: v.h * k };
    drawPlan();
  },
  { passive: false },
);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if ($('#modal').classList.contains('on')) closeModal();
    else {
      ui.placing = ui.ghost = null;
      ui.sel = null;
      render();
    }
    return;
  }
  if ($('#modal').classList.contains('on')) return;
  if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) {
    if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.target.blur();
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
  } else if (c && k === 'd') {
    e.preventDefault();
    ACT.dup();
  } else if (c) return;
  else if (k === 'delete' || k === 'backspace') ACT.del();
  else if (k === 'r') {
    if (ui.ghost) {
      rotate(ui.ghost);
      ui.placing && drawPlan();
    } else ACT.rot();
  } else if (k.startsWith('arrow') && sel() && ['plan', 'elev'].includes(ui.view)) {
    e.preventDefault();
    const i = sel(),
      s = e.shiftKey ? 1 : 0.25;
    if (k === 'arrowleft') i.x -= s;
    if (k === 'arrowright') i.x += s;
    if (k === 'arrowup') i.y -= s;
    if (k === 'arrowdown') i.y += s;
    commit();
  }
});
save();
render();
window.addEventListener('kd3d', () => render());
window.addEventListener('kdsel', () => renderProps());
/* Shows the offline message when the 3D view could not be loaded */
export function engineFailed() {
  if (ui.view === '3d') render();
}
