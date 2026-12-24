/* Writes a PowerPoint file (Office Open XML, ECMA-376) from a plain description of its slides. It knows
   nothing about kitchens: deck.js decides what is on the slides. Pure and unit-tested.

   Places and sizes are inches on a slide of W x H; text sizes are points. A colour is a name of INK.
   { title, author, footer, date, slides: [{ layout: 'title' | 'picture' | 'plain', shapes }] }, a shape is
   - { is: 'title', text, size?, box? }: the title of the slide; without a box it stands where its layout
     has it
   - { is: 'sub', lines: [line], box? }: the lines under the title of the first slide
   - { is: 'text', name, box, lines, at?: 't' | 'ctr' | 'b' }
   - { is: 'picture', name, alt, src: data URL, box, crop?: [left, top, right, bottom] in parts of 1 }
   - { is: 'table', name, x, y, cols: [width], rows: [{ h, cells: [cell] }], head?: the first row is one }
   line: { text, size, color?, strong?, align?: 'l' | 'r' | 'ctr' }; cell: { lines } or a swatch
   { color: '#rrggbb' } or { src: data URL }. */
import { zip } from './zip.js';

export const W = 40 / 3,
  H = 7.5;
/* The colours of the app, by their names in the theme of the file: changing the theme in PowerPoint
   changes all of them */
const INK = { ink: 'tx1', mut: 'tx2', soft: 'bg2', brass: 'accent1', paper: 'bg1' };
const THEME = {
  dk1: '17212A',
  lt1: 'FFFFFF',
  dk2: '5D6B76',
  lt2: 'EEF2F4',
  accent1: 'B8934A',
  accent2: '1D4ED8',
  accent3: '1F7A3D',
  accent4: '6B3FB0',
  accent5: 'B86A00',
  accent6: '93A3AF',
  hlink: '1D4ED8',
  folHlink: '6B3FB0',
};
const FONT = { head: 'Segoe UI Semibold', body: 'Segoe UI' };

const NS =
    'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"',
  XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n',
  REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/',
  PART = 'application/vnd.openxmlformats-officedocument.presentationml.';

