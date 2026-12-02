/* 현장 블로그 (폰) — 사진·현장 정보 → PC Claude가 사장님 규칙으로 초안 → 복사해서 네이버에 붙여넣고 발행은 직접 */
const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
function uid() { return crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2); }
let toastT;
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 3500); }
function stop(m) { $$('section').forEach((s) => (s.hidden = true)); const s = $('#stop'); s.style.display = 'block'; s.textContent = m; }

// 핑크비서 허브와 같은 서버·같은 기기 등록을 쓴다(같은 주소라 저장값 공유)
(function () { const m = location.hash.match(/[#&]a=([A-Za-z0-9_-]{20,})/); if (m) store('ph_api', m[1]); })();
const API = store('ph_api') ? `https://script.google.com/macros/s/${store('ph_api')}/exec` : '';
function deviceId() { let id = store('ph_device'); if (!id) { id = uid(); store('ph_device', id); } return id; }
async function call(action, arg, ms) {
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), ms || 30000);
  try {
    const r = await fetch(API, { method: 'POST', body: JSON.stringify(Object.assign({ action, deviceId: deviceId() }, arg || {})), signal: ctl.signal });
    return await r.json();
  } catch (e) { throw new Error('인터넷 연결을 확인하고 다시 눌러 주세요'); } finally { clearTimeout(tm); }
}

/* ── 사진 (폰에서 1600px로 줄여 보냄) ── */
const STAGES = [['before', '시공 전'], ['process', '시공 중'], ['after', '시공 후']];
const PH = []; // {stage, b64, url}
function drawStages() {
  const order = STAGES.flatMap(([k]) => PH.filter((p) => p.stage === k));
  $('#stages').innerHTML = STAGES.map(([k, label]) => `<div class="stage"><h3>${label} <span class="muted">${PH.filter((p) => p.stage === k).length}장</span></h3>
    <div class="thumbs">${order.map((p, i) => (p.stage === k ? `<div><img src="${p.url}" alt=""><b>사진 ${i + 1}</b><button data-del="${PH.indexOf(p)}" aria-label="빼기">✕</button></div>` : '')).join('')}</div>
    <label class="pick" style="margin-top:8px">＋ ${label} 사진 고르기<input type="file" accept="image/*" multiple data-stage="${k}"></label></div>`).join('');
}
function shrink(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file); const im = new Image();
    im.onload = () => {
      const s = Math.min(1, 1600 / Math.max(im.width, im.height));
      const c = document.createElement('canvas'); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      const data = c.toDataURL('image/jpeg', 0.82); URL.revokeObjectURL(url);
      res({ b64: data.split(',')[1], url: data });
    };
    im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('사진을 열지 못했습니다')); };
    im.src = url;
  });
}
$('#stages').addEventListener('change', async (e) => {
  const inp = e.target.closest('input[type=file]'); if (!inp) return;
  for (const f of Array.from(inp.files)) {
    if (PH.length >= 20) { toast('사진은 20장까지예요'); break; }
    try { PH.push(Object.assign({ stage: inp.dataset.stage }, await shrink(f))); } catch (x) { toast(x.message); }
  }
  drawStages();
});
$('#stages').addEventListener('click', (e) => { const b = e.target.closest('[data-del]'); if (b) { PH.splice(Number(b.dataset.del), 1); drawStages(); } });

/* ── 입력값 기억 ── */
const FIELDS = ['topic', 'type', 'region', 'site', 'keyword', 'comment', 'f-date', 'f-material', 'f-work', 'f-excluded', 'f-quote'];
FIELDS.forEach((id) => { const el = $('#' + id); const v = store('pb_' + id); if (v != null) el.value = v; el.addEventListener('change', () => store('pb_' + id, el.value)); });
if (!$('#type').value) $('#type').value = 'A'; // 예전 '자동' 값이 남아 있던 경우

