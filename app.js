/* 핑크비서 허브 — 버튼판 · 할 일 · 가사 노트 · 이어하기 카드 · 스킬 만들기 · 오늘의 팁 (폰 화면) */
const APP_VERSION = '1.3.0';
const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
$('#ver').textContent = APP_VERSION;
$('#updBox').innerHTML = window.updButton ? updButton(APP_VERSION) : '';

function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
function storeJSON(k, v) { if (v === undefined) { try { return JSON.parse(store(k) || 'null'); } catch (e) { return null; } } store(k, JSON.stringify(v)); }
function storageOk() { try { localStorage.setItem('ph_t', '1'); localStorage.removeItem('ph_t'); return true; } catch (e) { return false; } }
function stop(m) { $$('section').forEach((s) => (s.hidden = true)); const s = $('#stop'); s.style.display = 'block'; s.textContent = m; }
function uid() { return crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
let toastT = null;
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 3200); }
async function copy(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) {
    const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (x) { ok = false; } ta.remove(); return ok;
  }
}

// 카카오톡 등 앱 안 브라우저는 저장공간이 따로라 바깥 브라우저로
const UA = navigator.userAgent;
if (/KAKAOTALK/i.test(UA)) { location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(location.href); stop('카카오톡 안에서는 쓸 수 없습니다. ⋮ → "다른 브라우저로 열기"로 크롬에서 여세요.'); throw new Error('in-app'); }
if (/(NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|DaumApps|; wv\))/i.test(UA)) { stop('앱 안 브라우저에서는 쓸 수 없습니다. ⋮ → "다른 브라우저로 열기"로 여세요.'); throw new Error('in-app'); }

