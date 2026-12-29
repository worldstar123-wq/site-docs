'use strict';
const $ = (q, r = document) => r.querySelector(q);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PATHS = {
  back: 'M15 5l-7 7 7 7', next: 'M9 6l6 6-6 6', down: 'M6 9l6 6 6-6', up: 'M6 15l6-6 6 6', more: 'M12 5.5v.01M12 12v.01M12 18.5v.01', x: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14', check: 'M5 12.5l4.5 4.5L19 7.5',
  folder: 'M3.5 7v11.5h17v-10H12L10 6H3.5z', site: 'M4 20.5V9l8-5 8 5v11.5M9 20.5v-6h6v6M2.5 20.5h19', send: 'M20.5 3.5L10 14M20.5 3.5L14 20.5 10 14 3.5 10z', clock: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17M12 7.5V12l3 2',
  me: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4 20.5c.5-4.5 3.5-6 8-6s7.5 1.5 8 6', cam: 'M4 8h3.5L9 5.5h6L16.5 8H20v11H4zM12 9.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7', pdf: 'M6 3.5h8l4 4v13H6zM14 3.5v4h4M9 12h6M9 16h6', pic: 'M4 5h16v14H4zM4 16l5-5 4 4 2.5-2.5L20 17'
};
const ico = (n, s = 26) => `<svg aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${n === 'more' ? 3 : 1.9}" stroke-linecap="round" stroke-linejoin="round" style="flex:none"><path d="${PATHS[n]}"/></svg>`;

let S, V = { n: 'home' }, who = null, sel = [], siteId = null, sheetOpen = false, onClosed = null, target = null, ready = null, job = 0, stored = true, busy = false, picking = false, onPicked = null, fromHow = false, adding = false;
const app = $('#app'), sheetEl = $('#sheet');
const person = () => S.people.find((p) => p.id === who) || S.people[0];
const find = (id) => { for (const p of S.people) { const d = p.slots.find((x) => x.id === id); if (d) return { p, d }; } return null; };
const site = (id = siteId) => S.sites.find((x) => x.id === id);
let tt; const toast = (m) => { const t = $('#toast'); t.textContent = m; t.className = 'on'; clearTimeout(tt); tt = setTimeout(() => { t.className = ''; }, 3200); };

// 바꾼 내용은 저장이 끝난 뒤에만 화면에 반영한다.
let chain = Promise.resolve();
const change = (fn, put, del) => (chain = chain.catch(() => {}).then(async () => { const n = structuredClone(S); fn(n); await DB.commit(n, put, del); S = n; }));
const inn = (s, id) => { for (const p of s.people) { const d = p.slots.find((x) => x.id === id); if (d) return d; } };

const urls = new Map();
const pic = (id, cls = '') => `<img data-f="${esc(id)}" class="${cls}" alt="" ${urls.has(id) ? `src="${urls.get(id)}"` : ''}>`;
async function hydrate(root) { for (const i of root.querySelectorAll('img[data-f]:not([src])')) { const id = i.dataset.f; if (!urls.has(id)) { const b = await DB.get('files', id); if (!b) continue; if (!urls.has(id)) urls.set(id, URL.createObjectURL(b)); } i.src = urls.get(id); } }

// ── 화면 ──
const tabs = (on) => { const t = (k, l, i) => `<button data-a="tab" data-v="${k}" class="${on === k ? 'on' : ''}" ${on === k ? 'aria-current="page"' : ''}>${ico(i, 25)}${l}</button>`; return `<nav class="tabs"><div>${t('home', '서류함', 'folder')}${t('sites', '현장', 'site')}<button class="go" data-a="send" aria-label="서류 보내기">${ico('send', 27)}</button>${t('log', '보낸 기록', 'clock')}${t('me', '설정', 'me')}</div></nav>`; };
const sub = (t, extra = '') => `<div class="bar sub"><button class="ib" data-a="back" aria-label="뒤로">${ico('back')}</button><h1>${esc(t)}</h1>${extra}</div>`;
const pagesOf = (v) => v.pages || v.files.length;
const thumb = (d, pickMode) => {
  const st = status(d), v = d.versions[0], at = sel.indexOf(d.id);
  return `<span class="th ${st.t ? 'b-' + st.k : ''}">${v ? pic(v.thumb, v.wide ? 'wide' : '') : `<span class="none">${pickMode ? '없음' : ico('plus', 24) + '추가하기'}</span>`}${v && pagesOf(v) > 1 ? `<span class="cnt">${pagesOf(v)}장</span>` : ''}${st.t ? `<span class="tag ${st.k}">${st.t}</span>` : ''}${pickMode && V.n === 'send' && rule(site(), d.name) === 'no' ? '<span class="ban">안 보내는 서류</span>' : ''}${pickMode && v ? `<span class="no">${at >= 0 ? at + 1 : ''}</span>` : ''}</span>`;
};
const dues = () => S.people.flatMap((p) => p.slots.map((d) => ({ p, d, st: status(d) }))).filter((x) => ['soon', 'over', 'ask'].includes(x.st.k)).sort((a, b) => (a.st.due || '9') < (b.st.due || '9') ? -1 : 1);
const when = (t) => { const d = new Date(t); return `${d.getMonth() + 1}월 ${d.getDate()}일`; };

// 설치: 갤럭시는 설치 창을 바로 띄우고, 아이폰은 방법을 알려준다.
let installEv = null;
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const iphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const canInstall = () => !framed() && !installed();
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEv = e; });
addEventListener('appinstalled', () => { installEv = null; if (S && !sheetOpen) render(); toast('설치했어요. 홈 화면에서 열어 주세요.'); });