$('#make').onclick = async () => {
  const v = (id) => $('#' + id).value.trim();
  if (!v('keyword')) { $('#keyword').focus(); return toast('맨 위 키워드 칸을 먼저 적어 주세요'); }
  if (!PH.length && !confirm('사진 없이 글을 만들까요? (B형 정보 글이면 괜찮아요)')) return;
  if (PH.length && PH.length < 5 && !confirm(`사진이 ${PH.length}장이에요. 5장 이상이 좋아요. 그래도 쓸까요?`)) return;
  const order = STAGES.flatMap(([k]) => PH.filter((p) => p.stage === k));
  const job = { topic: v('topic'), type: v('type'), region: v('region'), site: v('site'), keyword: v('keyword'), comment: v('comment'),
    facts: { date: v('f-date'), material: v('f-material'), work: v('f-work'), excluded: v('f-excluded'), quote: v('f-quote') } };
  $('#make').disabled = true; toast(`보내는 중… 사진 ${order.length}장`);
  try {
    const r = await call('addTask', { id: uid(), kind: 'blog', title: [v('keyword') || v('region'), v('site')].filter(Boolean).join(' · '), body: JSON.stringify(job),
      photos: order.map((p) => ({ b64: p.b64, stage: p.stage })) }, 180000);
    if (!r.ok) throw new Error(r.msg);
    S = r; PH.length = 0; drawStages(); toast('✍️ 맡겼어요 — PC가 쓰면 "만든 글"에 나타나요');
    showTab('list'); render();
  } catch (e) { toast('⚠️ ' + e.message); }
  $('#make').disabled = false;
};

