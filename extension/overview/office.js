// Word, Excel and PDF files: copies to hand in, templates to fill in, and reading them back.
// A copy is described once ({ name, project, intro, sections }) and written in any format. A template is such a copy with a mark in it.
(() => {
const { el, plainBtn, count, renderPaged, fmtNum: fmt } = window.OverviewUI;
const { KINDS, OUTSIDE, kindOn, wordsOf, std, own, ownLabel, stdLabel } = window.Chain;
const Kit = window.Kit;
const { nameOf, title, short, textOf, relId, select, field, dialog, andList } = Kit;
const told = message => Object.assign(new Error(message), { told: true });   // a message that can be shown as it is

/* The libraries in vendor/ are read the first time a file needs them. */
const loaded = new Map();
function lib(file, name) {
  if (!loaded.has(file)) loaded.set(file, new Promise((done, no) => {
    const s = el('script', { src: 'vendor/' + file, onload: () => done(window[name]), onerror: () => { loaded.delete(file); s.remove(); no(told('Part of the extension is missing. Install it again, then try once more.')); } });
    document.head.append(s);
  }));
  return loaded.get(file);
}
const zipLib = () => lib('fflate.min.js', 'fflate');
const bytesOf = async file => new Uint8Array(await (await fetch('vendor/' + file)).arrayBuffer());

/* ---------- what goes in a copy ---------- */
const RTL = /[\p{Script=Arabic}\p{Script=Hebrew}]/u, LETTER = /\p{L}/u;
const isRtl = t => { for (const c of String(t)) if (LETTER.test(c)) return RTL.test(c); return false; };   // the first letter decides, as in Word
/* A cell is a text, or runs of text when some of its words are marked. */
const cellText = v => (v == null ? '' : Array.isArray(v) ? v.map(r => r.t).join('') : String(v)).replace(/\r\n?/g, '\n').trim();
const today = () => new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
/* Rich text as a list of { kind: 'p' | 'li' | 'h' | 'table', runs: [{ t, b, i }] or head and rows }. */
function blocks(html) {
  const out = [], root = new DOMParser().parseFromString(html, 'text/html').body;
  let now = null;
  const start = (kind, more) => { now = { kind, runs: [], ...more }; out.push(now); };
  const walk = (n, how) => {
    if (n.nodeType === 3) { const t = n.nodeValue.replace(/\s+/g, ' '); if (t.trim() || now?.runs.length) { if (!now) start('p'); now.runs.push({ t, ...how }); } return; }
    if (n.nodeType !== 1 || /^(SCRIPT|STYLE)$/.test(n.tagName)) return;
    if (n.tagName === 'TABLE') { const rows = [...n.rows].map(r => [...r.cells].map(c => cellText(connector.plain(c.innerHTML)))); if (rows.length) out.push({ kind: 'table', head: rows[0], rows: rows.slice(1) }); now = null; return; }
    if (n.tagName === 'BR') { now?.runs.push({ t: '\n' }); return; }
    const block = /^(P|DIV|LI|H[1-6]|BLOCKQUOTE|UL|OL)$/.test(n.tagName);
    if (block) { now = null; if (n.tagName === 'LI') start('li', { nth: n.parentElement?.tagName === 'OL' ? [...n.parentElement.children].indexOf(n) + 1 : 0 }); else if (/^H/.test(n.tagName)) start('h'); }
    for (const k of n.childNodes) walk(k, { b: how.b || /^(B|STRONG|TH|H[1-6])$/.test(n.tagName), i: how.i || /^(I|EM)$/.test(n.tagName) });
    if (block) now = null;
  };
  walk(root, {});
  return out.filter(b => b.kind === 'table' || b.runs.some(r => r.t.trim()));
}
const paragraphs = text => cellText(text).split(/\n+/).filter(Boolean).map(t => ({ kind: 'p', runs: [{ t }] }));
const tableOf = s => ({ kind: 'table', head: (s.head ?? []).map(cellText), rows: s.rows ?? [], ...s.table });
/* Everything in one section, in the order it is read. */
const partsOf = s => [...paragraphs(s.text), ...(s.html ? blocks(s.html) : []), ...(s.head?.length ? [tableOf(s)] : []), ...(s.pictures ?? []).map(p => ({ kind: 'picture', ...p }))];
const isWide = doc => doc.landscape ?? doc.sections.some(s => (s.head?.length ?? 0) > 5);

/* How wide each column wants to be, counted in letters: room for its longest word, and more for long text. */
function wishes(head, rows, most = head.length > 5 ? 34 : 60) {
  return head.map((h, i) => {
    const cells = rows.slice(0, 400).map(r => cellText(r[i])), word = t => Math.max(0, ...t.split(/\s+/).map(w => w.length)), long = cells.map(t => t.length).sort((a, b) => a - b)[Math.floor(cells.length * .85)] ?? 0;
    const least = Math.max(4, Math.min(22, Math.max(word(h) * 1.4, ...cells.map(word)))) + 3; return { least, want: Math.max(least, Math.min(most, Math.max(long, Math.min(h.length, 14)) + 3)) };
  });
}
/* The same as shares of the page width. What is left after the longest words goes to the columns that hold the most text, so a column that is mostly empty stays narrow. */
function shares(head, rows, letters) {
  const whole = wishes(head, rows, Infinity).map(c => c.want), sum = whole.reduce((a, b) => a + b, 0); if (sum <= letters) return whole.map(n => n / sum);   // every cell fits on one line
  const some = rows.slice(0, 400), least = wishes(head, rows).map(c => c.least), mean = head.map((_, i) => some.reduce((n, r) => n + Math.min(400, cellText(r[i]).length), 0) / Math.max(1, some.length));
  const need = least.map((l, i) => Math.max(0, mean[i] - l)), extra = need.reduce((a, b) => a + b, 0), free = Math.max(0, letters - least.reduce((a, b) => a + b, 0));
  const size = least.map((l, i) => l + (extra ? free * need[i] / extra : free / least.length)), all = size.reduce((a, b) => a + b, 0);
  return size.map(n => n / all);
}

/* A picture as the bytes of a PNG, with its size. An SVG is drawn at twice its size so it prints sharp. */
async function raster(src) {
  const img = new Image(); img.src = src; await img.decode();
  const w = img.naturalWidth || 800, h = img.naturalHeight || 600, k = Math.min(/^data:image\/svg/.test(src) ? 2 : 1, 8000 / w, 8000 / h, Math.sqrt(4e7 / (w * h))), c = el('canvas', { width: Math.round(w * k), height: Math.round(h * k) }), pen = c.getContext('2d');
  pen.fillStyle = '#fff'; pen.fillRect(0, 0, c.width, c.height); pen.drawImage(img, 0, 0, c.width, c.height);   // a dark picture without a background would vanish on paper
  const blob = await new Promise(done => c.toBlob(done, 'image/png'));
  if (!blob) throw told('One of the pictures is too big for the file.');
  return { bytes: new Uint8Array(await blob.arrayBuffer()), w, h };
}

/* ---------- Office files are a zip of XML ---------- */
const xml = t => String(t ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const TOP = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', OD = 'http://schemas.openxmlformats.org', REL = OD + '/officeDocument/2006/relationships';
const rels = list => `${TOP}<Relationships xmlns="${OD}/package/2006/relationships">${list.map(([id, type, target]) => `<Relationship Id="${id}" Type="${type}" Target="${target}"/>`).join('')}</Relationships>`;
/* parts: { path: text or bytes }, types: [[path, content type]], main: the path of the document itself. stamp: { name: value } kept inside the file. */
async function pack(doc, parts, types, main, stamp) {
  const { zipSync, strToU8 } = await zipLib(), now = new Date().toISOString().slice(0, 19) + 'Z', all = {
    '[Content_Types].xml': `${TOP}<Types xmlns="${OD}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>${[...types, ['docProps/core.xml', 'application/vnd.openxmlformats-package.core-properties+xml'], ...(stamp ? [['docProps/custom.xml', 'application/vnd.openxmlformats-officedocument.custom-properties+xml']] : [])].map(([p, t]) => `<Override PartName="/${p}" ContentType="${t}"/>`).join('')}</Types>`,
    '_rels/.rels': rels([['rId1', REL + '/officeDocument', main], ['rId2', OD + '/package/2006/relationships/metadata/core-properties', 'docProps/core.xml'], ...(stamp ? [['rId3', REL + '/custom-properties', 'docProps/custom.xml']] : [])]),
    'docProps/core.xml': `${TOP}<cp:coreProperties xmlns:cp="${OD}/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xml(doc.name)}</dc:title><dc:subject>${xml(doc.project)}</dc:subject><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`,
    ...(stamp ? { 'docProps/custom.xml': `${TOP}<Properties xmlns="${OD}/officeDocument/2006/custom-properties" xmlns:vt="${OD}/officeDocument/2006/docPropsVTypes">${Object.entries(stamp).map(([k, v], i) => `<property fmtid="{D5CDD505-2E9C-101B-9397-08002B2CF9AE}" pid="${i + 2}" name="${k}"><vt:lpwstr>${xml(v)}</vt:lpwstr></property>`).join('')}</Properties>` } : {}),
    ...parts };
  return zipSync(Object.fromEntries(Object.entries(all).map(([k, v]) => [k, typeof v === 'string' ? strToU8(v) : v])), { level: 6 });
}

/* ---------- Word ---------- */
const W = `xmlns:w="${OD}/wordprocessingml/2006/main" xmlns:r="${REL}" xmlns:wp="${OD}/drawingml/2006/wordprocessingDrawing" xmlns:a="${OD}/drawingml/2006/main" xmlns:pic="${OD}/drawingml/2006/picture"`;
function wordRun({ t, b, i, s }) {
  const how = (b ? '<w:b/><w:bCs/>' : '') + (i ? '<w:i/><w:iCs/>' : '') + (s ? '<w:strike/>' : '') + (RTL.test(t) ? '<w:rtl/>' : '');
  return String(t).split('\n').map((line, n) => `<w:r>${how ? `<w:rPr>${how}</w:rPr>` : ''}${n ? '<w:br/>' : ''}<w:t xml:space="preserve">${xml(line)}</w:t></w:r>`).join('');
}
/* list and indent sit on either side of the reading direction, because Word refuses a file with its settings in another order. */
const wordP = (runs, style, { list = '', indent = '' } = {}) => `<w:p><w:pPr><w:pStyle w:val="${style}"/>${list}${isRtl(runs.map(r => r.t).join('')) ? '<w:bidi/>' : ''}${indent}</w:pPr>${runs.map(wordRun).join('')}</w:p>`;
function wordTable({ head, rows, soft, blank = 0 }, width) {
  const share = shares(head, rows, width / 95), w = share.map(s => Math.floor(s * width)), rtl = rows.slice(0, 20).flat().filter(isRtl).length > rows.slice(0, 20).flat().filter(Boolean).length / 2;
  const cell = (v, i, style) => `<w:tc><w:tcPr><w:tcW w:w="${w[i]}" w:type="dxa"/></w:tcPr>${wordP(Array.isArray(v) ? v : [{ t: cellText(v) }], style)}</w:tc>`;
  const row = (cells, style, how = '') => `<w:tr><w:trPr><w:cantSplit/>${how}</w:trPr>${head.map((_, i) => cell(cells[i], i, style)).join('')}</w:tr>`;
  return `<w:tbl><w:tblPr><w:tblStyle w:val="ProjectTable"/>${rtl ? '<w:bidiVisual/>' : ''}<w:tblW w:w="${w.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblLook w:val="0020" w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="1" w:noVBand="1"/></w:tblPr><w:tblGrid>${w.map(n => `<w:gridCol w:w="${n}"/>`).join('')}</w:tblGrid>${row(head, 'CellHead', '<w:tblHeader/>')}${rows.map((r, n) => row(r, n === soft ? 'CellExample' : 'Cell')).join('')}${Array.from({ length: blank }, () => row([], 'Cell', '<w:trHeight w:val="560" w:hRule="atLeast"/>')).join('')}</w:tbl>${wordP([{ t: '' }], 'Cell')}`;
}
const WORD_STYLES = (() => {
  const font = '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Arial"/>';
  const style = (id, name, size, { b, i, color, before = 0, after = 0, next, level, keep, base = 'Normal' } = {}) => `<w:style w:type="paragraph" w:styleId="${id}"${/^(Cell|Quiet)/.test(id) ? ' w:customStyle="1"' : ''}><w:name w:val="${name}"/><w:basedOn w:val="${base}"/>${next ? `<w:next w:val="${next}"/>` : ''}<w:qFormat/><w:pPr>${keep ? '<w:keepNext/>' : ''}<w:spacing w:before="${before}" w:after="${after}"/>${level != null ? `<w:outlineLvl w:val="${level}"/>` : ''}</w:pPr><w:rPr>${b ? '<w:b/><w:bCs/>' : ''}${i ? '<w:i/><w:iCs/>' : ''}${color ? `<w:color w:val="${color}"/>` : ''}<w:sz w:val="${size * 2}"/><w:szCs w:val="${size * 2}"/></w:rPr></w:style>`;
  const line = (n, color) => `<w:${n} w:val="single" w:sz="4" w:space="0" w:color="${color}"/>`;
  return `${TOP}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr>${font}<w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-US" w:bidi="ur-PK"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style><w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
${style('Title', 'Title', 24, { b: 1, after: 60, next: 'Subtitle' })}${style('Subtitle', 'Subtitle', 12, { color: '595959', after: 240, next: 'Normal' })}${style('Heading1', 'heading 1', 15, { b: 1, before: 320, after: 120, next: 'Normal', level: 0, keep: 1 })}${style('Heading2', 'heading 2', 12, { b: 1, before: 200, after: 80, next: 'Normal', level: 1, keep: 1 })}${style('Caption', 'caption', 10, { color: '595959', after: 200 })}${style('Quiet', 'Quiet note', 10, { color: '595959', after: 80 })}${style('Footer', 'footer', 9, { color: '595959' })}
${style('Cell', 'Table text', 9.5, { before: 40, after: 40 })}${style('CellHead', 'Table heading', 9.5, { b: 1, base: 'Cell', before: 40, after: 40, keep: 1 })}${style('CellExample', 'Table example', 9.5, { i: 1, color: '6B6B6B', base: 'Cell', before: 40, after: 40 })}
<w:style w:type="table" w:customStyle="1" w:styleId="ProjectTable"><w:name w:val="Project table"/><w:basedOn w:val="TableNormal"/><w:tblPr><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(n => line(n, 'A6A6A6')).join('')}</w:tblBorders><w:tblCellMar><w:left w:w="90" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblStylePr w:type="firstRow"><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="E8E8E8"/><w:vAlign w:val="bottom"/></w:tcPr></w:tblStylePr></w:style></w:styles>`;
})();
const WORD_LISTS = `${TOP}<w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/><w:lvlText w:val="\u2022"/><w:pPr><w:ind w:left="400" w:hanging="240"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;
async function toWord(doc) {
  /* In a file with parts, only a part with a wide table lies on its side, as in the PDF. */
  const wideAt = i => { const n = doc.sections.findIndex((s, k) => k > i && s.part); return isWide({ sections: doc.sections.slice(i, n < 0 ? undefined : n) }); };
  const sheet = wide => `<w:sectPr><w:footerReference w:type="default" r:id="${wide ? 'rId4' : 'rId3'}"/><w:pgSz ${wide ? 'w:w="16838" w:h="11906" w:orient="landscape"' : 'w:w="11906" w:h="16838"'}/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>`;
  let wide = doc.sections.some(s => s.part) ? doc.landscape ?? false : isWide(doc), width = wide ? 14570 : 9638;
  const pics = [], body = [wordP([{ t: doc.name }], 'Title'), wordP([{ t: [doc.project, today()].filter(Boolean).join(', ') }], 'Subtitle'), ...paragraphs(doc.intro).map(p => wordP(p.runs, 'Normal'))];
  const parts = doc.sections.filter(s => s.part); if (parts.length) body.push(wordP([{ t: 'Contents' }], 'Heading2'), ...parts.map(s => wordP([{ t: s.part }], 'Normal')));
  for (const [i, s] of doc.sections.entries()) {
    if (s.part) {
      const next = doc.landscape ?? wideAt(i), turn = next !== wide, head = wordP([{ t: s.part }], 'Heading1');
      if (turn) { body.push(`<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/>${sheet(wide)}</w:pPr></w:p>`); wide = next; width = wide ? 14570 : 9638; }   // the last line of a section holds the shape of its pages
      body.push(turn ? head : head.replace('<w:pStyle w:val="Heading1"/>', '<w:pStyle w:val="Heading1"/><w:pageBreakBefore/>'));
    }
    if (s.title && s.title !== part(doc, i) && (doc.sections.length > 1 || s.title !== doc.name)) body.push(wordP([{ t: s.title }], parts.length ? 'Heading2' : 'Heading1'));
    const bits = partsOf(s);
    for (const [k, p] of bits.entries()) {
      if (p.kind === 'table') body.push(wordTable(p, width), ...(p.after ? [wordP([{ t: p.after }], 'Quiet')] : []));
      else if (p.kind === 'picture') {
        const { bytes, w, h } = await raster(p.src), n = pics.push(bytes), most = width * 635, k = Math.min(9525, most / w, (wide ? 5.2e6 : 7.6e6) / h), cx = Math.round(w * k), cy = Math.round(h * k);
        body.push(`<w:p><w:pPr><w:keepNext/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Picture ${n}" descr="${xml(p.words)}"/><a:graphic><a:graphicData uri="${OD}/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="Picture ${n}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="pic${n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`, wordP([{ t: p.words ?? '' }], 'Caption'));
      } else if (p.kind === 'li') body.push(wordP(p.nth ? [{ t: `${p.nth}. ` }, ...p.runs] : p.runs, 'Normal', p.nth ? { indent: '<w:ind w:left="400" w:hanging="240"/>' } : { list: '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>' }));
      else body.push(wordP(p.runs, p.kind === 'h' ? 'Heading2' : p.quiet ? 'Quiet' : 'Normal', bits[k + 1]?.kind === 'table' ? { list: '<w:keepNext/>' } : {}));   // the line above a table stays with it
    }
  }
  const page = sheet(wide);
  const auto = f => `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${f} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`, say = t => `<w:r><w:t xml:space="preserve">${xml(t)}</w:t></w:r>`;
  const type = t => `application/vnd.openxmlformats-officedocument.wordprocessingml.${t}+xml`;
  return pack(doc, {
    'word/document.xml': `${TOP}<w:document ${W}><w:body>${body.join('')}${page}</w:body></w:document>`, 'word/styles.xml': WORD_STYLES, 'word/numbering.xml': WORD_LISTS,
    ...Object.fromEntries([9638, 14570].map((end, i) => [`word/footer${i + 1}.xml`, `${TOP}<w:ftr ${W}><w:p><w:pPr><w:pStyle w:val="Footer"/><w:tabs><w:tab w:val="right" w:pos="${end}"/></w:tabs></w:pPr>${say(doc.project ?? '')}<w:r><w:tab/></w:r>${say('Page ')}${auto('PAGE')}${say(' of ')}${auto('NUMPAGES')}</w:p></w:ftr>`])),   // the page number stands at the edge of upright and of wide pages
    'word/_rels/document.xml.rels': rels([['rId1', REL + '/styles', 'styles.xml'], ['rId2', REL + '/numbering', 'numbering.xml'], ['rId3', REL + '/footer', 'footer1.xml'], ['rId4', REL + '/footer', 'footer2.xml'], ...pics.map((_, i) => [`pic${i + 1}`, REL + '/image', `media/picture${i + 1}.png`])]),
    ...Object.fromEntries(pics.map((b, i) => [`word/media/picture${i + 1}.png`, b])),
  }, [['word/document.xml', type('document.main')], ['word/styles.xml', type('styles')], ['word/numbering.xml', type('numbering')], ['word/footer1.xml', type('footer')], ['word/footer2.xml', type('footer')]], 'word/document.xml', doc.stamp);
}

/* ---------- Excel ---------- */
const X = `xmlns="${OD}/spreadsheetml/2006/main" xmlns:r="${REL}"`;
const letter = i => (i >= 26 ? letter(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + i % 26);
/* The looks a cell can have, by its place in the list. Text cells are marked as text, so that Excel leaves 1.10 and 3-4 alone. */
const LOOK = { plain: 0, head: 1, text: 2, number: 3, title: 4, quiet: 5, example: 6, room: 7 };
const EXCEL_STYLES = `${TOP}<styleSheet ${X}><fonts count="5"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="16"/><name val="Calibri"/></font><font><sz val="11"/><color rgb="FF595959"/><name val="Calibri"/></font><font><i/><sz val="11"/><color rgb="FF6B6B6B"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8E8E8"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${['left', 'right', 'top', 'bottom'].map(s => `<${s} style="thin"><color rgb="FFBFBFBF"/></${s}>`).join('')}<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="8">${[[0, 0, 0, 0, 0], [49, 1, 2, 1, 1], [49, 0, 0, 1, 1], [0, 0, 0, 1, 1], [49, 2, 0, 0, 0], [49, 3, 0, 0, 0], [49, 4, 0, 1, 1], [49, 0, 0, 0, 1]].map(([n, f, l, b, wrap]) => `<xf numFmtId="${n}" fontId="${f}" fillId="${l}" borderId="${b}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"${wrap ? ' applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>' : '/>'}`).join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
/* top: lines above the heading row. picks: { column: [choices] } for a list to pick from. */
function sheetXml({ top = [], head = [], rows = [], picks = [], soft, blank = 0 }, wide, first) {
  const at = top.length + 1, cell = (v, r, c, look) => { const ref = letter(c) + r; return typeof v === 'number' && Number.isFinite(v) ? `<c r="${ref}" s="${LOOK.number}"><v>${v}</v></c>` : cellText(v) ? `<c r="${ref}" s="${look}" t="inlineStr"><is><t xml:space="preserve">${xml(cellText(v).slice(0, 32000))}</t></is></c>` : `<c r="${ref}" s="${look}"/>`; };
  const body = [...top.map((t, i) => `<row r="${i + 1}"${i ? '' : ' ht="24" customHeight="1"'}>${cell(t, i + 1, 0, i ? LOOK.quiet : LOOK.title)}</row>`)];
  if (head.length) body.push(`<row r="${at}">${head.map((h, c) => cell(h, at, c, LOOK.head)).join('')}</row>`);
  rows.forEach((r, i) => body.push(`<row r="${at + 1 + i}">${head.map((_, c) => cell(r[c], at + 1 + i, c, i === soft ? LOOK.example : LOOK.text)).join('')}</row>`));
  for (let i = 0; i < blank; i++) { const r = at + 1 + rows.length + i; body.push(`<row r="${r}">${head.map((_, c) => cell('', r, c, LOOK.text)).join('')}</row>`); }
  const w = wishes(head, rows), last = at + rows.length, area = `A${at}:${letter(Math.max(0, head.length - 1))}${last}`;
  return `${TOP}<worksheet ${X}><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"${first ? ' tabSelected="1"' : ''}>${head.length ? `<pane ySplit="${at}" topLeftCell="A${at + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${at + 1 + (soft == null ? 0 : 1)}" sqref="A${at + 1 + (soft == null ? 0 : 1)}"/>` : ''}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>${head.length ? `<cols>${w.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.max(blank ? 14 : 8, Math.ceil(c.want))}" customWidth="1"${blank ? ` style="${LOOK.room}"` : ''}/>`).join('')}</cols>` : ''}<sheetData>${body.join('')}</sheetData>${head.length && rows.length && !blank ? `<autoFilter ref="${area}"/>` : ''}${picks.length ? `<dataValidations count="${picks.length}">${picks.map(p => `<dataValidation type="list" allowBlank="1" showErrorMessage="0" sqref="${letter(p.column)}${at + 1}:${letter(p.column)}${at + 500}"><formula1>${xml(p.from)}</formula1></dataValidation>`).join('')}</dataValidations>` : ''}<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${wide ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/><headerFooter><oddFooter>&amp;L&amp;A&amp;RPage &amp;P of &amp;N</oddFooter></headerFooter></worksheet>`;
}
const ABOUT = 'About this file';   // the last sheet of every copy, skipped when the copy comes back
/* Sheet names: 31 letters at most, without the signs Excel refuses, each one once. */
function sheetNames(list) {
  const seen = new Set();
  return list.map(t => { const base = String(t || 'Sheet').replace(/[\\/?*[\]:]/g, ' ').replace(/^'+|'+$/g, '').replace(/\s+/g, ' ').trim() || 'Sheet'; let n = 1, name; do { const end = n > 1 ? ` ${n}` : ''; name = [...base].slice(0, 31 - end.length).join('').trim() + end; n++; } while (seen.has(name.toLowerCase())); seen.add(name.toLowerCase()); return name; });
}
async function toExcel(doc) {
  const sheets = [], loose = [];
  for (const s of doc.sections) {
    if (s.head?.length) sheets.push({ ...s, ...s.table, name: s.title || doc.name });
    for (const p of partsOf(s).filter(p => p.kind !== 'picture' && (p.kind !== 'table' || !s.head?.length))) p.kind === 'table' ? sheets.push({ name: s.title || doc.name, head: p.head, rows: p.rows }) : doc.plain || loose.push([s.title ?? '', (p.kind === 'li' ? '- ' : '') + p.runs.map(r => r.t).join('')]);
  }
  const intro = paragraphs(doc.intro).map(p => ['', p.runs[0].t]);
  if (!doc.plain) sheets.push({ name: ABOUT, about: true, top: [doc.name, [doc.project, today()].filter(Boolean).join(', '), ''], head: intro.length + loose.length ? ['Section', 'Text'] : [], rows: [...intro, ...loose] });
  const names = sheetNames(sheets.map(s => s.name)), quote = n => `'${n.replaceAll("'", "''")}'`, titles = sheets.map((s, i) => s.head?.length ? `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${xml(quote(names[i]))}!$${(s.top?.length ?? 0) + 1}:$${(s.top?.length ?? 0) + 1}</definedName>` : '').join('');
  const type = t => `application/vnd.openxmlformats-officedocument.spreadsheetml.${t}+xml`;
  return pack(doc, {
    'xl/workbook.xml': `${TOP}<workbook ${X}><bookViews><workbookView activeTab="0"/></bookViews><sheets>${names.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}"${sheets[i].hidden ? ' state="hidden"' : ''} r:id="rId${i + 1}"/>`).join('')}</sheets>${titles ? `<definedNames>${titles}</definedNames>` : ''}</workbook>`,
    'xl/_rels/workbook.xml.rels': rels([...sheets.map((_, i) => [`rId${i + 1}`, REL + '/worksheet', `worksheets/sheet${i + 1}.xml`]), ['styles', REL + '/styles', 'styles.xml']]), 'xl/styles.xml': EXCEL_STYLES,
    ...Object.fromEntries(sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s, (s.head?.length ?? 0) > 5, !i)])),
  }, [['xl/workbook.xml', type('sheet.main')], ['xl/styles.xml', type('styles')], ...sheets.map((_, i) => [`xl/worksheets/sheet${i + 1}.xml`, type('worksheet')])], 'xl/workbook.xml', doc.stamp);
}

/* The part a section belongs to, in a file of several. */
const part = (doc, i) => { for (; i >= 0; i--) if (doc.sections[i].part) return doc.sections[i].part.replace(/^(Appendix [A-Z]+: )?([\d.]+ )?/, ''); return null; };
/* ---------- PDF ---------- */
/* Which font has a letter: the text font first, then Urdu and Arabic, then the two with signs such as ≤ and →. */
async function pdfFonts(pdf) {
  const [kit, ...data] = await Promise.all([lib('fontkit.umd.min.js', 'fontkit'), ...['NotoSans-Regular', 'NotoSans-Bold', 'NotoNaskhArabic-Regular', 'NotoSansMath-Regular', 'NotoSansSymbols2-Regular'].map(n => bytesOf(`fonts/${n}.ttf`))]);
  pdf.registerFontkit(kit);
  const [plain, bold, urdu, math, signs] = (await Promise.all(data.map(b => pdf.embedFont(b, { subset: true })))).map(font => ({ font, has: new Set(font.getCharacterSet()), widths: new Map() })), lost = new Set();
  // Joining letters is slow and only Urdu and Arabic need it. In the other fonts each letter is one shape.
  for (const f of [plain, bold, math, signs]) { const k = f.font.embedder.font, shapes = new Map(), shape = c => shapes.get(c) ?? shapes.set(c, k.glyphForCodePoint(c.codePointAt(0))).get(c); k.layout = t => ({ glyphs: Array.from(t, shape) }); }
  const fontOf = (code, b) => [b ? bold : plain, urdu, math, signs].find(f => f.has.has(code));
  /* The text cut where the font changes. A sign that no font has becomes an empty square and is counted in lost. */
  function cut(text, b) {
    const out = [];
    for (const c of text.normalize('NFC')) {
      let ch = c, code = c.codePointAt(0); const last = out.at(-1);
      if (code < 32 || code === 0xfe0f || (code >= 0x200b && code <= 0x200f && code !== 0x200c)) continue;
      if (code === 0xa0 || code === 0x202f) { ch = ' '; code = 32; }
      let f = last && last.f.has.has(code) && !(code > 32 && (b ? bold : plain).has.has(code) && last.f !== (b ? bold : plain)) ? last.f : fontOf(code, b);
      if (!f) { lost.add(c); ch = '\u25a1'; f = signs; }
      last && last.f === f ? last.t += ch : out.push({ f, t: ch });
    }
    return out;
  }
  const width = (f, t, size) => { let w = f.widths.get(t); if (w === undefined) f.widths.set(t, w = f.font.widthOfTextAtSize(t, 100)); return w * size / 100; };
  const measure = (text, b, size) => cut(text, b).reduce((n, p) => n + width(p.f, p.t, size), 0);
  return { cut, width, measure, lost };
}
/* The order in which parts of a line that run in two directions are drawn, from left to right. */
const MIRROR = { '(': ')', ')': '(', '[': ']', ']': '[' };
function visual(text) {
  if (!RTL.test(text)) return [text];
  const base = isRtl(text), runs = [];
  for (const part of text.match(/[\p{Script=Arabic}\p{Script=Hebrew}\p{Mn}\u200c]+|[^\p{Script=Arabic}\p{Script=Hebrew}\p{Mn}\u200c\s]+|\s+/gu)) {
    const rtl = RTL.test(part) ? true : /[\p{L}\p{N}]/u.test(part) ? false : null, last = runs.at(-1);
    last && (rtl === null || last.rtl === rtl) ? last.t += part : runs.push({ rtl: rtl ?? base, t: part });
  }
  for (let i = 0; i < runs.length; i++) if (runs[i].rtl !== base) { const end = /[^\p{L}\p{N}\p{M}%]+$/u.exec(runs[i].t)?.[0]; if (end && end !== runs[i].t) { runs[i].t = runs[i].t.slice(0, -end.length); runs.splice(++i, 0, { rtl: base, t: end }); } }
  if (base) runs.reverse();
  // the font kit turns joined letters round by itself; everything else in a right-to-left piece is turned here, word by word
  return runs.flatMap(r => r.rtl ? (r.t.match(/[\p{Script=Arabic}\p{Script=Hebrew}\p{Mn}\u200c]+|./gu) ?? []).reverse().map(t => MIRROR[t] ?? t) : [r.t]);
}
async function toPdf(doc) {
  const { PDFDocument, rgb } = await lib('pdf-lib.min.js', 'PDFLib'), pdf = await PDFDocument.create(), fonts = await pdfFonts(pdf), edge = 48, foot = 44, lies = isWide({ ...doc, sections: doc.sections.slice(0, doc.sections.some(s => s.part) ? 0 : undefined) });
  let size, full; const turn = wide => { size = wide ? [841.89, 595.28] : [595.28, 841.89]; full = size[0] - 2 * edge; }; turn(lies);
  const ink = rgb(.12, .12, .11), grey = rgb(.35, .35, .35), rule = rgb(.7, .7, .7), shade = rgb(.92, .92, .92);
  let page, y;
  const fresh = () => { page = pdf.addPage(size); y = size[1] - edge; };
  /* runs: [{ t, b, s }], s for words that are struck out. Gives lines of pieces that fit the width. */
  function lines(runs, room, at) {
    const out = [[]]; let used = 0, s = false;
    const put = (t, b) => { const last = out.at(-1).at(-1); last && last.b === b && last.s === s ? last.t += t : out.at(-1).push({ t, b, s }); used += fonts.measure(t, b, at); };
    for (const { t, b = false, s: struck = false } of runs) for (const word of String(t).match(/\n|[^\S\n]+|\S+/g) ?? []) {
      s = struck;
      if (word === '\n') { out.push([]); used = 0; continue; }
      if (/^\s/.test(word)) { if (used) put(' ', b); continue; }
      let left = word, w = fonts.measure(left, b, at);
      if (used && used + w > room) { out.push([]); used = 0; }
      while (w > room) { const all = [...left]; let n = all.length - 1; while (n > 1 && fonts.measure(all.slice(0, n).join(''), b, at) > room) n--; if (n < 1) break; put(all.slice(0, n).join(''), b); out.push([]); used = 0; left = all.slice(n).join(''); w = fonts.measure(left, b, at); }
      put(left, b);
    }
    return out;
  }
  function write(line, x, base, at, colour, room) {
    const all = line.map(p => p.t).join('').trimEnd(), rtl = isRtl(all), pieces = (rtl ? [...line].reverse() : line).flatMap(p => visual(p.t).map(t => ({ t, b: p.b, s: p.s })));
    if (rtl) x += room - pieces.reduce((n, p) => n + fonts.measure(p.t, p.b, at), 0);
    for (const p of pieces) for (const { f, t } of fonts.cut(p.t, p.b)) { if (t.trim()) page.drawText(t, { x, y: base, size: at, font: f.font, color: colour }); const w = fonts.width(f, t, at); if (p.s) page.drawLine({ start: { x, y: base + at * .28 }, end: { x: x + w, y: base + at * .28 }, thickness: .7, color: colour }); x += w; }
  }
  const high = at => at * 1.42;
  function text(runs, at, { colour = ink, before = 0, after = 6, indent = 0, mark = '', keep = 0 } = {}) {
    y -= before; if (y - high(at) - keep < foot) fresh();
    lines(runs, full - indent, at).forEach((l, i) => { if (y - high(at) < foot) fresh(); y -= high(at); if (!i && mark) write([{ t: mark }], edge + indent - 14, y + at * .3, at, colour, 14); write(l, edge + indent, y + at * .3, at, colour, full - indent); });
    y -= after;
  }
  function table({ head, rows }) {
    const at = head.length > 7 ? 7.5 : 8.5, lh = high(at), pad = 4, share = shares(head, rows, full / (at * .52) - head.length), w = share.map(s => s * full), cell = (v, i, b) => lines(Array.isArray(v) ? v : [{ t: cellText(v), b }], w[i] - 2 * pad, at), top = head.map((h, i) => cell(h, i, true)), topHigh = Math.max(...top.map(c => c.length)) * lh + 2 * pad;
    const band = (cells, from, n, isHead) => {
      const h = n * lh + 2 * pad; let x = edge;
      if (isHead) page.drawRectangle({ x, y: y - h, width: full, height: h, color: shade });
      cells.forEach((c, i) => { c.slice(from, from + n).forEach((l, k) => write(l, x + pad, y - pad - (k + 1) * lh + at * .32, at, ink, w[i] - 2 * pad)); x += w[i]; });
      page.drawLine({ start: { x: edge, y: y - h }, end: { x: edge + full, y: y - h }, thickness: isHead ? .9 : .4, color: rule }); y -= h;
    };
    const heads = () => band(top, 0, Math.max(...top.map(c => c.length)), true);
    if (y - topHigh - 3 * lh < foot) fresh(); heads();
    for (const r of rows) {
      const cells = head.map((_, i) => cell(r[i], i, false)), n = Math.max(1, ...cells.map(c => c.length));
      for (let from = 0; from < n;) {
        const fits = Math.floor((y - foot - 2 * pad) / lh), page1 = Math.floor((size[1] - edge - foot - topHigh - 2 * pad) / lh), left = n - from;
        if (fits < left && (left <= page1 || fits < 3)) { fresh(); heads(); continue; }
        const now = Math.min(left, fits); band(cells, from, now); from += now; if (from < n) { fresh(); heads(); }
      }
    }
    y -= 12;
  }
  /* A file of several parts: every part starts on a new page, and the first page lists them. */
  const parts = doc.sections.filter(s => s.part), found = [], PER = 28;
  fresh();
  text([{ t: doc.name, b: true }], 20, { after: 2 }); text([{ t: [doc.project, today()].filter(Boolean).join(', ') }], 10.5, { colour: grey, after: 12 });
  for (const p of paragraphs(doc.intro)) text(p.runs, 10);
  const listAt = []; for (let i = 0; i < parts.length; i += PER) { if (i) fresh(); else text([{ t: 'Contents', b: true }], 13, { before: 10, after: 8 }); listAt.push([page, y]); }
  for (const [i, s] of doc.sections.entries()) {
    if (s.part) { const next = doc.sections.findIndex((x, n) => n > i && x.part); turn(isWide({ sections: [s, ...doc.sections.slice(i + 1, next < 0 ? undefined : next)] })); fresh(); found.push(page); text([{ t: s.part, b: true }], 17, { after: 4 }); }
    if (s.title && s.title !== part(doc, i) && (doc.sections.length > 1 || s.title !== doc.name)) text([{ t: s.title, b: true }], 13, { before: 10, after: 5, keep: 60 });
    for (const p of partsOf(s)) {
      if (p.kind === 'table') table(p);
      else if (p.kind === 'picture') {
        const { bytes, w, h } = await raster(p.src), img = await pdf.embedPng(bytes), k = Math.min(.75, full / w, (size[1] - edge - foot - 40) / h);
        if (y - h * k - 24 < foot) fresh(); y -= h * k; page.drawImage(img, { x: edge, y, width: w * k, height: h * k }); y -= 4; if (p.words) text([{ t: p.words }], 9, { colour: grey, after: 10 });
      } else text(p.kind === 'h' ? p.runs.map(r => ({ ...r, b: true })) : p.runs, p.kind === 'h' ? 11 : 10, { before: p.kind === 'h' ? 6 : 0, after: p.kind === 'li' ? 2 : 6, ...(p.kind === 'li' ? { indent: 18, mark: p.nth ? `${p.nth}.` : '\u2022' } : {}) });
    }
  }
  const pages = pdf.getPages();
  parts.forEach((s, i) => {
    const [on, top] = listAt[Math.floor(i / PER)], at = top - (i % PER + 1) * 21, n = String(pages.indexOf(found[i]) + 1), wide = on.getWidth() - 2 * edge, line = lines([{ t: s.part }], wide - 40, 11)[0]; page = on;
    write(line, edge, at, 11, ink, wide - 40); write([{ t: n }], edge + wide - fonts.measure(n, false, 11), at, 11, ink, 40); on.drawLine({ start: { x: edge, y: at - 6 }, end: { x: edge + wide, y: at - 6 }, thickness: .4, color: rule });
    on.node.addAnnot(pdf.context.register(pdf.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [edge, at - 6, edge + wide, at + 14], Border: [0, 0, 0], Dest: [found[i].ref, 'Fit'] })));   // a press on the line opens the part
  });
  pages.forEach((p, i) => { page = p; full = p.getWidth() - 2 * edge; const say = `Page ${i + 1} of ${pages.length}`; write([{ t: doc.project ?? '' }], edge, 26, 8.5, grey, full); write([{ t: say }], edge + full - fonts.measure(say, false, 8.5), 26, 8.5, grey, 80); });
  pdf.setTitle(doc.name, { showInWindowTitleBar: true }); pdf.setSubject(doc.project ?? ''); pdf.setLanguage('en');
  return { bytes: await pdf.save(), lost: [...fonts.lost] };
}

/* ---------- saving ---------- */
const FORMATS = {
  docx: { name: 'Word', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', make: async d => ({ bytes: await toWord(d) }) },
  pdf: { name: 'PDF', type: 'application/pdf', make: toPdf },
  xlsx: { name: 'Excel', type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', make: async d => ({ bytes: await toExcel(d) }) },
  csv: { name: 'CSV', type: 'text/csv', make: async d => ({ bytes: Kit.csv(d.sections.filter(s => s.head?.length).flatMap((s, i, all) => [...(i ? [[]] : []), ...(all.length > 1 ? [[s.title]] : []), s.head, ...s.rows])) }) },
};
const fileName = t => String(t).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100) || 'Project';
/* Makes the file and hands it to the browser. Says what could not be written, if anything. */
async function save(format, doc) {
  const F = FORMATS[format], { bytes, lost = [] } = await F.make(doc);
  Kit.download(`${fileName(doc.name)}.${format}`, bytes, F.type);
  return lost.length ? `The PDF can't show ${count(lost.length, 'sign')}: ${lost.slice(0, 8).join(' ')}. The Word file has ${lost.length === 1 ? 'it' : 'them'}.` : '';
}
/* A button that opens a short list. choices: [[id, words, go]]. go() runs at once. Without it, pick(id) makes a file and returns a sentence to show, or nothing. */
function menu(label, icon, choices, pick) {
  const say = el('span', { className: 'small of-say', attrs: { role: 'status' } }), list = el('div', { className: 'of-menu', popover: 'auto', attrs: { 'aria-label': label } });
  const button = Kit.wordBtn(icon, label, null, {}); button.popoverTargetElement = list;   // the browser opens it, and closes it on Escape or a press elsewhere
  const place = () => { const b = button.getBoundingClientRect(), w = list.offsetWidth, h = list.offsetHeight; list.style.left = `${Math.max(8, Math.min(b.left, innerWidth - w - 8))}px`; list.style.top = `${b.bottom + h + 12 > innerHeight && b.top > h + 12 ? b.top - h - 4 : b.bottom + 4}px`; };
  const shut = () => list.hidePopover();
  list.append(...choices.map(([id, words, go]) => el('button', { type: 'button', textContent: words, onclick: async () => {
    shut(); if (go) { button.focus({ preventScroll: true }); return go(); } button.disabled = true; say.className = 'small of-say quiet'; say.textContent = 'Making the file...';
    try { const note = await pick(id); say.textContent = note || ''; if (note) say.className = 'small of-say warn'; else window.OverviewUI.$('ov-status').textContent = 'File saved to your downloads.'; }
    catch (e) { say.className = 'small of-say bad'; say.textContent = connector.saying(e, "Couldn't make this file. Try another type, or reload the page and try again."); }
    button.disabled = false; button.focus({ preventScroll: true });
  } })));
  list.addEventListener('toggle', ev => { const on = ev.newState === 'open'; if (on) { place(); list.firstChild.focus(); addEventListener('scroll', shut, { once: true, capture: true }); } else removeEventListener('scroll', shut, { capture: true }); });
  list.addEventListener('keydown', ev => { const to = { ArrowDown: 'nextSibling', ArrowUp: 'previousSibling' }[ev.key]; if (to) { ev.preventDefault(); document.activeElement[to]?.focus(); } });
  return el('span', { className: 'of-pick' }, button, list, say);
}
const downloads = (getDoc, { label = 'Download' } = {}) => menu(label, 'download', Object.entries(FORMATS).map(([id, f]) => [id, f.name]), async id => { await window.Rounds.ready(); return save(id, await getDoc(id)); });

/* ---------- templates ---------- */
const VERSION = 1, STAMP = 'ProjectTemplate', SKIP = new Set(['documents', 'files', 'studies', 'report', 'amounts', 'other', 'headings']);   // kinds that nobody writes in a table
const TEMPLATES = Object.keys(KINDS).filter(k => !SKIP.has(k));
const sayField = n => Kit.FIELD_WORDS?.[n] ?? n;
const START = 'Numbers you can use', NAMED = 'Number above';   // the headings of the look-up lists, which are never read back
/* The columns for links. The first takes any number whose kind says what the link means. A kind that can be linked in two ways, such as an input that is sent and used, gets a second column. */
const columnsFor = new WeakMap();   // for each state of the project, because an older one has links that a new one does not
function linkColumns(kind) {
  const g = Kit.now(), known = columnsFor.get(g) ?? columnsFor.set(g, new Map()).get(g), cols = []; if (known.has(kind)) return known.get(kind);
  for (const [, to, rel, word] of window.Chain.linksOf(g, kind).filter(l => !SKIP.has(l[1]) || l[1] === 'studies')) {
    const free = cols.find(c => !c.to.has(to)) ?? (cols.push({ to: new Map() }), cols.at(-1));
    free.to.set(to, { rel, word });
  }
  const out = cols.map((c, i) => { const first = [...c.to.values()][0].word; return { key: i ? first : 'from', head: first === 'From' ? 'Comes from' : first, to: c.to }; });
  known.set(kind, out); return out;
}
/* What a row of one kind is made of, in the order of the item form. held: whether a field the form only shows when it holds something is a column too. */
function columnsOf(kind, S, held = () => false) {
  const K = KINDS[kind], classId = S.classId(K.cls), props = [...(K.fields ?? []), ...(K.unasked ?? []).filter(held)].map(n => S.propertyById(S.property(n, classId))).filter(Boolean), labels = (K.labels ?? []).filter(n => S.label(n, classId) != null);
  return [{ role: 'number', head: 'Number' }, ...(K.nameExample ? [{ role: 'name', head: 'Name' }] : []), { role: 'text', head: K.ask }, ...linkColumns(kind).map(c => ({ role: 'link', ...c })),
    ...(labels.length ? [{ role: 'type', head: K.labelTitle ?? 'Type', choices: labels.map(ownLabel) }] : []), ...props.map(p => ({ role: 'field', head: sayField(p.name), prop: p, choices: p.type === 'ENUMERATION' ? p.typeParameters?.choices ?? [] : p.type === 'BOOLEAN' ? ['Yes', 'No'] : null }))];
}
const ONWARD = 'Goes to';   // the column with the other direction of the trace
const orList = l => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} or ${l.at(-1)}`;
const an = w => (/^[aeiou]/.test(w) && !/^us/.test(w) ? 'an ' : 'a ') + w;
/* What each link column means, in one or two sentences. */
function sayLinks(c, sample) {
  const kinds = [...c.to], usual = kinds[0][1].word, same = kinds.filter(([, l]) => l.word === usual).map(([k]) => KINDS[k].one), rest = kinds.filter(([, l]) => l.word !== usual);
  return `${c.head}: write the number of ${an(orList(same))}${sample ? `, such as ${sample}` : ''}. Put a comma between two numbers.${rest.map(([k, l]) => ` The number of ${an(KINDS[k].one)} means "${l.word.toLowerCase()}".`).join('')}`;
}
async function template(kind, format, app) {
  const { g, S, project } = app.ctx, K = KINDS[kind], cols = columnsOf(kind, S).flatMap(c => { if (g.strict && ['tests', 'validation'].includes(kind) && Kit.RESULT.includes(c.prop?.name)) return []; if (c.role !== 'link' || !g.strict) return [c]; const to = new Map([...c.to].filter(([, l]) => !window.Chain.DRAWN.has(l.rel))), word = [...to.values()][0]?.word; return to.size ? [to.size === c.to.size ? c : { ...c, to, head: word === 'From' ? 'Comes from' : word }] : []; }), links = cols.filter(c => c.role === 'link'), excel = format === 'xlsx', whole = g.items;
  const sources = uniq(links.flatMap(c => [...c.to.keys()])).map(k => [k, whole.filter(e => g.kind(e) === k && e.number).sort(Kit.byNumber)]).filter(([, l]) => l.length);
  const sampleFor = c => { const k = [...c.to.keys()][0]; return sources.find(s => s[0] === k)?.[1][0].number ?? `${KINDS[k].prefix}.${KINDS[k].doc && !KINDS[k].doc.prefix ? '1.' : ''}1`; };
  const guide = [K.what, 'One per row, and add rows if you need more. The Example row is skipped.', 'Leave Number empty to get the next free number.', ...links.map(c => sayLinks(c, sampleFor(c))),
    ...(excel ? [] : cols.filter(c => c.choices?.length).map(c => `${c.head}: pick one of ${orList(c.choices)}.`)), `Save the file, then upload it on the ${K.title} page. You check every row before anything is added.`];
  const mark = `Template: ${K.many}, version ${VERSION}. Leave this line here, so the extension knows what this file is.`;
  const example = cols.map(c => ({ number: 'Example', name: K.nameExample, text: K.example, link: c.role === 'link' ? sampleFor(c) : '' })[c.role] ?? c.choices?.[0] ?? '');
  const known = sources.flatMap(([k, l]) => l.map(e => [e.number, Kit.inShort?.(e) ?? (nameOf(e) || textOf(e)), KINDS[k].one])), most = excel ? known.length : 200;
  const name = `${K.title} template`, main = { head: cols.map(c => c.head), rows: [example], soft: 0, blank: excel ? 40 : 12 }, list = { head: [START, 'What it says', 'What it is'], rows: known.slice(0, most) }, stamp = { [STAMP]: `${kind}/${VERSION}` };
  if (!excel) return save('docx', { name, project, landscape: cols.length > 4, stamp, sections: [{ html: `<h3>How to fill this in</h3><ul>${guide.map(t => `<li>${xml(t)}</li>`).join('')}</ul>` }, { text: mark, head: main.head, rows: main.rows, table: main }, ...(known.length ? [{ title: START, text: known.length > most ? `These are the first ${most} of ${known.length}. The Excel template lists all of them.` : '', ...list }] : [])] });
  // the choices sit on a hidden sheet, because Excel only takes a short list inside a cell
  const pick = cols.map((c, i) => ({ ...c, column: i })).filter(c => c.choices?.length), deep = Math.max(0, ...pick.map(c => c.choices.length));
  const picks = pick.map((c, i) => ({ column: c.column, from: `Choices!$${letter(i)}$2:$${letter(i)}$${c.choices.length + 1}` }));
  return save('xlsx', { name, project, stamp, plain: true, sections: [{ title: K.title, ...main, table: { top: [name, ...guide, mark], picks, ...main } }, ...(known.length ? [{ title: START, ...list }] : []), ...(pick.length ? [{ title: 'Choices', head: pick.map(c => c.head), rows: Array.from({ length: deep }, (_, r) => pick.map(c => c.choices[r] ?? '')), table: { hidden: true } }] : [])] });
}
const templates = (kind, app, { label = 'Get a template' } = {}) => menu(label, 'template', [['docx', 'Word'], ['xlsx', 'Excel']], format => template(kind, format, app));

/* ---------- opening a file ---------- */
const BIG = 10e6;
const OLD = { doc: 'Word document (.docx)', xls: 'Excel workbook (.xlsx)' };
const all = (n, name) => [...n.getElementsByTagName('*')].filter(x => x.localName === name);
const kid = (n, name) => [...(n?.children ?? [])].find(x => x.localName === name);
const at = (n, name) => n ? [...n.attributes].find(a => a.localName === name)?.value : undefined;
const parseXml = (files, path) => { const f = files[path]; if (!f) return null; const d = new DOMParser().parseFromString(new TextDecoder().decode(f), 'text/xml'); return d.getElementsByTagName('parsererror').length ? null : d; };
const tidy = t => t.replace(/[\u200b\u200e\u200f\u2060\ufeff\u00ad]/g, '').replace(/[\u00a0\u202f\u2007]/g, ' ').replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{2,}/g, '\n').trim();
/* A file as { tables: [{ name, rows: [{ line, cells: [text], down: Set of columns merged with the row above, whole }] }], loose: [{ line, text }], words, stamp }. */
async function openFile(file) {
  const ext = /\.([a-z0-9]+)$/i.exec(file.name)?.[1].toLowerCase() ?? '';
  if (file.size > BIG) throw told(`${file.name} is over 10 MB. Take the pictures out, or split it into two files.`);
  if (!file.size) throw told(`${file.name} is empty.`);
  const bytes = new Uint8Array(await file.arrayBuffer()), starts = (...b) => b.every((x, i) => bytes[i] === x);
  if (starts(0xd0, 0xcf, 0x11, 0xe0)) {
    const locked = new TextDecoder('utf-16le').decode(bytes.slice(0, bytes.length & ~1)).includes('EncryptedPackage');
    throw told(locked ? `${file.name} has a password. Take it off, save the file, then upload it again.` : `${file.name} is an old type of file. Open it, save it as "${OLD[ext] ?? 'Word document (.docx)" or "Excel workbook (.xlsx)'}", then upload the new file.`);
  }
  if (starts(0x50, 0x4b)) {
    const { unzipSync } = await zipLib(); let files, room = 80e6;
    try { files = unzipSync(bytes, { filter: f => { if (!/\.(xml|rels)$/i.test(f.name)) return false; room -= f.originalSize; if (room < 0) throw told(`${file.name} is too big to read here. Split it into smaller files.`); return true; } }); }
    catch (e) { throw e.told ? e : told(`${file.name} is damaged and couldn't be opened. Open it in Word or Excel, save it again, then upload the new copy.`); }
    const stamp = [...(parseXml(files, 'docProps/custom.xml')?.getElementsByTagName('*') ?? [])].find(n => n.localName === 'property' && at(n, 'name') === STAMP)?.textContent.trim();
    if (files['word/document.xml']) return { ...readWord(files), stamp };
    if (files['xl/workbook.xml']) return { ...readExcel(files), stamp };
    throw told(`${file.name} isn't a Word or Excel file. Save it as .docx or .xlsx, then upload it again.`);
  }
  if (['csv', 'tsv', 'txt'].includes(ext)) return readCsv(bytes);
  throw told(starts(0x25, 0x50, 0x44, 0x46) ? "This page can't read a PDF. Upload the Word or Excel file it was made from." : `${file.name} isn't a Word, Excel or CSV file. Save it as one of those, then upload it again.`);
}
/* ---------- Word ---------- */
function readWord(files) {
  const doc = parseXml(files, 'word/document.xml'), body = doc && kid(doc.documentElement, 'body');
  if (!body) throw told("This Word file is damaged and couldn't be read. Open it in Word, save it again, then upload the new copy.");
  const styles = new Map(all(parseXml(files, 'word/styles.xml') ?? body, 'style').map(s => [at(s, 'styleId'), at(kid(s, 'name'), 'val') ?? '']));
  const DROP = new Set(['del', 'moveFrom', 'Fallback', 'instrText', 'delText', 'footnoteReference', 'pPr', 'rPr', 'tblPr', 'trPr', 'tcPr', 'sdtPr']);   // deleted text, second copies and settings
  const words = n => { let t = ''; for (const c of n.children) { if (DROP.has(c.localName)) continue; t += c.localName === 't' ? c.textContent : c.localName === 'tab' ? ' ' : ['br', 'cr'].includes(c.localName) ? '\n' : c.localName === 'noBreakHyphen' ? '-' : words(c) + (c.localName === 'p' ? '\n' : ''); } return t; };
  const inside = (n, name) => [...n.children].flatMap(c => c.localName === name ? [c] : ['sdt', 'sdtContent', 'customXml', 'ins', 'moveTo', 'smartTag'].includes(c.localName) ? inside(c, name) : []);
  const tables = [], loose = []; let line = 0, heading = '';
  const visit = n => {
    for (const c of n.children) {
      if (c.localName === 'p') {
        const text = tidy(words(c)), pr = kid(c, 'pPr'), style = styles.get(at(kid(pr, 'pStyle'), 'val')) ?? ''; if (!text) continue;
        const isHead = /^(heading|title|subtitle|toc)/i.test(style) || kid(pr, 'outlineLvl'); if (isHead) heading = text;
        loose.push({ line: ++line, text, isHead, list: !!kid(pr, 'numPr') || /list/i.test(style) });
      } else if (c.localName === 'tbl') {
        const t = { name: heading, rows: [] }, above = [];
        for (const tr of inside(c, 'tr')) {
          if (kid(kid(tr, 'trPr'), 'del')) continue;
          const cells = [], down = new Set(), before = Number(at(kid(kid(tr, 'trPr'), 'gridBefore'), 'val')) || 0, tcs = inside(tr, 'tc'); for (let i = 0; i < before; i++) cells.push('');
          for (const tc of tcs) {
            const pr = kid(tc, 'tcPr'), span = Number(at(kid(pr, 'gridSpan'), 'val')) || 1, merge = kid(pr, 'vMerge'), i = cells.length;
            if (merge && at(merge, 'val') !== 'restart') { cells.push(above[i] ?? ''); down.add(i); } else { cells.push(tidy(words(tc))); above[i] = cells[i]; }
            for (let k = 1; k < span; k++) cells.push('');
          }
          t.rows.push({ line: t.rows.length + 1, cells, down, whole: tcs.length === 1 && cells.length > 1 });
        }
        tables.push(t);
      } else if (!DROP.has(c.localName)) visit(c);
    }
  };
  visit(body);
  return { tables, loose, words: loose.map(p => p.text).join('\n') };
}
/* ---------- Excel ---------- */
function readExcel(files) {
  const book = parseXml(files, 'xl/workbook.xml'), links = new Map(all(parseXml(files, 'xl/_rels/workbook.xml.rels') ?? book, 'Relationship').map(r => [at(r, 'Id'), at(r, 'Target')]));
  if (!book) throw told("This Excel file is damaged and couldn't be read. Open it in Excel, save it again, then upload the new copy.");
  const run = n => all(n, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('');
  const shared = all(parseXml(files, 'xl/sharedStrings.xml') ?? document.implementation.createDocument('', 'none'), 'si').map(run), styles = parseXml(files, 'xl/styles.xml');
  const own = new Map(styles ? all(styles, 'numFmt').map(f => [at(f, 'numFmtId'), at(f, 'formatCode') ?? '']) : []), percent = styles ? [...(kid(styles.documentElement, 'cellXfs')?.children ?? [])].map(x => { const id = at(x, 'numFmtId'); return id === '9' || id === '10' || /%/.test(own.get(id) ?? ''); }) : [];
  const place = ref => { const [, l, r] = /^([A-Z]+)(\d+)$/.exec(ref) ?? [, 'A', 1]; return [[...l].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1, Number(r)]; };
  const tables = [];
  for (const s of all(book, 'sheet')) {
    if (/hidden/i.test(at(s, 'state') ?? '')) continue;
    const target = links.get([...s.attributes].find(a => a.localName === 'id')?.value) ?? '', sheet = parseXml(files, target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '')); if (!sheet) continue;
    const grid = new Map(); let count = 0;
    for (const row of all(sheet, 'row')) {
      let next = 0; const n = Number(at(row, 'r')) || count + 1, cells = []; count = n;
      for (const c of row.children) {
        const ref = at(c, 'r'), i = ref ? place(ref)[0] : next, type = at(c, 't'), v = kid(c, 'v')?.textContent ?? ''; next = i + 1; if (i > 200) continue;
        let t = type === 's' ? shared[Number(v)] ?? '' : type === 'inlineStr' ? run(c) : type === 'b' ? (v === '1' ? 'Yes' : 'No') : type === 'e' ? '' : v;
        if (!type || type === 'n') if (v !== '' && Number.isFinite(Number(v))) { const x = Number(v); t = percent[Number(at(c, 's'))] ? `${Number((x * 100).toPrecision(12))}%` : String(Number(x.toPrecision(12))); }
        cells[i] = tidy(t);
      }
      if (cells.some(Boolean)) grid.set(n, { line: n, cells: Array.from(cells, c => c ?? ''), down: new Set(), whole: false });
    }
    const last = Math.max(0, ...grid.keys());
    for (const m of all(sheet, 'mergeCell')) {
      const [a, b] = (at(m, 'ref') ?? '').split(':'); if (!b) continue; const [c1, r1] = place(a), [c2, r2] = place(b), top = grid.get(r1);
      if (c2 > c1 && top && top.cells.filter(Boolean).length === 1) top.whole = true;
      for (let r = r1 + 1; r <= Math.min(r2, last); r++) { const row = grid.get(r) ?? { line: r, cells: [], down: new Set(), whole: false }; grid.set(r, row); while (row.cells.length <= c1) row.cells.push(''); row.cells[c1] = top?.cells[c1] ?? ''; row.down.add(c1); }
    }
    tables.push({ name: at(s, 'name') ?? '', rows: [...grid.values()].sort((a, b) => a.line - b.line) });
  }
  return { tables, loose: [], words: tables.flatMap(t => t.rows.slice(0, 15).filter(r => r.cells.filter(Boolean).length === 1).map(r => r.cells.find(Boolean))).join('\n') };
}
/* ---------- CSV, as Excel or Google Sheets saves it ----------
   A title above the table can have a comma of its own, so the separator is the one that is on the most lines. */
function readCsv(bytes) {
  let t = new TextDecoder(bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : 'utf-8').decode(bytes); if (t.includes('\ufffd')) t = new TextDecoder('windows-1252').decode(bytes);
  t = t.replace(/^\ufeff/, ''); const top = t.slice(0, 5000).replace(/"[^"]*("|$)/g, '').split('\n'), on = c => top.filter(l => l.includes(c)).length, cut = ['\t', ';', ','].sort((a, b) => on(b) - on(a))[0], rows = []; let cells = [], now = '', quoted = false, line = 1;
  const end = () => { cells.push(tidy(now).replace(/^'(?=[=+\-@])/, '')); now = ''; }, close = () => { end(); if (cells.some(Boolean)) rows.push({ line, cells, down: new Set(), whole: false }); cells = []; line++; };
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) { if (c !== '"') now += c; else if (t[i + 1] === '"') { now += c; i++; } else quoted = false; }
    else if (c === '"' && !now) quoted = true; else if (c === cut) end(); else if (c === '\n') close(); else if (c !== '\r') now += c;
  }
  if (now || cells.length) close();
  const more = rows.findIndex(r => r.cells[0] === window.Rounds.TITLE && r.cells.filter(Boolean).length === 1);   // a copy from here ends with the test rounds, which are no items
  return { tables: [{ name: '', rows: more < 0 ? rows : rows.slice(0, more) }], loose: [], words: '' };
}

/* ---------- from a table to items ---------- */
const plain = t => String(t ?? '').normalize('NFKC').toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[\u2018\u2019']/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const uniq = l => [...new Set(l)];
const NUMBER_WORDS = ['number', 'numbers', 'no', 'nr', 'num', 'id', 'ids', 'identifier', 'ref', 'item', 'item no', 'item number', 's no', 'sr no', 'serial', 'code'];
/* Which headings mean which column, for one kind. The same word can mean two things: "User need" is the text in a list of needs, and the source in a list of requirements. */
function headings(kind, S) {
  const K = KINDS[kind], cols = columnsOf(kind, S, () => true), known = new Map(), own = [K.one, K.many, K.title], say = (words, c) => { for (const w of words) { const p = plain(w); if (p && !known.has(p)) known.set(p, c); } };
  const role = r => cols.find(c => c.role === r), kinship = kind === 'requirements' || kind === 'system' || kind === 'checks' ? ['requirement', 'requirements'] : kind === 'needs' ? ['need', 'needs'] : [];
  for (const c of cols) say([c.head], c);
  for (const c of cols) if (c.role === 'field') say([c.prop.name], c);
  say(['why', 'reason', 'justification'], cols.find(c => ['Rationale', 'Justification'].includes(c.prop?.name))); say(['likelihood'], cols.find(c => c.prop?.name === 'Probability')); say(['impact', 'severity'], cols.find(c => c.prop?.name === 'Consequence')); say(['result'], cols.find(c => c.prop?.name === 'Actual Result'));
  const names = [...own, ...kinship]; say([...NUMBER_WORDS, ...names.flatMap(n => [`${n} number`, `${n} no`, `${n} id`]), 'req id', 'req no'], role('number'));
  if (role('name')) { say(['name', 'title', 'short name', ...names, ...names.map(n => `${n} name`)], role('name')); say(['text', 'description', 'details', 'what', 'statement', 'explanation'], role('text')); }
  else say(['text', 'description', 'statement', 'details', 'what', ...names, ...names.flatMap(n => [`${n} text`, `${n} statement`, `${n} description`])], role('text'));
  for (const c of cols) if (c.role === 'link') for (const [k, l] of c.to) say([l.word, l.rel, KINDS[k].one, KINDS[k].many, KINDS[k].title, `${KINDS[k].one} number`, `${KINDS[k].one} id`], c);
  if (kind === 'tests' || kind === 'validation') say(['steps', 'test steps', 'procedure', 'test procedure'], role('text'));
  say(['comes from', 'from', 'source', 'sources', 'parent', 'parent id', 'linked to', 'links', 'link', 'traces to', 'traced to', 'traced from', 'trace', 'derived from', 'related to', 'based on'], role('link'));
  say(['type', 'category', 'kind', 'label', 'method', 'class'], role('type'));
  if (K.doc) say(['document', 'document name', 'in document'], { role: 'home', head: 'Document' }); say([ONWARD, 'leads to'], { role: 'skip', head: ONWARD }); known.delete('');   // where an item leads is read from the links of the others, never from this column
  return known;
}
/* The heading row of a table and what its columns mean, or null. */
function headRow(t, kind, S) {
  const words = headings(kind, S); let best = null;
  for (const [i, r] of t.rows.slice(0, 25).entries()) {
    const used = new Set(), map = r.cells.map(c => { const w = words.get(plain(c)); if (!w || used.has(w)) return null; used.add(w); return w; }), hits = used.size, text = words.get(plain(KINDS[kind].ask)); let took = -1;
    if (hits > 1 && !used.has(text)) {   // the longest column that has a heading of its own is the text, if it holds sentences
      const size = n => { const l = t.rows.slice(i + 1).map(x => x.cells[n] ?? '').filter(Boolean); return l.reduce((a, c) => a + c.length, 0) / (l.length || 1); }, free = r.cells.map((c, n) => c && !map[n] ? size(n) : 0), most = Math.max(...free);
      if (most > 8) { took = free.indexOf(most); map[took] = text; used.add(text); }
    }
    const body = [...used].some(c => c.role === 'text' || c.role === 'name');
    if (body && (hits > 1 || r.cells.filter(Boolean).length === 1 && t.rows.slice(i + 1, i + 6).some(x => x.cells.filter(Boolean).length === 1)) && hits > (best?.hits ?? 0)) best = { i, map, hits, took: took < 0 ? null : r.cells[took], extra: r.cells.filter((c, n) => c && !map[n]) };
  }
  return best;
}
/* A sheet that only tells about the file, or lists numbers to pick from. It holds no items. */
const isLookup = t => t.name === ABOUT || t.rows.slice(0, 3).some(r => [START, NAMED, ...window.Rounds.HEADS].some(h => plain(r.cells[0]) === plain(h)));
/* What the number of an item says about its kind, the way the standard and older projects number things. A longer match is a surer one: ACT.1.2.1 is a step, ACT.1.2 its scenario. */
const STARTS = [['needs', 'UN'], ['requirements', 'SR'], ['system', 'SUBSYS|SYS|SSR|FR'], ['checks', 'VR'], ['validation', 'VAL'], ['tests', 'TS|TC'], ['parts', 'AST|EXT|C'], ['connections', 'CN'], ['flows', 'IO'], ['notes', 'EX|SD'], ['risks', 'RSK|R'], ['issues', 'ISS'], ['decisions', 'DEC|D'], ['measures', 'M'], ['functions', 'F']].map(([k, p]) => [k, new RegExp(`^(${p})[\\s.\\-_]*\\d`, 'i')]);
function kindOfNumber(n) {
  const t = std(/^\p{L}{1,8}[\s.\-_]*\d+(?:[.\-_]\d+)*/u.exec(String(n ?? '').trim())?.[0]); if (/^ACT[\s.\-_]*\d/i.test(t)) return /^ACT[\s.\-_]*\d+([.\-_]\d+)?$/i.test(t) ? 'scenarios' : 'functions';
  const g = Kit.now(), at = /^TS\.\d+\.\d+(?=\.\d)/i.exec(t)?.[0].toUpperCase(), group = at && g?.items.find(e => g.isGroup(e) && std(e.number).toUpperCase() === at); if (group) return /validation/i.test(group.name) ? 'validation' : 'tests';
  return STARTS.find(([, re]) => re.test(t))?.[0] ?? null;
}
/* The kind a file is most likely about: how many headings fit, what the numbers start with, and what the file calls itself. here: the kind of the page the student is on, which wins when it is close. */
function guess(f, S, here) {
  const texts = f.tables.filter(t => !isLookup(t)), said = plain(f.words + ' ' + f.tables.map(t => t.name).join(' ')), loose = f.loose.map(p => p.text);
  const score = k => { const K = KINDS[k], found = texts.map(t => [t, headRow(t, k, S)]), firsts = [...found.flatMap(([t, h]) => { const at = h ? h.map.findIndex(c => c?.role === 'number') : 0; return at < 0 ? [] : t.rows.map(r => r.cells[at] ?? ''); }), ...loose]; return Math.max(0, ...found.map(([, h]) => h?.hits ?? 0)) + Math.min(6, firsts.filter(c => kindOfNumber(c) === k).length * 2) + (said.includes(plain(K.title)) || said.includes(plain(K.many)) ? 2 : 0) + (k === here ? 2 : 0); };
  return TEMPLATES.map(k => [score(k), k]).sort((a, b) => b[0] - a[0])[0][1];
}

/* ---------- numbers of items, however they are typed ---------- */
/* "SR 1.2", "sr-1.2" and "SR.1.02" are the same number. */
const keyOf = t => (std(String(t).normalize('NFKC').trim()).toUpperCase().match(/\p{L}+|\d+/gu) ?? []).map(p => /^\d/.test(p) ? String(Number(p)) : p).join('|');
/* The numbers in one cell. has(number) gives the number as the project writes it when an item has it, so "un 1.2" becomes UN.1.2. */
function numbersIn(cell, has) {
  const t = tidy(String(cell ?? '')).replace(/[\u2010-\u2015\u2212]/g, '-'); if (!t || /^(none|n\/?a|tbd|-+|\?+)$/i.test(t)) return [];
  if (has(t)) return [has(t)];
  const out = []; let stem = '';
  for (const raw of t.split(/[,;&\n/]|\band\b/i)) {
    const p = raw.trim(); if (!p) continue;
    if (has(p)) { stem = has(p); out.push(stem); continue; }
    const found = [...p.matchAll(/(?<![\p{L}\p{N}])(\p{L}{1,8})?[\s.\-_]*(\d+(?:[.\-_]\d+)*)/gu)].map(m => {
      const [, letters, digits] = m; if (letters) return `${letters.toUpperCase()}.${digits.replace(/[-_]/g, '.')}`;
      const base = /^\p{L}+/u.exec(stem)?.[0], near = stem.replace(/\d+$/, digits); return [base && `${base}.${digits}`, stem && near].find(n => n && has(n)) ?? (base ? `${base}.${digits}` : digits);
    });
    const known = found.filter(has), take = known.length ? known : /^\p{L}{0,8}[\s.\-_]*\d/u.test(p) && found.length ? found.slice(0, 1) : [p];
    out.push(...take.map(n => has(n) || n)); stem = out.at(-1);
  }
  return uniq(out);
}
/* The value of one field as Innoslate keeps it, or what is wrong with it. */
function valueOf(p, raw) {
  const t = tidy(raw), n = Number(t.replace(/%$/, '').replace(/(\d),(?=\d{3}\b)/g, '$1').trim());
  if (p.type === 'NUMBER' || p.type === 'PERCENT') return !Number.isFinite(n) ? { bad: `${sayField(p.name)} must be a number, not "${t}".` } : p.type === 'PERCENT' && (n < 0 || n > 100) ? { bad: `${sayField(p.name)} goes from 0 to 100, not ${t}.` } : { value: n };
  if (p.type === 'ENUMERATION') { const c = p.typeParameters?.choices ?? [], hit = c.find(x => plain(x) === plain(t)) ?? c.find(x => plain(t).length > 2 && plain(x).startsWith(plain(t))); return hit ? { value: hit } : { bad: `${sayField(p.name)} is "${t}". Use ${orList(c)}.` }; }
  if (p.type === 'BOOLEAN') return /^(yes|y|true|1|x)$/i.test(t) ? { value: true } : /^(no|n|false|0)$/i.test(t) ? { value: false } : { bad: `${sayField(p.name)} must be Yes or No.` };
  if (p.type === 'DURATION') { const m = /^([\d.]+)\s*(s|sec|seconds?|m|min|minutes?|h|hours?)$/i.exec(t); return m ? { value: { value: Number(m[1]), units: { s: 'SECONDS', m: 'MINUTES', h: 'HOURS' }[m[2][0].toLowerCase()] } } : { bad: `${sayField(p.name)} is "${t}". Write a number with seconds, minutes or hours.` }; }
  return { value: t };
}

/* A copy to read says "Passed in Round 2" when the live plan has no result. */
const ofRound = (kind, p, t) => ['tests', 'validation'].includes(kind) && (p.typeParameters?.choices ?? []).some(c => even(t).toLowerCase().startsWith(c.toLowerCase() + ' in '));
/* A file as rows: { kind, sure, version, rows: [{ line, where, number, name, text, from, also, fields, labels, round, bad }], problems }. kind: what the student says it is. */
async function read(file, app, kind = null) { return understand(await openFile(file), app, kind); }
function understand(f, app, wanted = null, here = null) {
  const { g, S } = app.ctx, line = /template:\s*(.+?),\s*version\s*(\d+)/i.exec([f.words, ...f.loose.map(p => p.text), ...f.tables.flatMap(t => t.rows.slice(0, 25).map(r => r.cells[0]))].join('\n')), [stamped, v] = (f.stamp ?? '').split('/');
  const marked = TEMPLATES.find(k => k === stamped) ?? (line && TEMPLATES.find(k => plain(KINDS[k].many) === plain(line[1]))), kind = wanted ?? marked ?? guess(f, S, here), K = KINDS[kind], cols = columnsOf(kind, S, () => true), col = r => cols.find(c => c.role === r);
  const version = marked ? Number(v ?? line?.[2]) || 1 : null, problems = [], rows = [], used = new Map(g.items.filter(e => e.number).map(e => [keyOf(e.number), e.number]));
  if (version > VERSION) problems.push('This template comes from a newer version of the extension. Check the rows carefully, or update the extension.');
  const add = (cells, map, lineNo, where, down = new Set()) => {
    const row = { line: lineNo, where, number: '', name: '', text: '', into: '', raw: {}, fields: {}, labels: [], bad: [] };
    cells.forEach((c, i) => {
      const w = map[i]; if (!w || !c) return;
      if (w.role === 'skip') return;
      if (w.role === 'link') row.raw[w.key] = c; else if (w.role === 'home') row.into = c; else if (down.has(i) && ['number', 'name', 'text'].includes(w.role)) return;
      else if (w.role === 'field' && w.prop.name === 'Status' && ofRound(kind, w.prop, c)) row.round = c;
      else if (w.role === 'field') { const r = valueOf(w.prop, c); r.bad ? row.bad.push(r.bad) : row.fields[w.prop.name] = r.value; }
      else if (w.role === 'type') for (const t of w.choices.find(x => plain(x) === plain(c)) ? [c] : c.split(/[,;\n]/)) { const hit = w.choices.find(x => plain(x) === plain(t)) ?? w.choices.find(x => plain(t).length > 2 && [x, stdLabel(x)].some(n => plain(n).includes(plain(t)))); hit ? row.labels.push(stdLabel(hit)) : t.trim() && row.bad.push(`${w.head} is "${t.trim()}". Use ${orList(w.choices)}.`); }
      else row[w.role] = c;
    });
    if (!row.number && !row.name && !row.text) {   // more links for the row above, whose cells were merged over this one
      const last = rows.at(-1); if (down.size && last) for (const [k, c] of Object.entries(row.raw)) if (c !== last.raw[k]) last.raw[k] = [last.raw[k], c].filter(Boolean).join(', ');
      return;
    }
    const isExample = /^example\b/i.test(row.number), untouched = plain(row.text) === plain(K.example) && (!K.nameExample || plain(row.name) === plain(K.nameExample));
    if (isExample && untouched) return;
    if (isExample) { row.number = ''; if (!row.name && !row.text) return; }
    if (!row.text && !row.name) return void problems.push(`${where} has the number ${row.number} but no text, so it was left out.`);
    rows.push(row);
  };
  let columns = null; const many = f.tables.filter(t => t.rows.length && !isLookup(t)).length > 1;
  for (const t of f.tables) {
    if (isLookup(t) || !t.rows.length) continue;
    const place = r => `${many && t.name ? `${t.name}, row` : 'Row'} ${r.line}`, head = headRow(t, kind, S); let map, from = 0;
    if (head) { map = columns = head.map; from = head.i + 1; if (head.took) problems.push(`"${head.took}" was read as "${K.ask}", because it holds the longest text.`); if (head.extra.length) problems.push(`${andList(head.extra.map(x => `"${x}"`))} ${head.extra.length === 1 ? 'is a column' : 'are columns'} this page doesn't know, so ${head.extra.length === 1 ? 'it was' : 'they were'} left out.`); }
    else if (marked && !columns) { if (f.tables.length > 1) continue; }
    if (!map) {
      const width = Math.max(...t.rows.map(r => r.cells.length));
      if (columns?.length === width) map = columns;   // the table goes on after a page break
      else {   // no headings: the column with the most text is the text, a first column of numbers is the number
        const cells = i => t.rows.map(r => r.cells[i] ?? '').filter(Boolean), like = i => cells(i).filter(c => c.split(/[,;&\n]|\band\b/).every(n => /^\s*(\p{L}{1,8})?[\s.\-_]*\d+([.\-_]\d+)*\.?\s*$/u.test(n))).length > cells(i).length / 2, long = [...Array(width).keys()].map(i => cells(i).reduce((n, c) => n + c.length, 0) / (cells(i).length || 1)), text = long.indexOf(Math.max(...long));
        map = Array.from({ length: width }, (_, i) => i === text ? col('text') : i === 0 && like(0) ? col('number') : i === text - 1 && col('name') && !like(i) ? col('name') : i > text && like(i) ? col('link') : null);
        problems.push('This page found no headings it knows, so it guessed what each column is. Check a few rows.');
      }
    }
    for (const r of t.rows.slice(from)) {
      if (r.whole || (r.cells.filter(Boolean).length === 1 && map.length > 1 && r.cells.length > 1 && /^(template|numbers you can use)\b/i.test(r.cells.find(Boolean)))) { if (r.cells.find(Boolean)) problems.push(`${place(r)} is one merged cell, so it was left out: "${r.cells.find(Boolean).slice(0, 60)}"`); continue; }
      if (r.cells.filter((c, i) => c && map[i] && plain(c) === plain(map[i].head)).length > 1) continue;   // the headings again, at the top of a page
      add(r.cells, map, r.line, place(r), r.down);
    }
  }
  if (!columns && !rows.length && !marked) for (const p of f.loose) {   // no table at all: a list, or one item in each paragraph
    if (p.isHead) continue;
    const m = /^((?:\p{L}{1,8}[\s.\-_]*)?\d+(?:[.\-_]\d+)+|\p{L}{1,8}[.\-_]?\d+)[:.)\s]+(.+)$/su.exec(p.text), words = (m ? m[2] : p.text).replace(/^\s*(?:[-*\u2022\u2013]|\d+[.)])\s+/, ''), cut = K.nameExample ? /^([^:\n]{3,80}):\s+(.+)$/s.exec(words) : null;
    add([m?.[1] ?? '', cut?.[1] ?? (K.nameExample && words.length <= 80 ? words : ''), cut?.[2] ?? (K.nameExample && words.length <= 80 ? '' : words)], [col('number'), col('name') ?? { role: 'name' }, col('text')], p.line, `Paragraph ${p.line}`);
  }
  /* A number without letters gets those of the project. One that would then belong to a scenario or to a group of tests is not the number of this row. */
  const letters = own(g.ownStyle(kind)?.[0]).match(/^\p{L}+/u)?.[0] ?? /^[A-Z]+/.exec(K.prefix)[0], holder = n => ['tests', 'validation'].includes(kind) && /^TS\.\d+\.\d+$/.test(std(n)) && (!!g.plan() || !g.lists[kind].length);
  const mine = new Map(rows.filter(r => r.number).map(r => [keyOf(r.number), r.number])), has = t => { const k = keyOf(t); return /\d/.test(k) && (used.get(k) ?? mine.get(k)) || ''; };
  for (const r of rows) {
    r.name = r.name.replace(/\n/g, ' ').slice(0, 200); r.number = r.number.replace(/\s+/g, ' ').replace(/[\u2010-\u2015]/g, '-').replace(/[.:)]$/, '');
    const bare = /^(\p{L}{1,8})[\s\-_]+(\d+(?:[.\-_]\d+)*)$/u.exec(r.number); if (bare && !used.has(keyOf(r.number))) r.number = `${bare[1]}.${bare[2]}`;
    if (/^\d+$/.test(r.number)) r.number = ''; else if (/^\d+(\.\d+)+$/.test(r.number)) { r.number = `${letters}.${r.number}`; if ((kindOfNumber(r.number) ?? kind) !== kind || holder(r.number)) r.number = ''; }   // 1, 2, 3 only count the rows
    r.from = numbersIn(r.raw.from, has); r.also = Object.fromEntries(Object.entries(r.raw).filter(([k]) => k !== 'from').map(([k, c]) => [k, numbersIn(c, has)])); delete r.raw;
    for (const b of r.bad) problems.push(`${r.where}: ${b}`);
  }
  return { kind, sure: !!marked && kind === marked, marked: marked ?? null, version, rows, problems };
}

/* ---------- the preview: what a file would add ---------- */
/* Works out for every row its number, what it is linked to and what is odd about it. Runs again after each change the student makes. */
function settle(app, kind, rows, place) {
  const { g, S } = app.ctx, K = KINDS[kind], links = linkColumns(kind), byKey = new Map(), byName = new Map(), push = (m, k, e) => { const l = m.get(k); l ? l.push(e) : m.set(k, [e]); };
  for (const e of g.items) if (g.kind(e) !== 'headings') { if (e.number) push(byKey, keyOf(e.number), e); push(byName, plain(nameOf(e)), e); }
  const named = new Map(); for (const r of rows) { const k = keyOf(r.asked ?? ''); if (k && !named.has(k)) named.set(k, r); }
  const find = (t, col, self) => {
    const k = keyOf(t), bare = /^\d/.test(k), fits = e => col.to.has(g.kind(e));
    const hits = byKey.get(k) ?? (bare ? [...byKey].filter(([x]) => x.replace(/^(\p{L}+\|)+/u, '') === k).flatMap(([, l]) => l).filter(fits) : byName.get(plain(t))) ?? [], fit = hits.filter(fits), mate = named.get(k);
    if (fit.length && (!bare || fit.length === 1)) { const l = col.to.get(g.kind(fit[0])); return relId(S, l.rel) == null ? { bad: `This project has no "${l.rel}" link, so ${short(fit[0])} is left out.` } : { e: fit[0], ...l }; }
    if (mate && mate !== self && !mate.was && col.to.has(kind)) return mate.on ? { row: mate, ...col.to.get(kind) } : { bad: `${t} is a row in this file that isn't ticked.` };
    if (fit.length > 1) return { bad: `${t} could be ${orList(fit.slice(0, 3).map(short))}. Write the whole number.` };
    return { bad: hits.length ? `${short(hits[0])} is ${an(KINDS[g.kind(hits[0])].one)}. ${upper(an(K.one))} doesn't link to one of those.` : `${t} isn't in this project.` };
  };
  /* What a diagram says is not written from a file either. A copy that comes back names it again, and that is no fault. */
  const hands = (r, l) => l.bad || !g.strict || !window.Chain.DRAWN.has(l.rel) || r.was && l.e && r.was.rels.some(x => x.targetId === l.e.id) ? l : { bad: `${l.t} is left out. Draw it in Innoslate: that makes the link.` };
  for (const r of rows) r.links = links.flatMap(col => (col.key === 'from' ? r.from : r.also[col.key] ?? []).map(t => ({ t, col: col.key, ...hands(r, { t, ...find(t, col, r) }) })));
  // numbers: what the file says when it is free, otherwise the next free one
  const taken = new Set(byKey.keys()), written = g.items.map(e => std(e.number)), take = n => { taken.add(keyOf(n)); written.push(std(n)); return n; };
  const after = up => { const stem = std(up); return own(`${stem}.${Math.max(g.count(stem), 1 + Math.max(0, ...written.filter(n => n.startsWith(stem + '.') && /^\d+$/.test(n.slice(stem.length + 1))).map(n => Number(n.slice(stem.length + 1)))))}`); };
  const start = n => { const m = /^(.*?)(\d+)$/.exec(n); return m && { stem: m[1], n: Number(m[2]) }; }, usual = start(app.numberIn(kind)), counter = place ? place.counter() : () => usual;
  /* A new scenario goes under the top-level action and a new part inside the system, when the project has those. A person or a system around ours is numbered apart, and stays outside. */
  const own_ = g.ownStyle(kind), root = own_ ? null : g.rootOf(kind) ?? null, beyond = !own_ && kind === 'parts' ? start(own(`EXT.${g.count('EXT')}`)) : null, isOut = r => !!beyond && r.labels.some(l => OUTSIDE.includes(l));
  const parentOf = r => { const l = r.links.find(l => l.rel === 'decomposes' && !l.bad); return l && (l.e ?? l.row); };
  for (const r of rows) { r.number = ''; r.moved = ''; r.away = ''; r.parent = null; r.root = null; if (r.pick === 'change') { r.number = r.was.number; continue; } if (!r.on || !r.asked) continue; const owner = place?.owner(r.asked); if (owner && owner !== (r.home ?? place.main)) r.away = owner; else if (taken.has(keyOf(r.asked))) r.moved = r.asked; else r.number = take(r.asked); }
  const give = (r, seen = new Set()) => {
    if (r.number || !r.on || r.pick === 'change' || seen.has(r)) return; seen.add(r); const up = parentOf(r); if (up && 'on' in up) give(up, seen);
    if (up?.number) { r.number = take(after(up.number)); return; }
    const c = isOut(r) ? beyond : counter(r.home); if (!c) return; let n; do n = c.stem + c.n++; while (taken.has(keyOf(n))); r.number = take(n);
  };
  for (const r of rows) { give(r); r.parent = r.pick === 'change' ? null : parentOf(r) ?? null; r.root = r.pick === 'change' || r.parent || isOut(r) ? null : root; }
}

/* ---------- a row beside the item it is about ---------- */
const even = t => String(t ?? '').normalize('NFC').replace(/\u2026/g, '...').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2010-\u2015\u2212]/g, '-').replace(/\s+/g, ' ').trim();   // what Word and Google Docs change by themselves is no change
const copyText = (e, kind) => textOf(e) || (KINDS[kind].nameExample ? '' : nameOf(e));   // the text as a copy has it
/* What the row says that the item does not: [{ what, from, to, ... }]. An empty cell says nothing, so it never takes anything away. */
function differences(app, kind, e, r, linked) {
  const { g } = app.ctx, out = [], add = (what, from, to, more) => out.push({ what, from: from || 'empty', to, ...more }), choices = KINDS[kind].labels ?? [];
  if (r.name && KINDS[kind].nameExample && even(r.name) !== even(nameOf(e))) add('Name', nameOf(e), r.name, { set: 'name' });
  if (r.text && even(r.text) !== even(copyText(e, kind))) add('Text', copyText(e, kind), r.text, { set: 'text' });
  const worn = g.labels(e).filter(l => choices.includes(l)); if (r.labels.length && [...worn].sort().join() !== [...uniq(r.labels)].sort().join()) add(KINDS[kind].labelTitle ?? 'Type', worn.map(ownLabel).join(', '), r.labels.map(ownLabel).join(', '), { set: 'labels' });
  for (const [n, v] of Object.entries(r.fields)) { const was = valueText(g.attr(e, n)); if (even(was) !== even(valueText(v))) add(sayField(n), n === 'Status' && g.result(e).round ? g.sayResult(e) : was, valueText(v), { set: n }); }
  for (const c of linkColumns(kind)) {
    const said = r.links.filter(l => l.col === c.key), now = linked(e, c.key), have = new Set(now.map(x => keyOf(short(x.item)))), told = new Set(said.map(l => keyOf(l.t)));
    const more = said.filter(l => !l.bad && !have.has(keyOf(l.t)) && !have.has(keyOf(l.e ? short(l.e) : l.t))), gone = said.length && !said.some(l => l.bad) ? now.filter(x => !told.has(keyOf(short(x.item)))) : [];
    if (more.length || gone.length) add(c.head, uniq(now.map(x => short(x.item))).join(', '), [...now.filter(x => !gone.includes(x)).map(x => short(x.item)), ...more.map(l => l.e ? short(l.e) : l.row.number || l.t)].filter((x, i, l) => l.indexOf(x) === i).join(', '), { more, gone });
  }
  return out;
}
/* What a copy says about a test round stays in that round: it never goes into the live plan, also not with a new item. items: the ones this row can be about. */
function leaveRounds(g, r, items, problems) {
  if (g.strict && (r.round || Kit.RESULT.some(n => n in r.fields))) {   // there a result is recorded in Innoslate only
    const says = (n, e) => even(valueText(r.fields[n])) === even(valueText(g.attr(e, n))) || n === 'Status' && even(valueText(r.fields[n])) === even(g.status(e)), news = !r.round && Kit.RESULT.some(n => n in r.fields && valueText(r.fields[n]) !== 'Not Run' && !items.some(e => says(n, e)));
    for (const n of Kit.RESULT) delete r.fields[n];
    if (news) { const why = 'Record the result in Innoslate. The status and actual result in this row were left out.'; r.bad.push(why); problems.push(`${r.where}: ${why}`); }
    return;
  }
  const told = r.fields['Actual Result'], drop = why => { delete r.fields['Actual Result']; if (why) { r.bad.push(why); problems.push(`${r.where}: ${why}`); } };
  if (r.round) return drop(items.some(e => even(r.round) === even(g.sayResult(e)) && (!told || even(told) === even(g.result(e).actual))) ? '' : `Status is "${r.round}". The results of a test round can't be changed, so this row's status and actual result were left out. For a new result, write only the status, such as Passed.`);
  if (!told || items.some(e => even(told) === even(valueText(g.attr(e, 'Actual Result'))))) return;
  const from = items.flatMap(e => [...window.Rounds.had(e), { label: g.result(e).round, actual: g.sayResult(e) }]).find(x => x.label && even(x.actual) === even(told))?.label;
  if (from) drop(`The actual result is still the one from ${from}, so it was left out. Write what happened this time.`);
}
/* A number that left the text but is still in the name. */
const stale = r => { const x = r.diff.find(x => x.set === 'text'), gone = x ? (x.from.match(/\d+(?:[.,]\d+)?/g) ?? []).filter(n => !x.to.match(/\d+(?:[.,]\d+)?/g)?.includes(n)) : []; return !!r.was.name && !r.diff.some(x => x.set === 'name') && r.was.name !== connector.shortName(textOf(r.was)) && gone.some(n => r.was.name.match(/\d+(?:[.,]\d+)?/g)?.includes(n)); };
const RICH = /<(table|img|ul|ol|figure)\b/i;
const upper = s => s[0].toUpperCase() + s.slice(1);

