// 다락 확장 프로그램은 '틀'만 맡음. 화면과 기능은 모두 인터넷의 다락 앱에서 불러와 자동으로 새 버전이 됨
const APP_URL = 'https://yjlee826-rgb.github.io/youtube-groups/app/';
const APP_ORIGIN = 'https://yjlee826-rgb.github.io';
const hostOf = u => { try { return new URL(u).host; } catch { return ''; } };

// 툴바의 다락 아이콘: 이미 열린 다락 탭이 있으면 그리로, 없으면 새 탭으로 엶
chrome.action.onClicked.addListener(async () => {
  const [t] = await chrome.tabs.query({ url: APP_URL + '*' });
  if (t) { await chrome.tabs.update(t.id, { active: true }); await chrome.windows.update(t.windowId, { focused: true }); }
  else await chrome.tabs.create({ url: APP_URL });
});

// 다락 탭에서 채널·영상·곡을 누르면: 열려 있는 같은 유튜브 탭(일반/뮤직)을 재사용하고, 없을 때만 새 탭
chrome.runtime.onMessageExternal.addListener((m, sender, reply) => {
  if (sender.origin !== APP_ORIGIN) return;
  if (m?.dl === 'ver') return reply({ v: chrome.runtime.getManifest().version });
  if (m?.dl !== 'open') return;
  const url = m.url, host = hostOf(url);
  if (host !== 'www.youtube.com' && host !== 'music.youtube.com') return reply({ ok: false });   // 유튜브 주소만 엶
  (async () => {
    const tabs = await chrome.tabs.query({ windowId: sender.tab.windowId });
    const target = tabs.find(t => t.url && hostOf(t.url) === host);
    if (target) await chrome.tabs.update(target.id, { url, active: true });
    else await chrome.tabs.create({ url, windowId: sender.tab.windowId, index: sender.tab.index + 1 });
    reply({ ok: true });
  })();
  return true;
});

/* ---------- 1.2.0: 유튜브에서 본 영상 맞추기 ----------
   틀은 세 가지만 맡음: 30분마다 깨우기, 유튜브 페이지 받아 오기, 다락을 화면 없이 띄우기.
   시청 기록을 읽고 다락 기록을 고치는 일은 모두 인터넷의 다락 앱이 해서, 고칠 때 이 파일을 건드리지 않음 */
const EVERY = 30;   // 분
const setup = () => chrome.alarms.create('hist', { periodInMinutes: EVERY, delayInMinutes: 1 });
chrome.runtime.onInstalled.addListener(setup);
chrome.runtime.onStartup.addListener(setup);
chrome.alarms.onAlarm.addListener(a => { if (a.name === 'hist') runBg(); });

// 폴더의 파일이 새 버전으로 바뀌어 있으면 스스로 다시 불러옴 (다음부터는 새로고침을 누를 필요가 없게)
async function selfUpdate() {
  try {
    const m = await fetch(chrome.runtime.getURL('manifest.json'), { cache: 'no-store' }).then(r => r.json());
    if (m.version !== chrome.runtime.getManifest().version) { chrome.runtime.reload(); return true; }
  } catch {}
  return false;
}
// 화면 없는 다락: 확장 프로그램 안의 빈 페이지(bg.html)가 다락을 품어서 띄우고, 다락이 일을 마치면 닫음
let closer = null;
async function runBg() {
  if (await selfUpdate()) return;
  try {
    if (await chrome.offscreen.hasDocument()) await chrome.offscreen.closeDocument();
    await chrome.offscreen.createDocument({ url: 'bg.html', reasons: ['IFRAME_SCRIPTING'], justification: '화면 없이 다락을 띄워 유튜브에서 본 영상을 새 영상 목록에서 지움' });
    clearTimeout(closer); closer = setTimeout(closeBg, 120000);   // 2분 안에 안 끝나면 닫음
  } catch {}
}
const closeBg = () => chrome.offscreen.closeDocument().catch(() => {});

// 다락이 부탁하는 일 (다락 탭에서든, 화면 없이 띄운 다락에서든)
async function handle(m) {
  if (m?.dl === 'get') {   // 유튜브 페이지를 로그인된 상태로 받아 줌 (유튜브 주소만)
    let u; try { u = new URL(m.url); } catch { return { ok: false }; }
    if (u.protocol !== 'https:' || u.host !== 'www.youtube.com') return { ok: false };
    const r = await fetch(u.href, { credentials: 'include' });
    return { ok: r.ok, status: r.status, text: r.ok ? await r.text() : '' };
  }
  if (m?.dl === 'rt') { await chrome.storage.local.set({ rt: m.rt || null }); return { ok: true }; }   // 다락 로그인 유지 열쇠를 맡아 둠 (화면 없는 다락이 씀)
  if (m?.dl === 'rtget') return { rt: (await chrome.storage.local.get('rt')).rt || null };
  if (m?.dl === 'done') { clearTimeout(closer); closeBg(); return { ok: true }; }
  if (m?.dl === 'run') { runBg(); return { ok: true }; }
  return null;
}
chrome.runtime.onMessageExternal.addListener((m, sender, reply) => {
  if (sender.origin !== APP_ORIGIN || !['get', 'rt', 'rtget', 'done', 'run'].includes(m?.dl)) return;
  handle(m).then(reply, () => reply({ ok: false }));
  return true;
});
// bg.html이 다락 대신 전해 주는 부탁 (다락이 확장 프로그램을 직접 부를 수 없을 때)
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (sender.id !== chrome.runtime.id || !m?.relay) return;
  handle(m.relay).then(reply, () => reply({ ok: false }));
  return true;
});
