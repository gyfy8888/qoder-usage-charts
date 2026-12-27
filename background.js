// 仅负责工具栏角标显示本地记录数，不做任何网络请求。
let count = 0;

function setBadge(n) {
  count = n || 0;
  const text = count >= 10000 ? Math.floor(count / 1000) + 'k' : String(count);
  try {
    const p1 = chrome.action.setBadgeText({ text: count ? text : '' });
    const p2 = chrome.action.setBadgeBackgroundColor({ color: '#22a06b' });
    if (p1 && p1.catch) p1.catch(() => {});
    if (p2 && p2.catch) p2.catch(() => {});
  } catch (e) { /* 无 action API 时忽略 */ }
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg && msg.type === 'quc:count') setBadge(msg.count);
});

async function syncFromStorage() {
  try {
    const o = await chrome.storage.local.get('quc:records');
    setBadge(Array.isArray(o['quc:records']) ? o['quc:records'].length : 0);
  } catch (e) { /* noop */ }
}

chrome.runtime.onStartup.addListener(syncFromStorage);
chrome.runtime.onInstalled.addListener(syncFromStorage);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes['quc:records']) {
    setBadge(Array.isArray(changes['quc:records'].newValue) ? changes['quc:records'].newValue.length : 0);
  }
});