/* The first text in runs of words. out: the words that are not in the second one. */
function wordsGone(was, now) {
  const a = was.split(/(\s+)/), b = now.split(/(\s+)/); if (a.length * b.length > 250000) return [{ t: was }];
  const n = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1)); for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) n[i][j] = a[i] === b[j] ? n[i + 1][j + 1] + 1 : Math.max(n[i + 1][j], n[i][j + 1]);
  const out = []; let i = 0, j = 0; const put = (t, gone) => { const last = out.at(-1); last && last.out === gone ? last.t += t : out.push({ t, out: gone }); };
  while (i < a.length) { if (j < b.length && a[i] === b[j]) { put(a[i++], false); j++; } else if (j < b.length && n[i][j + 1] > n[i + 1][j]) j++; else put(a[i++], true); }
  return out;
}
/* Those words stand out, so that a changed number is seen at once. */
const marked = (was, now, tag = 'del') => el('span', {}, ...wordsGone(was, now).map(r => r.out && r.t.trim() ? el(tag, { textContent: r.t }) : r.t));

function upload(app, wanted = null, doc = null) {
  const d = dialog('of-upload', 'Upload a filled-in file'), body = el('div', { className: 'of-body' }), foot = el('div', { className: 'acts' }), head = el('h2', { textContent: 'Upload a filled-in file', tabIndex: -1 }), say = el('p', { className: 'bad', attrs: { role: 'alert' } });
  const cancel = () => el('button', { type: 'button', textContent: 'Cancel', onclick: () => d.close() });
  let turn = 0;
  function start() {
    const input = el('input', { type: 'file', accept: '.docx,.xlsx,.csv', className: 'sr-only', tabIndex: -1, onchange: () => input.files[0] && take(input.files[0]), attrs: { 'aria-label': 'File to upload' } }), choose = Kit.wordBtn('upload', 'Choose a file', () => input.click(), { className: 'main' });
    head.textContent = 'Upload a filled-in file';
    body.replaceChildren(el('div', { className: 'of-drop' }, el('p', { textContent: 'Drop a Word, Excel or CSV file here.' }), choose, input), el('p', { className: 'small quiet', textContent: `${wanted && TEMPLATES.includes(wanted) ? `Use the ${KINDS[wanted].many} template, or any file with a table or a list.` : 'Use one of the templates, or any file with a table or a list.'} You check every row before anything is added.` }), say);
    foot.replaceChildren(cancel()); choose.focus();
  }
  async function take(file) {
    const mine = ++turn; say.textContent = ''; body.querySelector('.of-drop p').textContent = `Reading ${file.name}...`;
    try {
      const f = await openFile(file); await window.Rounds.ready(); if (mine !== turn || !d.open) return;
      preview(file, f, understand(f, app, null, wanted));
    } catch (e) { if (mine !== turn) return; const words = connector.saying(e, `Couldn't read ${file.name}. Save it again as .docx or .xlsx, then upload the new copy.`); start(); say.textContent = words; }
  }
  function preview(file, f, found) {
    const { kind, rows, problems } = found, K = KINDS[kind], { g, S } = app.ctx, named = !!K.nameExample, links = linkColumns(kind), linked = linkReader(app)(kind), near = links.some(c => [...c.to.keys()].some(k => g.lists[k].length));   // near: there is something to link to
    const place = K.doc ? window.Homes.plan(app, kind, { doc: kind === wanted ? doc : null, onchange: () => again() }) : null, mean = r => plain(named ? r.name || r.text : r.text || r.name), mine = g.items.filter(e => g.kind(e) === kind);
    const have = new Map(mine.map(e => [plain(named ? nameOf(e) : textOf(e) || nameOf(e)), e])), byNo = new Map(), seen = new Map(); for (const e of mine) if (e.number) { const k = keyOf(e.number); byNo.has(k) ? byNo.get(k).push(e) : byNo.set(k, [e]); }
    /* Which item of the project a row is about: the one with its number, or else the one with its words. */
    for (const r of rows) { r.asked = r.number; r.on = true; } settle(app, kind, rows, place);
    const shared = (a, b) => { const x = new Set(plain(a).split(' ')); return plain(b).split(' ').filter(w => x.has(w)).length; };
    for (const r of rows) {
      const k = mean(r), twin = have.get(k), about = byNo.get(keyOf(r.asked)) ?? []; leaveRounds(g, r, [...about, twin].filter(Boolean), problems);
      const diff = e => differences(app, kind, e, r, linked), equal = [...about, twin].find(e => e && !diff(e).length);
      const best = [...about].sort((a, b) => shared(b.name + ' ' + textOf(b), r.name + ' ' + r.text) - shared(a.name + ' ' + textOf(a), r.name + ' ' + r.text))[0] ?? twin ?? null;
      r.twin = equal ?? null; r.was = equal ? null : best; r.same = equal || best ? null : seen.get(k) ?? null; r.on = !equal && !best && !r.same; r.pick = ''; if (!seen.has(k)) seen.set(k, r);
    }
    const matched = rows.filter(r => r.twin || r.was), fresh = rows.filter(r => !r.twin), folded = rows.filter(r => r.twin), asks = rows.filter(r => r.was);
    /* New rows go where the file came from: the document of the items it holds, the one a row names, or the one its number belongs to. */
    if (place) {
      place.watch(() => rows.filter(r => r.home).map(r => r.home));
      const homes = new Map(), asked = new Map(); for (const r of matched) { const d = g.homeOf(r.twin ?? r.was); if (d) homes.set(d.id, (homes.get(d.id) ?? 0) + 1); }
      const top = [...homes].sort((a, b) => b[1] - a[1])[0]?.[0]; if (top != null && place.docs.some(d => d.id === top)) place.main = top;
      for (const r of rows) if (!r.twin && !r.was) { const at = r.into && !place.whole(r.into) ? place.find(r.into) ?? asked.get(r.into) ?? place.plan(r.into.replace(/^\p{Lu}{1,8}\.\d+\s+/u, '')) : (r.asked && place.owner(r.asked)) || place.fits(r.links.filter(l => l.e).map(l => l.e.id), { number: r.asked, above: r.links.some(l => l.row) }) || null; if (r.into) asked.set(r.into, at); if (at) r.home = at; }
      const alone = fresh.filter(r => !r.was); if (alone.length && alone.every(r => r.home)) place.main = alone[0].home;   // no row is left for the first document, so it is not made
      place.redraw();
    }
    const add = el('button', { type: 'button', className: 'main', onclick: () => put() }), told = el('p', { className: 'small', attrs: { role: 'status' } }), tickAll = el('input', { type: 'checkbox', id: 'of-all', onchange: () => { for (const r of fresh) if (!r.was) r.on = tickAll.checked; again(); } }), list = el('ol', { className: 'of-rows' });
    const sum = el('p', { className: 'small quiet' }), loose = () => rows.filter(r => r.on && r.pick !== 'change' && !r.parent), split = place?.button(() => { const l = loose(); place.split(l.map(r => ({ home: r.home, row: r, words: `${r.number} ${r.name || r.text}` })), done => { for (const x of done) x.row.home = x.home; place.redraw(); again(); }); });
    const every = el('button', { type: 'button', className: 'plain', onclick: () => all_('change') }), none = el('button', { type: 'button', className: 'plain', textContent: 'Add all as new', onclick: () => all_('new') }), ask = el('div', { className: 'of-ask line warn', hidden: !asks.length }, Kit.icon('alert'), el('span'), every, none);
    const all_ = pick => { for (const r of asks) if (!r.pick) choose(r, pick); again(); add.focus(); };
    const choose = (r, pick) => { r.pick = pick; r.on = pick === 'change' || pick === 'new'; };
    function again() {
      place?.redraw(); settle(app, kind, rows, place); for (const r of rows) r.paint?.();
      const go = rows.filter(r => r.on), change = go.filter(r => r.pick === 'change').length, n = go.length - change, open = asks.filter(r => !r.pick).length, free = fresh.filter(r => !r.was), ticked = free.filter(r => r.on).length, alone = near ? go.filter(r => r.pick !== 'change' && !r.links.some(l => !l.bad)).length : 0;
      add.textContent = change ? (n ? `Add ${n} and change ${change} in draft` : `Change ${change} in draft`) : `Add ${n} to draft`; add.disabled = !go.length || !!open; tickAll.checked = ticked === free.length; tickAll.indeterminate = ticked > 0 && ticked < free.length;
      told.textContent = alone ? `${alone} of the ticked rows ${alone === 1 ? 'is' : 'are'} not linked to anything. Link them here, or later.` : ''; told.className = 'small warn';
      ask.classList.toggle('warn', !!open); ask.classList.toggle('quiet', !open); ask.querySelector('.ic').toggleAttribute('hidden', !open); every.hidden = !open; none.hidden = open < 2; every.textContent = open === 1 ? 'Change it' : `Change all ${open}`;
      ask.querySelector('span').textContent = open ? open === 1 ? '1 row is different in the project. Change the item, or add the row as a new one?' : `${fmt(open)} rows are different in the project. Change the items, or add the rows as new ones?` : `${count(asks.length, 'row')} ${asks.length === 1 ? 'is' : 'are'} different in the project: ${[[change, 'to change'], [asks.filter(r => r.pick === 'new').length, 'to add as new'], [asks.filter(r => r.pick === 'leave').length, 'left out']].filter(x => x[0]).map(([c, w]) => `${fmt(c)} ${w}`).join(', ')}.`;
      if (split) { split.hidden = loose().length < 2; sum.textContent = place.sum(loose().map(r => r.home)); }
    }
    function row(r) {
      const id = `of-${rows.indexOf(r)}`, tick = el('input', { type: 'checkbox', id, checked: r.on, onchange: () => { r.on = tick.checked; again(); }, attrs: { 'aria-label': `Add ${r.where}: ${(r.name || r.text).slice(0, 80)}` } });
      const number = el('input', { type: 'text', onchange: () => { r.asked = number.value.trim(); again(); } }), notes = el('ul', { className: 'issues' }), known = new Map([...rows.filter(x => x.asked).map(x => [keyOf(x.asked), x.asked]), ...g.items.filter(e => e.number).map(e => [keyOf(e.number), e.number])]), has = t => /\d/.test(t) && known.get(keyOf(t)) || '';
      const froms = links.map(c => { const box = el('input', { type: 'text', value: (c.key === 'from' ? r.from : r.also[c.key] ?? []).join(', '), onchange: () => { const l = numbersIn(box.value, has); c.key === 'from' ? r.from = l : r.also[c.key] = l; box.value = l.join(', '); again(); } }), to = el('ul', { className: 'of-to small' }); return { c, to, field: el('div', {}, field(c.head, box), to) }; });
      const facts = [...r.labels.map(ownLabel), ...Object.entries(r.fields).map(([k, v]) => `${sayField(k)}: ${typeof v === 'object' ? `${v.value} ${v.units.toLowerCase()}` : v}`)].join(', ');
      /* A subsystem requirement has one of three types. The same file holds system requirements, which have more. */
      const TYPES = window.Chain.PAGES.subsystem, lacks = () => kind === 'system' && r.on && !r.was && /^SUBSYS\./i.test(std(r.number)) && !r.labels.some(l => TYPES.labels.includes(l)), pick = kind === 'system' && !r.was ? Kit.typePick(TYPES, '', v => { r.labels = v ? [v] : []; again(); }) : null;
      /* A row about an item that is here already: what is different, and what to do about it. */
      const changes = el('ul', { className: 'of-diff small' }), radios = r.was ? el('fieldset', { className: 'of-pick-one' }, el('legend', { textContent: `What should happen with ${r.where.replace(/^(Row|Paragraph)/, w => w.toLowerCase())}?` }), ...[['change', `Change ${short(r.was)}`], ['new', 'Add as a new one'], ['leave', 'Leave it out']].map(([v, words]) => el('label', {}, el('input', { type: 'radio', name: id, value: v, checked: r.pick === v, onchange: () => { choose(r, v); again(); } }), el('span', { textContent: words })))) : null;
      const li = el('li', { className: r.was ? 'of-asks' : '', attrs: { 'data-line': String(r.line) } }, r.was ? el('span') : el('label', { className: 'of-tick', htmlFor: id }, tick), el('div', { className: 'of-number' }, field('Number', number), el('p', { className: 'small quiet', textContent: r.where })), el('div', { className: 'of-words' }, r.name ? el('p', { dir: 'auto' }, el('b', { textContent: r.name })) : null, r.text && r.text !== r.name ? el('p', { className: 'of-text', dir: 'auto' }, r.was ? marked(r.text, copyText(r.was, kind), 'ins') : r.text) : null, facts && !r.was ? el('p', { className: 'small quiet', dir: 'auto', textContent: facts }) : null, r.was ? changes : null, radios, notes, pick), froms.length ? el('div', { className: 'of-from' }, ...froms.map(x => x.field)) : null);
      r.paint = () => {
        const change = r.pick === 'change', waits = r.was && !r.pick, here = r.home ?? place?.main;
        tick.checked = r.on; li.classList.toggle('off', !r.on && !waits); number.value = r.number || (r.was ? r.was.number : r.asked); number.disabled = !r.on || change;
        if (r.was) {
          r.diff = differences(app, kind, r.was, r, linked); for (const i of radios.querySelectorAll('input')) i.checked = i.value === r.pick;
          changes.replaceChildren(...(r.diff.length ? r.diff : [{ what: 'Nothing is different any more', same: true }]).map(x => x.same ? el('li', { className: 'quiet', textContent: x.what + '.' }) : x.set === 'text' ? el('li', { dir: 'auto' }, el('span', { className: 'quiet', textContent: `${short(r.was)} says now: ` }), marked(x.from, x.to)) : el('li', { dir: 'auto' }, el('span', { className: 'quiet', textContent: `${x.what}: ` }), `${x.from} to ${x.to}`)));
        }
        if (pick) pick.hidden = !lacks() && !pick.value;
        const odd = [...r.bad.map(t => ['warn', t]), lacks() ? ['warn', r.labels.length ? `A subsystem requirement is functional, performance or interface, not ${r.labels[0].toLowerCase()}.` : 'No type yet.'] : null, r.moved ? ['warn', `${r.moved} is already taken, so this one gets ${r.number || 'no number yet'}.`] : null, r.away && r.on ? ['warn', `${r.asked} belongs to ${place.say(r.away)}, so this one gets ${r.number}.`] : null, r.twin ? ['quiet', `Already in the project as ${short(r.twin)}.`] : null, r.same ? ['quiet', `The same as ${r.same.where.replace(/^R/, 'r').replace(/^P/, 'p')}.`] : null,
          change && r.diff.some(x => x.set === 'text') && RICH.test(r.was.html) ? ['warn', `${short(r.was)} has a table, a list or a picture, and changing it here leaves only plain text. To keep them, edit it in Innoslate.`] : null, change && stale(r) ? ['warn', `It's still called "${r.was.name}". Change the name in the item itself.`] : null, change && r.into && !place?.whole(r.into) && place?.find(r.into) !== String(g.homeOf(r.was)?.id) ? ['quiet', `It stays in ${g.docOf(r.was) ? title(g.docOf(r.was)) : 'no document'}. To move it, open the item and change its document.`] : null,
          r.on && !change && r.home && r.home !== place.main && !r.parent ? ['quiet', `Goes in ${place.say(r.home)}.`] : null, r.on && !change && !r.links.some(l => !l.bad) && near && !froms.some(x => r.links.some(l => l.col === x.c.key)) ? ['quiet', 'Not linked to anything yet.'] : null].filter(Boolean);
        if (r.on) for (const x of window.Naming?.forNew?.(g, { kind, number: change ? '' : r.number, name: r.name, text: r.text, docId: here, parentId: r.parent && !('on' in r.parent) ? r.parent.id : undefined, except: change ? r.was.id : undefined }) ?? []) if (x.code !== 'taken' && !(x.other && (x.other === r.twin || x.other === r.was))) odd.push([x.level === 'bad' ? 'bad' : 'warn', /[.!?]$/.test(x.say) ? x.say : x.say + '.']);
        notes.replaceChildren(...odd.map(([tone, t]) => el('li', { className: tone, textContent: t })));
        for (const { c, to } of froms) to.replaceChildren(...r.links.filter(l => l.col === c.key).map(l => el('li', { className: l.bad ? 'warn' : 'quiet', dir: 'auto', textContent: l.bad ?? `${l.word && l.word !== 'From' && plain(l.word) !== plain(c.head) ? `${l.word} ` : ''}${l.e ? `${short(l.e)} ${nameOf(l.e) === short(l.e) ? '' : nameOf(l.e)}`.trim() : `${l.row.number} ${l.row.name || connector.shortName(l.row.text)}, from this file`}` })));
      };
      r.paint(); return li;
    }
    head.textContent = !rows.length ? `Nothing to add in ${file.name}` : fresh.length ? `${count(rows.length, K.one, K.many)} in ${file.name}` : `Nothing is new in ${file.name}`;
    const what = found.sure ? null : field('What are these?', select(TEMPLATES.map(k => [k, KINDS[k].title]), kind, { id: 'of-kind', onchange: ev => { preview(file, f, understand(f, app, ev.target.value)); body.querySelector('#of-kind')?.focus(); } }), found.marked ? '' : "This file doesn't say what's in it, so pick it here.");
    const odd = problems.length ? el('details', { open: problems.length < 6 || !rows.length }, el('summary', { textContent: `${count(problems.length, 'thing')} couldn't be read` }), el('ul', { className: 'issues' }, ...problems.map(t => el('li', { className: 'warn', textContent: t })))) : null;
    /* What the project has already is out of the way, one press from here. */
    const rest = el('ol', { className: 'of-rows' }), same = folded.length ? el('details', { className: 'of-same', ontoggle: () => { if (!rest.childElementCount) renderPaged(rest, folded, el('span'), row, { pageSize: 40, onAnnounce: app.announce }); } }, el('summary', { textContent: `${count(folded.length, 'row')} left out, because ${folded.length === 1 ? 'it is' : 'they are'} already in the project` }), rest) : null;
    /* A row that somebody took out of the file does not take the item out of the project. That has to be said. */
    const about = new Set(matched.map(r => r.twin ?? r.was)), from = new Set([...about].map(e => g.docOf(e))), gone = about.size ? mine.filter(e => !about.has(e) && from.has(g.docOf(e))) : [], kept = gone.length && gone.length <= about.size ? el('p', { className: 'small quiet', textContent: `${gone.length === 1 ? `${short(gone[0])} is` : `${gone.slice(0, 5).map(short).join(', ')}${gone.length > 5 ? ` and ${gone.length - 5} more` : ''} are`} in the project but missing from this file. Uploads never delete, so nothing happens to ${gone.length === 1 ? 'it' : 'them'}.` }) : null;
    const free = fresh.filter(r => !r.was).length, exact = rows.some(r => r.bad.length) ? '' : ', word for word';
    body.replaceChildren(...[el('div', { className: 'of-top' }, what), place && fresh.length ? el('div', { className: 'hm-pick' }, ...place.nodes, el('div', { className: 'hm-split-at' }, split, sum)) : null, odd, asks.length ? ask : null, free ? el('div', { className: 'of-all' }, el('label', { className: 'of-every', htmlFor: 'of-all' }, tickAll, el('span', { textContent: asks.length ? 'Every new row' : 'Every row' })), told) : null,
      rows.length ? fresh.length ? null : el('p', { textContent: rows.length === 1 ? `The one row is already in the project${exact}.` : `All ${rows.length} rows are already in the project${exact}.` }) : el('p', { textContent: 'No rows are filled in. Write under the headings, save the file and upload it again.' }), list, same, kept].filter(Boolean));
    settle(app, kind, rows, place);
    if (fresh.length) renderPaged(list, fresh, el('span'), row, { pageSize: 40, onAnnounce: app.announce });
    foot.replaceChildren(...(rows.length ? [add] : []), Kit.wordBtn('upload', 'Choose another file', start), cancel()); again(); head.focus();
    function put() {
      if (place && loose().some(r => !r.home) && !place.ask()) return;
      if (Draft.fresh()) app.refresh(); settle(app, kind, rows, place);   // another tab may have taken a number while this window was open
      const classId = S.classId(K.cls), go = rows.filter(r => r.on), made = go.filter(r => r.pick !== 'change'), changed = go.filter(r => r.pick === 'change'), labelsOf = r => uniq([...r.labels, ...(K.newLabels ?? [])]).map(l => S.label(l, classId)).filter(l => l != null);
      Draft.batch(() => {
        const inside = S.relation('decomposes').id;
        for (const r of made) {
          r.id = Draft.add({ classId, number: r.number, name: r.name || connector.shortName(r.text), html: r.text ? connector.toHtml(r.text) : '', labelIds: labelsOf(r), attrs: Object.fromEntries(Object.entries(r.fields).map(([n, v]) => [S.property(n, classId), v])) });
          if (place && !r.parent) { const home = place.put(r.home); Draft.link(r.id, home.rel, home.id, S.back(home.rel), true); }
          if (r.root) Draft.link(r.id, inside, r.root.id, S.back(inside));
        }
        for (const r of made) for (const l of r.links) if (!l.bad) { const rel = relId(S, l.rel); Draft.link(r.id, rel, l.e ? l.e.id : l.row.id, S.back(rel)); }
        for (const r of changed) {
          const e = r.was, set = {}, attrs = {};
          for (const x of differences(app, kind, e, r, linked)) {
            if (x.set === 'name') set.name = r.name;
            else if (x.set === 'text') { set.html = connector.toHtml(r.text); if (!named && (!e.name.trim() || e.name === connector.shortName(textOf(e)))) set.name = connector.shortName(r.text); }   // a name that came from the old words follows the new ones
            else if (x.set === 'labels') set.labelIds = uniq([...e.labelIds.filter(l => !(K.labels ?? []).some(n => S.label(n, e.classId) === l)), ...r.labels.map(n => S.label(n, e.classId)).filter(l => l != null)]);
            else if (x.set) attrs[S.property(x.set, e.classId)] = r.fields[x.set];
            for (const l of x.more ?? []) { const rel = relId(S, l.rel); Draft.link(e.id, rel, l.e ? l.e.id : l.row.id ?? l.row.was?.id, S.back(rel)); }
            for (const l of x.gone ?? []) Draft.unlink(e.id, l.rel, l.item.id, S.back(l.rel));
          }
          if (Object.keys(attrs).length) set.attrs = attrs; if (Object.keys(set).length) Draft.edit(e, set);
        }
      });
      d.close(); app.refresh(); app.announce([made.length ? `Added ${count(made.length, K.one, K.many)}` : '', changed.length ? `${made.length ? 'changed' : 'Changed'} ${count(changed.length, K.one, K.many)}` : ''].filter(Boolean).join(' and ') + ' in draft.');
    }
  }
  const over = ev => { if ([...ev.dataTransfer?.types ?? []].includes('Files')) { ev.preventDefault(); body.querySelector('.of-drop')?.classList.toggle('over', ev.type === 'dragover'); } };
  const drop = ev => { over(ev); const f = ev.dataTransfer?.files[0]; if (f) { ev.preventDefault(); if (!body.querySelector('.of-drop')) start(); take(f); } };   // anywhere on the page, so that a near miss does not open the file in the browser
  for (const t of ['dragover', 'dragleave']) addEventListener(t, over); addEventListener('drop', drop);
  d.addEventListener('close', () => { turn++; for (const t of ['dragover', 'dragleave']) removeEventListener(t, over); removeEventListener('drop', drop); });
  d.append(head, body, foot); d.showModal(); start();
}

