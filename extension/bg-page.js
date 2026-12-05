// 화면 없이 띄운 다락이 보내는 부탁을 확장 프로그램에 전해 주고 답을 돌려줌
const APP_ORIGIN = 'https://yjlee826-rgb.github.io';
addEventListener('message', e => {
  if (e.origin !== APP_ORIGIN || !e.data?.dlq) return;
  chrome.runtime.sendMessage({ relay: e.data.m }, r => e.source.postMessage({ dla: e.data.dlq, r: chrome.runtime.lastError ? null : r }, APP_ORIGIN));
});