(function () { const m = location.hash.match(/[#&]a=([A-Za-z0-9_-]{20,})/); if (m) store('ph_api', m[1]); })();
const API_ID = store('ph_api');
const API = API_ID ? `https://script.google.com/macros/s/${API_ID}/exec` : '';
function deviceId() { let id = store('ph_device'); if (!id) { id = uid(); store('ph_device', id); } return id; }

function call(action, arg, ms) {
  if (!API) return Promise.reject(new Error('서버 주소가 없습니다. 받은 링크로 다시 여세요.'));
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), ms || 30000);
  return fetch(API, { method: 'POST', body: JSON.stringify(Object.assign({ action, deviceId: deviceId() }, arg || {})), signal: ctl.signal })
    .then((r) => r.json())
    .catch(() => { const e = new Error('인터넷 연결을 확인하고 다시 눌러 주세요'); e.offline = true; throw e; })
    .finally(() => clearTimeout(tm));
}
let S = storeJSON('ph_state') || { buttons: [], discordUrl: '', tasks: [], frags: [], drafts: [], cards: [], tips: [] };
function setState(r) { if (!r || !r.ok) return; ['buttons', 'discordUrl', 'tasks', 'frags', 'drafts', 'cards', 'tips'].forEach((k) => { if (r[k] !== undefined) S[k] = r[k]; }); storeJSON('ph_state', S); renderAll(); }
async function act(action, arg, okText, ms) {
  try {
    const r = await call(action, arg, ms);
    if (!r.ok) { toast('⚠️ ' + r.msg); return null; }
    setState(r); if (r.registered) toast('이 휴대폰이 등록되었습니다'); else if (okText) toast(okText);
    return r;
  } catch (e) { toast('⚠️ ' + e.message); return null; }
}

/* ═════════ 탭 ═════════ */
let TAB = store('ph_tab') || 'btn';
function showTab(t) {
  TAB = t; store('ph_tab', t);
  $$('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
  ['btn', 'task', 'lyric', 'card', 'skill', 'tip', 'set'].forEach((x) => ($('#tab-' + x).hidden = x !== t));
  if (t === 'set') { $('#dmUrl').value = S.discordUrl || ''; $('#dev').textContent = deviceId().slice(0, 8); }
  window.scrollTo(0, 0);
}
$$('#nav button').forEach((b) => (b.onclick = () => showTab(b.dataset.tab)));
$('#gear').onclick = () => showTab(TAB === 'set' ? 'btn' : 'set');

/* ═════════ 5. 버튼판 ═════════ */
const DEFAULT_BUTTONS = [
  { label: '📅 오늘 일정', text: '오늘 일정 알려줘' },
  { label: '🗓 내일 일정', text: '내일 일정 알려줘' },
  { label: '✅ 예약 작업 점검', text: '오늘 예약 작업들이 제대로 돌았는지 체크해줘' },
  { label: '⏰ 알림 목록', text: '지금 켜져 있는 알림·예약 작업 목록 보여줘' },
  { label: '📈 시장 한눈에', text: '비트코인·나스닥 지금 상황 짧게 알려줘 (공부용)' },
  { label: '📞 오늘 문의', text: '오늘 들어온 고객 문의 정리해줘' },
  { label: '📝 블로그 발행 확인', text: '오늘 구글 블로그 발행 잘 됐는지 확인해줘' },
  { label: '🎯 할 일 3개', text: '내 할 일을 정리해서 오늘 우선순위 3개만 알려줘' }
];
let MODE = store('ph_mode') || 'dm';
function buttons() { return S.buttons && S.buttons.length ? S.buttons : DEFAULT_BUTTONS; }
function renderButtons() {
  $$('#sendMode button').forEach((b) => b.classList.toggle('on', b.dataset.m === MODE));
  $('#modeHelp').textContent = MODE === 'dm'
    ? '누르면 명령이 복사되고 디스코드가 열립니다 → 핑크비서 대화방에 붙여넣고 보내기. (PC의 비서 창이 켜져 있어야 답해요)'
    : '누르면 할 일로 들어가고, PC Claude가 5분 안에 처리해 디스코드로 보냅니다. (조사·정리만)';
  const html = buttons().map((b, i) => `<button data-b="${i}">${esc(b.label)}<small>${esc(b.text)}</small></button>`).join('');
  if ($('#btnGrid').innerHTML !== html) $('#btnGrid').innerHTML = html;
}
$('#sendMode').onclick = (e) => { const b = e.target.closest('[data-m]'); if (!b) return; MODE = b.dataset.m; store('ph_mode', MODE); renderButtons(); };
$('#btnGrid').onclick = async (e) => {
  const el = e.target.closest('[data-b]'); if (!el) return;
  const b = buttons()[Number(el.dataset.b)];
  if (MODE === 'dm') {
    const ok = await copy(b.text);
    toast(ok ? '📋 복사됨 — 핑크비서 대화방에 붙여넣고 보내세요' : '복사가 안 됐어요. 직접 적어 주세요: ' + b.text);
    setTimeout(() => { location.href = S.discordUrl || 'https://discord.com/channels/@me'; }, 700);
  } else {
    if (!confirm(`"${b.text}"\n\nPC Claude에게 맡길까요?`)) return;
    await act('addTask', { id: uid(), kind: 'task', title: b.label.replace(/^\W+\s*/, ''), body: b.text }, '🖥 할 일에 넣었어요');
  }
};
let EDIT = null;
$('#btnEdit').onclick = () => { EDIT = buttons().map((b) => ({ ...b })); $('#btnEditor').hidden = false; drawEditor(); $('#btnEditor').scrollIntoView({ behavior: 'smooth' }); };
function drawEditor() {
  $('#btnRows').innerHTML = EDIT.map((b, i) => `<div class="brow">
    <input data-i="${i}" data-f="label" value="${esc(b.label)}" placeholder="버튼 이름 (예: 📅 오늘 일정)">
    <textarea data-i="${i}" data-f="text" rows="2" placeholder="보낼 명령">${esc(b.text)}</textarea>
    <div class="row"><button class="btn sm" data-up="${i}">▲ 위로</button><button class="btn sm" data-del="${i}">지우기</button></div></div>`).join('');
}
$('#btnRows').oninput = (e) => { const t = e.target; if (t.dataset.i != null) EDIT[Number(t.dataset.i)][t.dataset.f] = t.value; };
$('#btnRows').onclick = (e) => {
  const up = e.target.closest('[data-up]'), del = e.target.closest('[data-del]');
  if (up) { const i = Number(up.dataset.up); if (i > 0) { [EDIT[i - 1], EDIT[i]] = [EDIT[i], EDIT[i - 1]]; drawEditor(); } }
  if (del) { EDIT.splice(Number(del.dataset.del), 1); drawEditor(); }
};
$('#btnAdd').onclick = () => { EDIT.push({ label: '', text: '' }); drawEditor(); };
$('#btnSave').onclick = async () => {
  const list = EDIT.map((b) => ({ label: b.label.trim(), text: b.text.trim() })).filter((b) => b.label && b.text);
  if (!list.length) return toast('버튼이 하나는 있어야 해요');
  if (await act('saveButtons', { buttons: list }, '저장했어요')) $('#btnEditor').hidden = true;
};
$('#btnReset').onclick = async () => { if (confirm('기본 버튼 8개로 되돌릴까요?')) { if (await act('saveButtons', { buttons: DEFAULT_BUTTONS }, '기본 버튼으로 바꿨어요')) $('#btnEditor').hidden = true; } };
$('#dmSave').onclick = () => act('saveDm', { url: $('#dmUrl').value.trim() }, '저장했어요');

/* ═════════ 6. 할 일 ═════════ */
const KIND = { task: '할 일', skill: '스킬', lyrics: '가사 코멘트' };
function taskHtml(t) {
  const open = OPEN_TASK.has(t.id);
  return `<div class="task"><div class="head"><div><div class="t">${esc(t.title)}</div>
    <div class="muted">${esc(KIND[t.kind] || '')} · ${esc(t.at.slice(5, 16))}${t.doneAt ? ' → ' + esc(t.doneAt.slice(5)) : ''}</div></div>
    <span class="badge ${esc(t.status)}">${esc(t.status)}</span></div>
    ${t.kind === 'task' && t.body !== t.title ? `<div class="muted">${esc(t.body)}</div>` : ''}
    ${t.result ? (open ? `<div class="result">${esc(t.result)}</div><div class="row"><button class="btn sm" data-copy="${t.id}">결과 복사</button><button class="btn sm" data-tog="${t.id}">접기</button></div>`
    : `<div class="row"><button class="btn sm" data-tog="${t.id}">결과 보기</button></div>`) : ''}
    ${t.status === '대기' ? `<div class="row"><button class="btn sm" data-cancel="${t.id}">취소</button></div>` : ''}</div>`;
}
const OPEN_TASK = new Set();
function renderTasks() {
  const list = S.tasks.filter((t) => t.kind === 'task');
  const html = list.map(taskHtml).join('') || '<div class="card muted">아직 맡긴 일이 없어요.</div>';
  if ($('#taskList').innerHTML !== html) $('#taskList').innerHTML = html;
  const sk = S.tasks.filter((t) => t.kind === 'skill');
  const sh = sk.length ? '<div class="card"><h2>만든 스킬</h2></div>' + sk.map(taskHtml).join('') : '';
  if ($('#skillList').innerHTML !== sh) $('#skillList').innerHTML = sh;
}
function taskClicks(e) {
  const tg = e.target.closest('[data-tog]'), cp = e.target.closest('[data-copy]'), cn = e.target.closest('[data-cancel]');
  if (tg) { const id = tg.dataset.tog; OPEN_TASK.has(id) ? OPEN_TASK.delete(id) : OPEN_TASK.add(id); renderTasks(); }
  if (cp) { const t = S.tasks.find((x) => x.id === cp.dataset.copy); if (t) copy(t.result).then((ok) => toast(ok ? '복사했어요' : '복사 안 됨')); }
  if (cn && confirm('이 일을 취소할까요?')) act('cancelTask', { id: cn.dataset.cancel }, '취소했어요');
}
$('#taskList').onclick = taskClicks; $('#skillList').onclick = taskClicks;
$('#taskAdd').onclick = async () => {
  const body = $('#taskBody').value.trim(); if (!body) return toast('맡길 일을 적어 주세요');
  $('#taskAdd').disabled = true;
  if (await act('addTask', { id: uid(), kind: 'task', title: body.split('\n')[0].slice(0, 40), body }, '🖥 맡겼어요 — PC가 곧 시작해요')) $('#taskBody').value = '';
  $('#taskAdd').disabled = false;
};

/* ═════════ 가사 노트 ═════════ */
let rec = null, recChunks = [], recBlob = null, recStart = 0, recTimer = null, recSec = 0;
function mmss(s) { return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
$('#recBtn').onclick = async () => {
  if (rec && rec.state === 'recording') { rec.stop(); return; }
  if (!navigator.mediaDevices || !window.MediaRecorder) return toast('이 브라우저는 녹음이 안 돼요. 크롬으로 여세요.');
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { return toast('마이크 권한을 허용해 주세요'); }
  const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
  rec = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined);
  recChunks = []; recBlob = null;
  rec.ondataavailable = (e) => { if (e.data && e.data.size) recChunks.push(e.data); };
  rec.onstop = () => {
    stream.getTracks().forEach((t) => t.stop()); clearInterval(recTimer);
    recSec = Math.max(1, Math.round((Date.now() - recStart) / 1000));
    recBlob = new Blob(recChunks, { type: rec.mimeType || type || 'audio/webm' });
    $('#recBtn').classList.remove('on'); $('#recBtn').textContent = '🎙 다시 녹음';
    const a = $('#recPlay'); a.src = URL.createObjectURL(recBlob); a.hidden = false;
    $('#recTime').textContent = mmss(recSec) + ' 녹음됨';
  };
  rec.start(1000); recStart = Date.now();
  $('#recBox').hidden = false; $('#recPlay').hidden = true; $('#recBtn').classList.add('on'); $('#recBtn').textContent = '⏹ 멈추기';
  recTimer = setInterval(() => { const s = Math.round((Date.now() - recStart) / 1000); $('#recTime').textContent = mmss(s); if (s >= 180 && rec.state === 'recording') { rec.stop(); toast('3분이 넘어서 멈췄어요'); } }, 500);
};
function blobB64(b) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = rej; r.readAsDataURL(b); }); }
function resetRec() { recBlob = null; recChunks = []; $('#recBox').hidden = true; $('#recText').value = ''; $('#recTags').value = ''; $('#recBtn').textContent = '🎙 녹음 시작'; $('#recPlay').removeAttribute('src'); }
$('#recSave').onclick = async () => {
  if (rec && rec.state === 'recording') return toast('먼저 ⏹ 멈추기를 눌러 주세요');
  if (!recBlob && !$('#recText').value.trim()) return toast('녹음이나 글이 있어야 해요');
  $('#recSave').disabled = true; toast('저장 중…');
  const arg = { id: uid(), text: $('#recText').value.trim(), tags: $('#recTags').value.trim() };
  if (recBlob) { arg.audio = await blobB64(recBlob); arg.mime = recBlob.type; arg.sec = recSec; }
  if (await act('addFrag', arg, arg.text ? '저장했어요' : '🎧 저장했어요 — PC가 글로 받아 적어요', 90000)) resetRec();
  $('#recSave').disabled = false;
};
$('#recCancel').onclick = () => { if (rec && rec.state === 'recording') rec.stop(); setTimeout(resetRec, 100); };
$('#fragSave').onclick = async () => {
  const text = $('#fragText').value.trim(); if (!text) return toast('표현을 적어 주세요');
  if (await act('addFrag', { id: uid(), text, tags: $('#fragTags').value.trim() }, '저장했어요')) { $('#fragText').value = ''; $('#fragTags').value = ''; }
};