/* Text that a user typed, without the characters that XML cannot hold */
export const clean = (s) =>
  String(s ?? '')
    .toWellFormed()
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '');
const esc = (s) =>
  clean(s).replace(
    /[&<>"\n\r\t]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? ' ',
  );
/* Inches in the whole units of the format */
const emu = (v) => Math.round(v * 914400);
const xfrm = ([x, y, w, h], tag = 'a') =>
  `<${tag}:xfrm><a:off x="${emu(x)}" y="${emu(y)}"/><a:ext cx="${emu(w)}" cy="${emu(h)}"/></${tag}:xfrm>`;
const fill = (color) => `<a:solidFill><a:schemeClr val="${INK[color]}"/></a:solidFill>`;

const para = ({ text, size, color, strong, align }) => {
  const look = `lang="en-US"${size ? ` sz="${Math.round(size * 100)}"` : ''}`,
    inner = `${color ? fill(color) : ''}${strong ? '<a:latin typeface="+mj-lt"/>' : ''}`;
  return `<a:p>${align ? `<a:pPr algn="${align}"/>` : ''}${
    clean(text) ? `<a:r><a:rPr ${look}>${inner}</a:rPr><a:t>${esc(text)}</a:t></a:r>` : ''
  }<a:endParaRPr ${look}/></a:p>`;
};
const body = (lines, props = '<a:bodyPr/>') =>
  `${props}<a:lstStyle/>${(lines.length ? lines : [{ text: '' }]).map(para).join('')}`;
const flat = (at = 't') =>
  `<a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="${at}"><a:noAutofit/></a:bodyPr>`;

/* ----- What stands on a slide. `media(src)` gives the id of a picture on this slide. ----- */
const placeholder = (id, name, kind, box, lines) =>
  `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph ${kind}/></p:nvPr></p:nvSpPr><p:spPr>${box ? xfrm(box) : ''}</p:spPr><p:txBody>${body(lines)}</p:txBody></p:sp>`;
/* PowerPoint draws a black line where a cell says nothing about one */
const none = (side) => `<a:${side} w="0"><a:noFill/></a:${side}>`;
const line = (side, color, width) =>
  `<a:${side} w="${Math.round(width * 12700)}" cap="flat" cmpd="sng" algn="ctr">${
    color === 'thin'
      ? '<a:solidFill><a:schemeClr val="bg2"><a:lumMod val="90000"/></a:schemeClr></a:solidFill>'
      : fill(color)
  }<a:prstDash val="solid"/></a:${side}>`;
const SHAPES = {
  title: (s, id, layout) =>
    placeholder(id, 'Title', `type="${layout === 'title' ? 'ctrTitle' : 'title'}"`, s.box, [
      { text: s.text, size: s.size },
    ]),
  sub: (s, id) => placeholder(id, 'Subtitle', 'type="subTitle" idx="1"', s.box, s.lines),
  text: (s, id) =>
    `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${esc(s.name)}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr>${xfrm(s.box)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody>${body(s.lines, flat(s.at))}</p:txBody></p:sp>`,
  picture(s, id, _layout, media) {
    const [l, t, r, b] = (s.crop ?? [0, 0, 0, 0]).map((v) => Math.round(v * 1e5));
    return `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="${esc(s.name)}" descr="${esc(s.alt)}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${media(s.src)}"/>${l || t || r || b ? `<a:srcRect l="${l}" t="${t}" r="${r}" b="${b}"/>` : ''}<a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${xfrm(s.box)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
  },
  table(s, id, _layout, media) {
    const w = s.cols.reduce((a, c) => a + c, 0),
      h = s.rows.reduce((a, r) => a + r.h, 0);
    const cell = (c) => {
      const swatch = c.color || c.src;
      return `<a:tc><a:txBody>${body(c.lines ?? [{ text: '', size: 8 }])}</a:txBody><a:tcPr marL="${swatch ? 0 : 91440}" marR="${swatch ? 0 : 91440}" marT="27432" marB="27432" anchor="ctr">${none('lnL')}${none('lnR')}${
        /* the white lines around a swatch keep it away from the next one */
        swatch
          ? line('lnT', 'paper', 5) + line('lnB', 'paper', 5)
          : none('lnT') + line('lnB', 'thin', 0.75)
      }${
        c.src
          ? `<a:blipFill><a:blip r:embed="${media(c.src)}"/><a:stretch><a:fillRect/></a:stretch></a:blipFill>`
          : c.color
            ? `<a:solidFill><a:srgbClr val="${c.color.slice(1).toUpperCase()}"/></a:solidFill>`
            : '<a:noFill/>'
      }</a:tcPr></a:tc>`;
    };
    return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="${esc(s.name)}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>${xfrm([s.x, s.y, w, h], 'p')}<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr${s.head ? ' firstRow="1"' : ''}/><a:tblGrid>${s.cols.map((c) => `<a:gridCol w="${emu(c)}"/>`).join('')}</a:tblGrid>${s.rows.map((r) => `<a:tr h="${emu(r.h)}">${r.cells.map(cell).join('')}</a:tr>`).join('')}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;
  },
};
const tree = (shapes) =>
  `<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${shapes}</p:spTree>`;

/* ----- The master and its three layouts: where titles stand, and the small line at the bottom ----- */
export const LAYOUTS = {
  title: {
    name: 'Title',
    type: 'title',
    title: { box: [0.6, 5.2, 8, 0.95], size: 36, at: 'b' },
    sub: [0.6, 6.25, 8, 0.8],
  },
  picture: {
    name: 'Large picture',
    type: 'titleOnly',
    title: { box: [0.6, 6.78, 7.4, 0.6], size: 20, at: 'ctr' },
    foot: [8.4, 6.78, W - 9, 0.6],
  },
  plain: {
    name: 'Title and drawing',
    type: 'titleOnly',
    title: { box: [0.6, 0.35, W - 1.2, 0.65], size: 28, at: 'ctr' },
    foot: [5.2, 7.03, W - 5.8, 0.25],
  },
};
const frame = (id, name, kind, { box, size, at }, prompt) =>
  `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph ${kind}/></p:nvPr></p:nvSpPr><p:spPr>${xfrm(box)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr vert="horz" wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="${at}"><a:normAutofit/></a:bodyPr><a:lstStyle><a:lvl1pPr marL="0" indent="0" algn="l"><a:buNone/><a:defRPr sz="${size * 100}"/></a:lvl1pPr></a:lstStyle><a:p><a:r><a:rPr lang="en-US"/><a:t>${prompt}</a:t></a:r></a:p></p:txBody></p:sp>`;
const foot = (box, text) =>
  `<p:sp><p:nvSpPr><p:cNvPr id="9" name="Footer line"/><p:cNvSpPr txBox="1"/><p:nvPr userDrawn="1"/></p:nvSpPr><p:spPr>${xfrm(box)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody>${flat('ctr')}<a:lstStyle/><a:p><a:pPr algn="r"/><a:r><a:rPr lang="en-US" sz="1000">${fill('mut')}</a:rPr><a:t>${text ? `${esc(text)}   ` : ''}</a:t></a:r><a:fld id="{5B1F0C52-7A53-4C0E-9B7E-2D6C1A0F4E11}" type="slidenum"><a:rPr lang="en-US" sz="1000">${fill('mut')}</a:rPr><a:t>\u2039#\u203a</a:t></a:fld><a:endParaRPr lang="en-US" sz="1000"/></a:p></p:txBody></p:sp>`;
const layoutXml = (l, text) =>
  `${XML}<p:sldLayout ${NS} type="${l.type}" preserve="1"><p:cSld name="${l.name}">${tree(
    frame(
      2,
      'Title',
      `type="${l.sub ? 'ctrTitle' : 'title'}"`,
      l.title,
      'Click to edit the title',
    ) +
      (l.sub
        ? frame(
            3,
            'Subtitle',
            'type="subTitle" idx="1"',
            { box: l.sub, size: 16, at: 't' },
            'Click to edit the text',
          )
        : '') +
      (l.foot ? foot(l.foot, text) : ''),
  )}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;
const levels = (size, font, color) =>
  Array.from(
    { length: 9 },
    (_, n) =>
      `<a:lvl${n + 1}pPr marL="${n * 457200}" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:defRPr sz="${size * 100}" kern="1200">${fill(color)}<a:latin typeface="+${font}-lt"/><a:ea typeface="+${font}-ea"/><a:cs typeface="+${font}-cs"/></a:defRPr></a:lvl${n + 1}pPr>`,
  ).join('');
const masterXml = (n) =>
  `${XML}<p:sldMaster ${NS}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg>${tree(
    frame(2, 'Title', 'type="title"', LAYOUTS.plain.title, 'Click to edit the title') +
      frame(
        3,
        'Text',
        'type="body" idx="1"',
        { box: [0.6, 1.2, W - 1.2, 5.6], size: 16, at: 't' },
        'Click to edit the text',
      ),
  )}</p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst>${Array.from({ length: n }, (_, k) => `<p:sldLayoutId id="${2147483649 + k}" r:id="rId${k + 1}"/>`).join('')}</p:sldLayoutIdLst><p:txStyles><p:titleStyle>${levels(28, 'mj', 'ink')}</p:titleStyle><p:bodyStyle>${levels(16, 'mn', 'ink')}</p:bodyStyle><p:otherStyle>${levels(14, 'mn', 'ink')}</p:otherStyle></p:txStyles></p:sldMaster>`;
const PH = '<a:schemeClr val="phClr"/>',
  three = (s) => s.repeat(3),
  fonts = (tag, name) =>
    `<a:${tag}><a:latin typeface="${name}"/><a:ea typeface=""/><a:cs typeface=""/></a:${tag}>`;
const themeXml = () =>
  `${XML}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Cabinet Studio"><a:themeElements><a:clrScheme name="Cabinet Studio">${Object.entries(
    THEME,
  )
    .map(([k, v]) => `<a:${k}><a:srgbClr val="${v}"/></a:${k}>`)
    .join(
      '',
    )}</a:clrScheme><a:fontScheme name="Cabinet Studio">${fonts('majorFont', FONT.head)}${fonts('minorFont', FONT.body)}</a:fontScheme><a:fmtScheme name="Cabinet Studio"><a:fillStyleLst>${three(`<a:solidFill>${PH}</a:solidFill>`)}</a:fillStyleLst><a:lnStyleLst>${[6350, 12700, 19050].map((w) => `<a:ln w="${w}" cap="flat" cmpd="sng" algn="ctr"><a:solidFill>${PH}</a:solidFill><a:prstDash val="solid"/></a:ln>`).join('')}</a:lnStyleLst><a:effectStyleLst>${three('<a:effectStyle><a:effectLst/></a:effectStyle>')}</a:effectStyleLst><a:bgFillStyleLst>${three(`<a:solidFill>${PH}</a:solidFill>`)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>`;

/* ----- The file ----- */
const rels = (list) =>
  `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list
    .map(
      ([type, target], n) =>
        `<Relationship Id="rId${n + 1}" Type="${type.includes(':') ? type : REL + type}" Target="${target}"/>`,
    )
    .join('')}</Relationships>`;
function bytesOf(src) {
  const m = /^data:image\/(png|jpeg);base64,(.+)$/.exec(src);
  if (!m) throw new Error('Only PNG and JPEG pictures can be on a slide.');
  return { ext: m[1], bytes: Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0)) };
}

/* Every file inside the presentation: [{ name, data }] */
export function parts({ title, author, footer = '', date, slides }) {
  const layouts = Object.keys(LAYOUTS),
    pictures = new Map(),
    files = [];
  const slideXml = ({ layout, shapes }) => {
    const mine = [['slideLayout', `../slideLayouts/slideLayout${layouts.indexOf(layout) + 1}.xml`]],
      media = (src) => {
        if (!pictures.has(src)) {
          const { ext, bytes } = bytesOf(src);
          pictures.set(src, { name: `image${pictures.size + 1}.${ext}`, bytes });
        }
        const to = `../media/${pictures.get(src).name}`;
        let n = mine.findIndex((r) => r[1] === to);
        if (n < 0) n = mine.push(['image', to]) - 1;
        return `rId${n + 1}`;
      },
      xml = `${XML}<p:sld ${NS}><p:cSld>${tree(shapes.map((s, n) => SHAPES[s.is](s, n + 2, layout, media)).join(''))}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
    return [xml, rels(mine)];
  };
  slides.forEach((s, n) => {
    const [xml, links] = slideXml(s);
    files.push(
      { name: `ppt/slides/slide${n + 1}.xml`, data: xml },
      { name: `ppt/slides/_rels/slide${n + 1}.xml.rels`, data: links },
    );
  });
  layouts.forEach((k, n) => {
    files.push(
      {
        name: `ppt/slideLayouts/slideLayout${n + 1}.xml`,
        data: layoutXml(LAYOUTS[k], footer),
      },
      {
        name: `ppt/slideLayouts/_rels/slideLayout${n + 1}.xml.rels`,
        data: rels([['slideMaster', '../slideMasters/slideMaster1.xml']]),
      },
    );
  });
  for (const { name, bytes } of pictures.values())
    files.push({ name: `ppt/media/${name}`, data: bytes });
  const at = date.toISOString().replace(/\.\d+/, ''),
    type = (name, kind) => `<Override PartName="/${name}" ContentType="${kind}"/>`;
  return [
    {
      name: '[Content_Types].xml',
      data: `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/>${[
        type('ppt/presentation.xml', PART + 'presentation.main+xml'),
        type('ppt/slideMasters/slideMaster1.xml', PART + 'slideMaster+xml'),
        ...layouts.map((_, n) =>
          type(`ppt/slideLayouts/slideLayout${n + 1}.xml`, PART + 'slideLayout+xml'),
        ),
        ...slides.map((_, n) => type(`ppt/slides/slide${n + 1}.xml`, PART + 'slide+xml')),
        type('ppt/theme/theme1.xml', 'application/vnd.openxmlformats-officedocument.theme+xml'),
        type('docProps/core.xml', 'application/vnd.openxmlformats-package.core-properties+xml'),
        type(
          'docProps/app.xml',
          'application/vnd.openxmlformats-officedocument.extended-properties+xml',
        ),
      ].join('')}</Types>`,
    },
    {
      name: '_rels/.rels',
      data: rels([
        ['officeDocument', 'ppt/presentation.xml'],
        [
          'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties',
          'docProps/core.xml',
        ],
        ['extended-properties', 'docProps/app.xml'],
      ]),
    },
    {
      name: 'docProps/core.xml',
      data: `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(title)}</dc:title><dc:creator>${esc(author)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${at}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${at}</dcterms:modified></cp:coreProperties>`,
    },
    {
      name: 'docProps/app.xml',
      data: `${XML}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Cabinet Studio</Application><Slides>${slides.length}</Slides></Properties>`,
    },
    {
      name: 'ppt/presentation.xml',
      data: `${XML}<p:presentation ${NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slides.map((_, n) => `<p:sldId id="${256 + n}" r:id="rId${n + 3}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${emu(W)}" cy="${emu(H)}"/><p:notesSz cx="6858000" cy="9144000"/><p:defaultTextStyle>${levels(14, 'mn', 'ink')}</p:defaultTextStyle></p:presentation>`,
    },
    {
      name: 'ppt/_rels/presentation.xml.rels',
      data: rels([
        ['slideMaster', 'slideMasters/slideMaster1.xml'],
        ['theme', 'theme/theme1.xml'],
        ...slides.map((_, n) => ['slide', `slides/slide${n + 1}.xml`]),
      ]),
    },
    { name: 'ppt/slideMasters/slideMaster1.xml', data: masterXml(layouts.length) },
    {
      name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels',
      data: rels([
        ...layouts.map((_, n) => ['slideLayout', `../slideLayouts/slideLayout${n + 1}.xml`]),
        ['theme', '../theme/theme1.xml'],
      ]),
    },
    { name: 'ppt/theme/theme1.xml', data: themeXml() },
    ...files,
  ];
}

export const pptx = (deck) => zip(parts(deck), deck.date);