/* ---------- on a stage page ---------- */
const valueText = v => v == null ? '' : v === true ? 'Yes' : v === false ? 'No' : typeof v === 'object' ? `${v.value ?? ''} ${String(v.units ?? '').toLowerCase()}`.trim() : connector.plain(String(v));
/* What the link columns of an item hold, by kind: linkReader(app)(kind)(item, column) gives [{ item, rel }]. */
function linkReader(app) {
  const { g, S } = app.ctx, kinds = new Map();
  return kind => {
    if (kinds.has(kind)) return kinds.get(kind);
    const links = linkColumns(kind), rel = l => relId(S, l.rel), claimed = new Map(links.map(c => [c.key, new Set(links.filter(x => x !== c).flatMap(x => [...x.to.values()].map(rel)))])), by = new Map(links.map(c => [c.key, c]));
    // a link between two kinds counts whatever it is called, unless it is what another column is for. Two items of one kind are "part of" only by the right name.
    const read = (e, key) => e.rels.flatMap(r => { const t = g.byId.get(r.targetId), l = t && by.get(key).to.get(g.kind(t)); return l && (r.relationId === rel(l) || g.kind(t) !== kind && !claimed.get(key).has(r.relationId)) ? [{ item: t, rel: r.relationId }] : []; });
    kinds.set(kind, read); read.keys = [...by.keys()]; return read;
  };
}
/* The other direction of the trace: the items of the later stages that name this one as what they come from. So the two columns always agree. */
const LATER = new Set([...window.Chain.CHAIN, 'scenarios']);
function onward(app) {
  const { g } = app.ctx, reader = linkReader(app), rank = e => { const r = window.Chain.rank(g.kind(e)); return r < 0 ? 99 : r; };
  return e => uniq(e.rels.map(r => g.byId.get(r.targetId)).filter(t => { if (!t || t.id === e.id || !LATER.has(g.kind(t))) return false; const read = reader(g.kind(t)); return read.keys.some(k => read(t, k).some(x => x.item.id === e.id)); })).sort((a, b) => rank(a) - rank(b) || Kit.byNumber(a, b));
}
/* ---------- a copy for somebody who never opens Innoslate ---------- */
const forReader = format => format === 'pdf' || format === 'docx';   // Excel and CSV are for working with, so they stay bare
/* What a list is, in one sentence for a reader from outside. */
const ABOUT_KIND = {
  needs: 'User needs say what people need from the system, in everyday words.', requirements: 'Stakeholder requirements say what the system shall do to meet each user need.', system: 'System requirements turn each stakeholder requirement into a target engineers can design for and measure.',
  functions: 'Functions are the things the system does.', parts: 'Parts are the hardware, software and people that carry out the functions.', checks: 'Each check says how a requirement will be verified, and what counts as a pass.',
  tests: 'Tests carry out the checks. Each one says what should happen and what did happen.', validation: 'Validation is a trial with real users, to see if the system meets their need.', notes: 'Notes hold what people said and what the team saw. User needs are based on them.', scenarios: 'Scenarios tell, step by step, what happens when somebody uses the system.',
};
/* The items that a copy names by number without saying what they are, as a table for the end of it. */
function namedIn(app, sections) {
  const { g } = app.ctx, by = new Map(g.items.filter(e => e.number && g.kind(e) !== 'headings').map(e => [e.number, e])), told = new Set(), found = new Set(), rank = e => { const r = window.Chain.rank(g.kind(e)); return r < 0 ? 99 : r; };
  for (const s of sections) for (const r of [...(s.rows ?? []), ...(s.story ? [['', s.text]] : [])]) r.forEach((c, i) => { const t = cellText(c); for (const w of t.split(/[\s,;:()]+/)) { const e = by.get(w.replace(/\.$/, '')); if (!e) continue; found.add(e); if (!i && t === e.number || t.includes(title(e)) && title(e) !== e.number) told.add(e); } });
  const rows = [...found].filter(e => !told.has(e)).sort((a, b) => rank(a) - rank(b) || Kit.byNumber(a, b)).map(e => { const k = g.kind(e); return [e.number, KINDS[k].nameExample || !textOf(e) ? nameOf(e) : textOf(e).length > 400 ? `${textOf(e).slice(0, 400).replace(/\s+\S*$/, '')}...` : textOf(e), upper(KINDS[k].one)]; });
  return rows.length ? { title: 'What the numbers stand for', head: [NAMED, 'What it says', 'What it is'], rows } : null;
}
/* Says at the top how to read a copy, and at the end what the numbers in it stand for. */
function explain(app, doc, about = '') {
  const last = namedIn(app, doc.sections), heads = new Set(doc.sections.flatMap(s => s.head ?? [])), both = heads.has('Comes from') && heads.has(ONWARD);
  const how = both ? '"Comes from" gives the numbers of the items that a row is based on, and "Goes to" the items that follow from it.' : heads.has('Comes from') ? '"Comes from" gives the numbers of the items that a row is based on.' : heads.has(ONWARD) ? '"Goes to" gives the numbers of the items that follow from a row.' : '';
  return { ...doc, intro: [doc.intro, about, [how, last ? 'The last table says what the numbers stand for.' : ''].filter(Boolean).join(' ')].filter(Boolean).join('\n'), sections: last ? [...doc.sections, last] : doc.sections };
}

