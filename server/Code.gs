/**
 * 핑크비서 허브 — Google Apps Script 서버   v1.1.0
 *
 * 폰 화면: GitHub Pages(web/, web/blog/) → doPost
 * 탭: 버튼판 · 할 일(PC Claude가 처리) · 가사 노트 · 이어하기 카드 · 스킬 만들기 · 오늘의 팁 + 현장 블로그(web/blog)
 * 저장: 구글 시트(처음 setup 때 자동으로 만듦) + 드라이브 폴더(녹음·블로그 사진)
 * 본인 확인: 처음 연 휴대폰이 자동 등록(설정 탭 '등록기기'), PC 프로그램은 PC키 해시로 확인(여러 PC면 쉼표로)
 *
 * 처음 한 번: 함수 setup 실행 → 권한 승인
 */
const VERSION = '1.1.0';
const TZ = 'Asia/Seoul';
const P = PropertiesService.getScriptProperties();
const TABS = {
  task: ['할일', ['ID', '받은시각', '종류', '제목', '내용', '상태', '결과', '처리시각']],
  frag: ['가사조각', ['ID', '시각', '글', '태그', '녹음파일ID', '녹음길이(초)', '상태']],
  draft: ['가사초안', ['ID', '만든시각', '고친시각', '제목', '조각ID', '본문', 'Claude코멘트', '상태']],
  card: ['이어하기카드', ['ID', '시각', '제목', '폴더', '정한것', '남은것', '이어하기문장', '출처', '파일', '상태']],
  tip: ['팁기록', ['팁번호', '해본시각', '메모']],
  cfg: ['설정', ['항목', '값', '설명']]
};
const CFG_ROWS = [
  ['등록기기', '', '처음 연 휴대폰이 자동 등록. 폰 바꾸면 이 칸을 비우세요'],
  ['PC키해시', '', 'PC 처리 프로그램 확인용 해시(키 자체 아님). PC가 여러 대면 쉼표로'],
  ['디스코드주소', '', '버튼판에서 열 핑크비서 대화방 주소(비우면 디스코드 DM 목록)'],
  ['버튼목록', '', '버튼판 버튼(JSON). 앱에서 고치세요']
];
const KINDS = ['task', 'skill', 'lyrics', 'blog'];
const STAGES = ['before', 'process', 'after'];

/* ═════════ 설치 ═════════ */
function setup() {
  ownerOnly_();
  let id = P.getProperty('SHEET_ID');
  let ss = null;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (x) { ss = null; } }
  if (!ss) { ss = SpreadsheetApp.create('핑크비서 허브'); P.setProperty('SHEET_ID', ss.getId()); }
  ss.setSpreadsheetTimeZone(TZ);
  Object.keys(TABS).forEach(k => makeSheet_(ss, TABS[k][0], TABS[k][1]));
  const sh = ss.getSheetByName(TABS.cfg[0]);
  const have = sh.getDataRange().getDisplayValues().map(r => String(r[0]).trim());
  const add = CFG_ROWS.filter(r => have.indexOf(r[0]) < 0);
  if (add.length) sh.getRange(sh.getLastRow() + 1, 1, add.length, 3).setNumberFormat('@').setValues(add);
  const old = ss.getSheetByName('시트1') || ss.getSheetByName('Sheet1');
  if (old && ss.getSheets().length > 1) ss.deleteSheet(old);
  folder_('FOLDER_ID', '핑크비서허브_녹음');
  folder_('BLOG_FOLDER_ID', '핑크비서허브_블로그사진');
  Logger.log('설치 완료 v' + VERSION + ' 시트 ' + ss.getId() + ' ' + ss.getUrl());
}
function makeSheet_(ss, name, head) {
  let sh = ss.getSheetByName(name);
  if (sh) return sh;
  sh = ss.insertSheet(name);
  sh.getRange(1, 1, 2000, head.length).setNumberFormat('@');
  sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#b0306e').setFontColor('#ffffff');
  sh.setFrozenRows(1);
  return sh;
}
function folder_(prop, name) {
  const id = P.getProperty(prop);
  if (id) { try { return DriveApp.getFolderById(id); } catch (x) { /* 다시 만듦 */ } }
  const f = DriveApp.createFolder(name);
  P.setProperty(prop, f.getId());
  return f;
}

