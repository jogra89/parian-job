// The Parian Job: the PDF of one act, as approved on 8/12/2026.
// Cover (title logo in the centre; troupe logo bottom right with the date under it) and the text of the act,
// exactly as the app renders it (same colours, directions, moves, SFX, sub-scenes), restyled for print.
// Each scene starts on a new page. Set photos, notes and everything else are left out.
//
// Setup, once:  cd tools && npm install          (fonts: Literata and Noto Sans Display, both with full Greek)
// Needs Playwright with Chromium (preinstalled in Claude's cloud sessions), and the Noto Color Emoji system font for the emoji.
// Usage:        node tools/make_pdf.js --act 1 --date 2026.12.08 [--out "pdf/26.12.08 - The Parian Job - Πράξη Α.pdf"]
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const ROOT = path.join(__dirname, '..'), TOOLS = __dirname;
const ACT = Number(arg('act', '1'));
if (ACT !== 1 && ACT !== 2) throw new Error('--act must be 1 or 2');
const DATE = arg('date', new Date().toISOString().slice(0, 10).replace(/-/g, '.'));   // YYYY.MM.DD, as on the cover
if (!/^\d{4}\.\d\d\.\d\d$/.test(DATE)) throw new Error('--date must look like 2026.12.08');
const L = ACT === 1 ? 'Α' : 'Β';
const OUT = path.resolve(arg('out', path.join(ROOT, 'pdf', `${DATE.slice(2)} - The Parian Job - Πράξη ${L}.pdf`)));
const PT = 10.5;   // body size of the approved version
const FONTS = path.join(TOOLS, 'node_modules', '@fontsource');
if (!fs.existsSync(path.join(FONTS, 'literata')) || !fs.existsSync(path.join(FONTS, 'noto-sans-display'))) throw new Error('fonts missing: run  cd tools && npm install');
const url = f => 'file://' + f.split(path.sep).map(encodeURIComponent).join('/');
const css = f => `<link rel="stylesheet" href="${url(path.join(FONTS, f))}">`;