const PICK = new Set(storeJSON('ph_pick') || []);
function renderFrags() {
  const q = $('#fragFind').value.trim();
  const list = S.frags.filter((f) => !q || (f.text + ' ' + f.tags).indexOf(q) >= 0);
  $('#fragCount').textContent = S.frags.length ? `${S.frags.length}개` : '';
  const html = list.map((f) => `<li><input type="checkbox" data-pick="${f.id}" ${PICK.has(f.id) ? 'checked' : ''}>
    <div class="ft">${f.text ? esc(f.text) : '<span class="muted">🎧 녹음 — PC가 글로 받아 적는 중…</span>'}
    <div class="fm">${esc(f.at.slice(2))}${f.audio ? ' · 🎧 ' + f.sec + '초' : ''}${f.tags ? ' · #' + esc(f.tags) : ''}</div></div>
    <div class="act"><button class="btn sm" data-fedit="${f.id}">고치기</button><button class="btn sm" data-fdel="${f.id}">지우기</button></div></li>`).join('')
    || '<li class="muted">아직 없어요. 떠오르는 말을 녹음하거나 적어 보세요.</li>';
  if ($('#fragList').innerHTML !== html) $('#fragList').innerHTML = html;
}
$('#fragFind').oninput = renderFrags;
$('#fragList').onclick = async (e) => {
  const p = e.target.closest('[data-pick]'), ed = e.target.closest('[data-fedit]'), dl = e.target.closest('[data-fdel]');
  if (p) { p.checked ? PICK.add(p.dataset.pick) : PICK.delete(p.dataset.pick); storeJSON('ph_pick', [...PICK]); }
  if (ed) {
    const f = S.frags.find((x) => x.id === ed.dataset.fedit); if (!f) return;
    const t = prompt('표현 고치기', f.text); if (t == null) return;
    const g = prompt('느낌·주제 (비워도 됨)', f.tags || ''); if (g == null) return;
    act('editFrag', { id: f.id, text: t, tags: g }, '고쳤어요');
  }
  if (dl && confirm('이 조각을 지울까요?')) { PICK.delete(dl.dataset.fdel); storeJSON('ph_pick', [...PICK]); act('delFrag', { id: dl.dataset.fdel }, '지웠어요'); }
};