/* ── 만든 글 ── */
let S = { tasks: [] };
const OPEN = new Set();
function stageOf(t) { try { return JSON.parse(t.body).photos || []; } catch (e) { return []; } }
function bodyHtml(r, photos) {
  // 중복을 뺀 뒤 번호라, 사장님이 올린 순서 번호(photoIndex)로 바꿔 보여 줌
  const label = (n) => { const i = r.photoIndex ? r.photoIndex[n - 1] : n - 1; const p = photos[i]; return `[올린 사진 ${i + 1}번${p ? ' · ' + (STAGES.find((s) => s[0] === p.stage) || ['', ''])[1] : ''}]`; };
  return (r.bodyStyled || r.body).replace(/\[\[사진(\d+)\]\]/g, (m, n) => `<span class="ph">📷 ${label(Number(n))} — 갤러리에서 이 사진 넣기</span>`);
}
function plain(html) { const d = document.createElement('div'); d.innerHTML = html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|h2|h3|tr)>/gi, '\n\n'); return d.textContent.replace(/\n{3,}/g, '\n\n').trim(); }
function render() {
  const list = S.tasks.filter((t) => t.kind === 'blog');
  $('#list').innerHTML = list.map((t) => {
    let inner = '';
    if (t.status === '완료') {
      let r; try { r = JSON.parse(t.result); } catch (e) { r = null; }
      if (r && OPEN.has(t.id)) {
        const photos = stageOf(t);
        const g = r.gate, k = r.keyword_check || {};
        inner = (g ? `<div class="row" style="margin-top:4px"><b style="font-size:24px;color:${g.score >= 80 ? 'var(--ok)' : 'var(--warn)'}">${g.score}점</b><span class="muted">${g.type}형 규칙 점수 · 80점 이상 권장</span></div>
          <details><summary class="muted">점수 내역 (❌ ${g.items.filter((i) => !i.ok).length}개)</summary><ul class="chk">${g.items.map((i) => `<li>${i.ok ? '✅' : '❌'} ${esc(i.name)} <span class="muted">${esc(i.detail)}</span>${i.fix ? `<br><span style="color:var(--warn);font-size:13px">→ ${esc(i.fix)}</span>` : ''}</li>`).join('')}</ul></details>` : '') +
          (r.dupDropped ? `<div class="muted">같은 사진 ${r.dupDropped}장은 한 장만 썼어요.</div>` : '') +
          (k.trend || k.note || (k.top_titles || []).length ? `<details><summary class="muted">키워드 확인</summary><div style="font-size:14px">${esc(k.trend)}</div>${(k.suggest || []).length ? `<div class="muted">같이 노려볼 키워드: ${k.suggest.map(esc).join(', ')}</div>` : ''}${(k.top_titles || []).length ? `<ol class="chk">${k.top_titles.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}${k.note ? `<div class="muted">${esc(k.note)}</div>` : ''}</details>` : '') +
          `<div class="titles">${r.titles.map((x, i) => `<label><input type="radio" name="tt-${t.id}" value="${i}" ${i ? '' : 'checked'}>${esc(x)}</label>`).join('')}</div>
          <div class="row wrap"><button class="btn sm primary" data-cp="title" data-id="${t.id}">제목 복사</button><button class="btn sm primary" data-cp="body" data-id="${t.id}">본문 복사</button><button class="btn sm" data-cp="tags" data-id="${t.id}">태그 복사</button>
          <a class="btn sm" href="https://blog.naver.com/GoBlogWrite.naver" target="_blank" rel="noopener">네이버 글쓰기 열기</a></div>
          <div class="muted">순서: 제목 붙여넣기 → 본문 붙여넣기 → 📷 자리에 갤러리 사진 넣기 → 태그 → 확인하고 <b>발행은 직접</b>.</div>
          <div class="post">${bodyHtml(r, photos)}</div>
          <div class="muted">태그: ${r.tags.map((x) => '#' + esc(x)).join(' ')}</div>
          ${r.needs_check.length ? `<div class="k" style="margin-top:8px;color:var(--warn)">⚠️ 확인할 것</div><ul class="chk">${r.needs_check.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
          ${r.checklist.length ? `<details><summary class="muted">규칙 점검 ${r.checklist.filter((c) => !c.ok).length ? 'X ' + r.checklist.filter((c) => !c.ok).length + '개' : '모두 O'}</summary><ul class="chk">${r.checklist.map((c) => `<li>${c.ok ? 'O' : 'X'} ${esc(c.item)}</li>`).join('')}</ul></details>` : ''}
          ${r.sources.length ? `<details><summary class="muted">근거 자료</summary><ul class="chk">${r.sources.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
          <button class="btn sm" data-tog="${t.id}">접기</button>`;
      } else inner = r ? `<div class="muted">${esc(r.titles[0])}</div><button class="btn sm primary" data-tog="${t.id}">글 보기</button>` : `<div class="result">${esc(t.result)}</div>`;
    } else if (t.status === '실패') inner = `<div class="result">${esc(t.result)}</div>`;
    else inner = `<div class="muted">${t.status === '대기' ? 'PC가 시작하기를 기다리는 중…' : 'PC Claude가 쓰는 중… (몇 분)'}</div>`;
    return `<div class="task"><div class="head"><div class="t">${esc(t.title)}</div><span class="badge ${esc(t.status)}">${esc(t.status)}</span></div>
      <div class="muted">${esc(t.at.slice(5, 16))} · 사진 ${stageOf(t).length}장</div>${inner}</div>`;
  }).join('') || '<div class="card muted">아직 만든 글이 없어요.</div>';
}
$('#list').addEventListener('click', async (e) => {
  const tg = e.target.closest('[data-tog]'); if (tg) { OPEN.has(tg.dataset.tog) ? OPEN.delete(tg.dataset.tog) : OPEN.add(tg.dataset.tog); return render(); }
  const cp = e.target.closest('[data-cp]'); if (!cp) return;
  const t = S.tasks.find((x) => x.id === cp.dataset.id); const r = JSON.parse(t.result);
  let ok = false;
  try {
    if (cp.dataset.cp === 'title') { const i = Number(($(`input[name="tt-${t.id}"]:checked`) || {}).value || 0); await navigator.clipboard.writeText(r.titles[i]); }
    if (cp.dataset.cp === 'tags') await navigator.clipboard.writeText(r.tags.map((x) => '#' + x).join(' '));
    if (cp.dataset.cp === 'body') {
      const html = (r.bodyStyled || r.body).replace(/\[\[사진(\d+)\]\]/g, (m, n) => `<p>[올린 사진 ${r.photoIndex ? r.photoIndex[n - 1] + 1 : n}번]</p>`);
      const txt = plain(html);
      if (window.ClipboardItem) await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([txt], { type: 'text/plain' }) })]);
      else await navigator.clipboard.writeText(txt);
    }
    ok = true;
  } catch (x) { ok = false; }
  toast(ok ? '📋 복사했어요' : '복사가 안 됐어요 — 글을 길게 눌러 직접 복사해 주세요');
});

/* ── 탭·시작 ── */
function showTab(t) { $$('nav button').forEach((b) => b.classList.toggle('on', b.dataset.t === t)); $('#t-new').hidden = t !== 'new'; $('#t-list').hidden = t !== 'list'; }
$$('nav button').forEach((b) => (b.onclick = () => { showTab(b.dataset.t); if (b.dataset.t === 'list') refresh(); }));
async function refresh() { try { const r = await call('state'); if (r.ok) { S = r; render(); } else stop(r.msg); } catch (e) { toast(e.message); } }
if (!API) stop('먼저 핑크비서 허브 링크로 한 번 여세요. (같은 서버를 씁니다)');
else {
  drawStages(); refresh();
  setInterval(() => { if (!document.hidden && S.tasks.some((t) => t.kind === 'blog' && (t.status === '대기' || t.status === '처리중'))) refresh(); }, 30000);
}