// 현장 규칙: rule[서류 이름] = 'yes'(필요) | 'no'(안 보냄)
const rule = (s, name) => (s && s.rule && s.rule[name]) || '';
const siteLogs = (s) => S.log.filter((l) => l.sid ? l.sid === s.id : l.site === s.name);
const names = (l) => [...new Set(l)].join(', ');
// 이 현장에 누구의 어떤 서류를 보냈는지 (가장 최근 것 기준)
function sentTo(s) {
  const m = new Map();
  for (const l of siteLogs(s)) for (const d of l.docs) {
    const p = d.pid ? S.people.find((x) => x.id === d.pid) : S.people.find((x) => x.name === d.p), k = p ? p.id : d.p;
    if (!m.has(k)) m.set(k, { p, name: p ? p.name : d.p, at: l.at, docs: new Map() });
    const o = m.get(k), slot = p && (d.did ? p.slots.find((x) => x.id === d.did) : p.slots.find((x) => x.name === d.n)), dk = slot ? slot.id : d.n;
    if (!o.docs.has(dk)) o.docs.set(dk, { name: slot ? slot.name : d.n, at: l.at, slot, changed: !!(slot && d.vid && slot.versions[0] && slot.versions[0].id !== d.vid) });
  }
  return [...m.values()];
}
const noPicked = () => { const s = site(); return s ? sel.map(find).filter((f) => f && rule(s, f.d.name) === 'no') : []; };
const missing = () => { const s = site(); if (!s || !s.rule) return []; const ps = S.people.filter((p) => picked(p)); return ps.flatMap((p) => Object.keys(s.rule).filter((n) => s.rule[n] === 'yes' && !siteHas(s, p, n) && !p.slots.some((d) => d.name === n && sel.includes(d.id)) && p.slots.some((d) => d.name === n)).map((n) => p.name + ' ' + n)); };
const siteHas = (s, p, n) => sentTo(s).some((o) => o.p === p && [...o.docs.values()].some((d) => d.name === n && !d.changed));
const usable = (id) => { const f = find(id); return f && f.d.versions[0] && !(V.n === 'send' && rule(site(), f.d.name) === 'no'); };
const has = (p) => p.slots.map((d) => d.id).filter(usable);
const picked = (p) => p.slots.filter((d) => sel.includes(d.id)).length;
const allOn = (p) => has(p).length > 0 && has(p).every((id) => sel.includes(id));
const allBtn = (p) => `<button class="tx all" data-a="all" ${has(p).length ? '' : 'disabled'}>${allOn(p) ? '전체 해제' : '전체 선택'}</button>`;
const pickCell = (d) => `<button class="doc ${sel.includes(d.id) ? 'on' : ''}" data-a="toggle" data-id="${d.id}" aria-pressed="${sel.includes(d.id)}"><b>${esc(d.name)}</b>${thumb(d, true)}</button>`;
const sendBar = () => `<div class="foot"><div><button class="cta" data-a="how" ${sel.length ? '' : 'disabled'}>${sel.length ? sel.length + '개 보내기' : '서류를 골라 주세요'}</button></div></div>`;
const views = {
  home() {
    const p = person(), n = dues().length;
    return `${picking ? `<div class="bar sub"><button class="ib" data-a="pickEnd" aria-label="고르기 끝내기">${ico('x')}</button><h1>${sel.length ? sel.length + '개 골랐어요' : '서류를 골라 주세요'}</h1>${allBtn(p)}</div>` : '<div class="bar"><h1>서류함</h1><button class="tx" data-a="pickStart">선택</button><button class="tx" data-a="edit">칸 편집</button></div>'}
    <div class="faces">${S.people.map((x) => `<button data-a="who" data-id="${x.id}" class="${x.id === p.id ? 'on' : ''}" aria-pressed="${x.id === p.id}"><i>${esc([...x.name].length > 2 && /^\S+$/.test(x.name) ? [...x.name].slice(-2).join('') : [...x.name].slice(0, 2).join(''))}</i><span>${esc(x.name)}${picking && picked(x) ? ` <em>${picked(x)}</em>` : ''}</span></button>`).join('')}${picking ? '' : `<button data-a="addPerson"><i>${ico('plus', 24)}</i><span>추가</span></button>`}</div>
    ${!picking && canInstall() ? `<button class="note inst" data-a="install"><span>폰에 설치하고 쓰세요</span>${ico('next', 20)}</button>` : ''}
    ${!picking && n ? `<button class="note" data-a="dues"><span>확인할 서류가 ${n}개 있어요</span>${ico('next', 20)}</button>` : ''}
    <div class="grid">${p.slots.map((d) => picking ? pickCell(d) : `<button class="doc" data-a="doc" data-id="${d.id}"><b>${esc(d.name)}</b>${thumb(d)}</button>`).join('')}${picking ? '' : `<button class="doc" data-a="addSlot"><b>새 칸</b><span class="th"><span class="none">${ico('plus', 24)}칸 만들기</span></span></button>`}</div>${picking ? sendBar() : tabs('home')}`;
  },
  doc() {
    const f = find(V.id); if (!f) return views.home();
    const { p, d } = f, v = d.versions[0], st = status(d), cyc = [[0, '안 바뀜'], [3, '3개월'], [6, '6개월'], [-1, '날짜 지정']];
    return `${sub(d.name, `<button class="ib" data-a="docMenu" aria-label="더보기">${ico('more')}</button>`)}
    <div class="view" id="view">${v ? '<span class="none">여는 중이에요</span>' : '<span class="none">아직 넣은 서류가 없어요</span>'}</div>
    ${v ? `<div class="pg"><b>모두 ${pagesOf(v)}장</b><button data-a="addPage">${ico('plus', 20)}장 추가</button>${v.files.length > 1 ? '<button data-a="pages">순서·지우기</button>' : ''}</div>` : ''}
    <div class="rows"><div class="row"><span>누구 서류</span><strong>${esc(p.name)}</strong></div>
    <div class="row" style="border:0;min-height:48px"><span>바뀌는 주기</span></div><div class="cyc">${cyc.map(([n, t]) => `<button data-a="cycle" data-n="${n}" class="${d.cycle === n ? 'on' : ''}" aria-pressed="${d.cycle === n}">${t}</button>`).join('')}</div>
    ${v && d.cycle > 0 ? `<label class="row"><span>검사한 날</span><input type="date" id="d-date" value="${esc(v.date || '')}"></label>` : ''}${v && d.cycle < 0 ? `<label class="row"><span>끝나는 날</span><input type="date" id="d-until" value="${esc(v.until || '')}"></label>` : ''}
    ${v && d.cycle ? `<div class="row"><span>다음 교체일</span><span class="r">${st.due ? `<strong>${pretty(st.due)}</strong>` : '날짜를 넣어 주세요'}${st.t && st.due ? `<em class="chip ${st.k}" style="font-style:normal">${st.t}</em>` : ''}</span></div>` : ''}
    ${st.due ? `<a class="row" style="text-decoration:none;color:inherit" target="_blank" rel="noopener" href="${esc(calendar(p, d, st.due))}"><span>폰 달력에 넣기</span>${ico('next', 20)}</a>` : ''}
    ${d.versions.length > 1 ? `<button class="row" data-a="old"><span>지난 서류</span><span class="r">${d.versions.length - 1}개 ${ico('next', 20)}</span></button>` : ''}</div>
    <div class="foot"><div>${v ? `<button class="gray" data-a="sendOne">보내기</button>` : ''}<button class="cta" data-a="put">${ico('cam', 24)}${v ? '새 서류로 바꾸기' : '서류 넣기'}</button></div></div>`;
  },
  send() {
    const p = person(), s = site();
    return `${sub('보낼 서류 고르기', allBtn(p))}
    <button class="pick" data-a="pickSite"><span>받을 현장</span><b>${s ? esc(s.name) : '안 정함'}</b>${ico('down', 22)}</button>
    <div class="seg">${S.people.map((x) => { const n = x.slots.filter((d) => sel.includes(d.id)).length; return `<button data-a="who" data-id="${x.id}" class="${x.id === p.id ? 'on' : ''}" aria-pressed="${x.id === p.id}">${esc(x.name)}${n ? `<em>${n}</em>` : ''}</button>`; }).join('')}</div>
    <div class="grid">${p.slots.map(pickCell).join('')}</div>${sendBar()}`;
  },
  sites() {
    return `<div class="bar"><h1>현장</h1><button class="ib" data-a="addSite" aria-label="현장 추가">${ico('plus')}</button></div>${S.sites.length ? `<div class="rows">${S.sites.map((s) => {
      const ds = s.docs.map(find).filter((f) => f && f.d.versions[0]), over = ds.filter((f) => status(f.d).k === 'over');
      const ppl = sentTo(s), no = Object.keys(s.rule || {}).filter((n) => s.rule[n] === 'no');
      return `<div class="site"><div><button data-a="site" data-id="${s.id}" style="flex:1"><b>${esc(s.name)}</b><p>${s.last ? `${when(s.last)} 보냄` : '아직 보낸 적 없어요'} · 자세히 보기</p></button><span style="display:flex;flex:none"><button class="re" data-a="again" data-id="${s.id}">${s.last ? '다시 보내기' : '보내기'}</button><button class="ib" data-a="siteMenu" data-id="${s.id}" aria-label="${esc(s.name)} 더보기" style="margin-right:-12px">${ico('more')}</button></span></div>
      ${ds.length ? `<div class="mini">${ds.slice(0, 5).map((f) => pic(f.d.versions[0].thumb)).join('')}${ds.length > 5 ? `<span>+${ds.length - 5}</span>` : ''}</div>` : ''}${ppl.length ? `<p style="margin-top:10px">보낸 사람: <b class="in">${esc(names(ppl.map((o) => o.name)))}</b></p>` : ''}${no.length ? `<p>안 보내는 서류: <b class="in">${esc(no.join(', '))}</b></p>` : ''}${over.length ? `<p class="bad">${esc(over.map((f) => f.d.name).join(', '))} 만료됐어요. 바꾸고 보내세요.</p>` : ''}</div>`;
    }).join('')}</div>` : '<div class="empty"><b>아직 현장이 없어요</b>현장을 만들어 두면 다음에는 같은 서류를 바로 다시 보낼 수 있어요.</div>'}${tabs('sites')}`;
  },
  site() {
    const s = site(V.id); if (!s) return views.sites();
    const ppl = sentTo(s), from = ppl.some((o) => o.p) ? ppl.filter((o) => o.p).map((o) => o.p) : S.people, all = [...new Set([...from.flatMap((p) => p.slots.map((d) => d.name)), ...Object.keys(s.rule || {})])], logs = siteLogs(s);
    return `${sub(s.name, `<button class="ib" data-a="siteMenu" data-id="${s.id}" aria-label="더보기">${ico('more')}</button>`)}
    <button class="pick memo" data-a="memo"><b>${s.memo ? esc(s.memo) : '메모 적기 (예: 보험증권은 달라고 할 때만)'}</b></button>
    <div class="rows"><h2 class="h">누구 서류를 보냈나</h2>${ppl.length ? ppl.map((o) => { const ds = [...o.docs.values()], sent = new Set(ds.map((d) => d.name)), not = o.p ? o.p.slots.filter((d) => d.versions[0] && !sent.has(d.name)).map((d) => d.name) : [], ch = ds.filter((d) => d.changed).map((d) => d.name);
      return `<div class="who"><div><b>${esc(o.name)}</b><span>마지막 ${when(o.at)}</span></div><p><em class="chip y">보냄 ${ds.length}</em>${esc(names(ds.map((d) => d.name)))}</p>${not.length ? `<p><em class="chip g">안 보냄 ${not.length}</em>${esc(names(not))}</p>` : ''}${ch.length ? `<p class="bad">보낸 뒤에 새로 바뀐 서류: ${esc(names(ch))}</p>` : ''}</div>`; }).join('') : '<p class="soft">아직 보낸 서류가 없어요. 보내면 사람별로 여기에 남아요.</p>'}
    <h2 class="h">이 현장이 원하는 서류</h2><p class="soft">'안 보냄'으로 해 두면 고를 때 빠지고, 실수로 넣으면 알려줘요.</p>
    ${all.map((n) => { const k = rule(s, n), b = (v, t) => `<button data-a="rule" data-n="${esc(n)}" data-v="${v}" class="${k === v ? 'on ' + v : ''}" aria-pressed="${k === v}">${t}</button>`; return `<div class="rl"><span>${esc(n)}</span><div>${b('yes', '필요')}${b('no', '안 보냄')}</div></div>`; }).join('')}
    ${logs.length ? `<h2 class="h">보낸 날짜</h2>${logs.map(logRow).join('')}` : ''}</div>
    <div class="foot"><div><button class="cta" data-a="again" data-id="${s.id}">이 현장에 보내기</button></div></div>`;
  },
  log() {
    return `<div class="bar"><h1>보낸 기록</h1></div>${S.log.length ? `<div class="rows">${S.log.map((l) => logRow(l, true)).join('')}</div>` : '<div class="empty"><b>보낸 기록이 없어요</b>서류를 보내면 언제, 어디에, 뭘 보냈는지 여기에 남아요.</div>'}${tabs('log')}`;
  },
  me() {
    return `<div class="bar"><h1>설정</h1></div><div class="rows">${stored ? '' : '<p class="warn">이 화면에서는 저장이 안 돼요. 닫으면 서류가 사라져요.</p>'}
    ${canInstall() ? `<button class="row" data-a="install"><span style="color:inherit">폰에 설치하기</span>${ico('next', 20)}</button>` : ''}
    <button class="row" data-a="backup"><span style="color:inherit">백업 파일 만들기</span><span class="r" style="color:var(--sub);font-size:15px">${S.lastBackup ? when(S.lastBackup) + '에 했어요' : '아직 안 했어요'} ${ico('next', 20)}</span></button>
    <button class="row" data-a="restore"><span style="color:inherit">백업 불러오기</span>${ico('next', 20)}</button>
    <p style="padding-top:18px;color:var(--sub)">서류는 인터넷에 올라가지 않고 이 폰에만 저장돼요. 폰을 잃어버리거나 브라우저 기록을 지우면 같이 없어지니, 서류를 바꾼 뒤에는 백업해 두세요.</p><p style="padding-top:10px;color:var(--sub)">백업 파일에는 면허증 같은 개인정보가 그대로 들어 있어요. 남에게 보내지 마세요.</p></div>${tabs('me')}`;
  }
};
function logRow(l, full) { const who = esc(names(l.docs.map((d) => d.p))), t = when(l.at); return `<button class="row" data-a="logItem" data-id="${l.id}"><span style="color:inherit;flex:1"><strong style="display:block">${full === true ? esc(l.site) : t}</strong><small style="color:var(--sub);font-size:15px">${full === true ? t + ' · ' : ''}${who} · ${l.docs.length}개</small></span>${ico('next', 20)}</button>`; }
function calendar(p, d, due) { const a = parse(due); a.setDate(a.getDate() - 14); const b = new Date(a); b.setDate(b.getDate() + 1); const f = (x) => ymd(x).replaceAll('-', ''); return 'https://calendar.google.com/calendar/render?action=TEMPLATE&dates=' + f(a) + '/' + f(b) + '&text=' + encodeURIComponent(`${p.name} ${d.name} 바꾸기 (${pretty(due)}까지)`); }