/* ═════════ 웹 입구 ═════════ */
function doGet(e) {
  if (e && e.parameter && e.parameter.ping) return json_({ ok: true, app: 'pink-hub', version: VERSION });
  return HtmlService.createHtmlOutput('<div style="font:17px sans-serif;padding:24px">핑크비서 허브 서버입니다.</div>');
}

function doPost(e) {
  let out;
  try {
    const d = JSON.parse(e && e.postData && e.postData.contents || '{}');
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(25000)) return json_({ ok: false, msg: '잠시 후 다시 시도해 주세요.' });
    try {
      if (String(d.action || '').indexOf('pc') === 0) {
        if (!pcOk_(d.key)) out = { ok: false, msg: 'PC 키가 맞지 않습니다.' };
        else out = pc_(d);
      } else {
        const who = device_(d.deviceId);
        if (!who.ok) out = who;
        else {
          out = app_(d);
          if (out && out.ok && who.registered) out.registered = true;
        }
      }
    } finally { lock.releaseLock(); }
  } catch (x) { out = { ok: false, msg: String(x && x.message || x) }; }
  return json_(out);
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function device_(raw) {
  const dev = /^[A-Za-z0-9-]{8,64}$/.test(String(raw || '')) ? String(raw) : '';
  if (!dev) return { ok: false, msg: '기기 정보가 없습니다. 시크릿 창이 아닌 일반 창에서 여세요.' };
  const list = String(readCfg_()['등록기기'] || '').split(',').map(s => s.trim()).filter(Boolean);
  if (list.indexOf(dev) >= 0) return { ok: true };
  if (list.length) return { ok: false, msg: '등록되지 않은 기기입니다. 새 기기를 쓰려면 시트 설정 탭의 등록기기 칸을 비우세요.' };
  setCfg_('등록기기', dev);
  try { MailApp.sendEmail(Session.getEffectiveUser().getEmail(), '[핑크비서 허브] 새 기기 등록', `${fmt_(new Date(), 'yyyy-MM-dd HH:mm')} 새 기기가 등록되었습니다. 본인이 아니면 시트 설정 탭 등록기기 칸을 비우세요.`); } catch (x) { /* 메일 실패 무시 */ }
  return { ok: true, registered: true };
}

/* ═════════ 폰 화면 요청 ═════════ */
function app_(d) {
  const a = d.action;
  if (a === 'state') return state_();
  if (a === 'addTask') return addTask_(d);
  if (a === 'cancelTask') return setStatus_('task', d.id, '취소', s => s === '대기');
  if (a === 'saveButtons') {
    const b = (Array.isArray(d.buttons) ? d.buttons : []).slice(0, 40)
      .map(x => ({ label: clip_(x.label, 30), text: clip_(x.text, 500) })).filter(x => x.label && x.text);
    setCfg_('버튼목록', JSON.stringify(b));
    return state_();
  }
  if (a === 'saveDm') {
    const u = String(d.url || '').trim();
    if (u && !/^https:\/\/(discord\.com|ptb\.discord\.com|canary\.discord\.com)\/channels\/@me(\/\d{5,25})?$/.test(u)) return { ok: false, msg: '디스코드 대화방 주소(https://discord.com/channels/@me/…) 형식이 아닙니다.' };
    setCfg_('디스코드주소', u);
    return state_();
  }
  if (a === 'addFrag') return addFrag_(d);
  if (a === 'editFrag') {
    const r = find_('frag', d.id);
    if (!r) return { ok: false, msg: '조각을 찾지 못했습니다.' };
    const sh = sheet_('frag');
    if (d.text != null) sh.getRange(r.row, 3).setValue(safe_(clip_(d.text, 2000)));
    if (d.tags != null) sh.getRange(r.row, 4).setValue(safe_(clip_(d.tags, 100)));
    return state_();
  }
  if (a === 'delFrag') return setStatus_('frag', d.id, '취소');
  if (a === 'saveDraft') return saveDraft_(d);
  if (a === 'delDraft') return setStatus_('draft', d.id, '취소');
  if (a === 'tipDone') {
    const n = Number(d.n);
    if (!(n >= 1 && n <= 500)) return { ok: false, msg: '팁 번호 오류' };
    const sh = sheet_('tip');
    const rows = values_('tip');
    const i = rows.findIndex(r => Number(r[0]) === n);
    if (d.done && i < 0) sh.appendRow(["'" + n, "'" + fmt_(new Date(), 'yyyy-MM-dd HH:mm'), safe_(clip_(d.memo, 300))]);
    if (!d.done && i >= 0) sh.deleteRow(i + 2);
    return state_();
  }
  if (a === 'delCard') return setStatus_('card', d.id, '취소');
  return { ok: false, msg: '알 수 없는 요청' };
}