/* 가사 연습 */
const EXERCISES = [
  '고른 조각 중 제일 마음에 드는 한 줄을 <b>후렴 첫 줄</b>로 두고, 같은 끝소리(모음)로 끝나는 줄을 2개 더 써 보세요.',
  '조각에 담긴 감정을 <b>눈에 보이는 장면 하나</b>로 바꿔 1절 첫 두 줄을 쓰세요. (예: 외롭다 → 식은 커피 두 잔)',
  '조각 두 개를 골라 <b>이어지는 4줄</b>로 만들어 보세요. 사이를 잇는 줄은 직접 지어 넣기.',
  '후렴 한 줄을 <b>짧게(6자)·중간(10자)·길게(14자)</b> 세 가지로 바꿔 써 보고 입으로 불러 보세요.',
  '1절은 <b>그때(과거)</b>, 2절은 <b>지금</b>으로 시점을 나눠 같은 장소를 그려 보세요.',
  '조각 속 단어 하나를 골라 <b>그 단어로 시작하는 줄</b>을 4개 연달아 써 보세요.',
  '<b>질문으로 끝나는 줄</b>을 하나 넣어 보세요. 듣는 사람이 대답하고 싶어지게.',
  '브리지는 분위기를 뒤집는 곳. <b>지금까지와 반대 감정</b>으로 2줄을 써 보세요.',
  '1절 첫 줄과 2절 첫 줄의 <b>글자 수를 똑같이</b> 맞춰 보세요. (오른쪽 숫자를 보세요)',
  '노래 전체를 <b>한 문장</b>으로 말하면? 그 문장을 제목으로 적고, 후렴에 그 말을 넣어 보세요.'
];
let DR = null, exI = Math.floor(Math.random() * EXERCISES.length);
function openDraft(d) {
  DR = d ? { ...d, frags: [...(d.frags || [])] } : { id: uid(), title: '', frags: [...PICK], body: '' };
  $('#dTitle').value = DR.title || ''; $('#dBody').value = DR.body || '';
  $('#draftEditor').hidden = false; drawDraft(); $('#draftEditor').scrollIntoView({ behavior: 'smooth' });
}
function drawDraft() {
  if (!DR) return;
  $('#dFrags').innerHTML = DR.frags.map((id) => S.frags.find((f) => f.id === id)).filter(Boolean)
    .map((f) => `<span data-ins="${f.id}" title="눌러서 본문에 넣기">＋ ${esc(f.text || '🎧 (받아 적는 중)')}</span>`).join('') || '<span class="muted" style="background:none">조각 목록에서 체크하고 \'선택한 조각으로 가사 쓰기\'를 누르면 여기 보여요</span>';
  $('#dEx').innerHTML = '🎯 연습 과제: ' + EXERCISES[exI];
  drawLines();
  const saved = S.drafts.find((x) => x.id === DR.id);
  const pend = S.tasks.find((t) => t.kind === 'lyrics' && t.title.indexOf(DR.id.slice(0, 6)) >= 0 && (t.status === '대기' || t.status === '처리중'));
  $('#dComment').innerHTML = (pend ? `<div class="muted">⏳ Claude 코멘트 ${pend.status}…</div>` : '') + (saved && saved.comment ? `<div class="comment"><b>🎵 Claude 코멘트</b>\n${esc(saved.comment)}</div>` : '');
}
const VOW = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ'];
const VGROUP = { 'ㅏ': 'ㅏ', 'ㅑ': 'ㅏ', 'ㅘ': 'ㅏ', 'ㅐ': 'ㅔ', 'ㅒ': 'ㅔ', 'ㅔ': 'ㅔ', 'ㅖ': 'ㅔ', 'ㅙ': 'ㅔ', 'ㅞ': 'ㅔ', 'ㅚ': 'ㅔ', 'ㅓ': 'ㅓ', 'ㅕ': 'ㅓ', 'ㅝ': 'ㅓ', 'ㅗ': 'ㅗ', 'ㅛ': 'ㅗ', 'ㅜ': 'ㅜ', 'ㅠ': 'ㅜ', 'ㅡ': 'ㅡ', 'ㅢ': 'ㅣ', 'ㅣ': 'ㅣ', 'ㅟ': 'ㅣ' };
const VCOLOR = { 'ㅏ': '#d6336c', 'ㅔ': '#e8590c', 'ㅓ': '#2b8a3e', 'ㅗ': '#1971c2', 'ㅜ': '#6741d9', 'ㅡ': '#495057', 'ㅣ': '#c2255c' };
function lastVowel(line) {
  const hs = line.replace(/[^가-힣]/g, ''); if (!hs) return '';
  const c = hs.charCodeAt(hs.length - 1) - 0xac00; return VGROUP[VOW[Math.floor((c % 588) / 28)]] || '';
}
function syl(line) { return (line.match(/[가-힣]/g) || []).length + (line.match(/[A-Za-z]+|\d+/g) || []).length; }
function drawLines() {
  const lines = $('#dBody').value.split('\n');
  $('#dLines').innerHTML = lines.map((l) => {
    const t = l.trim(); if (!t) return '';
    if (/^\[.*\]$/.test(t)) return `<div><span class="l"><b>${esc(t)}</b></span></div>`;
    const v = lastVowel(t);
    return `<div><span class="l">${esc(t)}</span><span class="n">${syl(t)}</span><span class="v" style="background:${VCOLOR[v] || '#ced4da'}">${v || '·'}</span></div>`;
  }).join('');
}
$('#dBody').oninput = drawLines;
$('#dFrags').onclick = (e) => {
  const s = e.target.closest('[data-ins]'); if (!s) return;
  const f = S.frags.find((x) => x.id === s.dataset.ins); if (!f || !f.text) return;
  const ta = $('#dBody'); const p = ta.selectionStart || ta.value.length;
  ta.value = ta.value.slice(0, p) + f.text + '\n' + ta.value.slice(p); drawLines(); ta.focus();
};
$('#dExNext').onclick = () => { exI = (exI + 1) % EXERCISES.length; drawDraft(); };
$('#dForm').onclick = () => { const ta = $('#dBody'); if (ta.value.trim() && !confirm('지금 글 아래에 노래 틀을 붙일까요?')) return; ta.value = (ta.value.trim() ? ta.value.trim() + '\n\n' : '') + '[1절]\n\n\n[후렴]\n\n\n[2절]\n\n\n[브리지]\n\n\n[후렴]\n'; drawLines(); };
$('#draftNew').onclick = () => { if (!PICK.size && !confirm('고른 조각이 없어요. 빈 초안으로 시작할까요?')) return; openDraft(null); };
$('#dClose').onclick = () => { $('#draftEditor').hidden = true; DR = null; };
async function saveDraft(quiet) {
  if (!DR) return null;
  DR.title = $('#dTitle').value.trim() || '제목 없음'; DR.body = $('#dBody').value;
  return act('saveDraft', { id: DR.id, title: DR.title, frags: DR.frags, body: DR.body }, quiet ? '' : '저장했어요');
}
$('#dSave').onclick = () => saveDraft(false);
$('#dAsk').onclick = async () => {
  if (!$('#dBody').value.trim()) return toast('가사를 먼저 조금이라도 써 보세요 — 코멘트는 쓴 것에 대해 받아요');
  if (!(await saveDraft(true))) return;
  const fragTexts = DR.frags.map((id) => S.frags.find((f) => f.id === id)).filter((f) => f && f.text).map((f) => f.text);
  const body = JSON.stringify({ draftId: DR.id, title: DR.title, body: DR.body, frags: fragTexts, exercise: EXERCISES[exI].replace(/<[^>]+>/g, '') });
  if (await act('addTask', { id: uid(), kind: 'lyrics', title: `가사 '${DR.title}' 코멘트 (${DR.id.slice(0, 6)})`, body }, '🎵 코멘트를 요청했어요 — PC가 처리하면 여기와 디스코드로 와요')) drawDraft();
};
function renderDrafts() {
  const html = S.drafts.map((d) => `<li class="tl" data-dopen="${d.id}"><div style="flex:1"><b>${esc(d.title)}</b>${d.comment ? ' <span class="badge 완료">코멘트</span>' : ''}
    <div class="muted">${esc(d.at)} · ${esc((d.body || '').split('\n').filter((x) => x.trim() && !/^\[/.test(x.trim()))[0] || '')}</div></div>
    <button class="btn sm" data-ddel="${d.id}">지우기</button></li>`).join('') || '<li class="muted">아직 없어요.</li>';
  if ($('#draftList').innerHTML !== html) $('#draftList').innerHTML = html;
}
$('#draftList').onclick = (e) => {
  const dl = e.target.closest('[data-ddel]');
  if (dl) { e.stopPropagation(); if (confirm('이 초안을 지울까요?')) act('delDraft', { id: dl.dataset.ddel }, '지웠어요'); return; }
  const o = e.target.closest('[data-dopen]'); if (o) { const d = S.drafts.find((x) => x.id === o.dataset.dopen); if (d) openDraft(d); }
};