let viewUrls = [], viewJob = 0;
async function showDoc(v, el) {
  const j = ++viewJob; viewUrls.forEach(URL.revokeObjectURL); viewUrls = []; if (!v || !el) return;
  try {
    const ps = await previews(await Promise.all(v.files.map((i) => DB.get('files', i)))); if (j !== viewJob) return;
    viewUrls = ps.map((b) => URL.createObjectURL(b)); el.innerHTML = viewUrls.map((u, i) => `<img src="${u}" alt="${i + 1}쪽">`).join('');
  } catch (e) { if (j === viewJob) el.innerHTML = '<span class="none">서류를 열지 못했어요</span>'; }
}
function render(top) {
  const y = scrollY; app.innerHTML = (views[V.n] || views.home)(); hydrate(app);
  if (V.n === 'doc') { const f = find(V.id); showDoc(f && f.d.versions[0], $('#view')); } else showDoc();
  scrollTo(0, top ? 0 : y);
}
// ── 이동과 아래에서 올라오는 창 (폰의 뒤로 버튼도 된다) ──
function go(v) { V = v; history.pushState({ v }, ''); render(true); }
const hush = () => { $('#toast').className = ''; };
function openSheet(title, html) {
  hush();
  sheetEl.innerHTML = `<div class="dim" data-a="close"></div><section class="card" role="dialog" aria-modal="true" aria-label="${esc(title)}"><header><h2>${esc(title)}</h2><button class="ib" data-a="close" aria-label="닫기">${ico('x')}</button></header>${html}</section>`;
  if (!sheetOpen) { sheetOpen = true; history.pushState({ v: V, sheet: 1 }, ''); }
  hydrate(sheetEl);
}
const closeSheet = () => !sheetOpen ? Promise.resolve() : new Promise((ok) => { onClosed = ok; history.back(); });
addEventListener('popstate', (e) => {
  if (sheetOpen) { sheetOpen = false; job++; sheetEl.innerHTML = ''; const f = onClosed; onClosed = null; if (f) f(); return; }
  if (picking) { picking = false; sel = []; const f = onPicked; onPicked = null; V = { n: 'home' }; render(); if (f) f(); return; }
  V = (e.state && e.state.v) || { n: 'home' }; render(true);
});
addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheetOpen) closeSheet(); if (e.key === 'Enter' && e.target.id === 'ask') { e.preventDefault(); $('[data-a=askOk]')?.click(); } });
let askFn = null, sureFn = null;
function ask(title, value, fn, ph = '') { askFn = fn; openSheet(title, `<input type="text" id="ask" maxlength="30" aria-label="${esc(title)}" placeholder="${esc(ph)}" value="${esc(value)}" autocomplete="off"><button class="cta" data-a="askOk" style="flex:none">저장</button>`); $('#ask').focus(); }
function sure(title, text, yes, fn) { sureFn = fn; openSheet(title, `<p>${esc(text)}</p><div class="two"><button class="gray" data-a="close">취소</button><button class="cta red" data-a="sureOk">${esc(yes)}</button></div>`); }