// every line of the act (except the scene headings, which become the black title bar) must reach the PDF
const D = JSON.parse(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').match(/^const D = (\{.*\});$/m)[1]);
const actScenes = D.scenes.filter(s => s.act === ACT);
const isActBTitle = b => b.k === 'g' && /^ΠΡΑΞΗ ΔΕΥΤΕΡΗ$/.test((b.t || '').trim());   // stored at the end of Sc 7; belongs to Act B
const want = actScenes.flatMap(s => s.blocks).filter(b => b.k !== 'h' && !(ACT === 1 && isActBTitle(b))).map(b => 'b' + b.n);

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 900, height: 1200 } });
  await p.goto(url(path.join(ROOT, 'index.html'))); await p.waitForTimeout(300);
  const scenes = [];
  for (const s of actScenes) {
    await p.evaluate(q => { const k = 'parian-app-v1'; const s = JSON.parse(localStorage.getItem(k) || '{}');
      Object.assign(s, { tab: 'script', scene: q, actor: '', only: false, subs: true }); localStorage.setItem(k, JSON.stringify(s)); history.replaceState(null, '', location.pathname); }, s.seq);
    await p.reload(); await p.waitForTimeout(250);
    scenes.push(await p.evaluate(act1 => {
      const sh = document.getElementById('sheet'), h = sh.querySelector('.scene-head').cloneNode(true); h.querySelectorAll('.small').forEach(e => e.remove());
      const body = sh.querySelector('.sheet').cloneNode(true); body.removeAttribute('style'); body.querySelectorAll('button,img').forEach(e => e.remove());
      if (act1) body.querySelectorAll('.general').forEach(e => { if (/^ΠΡΑΞΗ ΔΕΥΤΕΡΗ$/.test(e.textContent.trim())) e.remove(); });
      // each emoji in its own upright span with the emoji font (inside italic text it would print blank)
      const EMO = /\p{Extended_Pictographic}️?(?:‍\p{Extended_Pictographic}️?)*/gu;
      for (const root of [h, body]) { const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), ts = []; while (w.nextNode()) ts.push(w.currentNode);
        ts.forEach(t => { if (!EMO.test(t.data)) return; EMO.lastIndex = 0; const f = document.createDocumentFragment(); let i = 0;
          for (const m of t.data.matchAll(EMO)) { f.append(t.data.slice(i, m.index)); const sp = document.createElement('span'); sp.className = 'emo'; sp.textContent = m[0]; f.append(sp); i = m.index + m[0].length; }
          f.append(t.data.slice(i)); t.replaceWith(f); }); }
      return { head: h.outerHTML, body: body.innerHTML };
    }, ACT === 1));
  }
  const got = scenes.flatMap(s => [...s.body.matchAll(/ id="(b[0-9.]+)"/g)].map(m => m[1]));
  const miss = want.filter(x => !got.includes(x));
  if (miss.length || got.length !== want.length) throw new Error(`lines missing from the PDF: ${miss.join(', ') || got.length + ' of ' + want.length}`);

  const html = `<!doctype html><html lang="el"><head><meta charset="utf-8"><title>The Parian Job · Πράξη ${L} · ${DATE}</title>
${css('literata/400.css')}${css('literata/400-italic.css')}${css('literata/700.css')}${css('literata/700-italic.css')}
${css('noto-sans-display/600.css')}${css('noto-sans-display/800.css')}${css('noto-sans-display/900.css')}
<style>
@page { size: A4; margin: 10mm 11mm 12mm 11mm;
  @bottom-left { content: "THE PARIAN JOB · ΠΡΑΞΗ ${L} · ${DATE}"; font: 800 6.6pt 'Noto Sans Display'; letter-spacing: .14em; color: #111; }
  @bottom-right { content: counter(page) " / " counter(pages); font: 800 7pt 'Noto Sans Display'; color: #111; } }
@page cover { margin: 0; @bottom-left { content: none; } @bottom-right { content: none; } }
:root { --ink: #111; --soft: #555; --grey: #f1f1ef; --blue: #25a9ea; --blue-wash: #e8f8ff; --sky: #8fd0f0; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; color: var(--ink); font: ${PT}pt/1.27 Literata, 'Noto Sans Display', 'DejaVu Sans', 'Noto Color Emoji', serif; font-kerning: normal; hyphens: manual; }
/* cover */
.cover { page: cover; position: relative; width: 210mm; height: 297mm; break-after: page; overflow: hidden; display: flex; align-items: center; justify-content: center; }
.cover .title { display: block; width: 172mm; }
.cover .corner { position: absolute; right: 13mm; bottom: 13mm; width: 74mm; text-align: right; }
.cover .team { display: block; width: 74mm; }
.cover .date { font: 900 21pt/1 'Noto Sans Display'; letter-spacing: .05em; margin: 3.2mm 0 0; }
/* scenes */
.scene { break-before: page; }
.scene:first-of-type { break-before: auto; }
.scene-head { background: var(--ink); color: #fff; border-left: 4.5mm solid var(--sky); padding: 2mm 3.4mm 2.2mm; margin: 3.4mm 0 1.8mm; break-after: avoid; break-inside: avoid; }
.scene:first-of-type .scene-head { margin-top: 0; }
.scene-head small { font: 900 6.8pt 'Noto Sans Display'; letter-spacing: .18em; color: var(--sky); }
.scene-head h2 { font: 900 12pt/1.15 'Noto Sans Display'; letter-spacing: .01em; margin: .5mm 0 0; }
.subhead { font: 800 8pt 'Noto Sans Display'; letter-spacing: .02em; background: var(--blue-wash); border: .8pt solid var(--ink); padding: .5mm 2.2mm; margin: 2.2mm 0 1.1mm; break-after: avoid; break-inside: avoid; }
.block { border-left: 2pt solid #d7d7d2; padding: .35mm 2.2mm .45mm; margin: 0 0 .75mm; break-inside: avoid; orphans: 2; widows: 2; }
.block.dialogue { border-left: 3pt solid var(--ac, #d7d7d2); }
.speaker { display: flex; flex-wrap: wrap; align-items: baseline; margin: 0 0 .2mm; font: 800 7.1pt 'Noto Sans Display'; letter-spacing: .05em; text-transform: uppercase; }
.speaker small { font: 600 6.4pt 'Noto Sans Display'; letter-spacing: .04em; color: var(--soft); margin-left: 1.1mm; text-transform: none; }
.say { display: block; }
.say .t { background: var(--actor, transparent); -webkit-box-decoration-break: clone; box-decoration-break: clone; padding: 0 .55mm; }
.par { display: block; font-style: italic; color: var(--soft); font-size: .92em; margin: 0 0 0 3.5mm; }
.par.pzl { text-align: center; font-style: normal; margin: .4mm 0; }
.block.direction { font-style: italic; color: #3b3b38; font-size: .93em; }
.nm { background: var(--pc); padding: 0 .5mm; font-style: normal; font-weight: 700; }
.mv { font: 700 6.9pt/1.3 'Noto Sans Display'; letter-spacing: .01em; border: .8pt dashed var(--ink); background: #fffbe6; padding: .25mm 2mm; margin: 0 0 .75mm; break-inside: avoid; }
.mv .nm { font-weight: 800; }
.block.cue { display: flex; gap: 2mm; align-items: baseline; flex-wrap: wrap; background: var(--grey); border: .8pt solid var(--ink); font-weight: 700; font-size: .9em; padding: .35mm 2mm; }
.cue-label { display: inline-flex; gap: 1mm; align-items: center; background: var(--ink); color: #fff; font: 900 6.2pt 'Noto Sans Display'; letter-spacing: .14em; padding: .2mm 1.4mm; flex: none; }
.cue-emoji { font: 8pt 'Noto Color Emoji'; letter-spacing: 0; }
.cue-by { margin-left: auto; font: 800 6.3pt 'Noto Sans Display'; letter-spacing: .06em; text-transform: uppercase; white-space: nowrap; }
.cue-by.rec { font: italic 400 7pt Literata; color: var(--soft); text-transform: none; letter-spacing: 0; }
.heading-block { font: 900 8.5pt 'Noto Sans Display'; letter-spacing: .1em; text-transform: uppercase; border-bottom: 1pt solid var(--ink); margin: 2mm 0 1mm; }
.general { text-align: center; font: 900 10pt 'Noto Sans Display'; letter-spacing: .22em; margin: 5mm 0 2mm; }
.emo { font-family: 'Noto Color Emoji'; font-style: normal; font-weight: 400; letter-spacing: 0; }
</style></head><body>
<section class="cover"><img class="title" src="${url(path.join(TOOLS, 'assets', 'title-logo.png'))}" alt="The Parian Job"><div class="corner"><img class="team" src="${url(path.join(TOOLS, 'assets', 'team-logo.png'))}" alt="Θεατρική ομάδα Νηρέα"><div class="date">${DATE}</div></div></section>
${scenes.map(s => `<section class="scene">${s.head}${s.body}</section>`).join('\n')}
</body></html>`;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'parian-pdf-')), file = path.join(dir, 'act.html'); fs.writeFileSync(file, html);
  const q = await b.newPage(); await q.goto(url(file)); await q.evaluate(() => document.fonts.ready); await q.waitForTimeout(600);
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  await q.pdf({ path: OUT, preferCSSPageSize: true, printBackground: true });
  await b.close(); fs.rmSync(dir, { recursive: true, force: true });
  console.log(`Πράξη ${L}: ${scenes.length} σκηνές, ${got.length} γραμμές → ${OUT}`);
})().catch(e => { console.error(e.message); process.exit(1); });