/* ═════════ 7. 이어하기 카드 ═════════ */
function renderCards() {
  const html = [...S.cards].sort((a, b) => (a.at < b.at ? 1 : -1)).map((c) => `<div class="ccard"><div class="row between"><h3>${esc(c.title)}</h3><span class="muted">${esc(c.at.slice(5))}</span></div>
    ${c.dir ? `<div class="muted">📁 ${esc(c.dir)}</div>` : ''}
    ${c.decided ? `<div class="k">✔ 정한 것·한 것</div><div class="vv">${esc(c.decided)}</div>` : ''}
    ${c.left ? `<div class="k">⏭ 남은 것</div><div class="vv">${esc(c.left)}</div>` : ''}
    <div class="row wrap"><button class="btn sm primary" data-cnext="${c.id}">이어하기 문장 복사</button><button class="btn sm" data-cdm="${c.id}">복사하고 디스코드 열기</button><button class="btn sm" data-cdel="${c.id}">지우기</button></div></div>`).join('')
    || '<div class="card muted">아직 카드가 없어요. 오늘 밤 11시 40분에 그날 작업이 자동으로 정리됩니다.</div>';
  if ($('#cardList').innerHTML !== html) $('#cardList').innerHTML = html;
}
function cardText(c) { return c.next || `이어하기 카드 '${c.title}'${c.file ? ` (파일: ${c.file})` : ''}를 읽고, 남은 것부터 이어서 진행해줘.`; }
$('#cardList').onclick = async (e) => {
  const n = e.target.closest('[data-cnext]'), d = e.target.closest('[data-cdm]'), x = e.target.closest('[data-cdel]');
  const id = (n || d || x || {}).dataset; if (!id) return;
  const c = S.cards.find((k) => k.id === (id.cnext || id.cdm || id.cdel)); if (!c) return;
  if (n) toast((await copy(cardText(c))) ? '📋 복사됨 — Claude에 붙여넣으세요' : '복사 안 됨');
  if (d) { await copy(cardText(c)); toast('📋 복사됨 — 핑크비서에 붙여넣으세요'); setTimeout(() => { location.href = S.discordUrl || 'https://discord.com/channels/@me'; }, 700); }
  if (x && confirm('이 카드를 지울까요?')) act('delCard', { id: c.id }, '지웠어요');
};