function editSheet() {
  const p = person();
  openSheet(p.name + ' 서류 칸', `${p.slots.map((d, i) => `<div class="li"><button data-a="renameSlot" data-id="${d.id}">${esc(d.name)}</button><button class="ib" data-a="up" data-id="${d.id}" aria-label="${esc(d.name)} 위로" ${i ? '' : 'disabled'}>${ico('up', 22)}</button><button class="ib" data-a="delSlot" data-id="${d.id}" aria-label="${esc(d.name)} 지우기">${ico('x', 22)}</button></div>`).join('')}<p>이름을 누르면 바꿀 수 있어요.</p><div class="two"><button class="gray" data-a="renamePerson">사람 이름</button><button class="gray" data-a="delPerson" ${S.people.length > 1 ? '' : 'disabled'}>사람 지우기</button></div>`);
}
function pageSheet() {
  const v = find(V.id).d.versions[0];
  openSheet('순서·지우기', v.files.map((id, i) => `<div class="li"><span style="gap:12px"><span class="pt" data-p="${esc(id)}"></span>${i + 1}번째</span><button class="ib" data-a="pageUp" data-i="${i}" aria-label="${i + 1}번째 앞으로" ${i ? '' : 'disabled'}>${ico('up', 22)}</button><button class="ib" data-a="pageDel" data-i="${i}" aria-label="${i + 1}번째 지우기" ${v.files.length > 1 ? '' : 'disabled'}>${ico('x', 22)}</button></div>`).join(''));
  sheetEl.querySelectorAll('.pt').forEach(async (el) => { const b = await DB.get('files', el.dataset.p); el.innerHTML = b && b.type === 'application/pdf' ? ico('pdf', 28) : pic(el.dataset.p, 'old'); hydrate(el); });
}
async function editPages(fn, i) {
  const id = V.id, v = find(id).d.versions[0], l = [...v.files]; fn(l, i);
  const gone = v.files.filter((k) => !l.includes(k)), put = {}; let t = v.thumb, wide = v.wide;
  if (l[0] !== v.files[0]) { const m = await makeThumb(await DB.get('files', l[0])); t = uid(); put[t] = m.thumb; wide = m.wide; gone.push(v.thumb); }
  let n = 0; for (const k of l) { const b = await DB.get('files', k); if (b.type === 'application/pdf') { const d = await openPdf(b); n += d.numPages; d.destroy(); } else n++; }
  await change((s) => { Object.assign(inn(s, id).versions[0], { files: l, thumb: t, wide, pages: n }); }, put, gone); render(); if (sheetOpen) pageSheet();
}
let asPdf = true, learn = null;
const expired = () => sel.map(find).filter((f) => f && status(f.d).k === 'over');
function howSheet() {
  const o = (on, k, i, b, s) => `<button class="opt ${on ? 'on' : ''}" data-a="fmt" data-k="${k}" aria-pressed="${on}">${ico(i, 28)}<span><b>${b}</b><small>${s}</small></span>${on ? `<i style="color:var(--b);display:flex">${ico('check', 24)}</i>` : ''}</button>`;
  const ex = expired(), no = noPicked(), miss = missing();
  openSheet(`서류 ${sel.length}개를 어떻게 보낼까요?`, `${ex.length ? `<p class="warn">${esc(ex.map((f) => `${f.p.name} ${f.d.name}`).join(', '))} 기간이 끝났어요.</p>` : ''}${no.length ? `<div class="warn no2"><span>${esc(site().name)}에는 안 보내기로 한 서류예요: ${esc(names(no.map((f) => f.d.name)))}</span><button data-a="dropNo">빼기</button></div>` : ''}${miss.length ? `<p class="miss">이 현장에 필요한 서류가 빠졌어요: ${esc(names(miss))}</p>` : ''}<button class="pick inn" data-a="howSite"><span>받을 현장</span><b>${esc(site()?.name || '안 정함')}</b>${ico('down', 22)}</button>${o(asPdf, 'pdf', 'pdf', 'PDF 하나로 묶기', esc(safe((site()?.name || '현장') + ' 서류')) + '.pdf')}${o(!asPdf, 'pic', 'pic', '사진으로 보내기', '쪽마다 사진 한 장씩')}<p id="info">파일을 준비하는 중이에요</p><button class="cta" data-a="share" id="share" style="flex:none" disabled>카카오톡·문자로 보내기</button>`);
  prepare();
}
// 누르는 순간 바로 공유창이 뜨도록 파일을 미리 만들어 둔다.
async function prepare() {
  const j = ++job; ready = null;
  try {
    const items = []; for (const id of sel) { const f = find(id); if (f && f.d.versions[0]) items.push({ person: f.p.name, name: f.d.name, blobs: await Promise.all(f.d.versions[0].files.map((i) => DB.get('files', i))) }); }
    const files = await makeFiles(items, asPdf, site()?.name || '현장'); if (j !== job) return;
    const size = files.reduce((a, f) => a + f.size, 0), info = $('#info'), b = $('#share');
    if (!asPdf && files.length > LIMIT) { info.textContent = `사진이 ${files.length}장이에요. 한 번에 ${LIMIT}장까지만 보낼 수 있으니 PDF로 묶어 주세요.`; return; }
    ready = files; info.textContent = `크기 ${mb(size)}${size > 1e6 ? '. 문자는 용량이 크면 안 갈 수 있으니 카톡을 추천해요.' : ''}`;
    if (!canSend(files)) { b.textContent = framed() ? '미리보기에서는 보낼 수 없어요' : '파일로 저장하기'; if (framed()) { info.textContent += ' 폰에 설치하면 카톡으로 보낼 수 있어요.'; return; } }
    b.disabled = false;
  } catch (e) { if (j === job) $('#info').textContent = '파일을 만들지 못했어요. 창을 닫고 다시 해 보세요.'; }
}
const fail = (e) => toast(e && e.name === 'QuotaExceededError' ? '폰 저장 공간이 부족해요.' : (e && /[가-힣]/.test(e.message) ? e.message : '저장하지 못했어요. 다시 해 보세요.'));
const openSend = async () => { await closeSheet(); sel = sel.filter((id) => find(id)?.d.versions[0]); go({ n: 'send' }); };
function useSite(s) { siteId = s ? s.id : null; if (s && s.docs.length) sel = s.docs.filter((id) => { const f = find(id); return f && f.d.versions[0] && rule(s, f.d.name) !== 'no'; }); }

