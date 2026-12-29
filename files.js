// 사진·PDF 읽기, 묶기, 보내기
const LIMIT = 10; // 크롬은 한 번에 파일 10개까지만 공유할 수 있다
const pdfOpt = { isEvalSupported: false, cMapUrl: 'vendor/cmaps/', cMapPacked: true };
const canvasBlob = (c, q) => new Promise((ok, no) => c.toBlob((b) => b ? ok(b) : no(new Error('사진을 만들지 못했어요')), 'image/jpeg', q));
function draw(src, w, h, max) {
  const s = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s));
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height); return c;
}
async function loadImg(blob) {
  const u = URL.createObjectURL(blob);
  try { const i = new Image(); i.src = u; await i.decode(); return i; } finally { URL.revokeObjectURL(u); }
}
async function openPdf(blob) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
  return pdfjsLib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), ...pdfOpt }).promise;
}
async function pageCanvas(doc, n, max) {
  const p = await doc.getPage(n), a = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: max / Math.max(a.width, a.height) }), c = document.createElement('canvas');
  c.width = Math.round(v.width); c.height = Math.round(v.height);
  await p.render({ canvasContext: c.getContext('2d'), viewport: v, background: '#fff' }).promise; return c;
}
const isPdf = (f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name || '');
// 고른 파일 → { files:[Blob], thumb, wide, pages }
async function importFiles(list) {
  const out = []; let first = null, pages = 0;
  for (const f of list) {
    if (isPdf(f)) {
      let d; try { d = await openPdf(f); } catch (e) { throw new Error(e && e.name === 'PasswordException' ? '암호가 걸린 PDF예요. 암호를 풀고 넣어 주세요.' : 'PDF를 열지 못했어요. 다른 파일로 해 보세요.'); }
      if (!first) first = await pageCanvas(d, 1, 900);
      pages += d.numPages; d.destroy(); out.push(new Blob([await f.arrayBuffer()], { type: 'application/pdf' }));
    } else {
      let i; try { i = await loadImg(f); } catch (e) { throw new Error('이 사진은 열 수 없어요. 카메라로 다시 찍어 보세요.'); }
      const c = draw(i, i.naturalWidth, i.naturalHeight, 2400); if (!first) first = c;
      pages++; out.push(await canvasBlob(c, .88));
    }
  }
  const t = draw(first, first.width, first.height, 480);
  return { files: out, thumb: await canvasBlob(t, .8), wide: first.width > first.height, pages };
}
// 첫 장이 바뀌었을 때 목록 그림을 다시 만든다
async function makeThumb(blob) {
  let c; if (blob.type === 'application/pdf') { const d = await openPdf(blob); c = await pageCanvas(d, 1, 900); d.destroy(); } else { const i = await loadImg(blob); c = draw(i, i.naturalWidth, i.naturalHeight, 900); }
  return { thumb: await canvasBlob(draw(c, c.width, c.height, 480), .8), wide: c.width > c.height };
}
// 서류 보기용 그림
async function previews(blobs) {
  const r = [];
  for (const b of blobs) if (b.type === 'application/pdf') { const d = await openPdf(b); for (let n = 1; n <= d.numPages; n++) r.push(await canvasBlob(await pageCanvas(d, n, 1400), .85)); d.destroy(); } else r.push(b);
  return r;
}
async function toPdf(items) {
  const { PDFDocument } = PDFLib, out = await PDFDocument.create();
  const addJpg = async (blob) => {
    const im = await out.embedJpg(await blob.arrayBuffer()), land = im.width > im.height, W = land ? 841.89 : 595.28, H = land ? 595.28 : 841.89;
    const s = Math.min(W / im.width, H / im.height), p = out.addPage([W, H]);
    p.drawImage(im, { x: (W - im.width * s) / 2, y: (H - im.height * s) / 2, width: im.width * s, height: im.height * s });
  };
  for (const it of items) for (const b of it.blobs) {
    if (b.type !== 'application/pdf') { await addJpg(b); continue; }
    try { const src = await PDFDocument.load(await b.arrayBuffer()); (await out.copyPages(src, src.getPageIndices())).forEach((p) => out.addPage(p)); }
    catch (e) { const d = await openPdf(b); for (let n = 1; n <= d.numPages; n++) await addJpg(await canvasBlob(await pageCanvas(d, n, 2200), .88)); d.destroy(); }
  }
  return new Blob([await out.save()], { type: 'application/pdf' });
}
const safe = (s) => s.replace(/[\\/:*?"<>|#%&{}$!'@+`=\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || '서류';
// items: [{ person, name, blobs }] → 보낼 파일들
async function makeFiles(items, asPdf, site) {
  if (asPdf) return [new File([await toPdf(items)], safe(site + ' 서류') + '.pdf', { type: 'application/pdf' })];
  const many = new Set(items.map((i) => i.person)).size > 1, r = [];
  for (const it of items) { const ps = await previews(it.blobs); ps.forEach((b, n) => r.push(new File([b], safe(`${pad(r.length + 1)} ${many ? it.person + ' ' : ''}${it.name}${ps.length > 1 ? ' ' + (n + 1) : ''}`) + '.jpg', { type: 'image/jpeg' }))); }
  return r;
}
const mb = (n) => n < 1048576 ? Math.max(1, Math.round(n / 1024)) + 'KB' : (n / 1048576).toFixed(1) + 'MB';
const framed = () => { try { return window.top !== window; } catch (e) { return true; } };
const canSend = (files) => { try { return !framed() && !!navigator.canShare && navigator.canShare({ files }); } catch (e) { return false; } };
function saveFile(f) { const a = document.createElement('a'), u = URL.createObjectURL(f); a.href = u; a.download = f.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
// 백업: 목록(state.json)과 서류 파일을 zip 하나로
async function makeBackup(state) {
  const z = { 'state.json': fflate.strToU8(JSON.stringify(state)) };
  for (const id of fileIds(state)) { const b = await DB.get('files', id); if (b) z['files/' + id + (b.type === 'application/pdf' ? '.pdf' : '.jpg')] = new Uint8Array(await b.arrayBuffer()); }
  return new File([fflate.zipSync(z, { level: 0 })], `현장서류 백업 ${ymd(new Date())}.zip`, { type: 'application/zip' });
}
async function readBackup(file) {
  const bad = new Error('이 앱에서 만든 백업 파일이 아니에요.'); let z, s;
  try { z = fflate.unzipSync(new Uint8Array(await file.arrayBuffer())); s = JSON.parse(fflate.strFromU8(z['state.json'])); } catch (e) { throw bad; }
  if (s.v !== 1 || !Array.isArray(s.people) || !s.people.length) throw bad;
  const files = {}; Object.keys(z).forEach((k) => { const m = k.match(/^files\/([a-z0-9]+)\.(pdf|jpg)$/); if (m) files[m[1]] = new Blob([z[k]], { type: m[2] === 'pdf' ? 'application/pdf' : 'image/jpeg' }); });
  if (fileIds(s).some((id) => !files[id])) throw new Error('백업 파일이 일부 빠져 있어요. 다른 백업으로 해 보세요.');
  return { state: s, files };
}
const verIds = (v) => [v.thumb, ...v.files];
const fileIds = (s) => s.people.flatMap((p) => p.slots.flatMap((d) => d.versions.flatMap(verIds)));