/* ═════════ 9. 스킬 만들기 ═════════ */
const SK = ['k1', 'k2', 'k3', 'k4', 'k5'];
(function () { const s = storeJSON('ph_skill') || {}; SK.forEach((k) => { $('#' + k).value = s[k] || ''; $('#' + k).oninput = () => { const o = {}; SK.forEach((x) => (o[x] = $('#' + x).value)); storeJSON('ph_skill', o); }; }); })();
function skillAns() { return { name: $('#k1').value.trim(), when: $('#k2').value.trim(), steps: $('#k3').value.trim(), output: $('#k4').value.trim(), rules: $('#k5').value.trim() }; }
function skillPreview(a) {
  return `---\nname: (PC Claude가 영어 이름으로 정함)\ndescription: ${a.name} — ${a.when}\n---\n\n# ${a.name}\n\n## 언제 쓰나\n${a.when}\n\n## 순서\n${a.steps}\n\n## 결과물\n${a.output}\n\n## 꼭 지킬 점\n${a.rules || '(없음)'}\n`;
}
$('#kPreview').onclick = () => { const a = skillAns(); $('#kOut').textContent = skillPreview(a); $('#kOut').hidden = false; };
$('#kMake').onclick = async () => {
  const a = skillAns();
  if (!a.name || !a.when || !a.steps || !a.output) return toast('1~4번은 꼭 채워 주세요');
  if (!confirm(`'${a.name}' 스킬을 PC에 만들까요?`)) return;
  if (await act('addTask', { id: uid(), kind: 'skill', title: `스킬: ${a.name}`, body: JSON.stringify(a) }, '🧩 맡겼어요 — PC가 만들면 디스코드로 알려 드려요')) {
    SK.forEach((k) => ($('#' + k).value = '')); storeJSON('ph_skill', {}); $('#kOut').hidden = true;
  }
};