function state_() {
  const c = readCfg_();
  let buttons = [];
  try { buttons = JSON.parse(c['버튼목록'] || '[]'); } catch (x) { buttons = []; }
  const all = objs_('task').filter(r => r['상태'] !== '취소');
  const pick = r => ({ id: r.ID, at: r['받은시각'], kind: r['종류'], title: r['제목'], body: r['내용'], status: r['상태'], result: r['결과'], doneAt: r['처리시각'] });
  // 블로그는 따로 20개(본문이 길어 다른 일에 밀리지 않게)
  const tasks = all.filter(r => r['종류'] !== 'blog').slice(-40).concat(all.filter(r => r['종류'] === 'blog').slice(-20)).reverse().map(pick);
  const frags = objs_('frag').filter(r => r['상태'] !== '취소').slice(-300).reverse().map(r => ({
    id: r.ID, at: r['시각'], text: r['글'], tags: r['태그'], audio: !!r['녹음파일ID'], sec: Number(r['녹음길이(초)']) || 0
  }));
  const drafts = objs_('draft').filter(r => r['상태'] !== '취소').slice(-60).reverse().map(r => ({
    id: r.ID, at: r['고친시각'] || r['만든시각'], title: r['제목'], frags: String(r['조각ID'] || '').split(',').filter(Boolean), body: r['본문'], comment: r['Claude코멘트']
  }));
  const cards = objs_('card').filter(r => r['상태'] !== '취소').slice(-60).reverse().map(r => ({
    id: r.ID, at: r['시각'], title: r['제목'], dir: r['폴더'], decided: r['정한것'], left: r['남은것'], next: r['이어하기문장'], src: r['출처'], file: r['파일']
  }));
  const tips = values_('tip').map(r => Number(r[0])).filter(Boolean);
  return { ok: true, version: VERSION, buttons, discordUrl: c['디스코드주소'] || '', tasks, frags, drafts, cards, tips, serverNow: fmt_(new Date(), 'yyyy-MM-dd HH:mm:ss') };
}

function addTask_(d) {
  const id = String(d.id || '');
  if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) return { ok: false, msg: 'ID 오류' };
  const kind = KINDS.indexOf(d.kind) >= 0 ? d.kind : 'task';
  let body = clip_(d.body, 8000);
  if (!body.trim()) return { ok: false, msg: '내용을 적어 주세요.' };
  if (find_('task', id, true)) return state_();
  const waiting = objs_('task').filter(r => r['상태'] === '대기').length;
  if (waiting >= 20) return { ok: false, msg: '대기 중인 일이 20개입니다. 처리된 뒤에 더 넣어 주세요.' };
  if (kind === 'blog') {
    const job = JSON.parse(body);
    const photos = Array.isArray(d.photos) ? d.photos : [];
    if (photos.length > 20) return { ok: false, msg: '사진은 20장까지입니다.' };
    const folder = folder_('BLOG_FOLDER_ID', '핑크비서허브_블로그사진');
    job.photos = photos.map((p, i) => {
      const b64 = String(p.b64 || '');
      if (!b64 || b64.length > 4 * 1024 * 1024) throw new Error(`${i + 1}번째 사진이 비었거나 너무 큽니다.`);
      const blob = Utilities.newBlob(Utilities.base64Decode(b64), 'image/jpeg', `${fmt_(new Date(), 'yyyyMMdd_HHmmss')}_${id.slice(0, 8)}_${i + 1}.jpg`);
      return { fileId: folder.createFile(blob).getId(), stage: STAGES.indexOf(p.stage) >= 0 ? p.stage : 'after', note: clip_(p.note, 100) };
    });
    body = JSON.stringify(job);
  }
  sheet_('task').appendRow(["'" + id, "'" + fmt_(new Date(), 'yyyy-MM-dd HH:mm:ss'), kind, safe_(clip_(d.title, 80) || body.slice(0, 40)), safe_(body), '대기', '', '']);
  return state_();
}