const act = {
  back: () => history.back(), close: () => closeSheet(),
  tab: (e) => { const v = e.dataset.v; if (V.n !== v) go({ n: v }); },
  who: (e) => { who = e.dataset.id; render(); },
  askOk: async () => { const v = $('#ask').value.trim(); if (!v) return toast('이름을 적어 주세요.'); const f = askFn; await closeSheet(); await f(v); render(); },
  sureOk: async () => { const f = sureFn; await closeSheet(); await f(); render(); },
  doc: async (e) => { const id = e.dataset.id; await closeSheet(); target = id; go({ n: 'doc', id }); if (!find(id).d.versions.length) act.put(); },
  addPerson: () => { const o = (k, i, b, t) => `<button class="opt" data-a="kind" data-k="${k}">${ico(i, 28)}<span><b>${b}</b><small>${t}</small></span></button>`; openSheet('어떤 서류함을 만들까요?', o('site', 'site', '현장 사람', '면허증, 비파괴, 보험증권 같은 칸') + o('biz', 'folder', '내 사업', '사업자등록증, 통장 사본, 완납증명서 같은 칸') + o('none', 'plus', '빈 서류함', '칸을 직접 만들기')); },
  kind: (e) => { const k = e.dataset.k, l = { site: SLOTS, biz: BIZ, none: [] }[k]; ask('이름을 적어 주세요', '', async (v) => { const p = newPerson(v, l); await change((s) => { s.people.push(p); }); who = p.id; }, k === 'site' ? '예: 김기사' : '예: 내 사업'); },
  addSlot: () => ask('새 서류 칸 이름', '', (v) => { const id = person().id; return change((s) => { s.people.find((p) => p.id === id).slots.push({ id: uid(), name: v, cycle: 0, versions: [] }); }); }, '예: 통장 사본'),
  edit: editSheet,
  renameSlot: (e) => { const id = e.dataset.id; ask('서류 이름 바꾸기', find(id).d.name, (v) => { const o = find(id).d.name; return change((s) => { inn(s, id).name = v; const left = s.people.some((p) => p.slots.some((d) => d.name === o)); s.sites.forEach((x) => { if (x.rule && x.rule[o] && !x.rule[v]) x.rule[v] = x.rule[o]; if (x.rule && !left && o !== v) delete x.rule[o]; }); }); }); },
  renamePerson: () => { const { id, name } = person(); ask('사람 이름 바꾸기', name, (v) => change((s) => { s.people.find((p) => p.id === id).name = v; })); },
  up: async (e) => { const id = e.dataset.id, pid = person().id; await change((s) => { const l = s.people.find((p) => p.id === pid).slots, i = l.findIndex((d) => d.id === id); if (i > 0) [l[i - 1], l[i]] = [l[i], l[i - 1]]; }); render(); editSheet(); },
  delSlot: (e) => { const id = e.dataset.id, d = find(id).d; sure(`${d.name} 칸을 지울까요?`, d.versions.length ? '안에 든 서류와 지난 서류도 모두 지워지고, 되돌릴 수 없어요.' : '비어 있는 칸이에요.', '지우기', async () => { await change((s) => { s.people.forEach((p) => { p.slots = p.slots.filter((x) => x.id !== id); }); s.sites.forEach((x) => { x.docs = x.docs.filter((k) => k !== id); }); }, {}, d.versions.flatMap(verIds)); sel = sel.filter((k) => k !== id); if (V.n === 'doc') history.back(); }); },
  delPerson: () => { const p = person(), ids = p.slots.map((d) => d.id); sure(`${p.name} 서류를 모두 지울까요?`, `${p.slots.filter((d) => d.versions.length).length}개 서류가 지워지고, 되돌릴 수 없어요.`, '모두 지우기', async () => { await change((s) => { s.people = s.people.filter((x) => x.id !== p.id); s.sites.forEach((x) => { x.docs = x.docs.filter((k) => !ids.includes(k)); }); }, {}, p.slots.flatMap((d) => d.versions.flatMap(verIds))); sel = sel.filter((k) => !ids.includes(k)); who = null; }); },
  dues: () => openSheet('확인할 서류', dues().map(({ p, d, st }) => `<button class="li" data-a="doc" data-id="${d.id}"><span>${esc(p.name)} · ${esc(d.name)}</span><em class="chip ${st.k}" style="font-style:normal">${st.t}</em></button>`).join('')),
  docMenu: () => { const d = find(V.id).d; openSheet(d.name, `<button class="li" data-a="renameSlot" data-id="${d.id}"><span>이름 바꾸기</span></button>${d.versions.length ? '<button class="li" data-a="delVer" data-i="0"><span>지금 서류 지우기</span></button>' : ''}<button class="li" data-a="delSlot" data-id="${d.id}" style="color:#B42318"><span>칸 지우기</span></button>`); },
  cycle: async (e) => { const id = V.id, n = +e.dataset.n; await change((s) => { inn(s, id).cycle = n; }); render(); },
  addPage: () => { act.put(); adding = true; $('.card h2').textContent = '몇 장 더 넣기'; },
  pages: () => pageSheet(),
  pageUp: (e) => editPages((l, i) => { [l[i - 1], l[i]] = [l[i], l[i - 1]]; }, +e.dataset.i),
  pageDel: (e) => { const i = +e.dataset.i; sure(`${i + 1}번째를 지울까요?`, '이 장만 지워지고, 되돌릴 수 없어요.', '지우기', () => editPages((l) => { l.splice(i, 1); }, i)); },
  more: () => { adding = true; $('#f-cam').click(); closeSheet(); },
  put: () => { target = V.id; adding = false; openSheet(find(V.id).d.versions.length ? '새 서류로 바꾸기' : '서류 넣기', `<button class="opt" data-a="file" data-k="cam">${ico('cam', 28)}<span><b>사진 찍기</b><small>여러 장이면 이어서 찍을 수 있어요</small></span></button><button class="opt" data-a="file" data-k="pic">${ico('pic', 28)}<span><b>갤러리에서 고르기</b><small>여러 장을 한꺼번에 골라도 돼요</small></span></button><button class="opt" data-a="file" data-k="pdf">${ico('pdf', 28)}<span><b>PDF 파일 넣기</b></span></button>`); },
  file: (e) => { $('#f-' + e.dataset.k).click(); closeSheet(); },
  old: () => { const d = find(V.id).d; openSheet('지난 서류', d.versions.slice(1).map((v, i) => `<div class="li"><span style="gap:12px">${pic(v.thumb, 'old')}${v.date ? pretty(v.date) + ' 검사' : when(v.at) + ' 넣음'}</span><button class="re" data-a="revive" data-i="${i + 1}">다시 쓰기</button><button class="ib" data-a="delVer" data-i="${i + 1}" aria-label="지우기">${ico('x', 22)}</button></div>`).join('')); },
  revive: async (e) => { const i = +e.dataset.i, id = V.id; await closeSheet(); await change((s) => { const l = inn(s, id).versions; l.unshift(...l.splice(i, 1)); }); render(); toast('지난 서류로 되돌렸어요.'); },
  delVer: (e) => { const i = +e.dataset.i, id = V.id, v = find(id).d.versions[i]; sure('이 서류를 지울까요?', '지우면 되돌릴 수 없어요.', '지우기', () => change((s) => { inn(s, id).versions.splice(i, 1); }, {}, verIds(v))); },
  send: () => openSend(), sendOne: () => { sel = [V.id]; siteId = null; who = find(V.id).p.id; openSend(); },
  toggle: (e) => { const id = e.dataset.id; if (!find(id).d.versions[0]) return toast('아직 안 넣은 서류예요. 서류함에서 먼저 넣어 주세요.'); sel = sel.includes(id) ? sel.filter((k) => k !== id) : [...sel, id]; render(); },
  all: () => { const p = person(), ids = has(p); sel = allOn(p) ? sel.filter((k) => !ids.includes(k)) : [...sel, ...ids.filter((k) => !sel.includes(k))]; render(); },
  pickStart: () => startPick(null), pickEnd: () => endPick(),
  howSite: () => { act.pickSite(); fromHow = true; },
  pickSite: () => { fromHow = false; openSheet('받을 현장', `${S.sites.map((s) => `<button class="li" data-a="siteOk" data-id="${s.id}"><span>${esc(s.name)}</span>${s.id === siteId ? ico('check', 22) : ''}</button>`).join('')}<button class="li" data-a="siteOk" data-id=""><span>안 정하고 보내기</span></button><button class="cta" data-a="addSite" style="flex:none">새 현장 만들기</button>`); },
  siteOk: async (e) => { const s = site(e.dataset.id); if (fromHow) { fromHow = false; siteId = s ? s.id : null; howSheet(); return; } await closeSheet(); useSite(s); render(); },
  addSite: () => { const back = fromHow && sheetOpen; fromHow = false; ask('새 현장 이름', '', async (v) => { const x = { id: uid(), name: v, docs: [], last: 0 }; await change((s) => { s.sites.unshift(x); }); siteId = x.id; if (back) { render(); howSheet(); } }, '예: 검단 아파트 현장'); },
  again: (e) => { const s = site(e.dataset.id); sel = []; useSite(s); openSend(); },
  siteMenu: (e) => { const s = site(e.dataset.id); openSheet(s.name, `<button class="li" data-a="renameSite" data-id="${s.id}"><span>이름 바꾸기</span></button><button class="li" data-a="delSite" data-id="${s.id}" style="color:#B42318"><span>현장 지우기</span></button>`); },
  renameSite: (e) => { const id = e.dataset.id; ask('현장 이름 바꾸기', site(id).name, (v) => change((s) => { s.sites.find((x) => x.id === id).name = v; })); },
  delSite: (e) => { const id = e.dataset.id; sure(`${site(id).name} 현장을 지울까요?`, '서류와 보낸 기록은 그대로 남아요.', '지우기', async () => { await change((s) => { s.sites = s.sites.filter((x) => x.id !== id); }); if (siteId === id) siteId = null; if (V.n === 'site') history.back(); }); },
  dropNo: async () => { const ids = noPicked().map((f) => f.d.id); sel = sel.filter((k) => !ids.includes(k)); render(); if (sel.length) howSheet(); else await closeSheet(); },
  site: (e) => go({ n: 'site', id: e.dataset.id }),
  rule: async (e) => { const id = V.id, { n, v } = e.dataset; await change((s) => { const x = s.sites.find((k) => k.id === id); x.rule = x.rule || {}; if (x.rule[n] === v) delete x.rule[n]; else x.rule[n] = v; }); render(); },
  memo: () => { openSheet('현장 메모', `<textarea id="memo" maxlength="300" rows="4" aria-label="현장 메모" placeholder="예: 담당 김과장, 보험증권은 달라고 할 때만">${esc(site(V.id).memo || '')}</textarea><button class="cta" data-a="memoOk" style="flex:none">저장</button>`); $('#memo').focus(); },
  memoOk: async () => { const id = V.id, t = $('#memo').value.trim(); await closeSheet(); await change((s) => { s.sites.find((x) => x.id === id).memo = t; }); render(); },
  learnNo: async () => { const { sid, list } = learn; learn = null; await closeSheet(); await change((s) => { const x = s.sites.find((k) => k.id === sid); x.rule = x.rule || {}; list.forEach((n) => { x.rule[n] = 'no'; }); }); render(); toast('이 현장에는 안 보내기로 기억했어요.'); },
  how: howSheet, fmt: (e) => { asPdf = e.dataset.k === 'pdf'; howSheet(); },
  share: async () => {
    if (!ready || busy) return; busy = true; const files = ready, share = canSend(files);
    try { if (share) await navigator.share({ files }); else files.forEach(saveFile); }
    catch (e) { busy = false; if (e.name !== 'AbortError') toast('공유창을 열지 못했어요. 다시 눌러 보세요.'); return; }
    try {
      const docs = sel.map(find).filter(Boolean).map((f) => ({ p: f.p.name, n: f.d.name, pid: f.p.id, did: f.d.id, vid: f.d.versions[0]?.id })), ids = [...sel], sid = siteId, name = site()?.name || '현장 안 정함', pdf = asPdf;
      const st = site(), firstTime = share && st && !siteLogs(st).length, sentNames = docs.map((d) => d.n);
      learn = firstTime ? { sid, list: [...new Set(S.people.filter(picked).flatMap((p) => p.slots.filter((d) => d.versions[0] && !sentNames.includes(d.name) && !rule(st, d.name)).map((d) => d.name)))] } : null;
      if (share) await change((s) => { const now = Date.now(); s.log.unshift({ id: uid(), at: now, sid: sid || '', site: name, docs, pdf }); const x = s.sites.find((k) => k.id === sid); if (x) { x.docs = [...new Set([...x.docs, ...ids])]; x.last = now; } });
      await closeSheet(); if (share) { if (picking) await endPick(); sel = []; siteId = null; } render(); toast(share ? '보낸 기록에 남겼어요.' : '파일로 저장했어요.');
      if (learn && learn.list.length) openSheet('안 보낸 서류를 기억할까요?', `<p>${esc(name)}에 이번에 안 보낸 서류예요. 다음에도 안 보내기로 해 두면 실수로 넣을 때 알려줘요.</p>${learn.list.map((n) => `<div class="li"><span>${esc(n)}</span></div>`).join('')}<div class="two"><button class="gray" data-a="close">그냥 두기</button><button class="cta" data-a="learnNo">안 보내기로 기억</button></div>`);
    } finally { busy = false; }
  },
  logItem: (e) => { const l = S.log.find((x) => x.id === e.dataset.id); openSheet(l.site, `<p>${when(l.at)}에 ${l.pdf ? 'PDF로' : '사진으로'} 보냈어요.</p>${[...new Set(l.docs.map((d) => d.p))].map((p) => `<div class="li"><span style="display:block;padding:10px 0"><b style="display:block">${esc(p)}</b>${esc(l.docs.filter((d) => d.p === p).map((d) => d.n).join(', '))}</span></div>`).join('')}`); },
  backup: async () => { if (framed()) return toast('미리보기에서는 백업할 수 없어요. 폰에 설치하면 돼요.'); toast('백업 파일을 만드는 중이에요.'); const f = await makeBackup(S); saveFile(f); await change((s) => { s.lastBackup = Date.now(); }); render(); toast(`백업 파일을 내려받았어요 (${mb(f.size)}).`); },
  install: async () => {
    if (installEv) { const e = installEv; installEv = null; await e.prompt(); return; }
    const kakao = /KAKAOTALK|NAVER|Instagram|FBAN|FBAV/i.test(navigator.userAgent);
    const steps = kakao ? [`지금은 다른 앱 안에서 열려 있어요. ${iphone() ? '사파리' : '크롬'}에서 이 주소를 열어 주세요.`, location.href.split('#')[0]]
      : iphone() ? ['화면 아래(또는 위) 공유 버튼을 눌러요. 네모에서 화살표가 위로 나온 모양이에요. 안 보이면 점 세 개(···)를 먼저 눌러요.', '목록을 내려서 ‘홈 화면에 추가’를 눌러요.', '오른쪽 위 ‘추가’를 눌러요.']
      : ['브라우저의 메뉴 버튼을 눌러요. 크롬은 오른쪽 위 점 세 개, 삼성 인터넷은 아래 줄 세 개예요.', '‘홈 화면에 추가’나 ‘앱 설치’를 눌러요.', '‘설치’나 ‘추가’를 눌러요.'];
    openSheet('폰에 설치하기', `${steps.map((t, i) => `<div class="li step"><span><b>${i + 1}</b>${esc(t)}</span></div>`).join('')}<p class="warn">서류는 설치한 다음, 홈 화면에서 앱을 열어 넣어 주세요.${iphone() ? ' 아이폰은 사파리에서 넣은 서류가 설치한 앱에 안 보여요.' : ''}</p>`);
  },
  restore: () => $('#f-back').click()
};
// 첫 화면에서 서류를 꾹 누르면 여러 개 고르기로 바뀐다.
function startPick(id) { picking = true; sel = id ? [id] : []; siteId = null; history.pushState({ v: { n: 'home' } }, ''); hush(); render(); }
const endPick = () => !picking ? Promise.resolve() : new Promise((ok) => { onPicked = ok; history.back(); });
let hold = 0, held = false, hx = 0, hy = 0;
const drop = () => { clearTimeout(hold); hold = 0; };
document.addEventListener('pointerdown', (e) => {
  held = false; drop(); if (!e.isPrimary || e.button || V.n !== 'home' || picking || sheetOpen) return;
  const b = e.target.closest('.doc[data-a=doc]'), id = b && b.dataset.id; if (!id || !find(id)?.d.versions[0]) return;
  hx = e.clientX; hy = e.clientY; hold = setTimeout(() => { hold = 0; held = true; if (navigator.vibrate) navigator.vibrate(15); startPick(id); }, 450);
});
document.addEventListener('pointermove', (e) => { if (hold && Math.hypot(e.clientX - hx, e.clientY - hy) > 10) drop(); });
['pointerup', 'pointercancel'].forEach((n) => document.addEventListener(n, drop));
document.addEventListener('scroll', drop, { passive: true });
document.addEventListener('contextmenu', (e) => { if (e.target.closest('.doc')) e.preventDefault(); });
document.addEventListener('click', (e) => { if (held) { held = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
document.addEventListener('click', async (e) => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; hush(); try { await act[b.dataset.a](b); } catch (x) { console.error(x); fail(x); } });
document.addEventListener('change', async (e) => {
  const i = e.target;
  try {
    if (i.id === 'd-date' || i.id === 'd-until') { const id = V.id, k = i.id.slice(2), v = i.value; await change((s) => { inn(s, id).versions[0][k] = v; }); render(); return; }
    if (i.type !== 'file' || !i.files.length) return;
    const list = [...i.files]; i.value = '';
    if (i.id === 'f-back') { const b = await readBackup(list[0]); sure('백업을 불러올까요?', `지금 이 폰에 있는 서류는 모두 지워지고 백업에 있는 서류(${b.state.people.map((p) => p.name).join(', ')})로 바뀌어요.`, '불러오기', async () => { await DB.replaceAll(b.state, b.files); S = b.state; urls.forEach((u) => URL.revokeObjectURL(u)); urls.clear(); sel = []; siteId = who = null; toast('백업을 불러왔어요.'); }); return; }
    const id = target, add = adding && !!find(id).d.versions[0], cam = i.id === 'f-cam'; adding = false; toast('서류를 넣는 중이에요.');
    const r = await importFiles(list), put = {}, files = r.files.map((b) => { const k = uid(); put[k] = b; return k; }), t = uid(); if (!add) put[t] = r.thumb;
    if (add) await change((s) => { const v = inn(s, id).versions[0]; v.pages = pagesOf(v) + r.pages; v.files.push(...files); }, put); else
    await change((s) => { inn(s, id).versions.unshift({ id: uid(), at: Date.now(), files, thumb: t, wide: r.wide, pages: r.pages }); }, put);
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    render(!add); if (cam) { openSheet(`모두 ${pagesOf(find(id).d.versions[0])}장 넣었어요`, `<p>${esc(find(id).d.name)}에 더 넣을 장이 있으면 이어서 찍으세요.</p><div class="two"><button class="gray" data-a="close">다 넣었어요</button><button class="cta" data-a="more">${ico('cam', 24)}한 장 더 찍기</button></div>`); return; }
    if (add) return toast('장을 더 넣었어요.'); toast(find(id).d.cycle ? '서류를 넣었어요. 날짜도 넣어 주세요.' : '서류를 넣었어요.');
  } catch (x) { console.error(x); fail(x); }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && S && !sheetOpen && V.n !== 'doc') render(); });

(async () => {
  try {
    stored = await DB.init(); S = await DB.get('meta', 'state');
    if (!S) { S = firstState(); await DB.commit(S); }
    history.replaceState({ v: V }, ''); render(true); if (!stored) toast('이 화면에서는 저장이 안 돼요. 연습만 해 보세요.');
  } catch (e) { console.error(e); app.innerHTML = '<p class="boot">서류함을 열지 못했어요. 앱을 닫았다가 다시 열어 주세요.</p>'; }
  if ('serviceWorker' in navigator && !framed() && location.protocol === 'https:') {
    const old = navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (old && V.n === 'home' && !picking && !sheetOpen) location.reload(); });
    navigator.serviceWorker.register('sw.js').then((g) => document.addEventListener('visibilitychange', () => { if (!document.hidden) g.update().catch(() => {}); })).catch(() => {});
  }
})();