/* ═════════ 10. 오늘의 팁 ═════════ */
let TIPS = [];
function tipNo() { const kst = new Date(Date.now() + 9 * 3600000); const days = Math.floor((Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate()) - Date.UTC(2026, 11, 1)) / 86400000); return ((days % TIPS.length) + TIPS.length) % TIPS.length + 1; }
function renderTips() {
  if (!TIPS.length) return;
  const n = tipNo(), t = TIPS[n - 1], done = S.tips.indexOf(n) >= 0;
  $('#tipToday').innerHTML = `<div class="no">오늘의 팁 #${n}</div><h2>${esc(t.t)}</h2><div>${esc(t.b)}</div><div class="ex">👉 따라 해 보기<br>${esc(t.x)}</div>
    <button class="big ${done ? 'done' : ''}" data-tipdone="${n}">${done ? '✅ 해 봤어요 (다시 누르면 취소)' : '해 봤어요'}</button><div class="muted">매일 아침 8시 디스코드로도 와요.</div>`;
  $('#tipProg').textContent = `${S.tips.length}/${TIPS.length} 해 봄`;
  const html = TIPS.map((x, i) => `<li class="tl" data-tipopen="${i + 1}"><span class="c ${S.tips.indexOf(i + 1) >= 0 ? 'y' : ''}">${S.tips.indexOf(i + 1) >= 0 ? '✓' : ''}</span><div><b>#${i + 1} ${esc(x.t)}</b><div class="tb">${esc(x.b)}<br>👉 ${esc(x.x)}<br><button class="btn sm" data-tipdone="${i + 1}" style="margin-top:6px">${S.tips.indexOf(i + 1) >= 0 ? '해 봄 취소' : '해 봤어요'}</button></div></div></li>`).join('');
  const openNow = $$('#tipList .tl.open').map((x) => x.dataset.tipopen);
  $('#tipList').innerHTML = html;
  openNow.forEach((k) => { const el = $(`#tipList [data-tipopen="${k}"]`); if (el) el.classList.add('open'); });
}
document.addEventListener('click', (e) => {
  const d = e.target.closest('[data-tipdone]');
  if (d) { e.stopPropagation(); const n = Number(d.dataset.tipdone); act('tipDone', { n, done: S.tips.indexOf(n) < 0 }, S.tips.indexOf(n) < 0 ? '👏 기록했어요' : '취소했어요'); return; }
  const o = e.target.closest('[data-tipopen]'); if (o) o.classList.toggle('open');
});
fetch('tips.json').then((r) => r.json()).then((j) => { TIPS = j; renderTips(); }).catch(() => {});

/* ═════════ 공통 ═════════ */
function renderAll() { renderButtons(); renderTasks(); renderFrags(); renderDrafts(); renderCards(); renderTips(); if (DR) drawDraft(); }
function refresh() { return call('state').then((r) => { if (r.ok) setState(r); else stop(r.msg); }).catch(() => {}); }

if (!API) stop('서버 주소가 없습니다. 받은 "핑크비서 허브" 링크를 눌러 다시 여세요.');
else if (!storageOk()) stop('이 브라우저는 저장이 안 됩니다. 시크릿 모드를 끄고 일반 창에서 여세요.');
else {
  showTab(TAB); renderAll();
  call('state').then((r) => { if (r.ok) { setState(r); if (r.registered) toast('이 휴대폰이 등록되었습니다'); } else stop(r.msg); }).catch(() => toast('인터넷이 안 돼서 저장된 화면을 보여 드려요'));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  // 처리 중인 일이 있으면 30초마다 새로 고침
  setInterval(() => { if (!document.hidden && S.tasks.some((t) => t.status === '대기' || t.status === '처리중')) refresh(); }, 30000);
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