/* Items of one kind as a copy, with the columns of the template and where each item leads. A column that is empty in every row is left out. reader: for somebody from outside, with plain headings and an explanation. */
function listDoc(app, page, items, { reader = false, rounds = false } = {}) {
  const { g, S, project } = app.ctx, kind = kindOn(page), K = wordsOf(page), cols = columnsOf(kind, S, n => items.some(e => g.attr(e, n))), all = g.on(page).length, homes = new Set(items.map(e => g.docOf(e))), from = linkReader(app)(kind), to = onward(app);
  /* A copy to read shows the result of the last round when the live plan is empty. One to work with keeps the live plan, because it can be uploaded again. */
  const test = ['tests', 'validation'].includes(kind), told = (name, e) => !reader || !test || !g.result(e).round ? null : { Status: g.sayResult(e), 'Actual Result': g.result(e).actual }[name];
  const read = { number: () => e => e.number, name: () => e => nameOf(e), text: () => e => textOf(e) || (K.nameExample ? '' : nameOf(e)), link: c => e => uniq(from(e, c.key).map(x => x.item)).sort(Kit.byNumber).map(short).join(', '), type: c => e => g.labels(e).map(ownLabel).filter(l => c.choices.includes(l)).join(', '), field: c => e => told(c.prop.name, e) ?? valueText(g.attr(e, c.prop.name)) };
  const plainHead = c => !reader ? c.head : c.role === 'text' ? K.nameExample ? 'Description' : upper(K.one) : c.role === 'field' && c.prop.name === 'Rationale' ? 'Why' : c.role === 'link' && c.key === 'from' && LATER.has(kind) ? 'Comes from' : c.head;   // each stage has a word of its own for it, which only says something on the page
  const columns = [...cols.map(c => ({ head: plainHead(c), keep: ['number', 'text'].includes(c.role), get: read[c.role](c) })), ...(homes.size > 1 ? [{ head: 'Document', get: e => { const d = g.docOf(e); return d ? title(d) : ''; } }] : [])];
  const last = cols.findLastIndex(c => c.role === 'link'); columns.splice(last < 0 ? cols.findIndex(c => c.role === 'text') + 1 : last + 1, 0, { head: ONWARD, get: e => to(e).map(short).join(', ') });
  const rows = items.map(e => columns.map(c => c.get(e))), kept = columns.map((c, i) => c.keep || rows.some(r => r[i]) ? i : -1).filter(i => i >= 0);
  /* All of one document and nothing else: the copy goes by the name of that document. */
  const home = homes.size === 1 ? [...homes][0] : null, one = home && items.length < all && items.length === g.on(page).filter(e => g.docOf(e) === home).length;
  const doc = { name: one ? title(home) : K.title, project, stamp: TEMPLATES.includes(kind) ? { [STAMP]: `${kind}/${VERSION}` } : null, intro: items.length < all && !one ? `${items.length} of ${count(all, K.one, K.many)}, as picked on the page.` : '', sections: [{ head: kept.map(i => columns[i].head), rows: rows.map(r => kept.map(i => r[i])) }] };
  if (rounds) { const more = window.Rounds.sections(app, g.leaves(items), kind); if (more.length) { doc.sections[0].title = K.title; doc.sections.push(...more); } }
  return reader ? explain(app, doc, ABOUT_KIND[page] ?? K.what) : doc;
}
/* The buttons at the top of a stage page. shown() gives the items that are on the page now. */
const buttons = (app, page, shown, kind = kindOn(page)) => [
  app.ctx.g.on(page).length ? downloads(format => listDoc(app, page, shown(), { reader: forReader(format), rounds: kind === 'tests' || kind === 'validation' })) : null,
  TEMPLATES.includes(kind) ? menu('Add from a file', 'upload', [['docx', 'Get the Word template'], ['xlsx', 'Get the Excel template'], ['', 'Upload a filled-in file', () => upload(app, kind, Kit.docOn(app, page))]], format => template(kind, format, app)) : null,
].filter(Boolean);

window.Office = { wordsGone, marked, valueText, linkReader, linkColumns, onward, explain, forReader, ABOUT_KIND, menu: downloads, pick: menu, buttons, listDoc, save, template, templates, upload, read, TEMPLATES };
})();
