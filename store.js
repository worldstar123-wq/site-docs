// 저장소: 모든 서류는 이 폰(브라우저) 안에만 저장한다.
const DB = (() => {
  let db = null, mem = null;
  const STORES = ['meta', 'files'];
  const open = () => new Promise((ok, no) => {
    const r = indexedDB.open('site-docs', 1);
    r.onupgradeneeded = () => STORES.forEach((s) => r.result.createObjectStore(s));
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('blocked'));
  });
  const run = (mode, fn) => new Promise((ok, no) => {
    const t = db.transaction(STORES, mode); let req;
    try { req = fn(t); } catch (e) { return no(e); }
    t.oncomplete = () => ok(req && req.result); t.onerror = t.onabort = () => no(t.error || new Error('저장 실패'));
  });
  return {
    async init() { try { db = await open(); } catch (e) { mem = { meta: new Map(), files: new Map() }; } return !mem; },
    get: async (s, k) => mem ? mem[s].get(k) : run('readonly', (t) => t.objectStore(s).get(k)),
    // 서류 파일과 목록을 한 번에 저장해서, 중간에 꺼져도 어긋나지 않게 한다.
    async commit(state, put = {}, del = []) {
      if (mem) { mem.meta.set('state', structuredClone(state)); Object.entries(put).forEach(([k, v]) => mem.files.set(k, v)); del.forEach((k) => mem.files.delete(k)); return; }
      return run('readwrite', (t) => { const f = t.objectStore('files'); Object.entries(put).forEach(([k, v]) => f.put(v, k)); del.forEach((k) => f.delete(k)); t.objectStore('meta').put(state, 'state'); });
    },
    async replaceAll(state, files) {
      if (mem) { mem.files = new Map(Object.entries(files)); mem.meta.set('state', structuredClone(state)); return; }
      return run('readwrite', (t) => { const f = t.objectStore('files'); f.clear(); Object.entries(files).forEach(([k, v]) => f.put(v, k)); t.objectStore('meta').put(state, 'state'); });
    }
  };
})();
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const SLOTS = [['사업자등록증', 0], ['건설기계등록증', 0], ['정기검사증', -1], ['비파괴 성적서', 6], ['보험증권', -1], ['조종사면허증', 0], ['안전교육이수증', 0], ['장비 제원표', 0], ['작업계획서', 0]];
const BIZ = [['사업자등록증', 0], ['통장 사본', 0], ['대표자 신분증', 0], ['통신판매업 신고증', 0], ['국세 완납증명서', -1], ['지방세 완납증명서', -1], ['부가세 증명원', 0], ['계약서', 0]];
const newPerson = (name, list = SLOTS) => ({ id: uid(), name, slots: list.map(([n, cycle]) => ({ id: uid(), name: n, cycle, versions: [] })) });
const firstState = () => ({ v: 1, people: [newPerson('아빠')], sites: [], log: [], lastBackup: 0 });

// 날짜 계산 (폰의 현지 날짜 기준)
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addMonths = (s, n) => { const a = parse(s), day = a.getDate(), t = new Date(a.getFullYear(), a.getMonth() + n, 1); t.setDate(Math.min(day, new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate())); return ymd(t); };
const daysTo = (s) => { const a = parse(s), n = new Date(); return Math.round((Date.UTC(a.getFullYear(), a.getMonth(), a.getDate()) - Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5); };
const pretty = (s) => s.replaceAll('-', '.');
// cycle: 0 = 안 바뀜, 3·6 = 검사한 날부터 몇 개월, -1 = 끝나는 날을 직접 입력
function status(slot) {
  const v = slot.versions[0];
  if (!v) return { k: 'none' };
  if (!slot.cycle) return { k: 'ok' };
  const due = slot.cycle > 0 ? v.date && addMonths(v.date, slot.cycle) : v.until;
  if (!due) return { k: 'ask', t: '날짜 넣기' };
  const n = daysTo(due);
  if (n < 0) return { k: 'over', t: '만료됨', due };
  if (n <= 30) return { k: 'soon', t: n ? n + '일 남음' : '오늘까지', due };
  return { k: 'ok', due };
}