function addFrag_(d) {
  const id = String(d.id || '');
  if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) return { ok: false, msg: 'ID 오류' };
  if (find_('frag', id, true)) return state_();
  const text = clip_(d.text, 2000);
  let fileId = '', sec = '';
  if (d.audio) {
    const b64 = String(d.audio);
    if (b64.length > 14 * 1024 * 1024) return { ok: false, msg: '녹음이 너무 깁니다(3분 이하로).' };
    const mime = /^audio\/(webm|ogg|mp4|mpeg|aac|x-m4a)/.test(String(d.mime || '')) ? String(d.mime).split(';')[0] : 'audio/webm';
    const ext = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3', 'audio/aac': 'aac', 'audio/x-m4a': 'm4a' }[mime] || 'webm';
    const blob = Utilities.newBlob(Utilities.base64Decode(b64), mime, `${fmt_(new Date(), 'yyyyMMdd_HHmmss')}_${id.slice(0, 8)}.${ext}`);
    fileId = folder_('FOLDER_ID', '핑크비서허브_녹음').createFile(blob).getId();
    sec = String(Math.max(0, Math.min(600, Math.round(Number(d.sec) || 0))));
  }
  if (!text.trim() && !fileId) return { ok: false, msg: '글이나 녹음이 있어야 합니다.' };
  sheet_('frag').appendRow(["'" + id, "'" + fmt_(new Date(), 'yyyy-MM-dd HH:mm'), safe_(text), safe_(clip_(d.tags, 100)), fileId, sec, '']);
  return state_();
}

function saveDraft_(d) {
  const id = String(d.id || '');
  if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) return { ok: false, msg: 'ID 오류' };
  const now = "'" + fmt_(new Date(), 'yyyy-MM-dd HH:mm');
  const frags = (Array.isArray(d.frags) ? d.frags : []).filter(x => /^[A-Za-z0-9-]{8,64}$/.test(String(x))).slice(0, 30).join(',');
  const r = find_('draft', id, true);
  const sh = sheet_('draft');
  if (r) sh.getRange(r.row, 3, 1, 4).setValues([[now, safe_(clip_(d.title, 80)), frags, safe_(clip_(d.body, 6000))]]);
  else sh.appendRow(["'" + id, now, now, safe_(clip_(d.title, 80)), frags, safe_(clip_(d.body, 6000)), '', '']);
  return state_();
}

/* ═════════ PC 처리 프로그램 요청 (pc/hub.py) ═════════ */
function pcOk_(key) {
  const got = sha256_(String(key || ''));
  return String(readCfg_()['PC키해시'] || '').toLowerCase().split(',').map(s => s.trim())
    .some(h => /^[0-9a-f]{64}$/.test(h) && h === got);
}
function pc_(d) {
  const a = d.action;
  if (a === 'pcPull') {
    const tasks = objs_('task').filter(r => r['상태'] === '대기' || (r['상태'] === '처리중' && d.withRunning))
      .map(r => ({ id: r.ID, at: r['받은시각'], kind: r['종류'], title: r['제목'], body: r['내용'], status: r['상태'] }));
    const audio = objs_('frag').filter(r => r['상태'] !== '취소' && r['녹음파일ID'] && !String(r['글']).trim())
      .map(r => ({ id: r.ID, fileId: r['녹음파일ID'] }));
    return { ok: true, version: VERSION, tasks, audio };
  }
  if (a === 'pcAudio') {
    const r = objs_('frag').find(x => x['녹음파일ID'] === String(d.fileId || ''));
    if (!r) return { ok: false, msg: '없는 녹음' };
    const blob = DriveApp.getFileById(r['녹음파일ID']).getBlob();
    return { ok: true, mime: blob.getContentType(), name: blob.getName(), b64: Utilities.base64Encode(blob.getBytes()) };
  }
  if (a === 'pcPhoto') {
    const t = find_('task', d.taskId);
    const fid = String(d.fileId || '');
    if (!t || t['종류'] !== 'blog' || !fid || String(t['내용']).indexOf('"' + fid + '"') < 0) return { ok: false, msg: '없는 사진' };
    const blob = DriveApp.getFileById(fid).getBlob();
    return { ok: true, b64: Utilities.base64Encode(blob.getBytes()) };
  }
  if (a === 'pcFrag') {
    const r = find_('frag', d.id);
    if (!r) return { ok: false, msg: '조각 없음' };
    sheet_('frag').getRange(r.row, 3).setValue(safe_(clip_(d.text, 2000) || '(말소리를 못 알아들었어요)'));
    return { ok: true };
  }
  if (a === 'pcMark') {
    const r = find_('task', d.id);
    if (!r) return { ok: false, msg: '할 일 없음' };
    sheet_('task').getRange(r.row, 6).setValue(String(d.status || '처리중'));
    return { ok: true };
  }
  if (a === 'pcDone') {
    const r = find_('task', d.id);
    if (!r) return { ok: false, msg: '할 일 없음' };
    const sh = sheet_('task');
    sh.getRange(r.row, 6, 1, 3).setValues([[d.failed ? '실패' : '완료', safe_(clip_(d.result, 45000)), "'" + fmt_(new Date(), 'yyyy-MM-dd HH:mm')]]);
    if (d.draftId && d.comment) {
      const dr = find_('draft', d.draftId);
      if (dr) sheet_('draft').getRange(dr.row, 7).setValue(safe_(clip_(d.comment, 45000)));
    }
    return { ok: true };
  }
  if (a === 'pcCard') {
    const c = d.card || {};
    const id = String(c.id || '');
    if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) return { ok: false, msg: 'ID 오류' };
    const row = ["'" + id, "'" + clip_(c.at || fmt_(new Date(), 'yyyy-MM-dd HH:mm'), 16), safe_(clip_(c.title, 80)), safe_(clip_(c.dir, 200)),
      safe_(clip_(c.decided, 4000)), safe_(clip_(c.left, 4000)), safe_(clip_(c.next, 1000)), safe_(clip_(c.src, 100)), safe_(clip_(c.file, 300)), ''];
    const r = find_('card', id, true);
    if (r) sheet_('card').getRange(r.row, 1, 1, row.length).setValues([row]);
    else sheet_('card').appendRow(row);
    return { ok: true };
  }
  return { ok: false, msg: '알 수 없는 PC 요청' };
}

