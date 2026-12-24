/* The partner prices are confidential and live in ../private, which Git ignores.
   Without that file the catalog still works and simply shows no prices.
   Line format: code|White|Dove|Grain|Evergreen|one price for all styles|extra when assembled */
const files = import.meta.glob('../private/linecraft-prices.txt', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const LC_PRICES = String(Object.values(files)[0] ?? '').trim();
export const LC_DATE = 'December 23, 2026';
export const LC_REV = 202612231;
/* LineCraft Cabinetry, Specification Guide 2026 plus the items only listed on the partner portal */
export function lineCraftItems() {
  const o = [],
    p2 = (v) => String(v).padStart(2, '0'),
    a = (code, name, type, w, h, d, cfg) =>
      o.push({ code, name, type, w, h, d, price: null, ...(cfg ? { cfg } : {}) });
  for (const w of [9, 12, 15, 18, 21, 24, 30, 36])
    a(`B${p2(w)}FH`, 'Base, full height door', 'basefull', w, 34.5, 24);
  for (const w of [12, 15, 18, 21, 24, 27, 30, 33, 36, 39, 42])
    a('B' + w, 'Base cabinet', 'base', w, 34.5, 24);
  a('DB30-2', 'Drawer base, 2 drawers', 'drawerbase', 30, 34.5, 24, { n: 2 });
  for (const w of [12, 15, 18, 21, 24, 27, 30, 33, 36])
    a(`DB${w}-3`, 'Drawer base, 3 drawers', 'drawerbase', w, 34.5, 24);
  for (const w of [33, 36]) a('LSB' + w, 'Lazy Susan corner base', 'corner', w, 34.5, w);
  a('BBC36-42', 'Base blind corner', 'blind', 36, 34.5, 24, { dw: 15 });
  a('BBC42-45', 'Base blind corner', 'blind', 42, 34.5, 24, { dw: 18 });
  for (const w of [30, 33, 36]) a('SB' + w, 'Sink base', 'sink', w, 34.5, 24);
  a('FSB36', 'Farm sink base', 'farmsink', 36, 34.5, 24);
  a('CSB36', 'Corner sink base', 'cornersink', 36, 34.5, 36);
  for (const w of [6, 9, 12]) a('BSR' + p2(w), 'Base spice rack', 'waste', w, 34.5, 24);
  a('BMC30', 'Base microwave cabinet', 'microbase', 30, 34.5, 24);
  a('TCK15-1', 'Base trash can cabinet, 1 can', 'waste', 15, 34.5, 24, { dr: 1 });
  a('TCK18-2', 'Base trash can cabinet, 2 cans', 'waste', 18, 34.5, 24, { dr: 1 });
  a('KD2436', 'Base knee drawer 24-36"', 'knee', 36, 5, 21);
  for (const h of [30, 36, 42])
    for (const w of [9, 12, 15, 18, 21, 24, 27, 30, 33, 36])
      a('W' + p2(w) + h, `Wall cabinet ${h}"H`, 'wall', w, h, 12);
  for (const [w, hs] of [
    [30, [12, 15, 18, 21, 24]],
    [33, [15, 18, 24]],
    [36, [12, 18, 21, 24]],
  ])
    for (const h of hs) a(`W${w}${h}`, 'Wall bridge cabinet', 'wall', w, h, 12);
  for (const w of [12, 15, 18, 21, 24, 27]) a(`W${w}18`, 'Wall stacker 18"H', 'wall', w, 18, 12);
  for (const h of [12, 18, 24]) a(`W36${h}24`, 'Refrigerator cabinet', 'wall', 36, h, 24);
  for (const h of [30, 36, 42]) a('DCW24' + h, 'Diagonal corner wall', 'wallcorner', 24, h, 24);
  for (const h of [30, 36, 42]) a('WER24' + h, 'Wall easy reach', 'wallL', 24, h, 24);
  for (const h of [30, 36, 42])
    a('WBC30' + h, 'Wall blind corner', 'wallblind', 30, h, 12, { dw: 15 });
  a('WM3018', 'Wall microwave cabinet', 'wallopen', 30, 18, 12, { n: 0 });
  for (const w of [12, 15, 18]) a('CTD' + w, 'Countertop 2 drawers 18"H', 'ctd', w, 18, 12);
  for (const w of [30, 36])
    for (const h of [15, 18]) a(`${w}${h}WR`, 'Wall wine rack', 'winerack', w, h, 12);
  for (const h of [12, 30, 36, 42])
    a(`DCW24${h}GD`, 'Diagonal corner wall, glass door', 'wallcornerglass', 24, h, 24);
  for (const h of [30, 36, 42])
    for (const w of [15, 18, 21, 24, 30, 36])
      a(`W${w}${h}GD`, `Wall, glass door ${h}"H`, 'wallglass', w, h, 12);
  for (const w of [12, 15, 18, 21, 24, 27, 30, 33, 36])
    a(`GDW${w}12`, 'Wall, glass door 12"H', 'wallglass', w, 12, 12);
  for (const w of [36, 42, 48, 60]) a('FS' + w, `Floating shelf ${w}"`, 'shelf', w, 2, 11);
  for (const w of [18, 24, 30])
    for (const h of [84, 90, 96]) a(`PC${w}${h}`, 'Pantry cabinet', 'tall', w, h, 24);
  for (const h of [84, 90, 96]) a(`OC33${h}U`, 'Oven cabinet', 'oven', 33, h, 24);
  for (const w of [24, 27, 30, 33, 36]) a(`V${w}21`, 'Vanity sink base', 'sink', w, 34.5, 21);
  for (const w of [12, 15, 18]) a(`VDB${w}-3`, 'Vanity drawer base', 'drawerbase', w, 34.5, 21);
  a('VSD3021DL', 'Vanity combo, drawers left', 'vanitycombo', 30, 34.5, 21, {
    top: [['false', 30]],
    cols: [
      ['drawer', 12],
      ['door', 18],
    ],
  });
  a('VSD3021DR', 'Vanity combo, drawers right', 'vanitycombo', 30, 34.5, 21, {
    top: [['false', 30]],
    cols: [
      ['door', 18],
      ['drawer', 12],
    ],
  });
  a('VSD3621DD', 'Vanity combo, 2 top drawers', 'vanitycombo', 36, 34.5, 21, {
    top: [
      ['drawer', 9],
      ['false', 18],
      ['drawer', 9],
    ],
    cols: [['door', 36]],
  });
  a('VSD3621DL', 'Vanity combo, drawers left', 'vanitycombo', 36, 34.5, 21, {
    top: [['false', 36]],
    cols: [
      ['drawer', 12],
      ['door', 24],
    ],
  });
  a('VSD3621DR', 'Vanity combo, drawers right', 'vanitycombo', 36, 34.5, 21, {
    top: [['false', 36]],
    cols: [
      ['door', 24],
      ['drawer', 12],
    ],
  });
  a('VSD4221D', 'Vanity combo, drawers both sides', 'vanitycombo', 42, 34.5, 21, {
    top: [['false', 42]],
    cols: [
      ['drawer', 12],
      ['door', 18],
      ['drawer', 12],
    ],
  });
  a('VSD4821D', 'Vanity combo, drawers both sides', 'vanitycombo', 48, 34.5, 21, {
    top: [['false', 48]],
    cols: [
      ['drawer', 12],
      ['door', 24],
      ['drawer', 12],
    ],
  });
  for (const w of [3, 6])
    for (const h of [42, 96]) a(`WF${w}${h}`, `Filler ${w} x ${h}`, 'filler', w, h, 0.75);
  a('DWR3', 'Dishwasher panel', 'filler', 3, 34.5, 24);
  a('BP9642', 'Back panel 96 x 42', 'backpanel', 96, 42, 0.25);
  a('RRP9624', 'Refrigerator return panel 1-1/2"', 'panel', 1.5, 96, 24);
  a('RRP9630-3/4', 'Refrigerator return panel 3/4"', 'panel', 0.75, 96, 30);
  a('BDD2430', 'Base decorative door', 'decor', 23.5, 29.25, 0.75);
  a('BDD1830', 'Base decorative door', 'decor', 17.5, 29.25, 0.75);
  for (const h of [12, 18, 30, 36, 42])
    a('WDD12' + h, 'Wall decorative door', 'decor', 11.5, h - 0.5, 0.75);
  for (const h of [84, 90, 96]) a('TDD24' + h, 'Tall decorative door', 'decor', 24, h, 0.75);
  a('POST4.5M', 'Post, modern', 'post', 4.5, 36, 4.5);
  a('POST4.5T', 'Post, traditional', 'post', 4.5, 36, 4.5);
  const x = (c, n, w, h, d) => a(c, n, 'accessory', w, h, d);
  x('TK8', 'Toe kick 8 ft', 96, 4.5, 0.25);
  x('CM', 'Crown molding, cove 3-3/4" x 8 ft', 96, 3.75, 0.875);
  x('CM4R', 'Crown molding 4-3/4" x 8 ft', 96, 4.75, 0.875);
  x('LRM8', 'Light rail molding 8 ft', 96, 2, 0.8125);
  x('BM8', 'Batten molding 8 ft', 96, 0.75, 0.375);
  x('SM8', 'Scribe molding 8 ft', 96, 0.75, 0.25);
  x('ICM8', 'Inside corner molding 8 ft', 96, 0.75, 0.75);
  x('OCM8', 'Outside corner molding 8 ft', 96, 0.75, 0.75);
  x('QR8', 'Quarter round 8 ft', 96, 0.75, 0.75);
  x('FBM8', 'Furniture base molding 8 ft', 96, 4.5, 0.75);
  for (const w of [15, 18, 21, 24, 27, 30, 33, 36])
    x('ROT' + w, `Roll out tray for ${w}" cabinet`, w - 4.125, 3.375, 21);
  x('GR30', 'Glass rack 30"', 30, 1.875, 12);
  x('GR36', 'Glass rack 36"', 36, 1.875, 12);
  x('SAMP-DO', 'Sample door', 11, 14, 0.75);
  x('TUK', 'Touch up kit', 0, 0, 0);
  x('PUTTY PEN', 'Touch-up putty pen', 0, 0, 0);
  x('TCO15-1', 'Trash can organizer only, 1 can, for B15', 10.625, 11, 21);
  x('TCO18-2', 'Trash can organizer only, 2 cans, for B18', 13.625, 11, 21);
  const m = new Map(o.map((i) => [i.code, i]));
  for (const l of LC_PRICES.split('\n')) {
    const [c, W, D, G, E, all, asm] = l.split('|'),
      i = m.get(c);
    if (!i) continue;
    if (all) i.price = +all;
    else {
      i.prices = {};
      for (const [k, v] of [
        ['SW', W],
        ['SD', D],
        ['SG', G],
        ['SE', E],
      ])
        if (v) i.prices[k] = +v;
    }
    if (+asm) i.asm = +asm;
  }
  return o;
}