/* ═════════ 공통 ═════════ */
function ownerOnly_() {
  const me = Session.getActiveUser().getEmail();
  if (!me || me !== Session.getEffectiveUser().getEmail()) throw new Error('주인만 실행할 수 있습니다.');
}
let SS_CACHE = null;
function ss_() {
  if (SS_CACHE) return SS_CACHE;
  const id = P.getProperty('SHEET_ID');
  if (!id) throw new Error('setup을 먼저 실행하세요.');
  return (SS_CACHE = SpreadsheetApp.openById(id));
}
function sheet_(k) { const n = TABS[k][0]; const sh = ss_().getSheetByName(n); if (!sh) throw new Error(`'${n}' 탭이 없습니다. setup을 먼저 실행하세요.`); return sh; }
function values_(k) {
  const sh = sheet_(k); const last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, TABS[k][1].length).getDisplayValues();
}
function objs_(k) {
  const head = TABS[k][1];
  return values_(k).map((v, i) => { const o = { row: i + 2 }; head.forEach((h, j) => { o[h] = v[j]; }); return o; }).filter(o => o.ID);
}
function find_(k, id, includeCancelled) {
  id = String(id || '');
  if (!id) return null;
  return objs_(k).find(o => o.ID === id && (includeCancelled || o['상태'] !== '취소')) || null;
}
function setStatus_(k, id, status, allow) {
  const r = find_(k, id);
  if (!r) return { ok: false, msg: '찾지 못했습니다.' };
  if (allow && !allow(r['상태'])) return { ok: false, msg: '이미 처리 중이거나 끝난 일입니다.' };
  const col = TABS[k][1].indexOf('상태') + 1;
  sheet_(k).getRange(r.row, col).setValue(status);
  return state_();
}
function readCfg_() { const o = {}; sheet_('cfg').getDataRange().getDisplayValues().slice(1).forEach(r => { o[String(r[0]).trim()] = String(r[1]).trim(); }); return o; }
function setCfg_(key, val) {
  const sh = sheet_('cfg');
  const keys = sh.getRange(1, 1, sh.getLastRow(), 1).getDisplayValues().map(r => String(r[0]).trim());
  const i = keys.indexOf(key);
  if (i >= 0) sh.getRange(i + 1, 2).setNumberFormat('@').setValue(val);
}
function clip_(t, n) { return String(t == null ? '' : t).slice(0, n); }
function safe_(t) { t = String(t); return /^[=+\-@]/.test(t) && !/^-?\d/.test(t) ? "'" + t : t; }
function fmt_(d, p) { return Utilities.formatDate(d, TZ, p); }
function sha256_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)
    .map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
}
