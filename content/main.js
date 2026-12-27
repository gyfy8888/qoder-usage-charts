// 入口：判断是否用量页、挂载面板、接收接口数据、页面变化后自动补抓。
(function () {
  const QUC = (globalThis.QUC = globalThis.QUC || {});
  if (window.__QUC_MAIN__) return;
  window.__QUC_MAIN__ = true;

  function isUsagePage() {
    if (/usage|credit|billing|account/i.test(location.pathname)) return true;
    const t = (document.body && document.body.innerText) || '';
    return /參考費用|参考费用|Credits\s*記錄|Credits\s*记录|模型用量/.test(t.slice(0, 4000));
  }

  async function ingestApi(hit) {
    if (!hit || !hit.json) return;
    QUC.state.apiHits.push(hit);
    if (QUC.state.apiHits.length > 60) QUC.state.apiHits.shift();
    try {
      const ex = QUC.extractFromJson(hit.json);
      if (ex.records.length) {
        const n = await QUC.store.merge(ex.records);
        if (n) {
          await QUC.reloadRecords();
          QUC.log('接口数据新增 ' + n + ' 条（' + hit.url.slice(0, 90) + '）');
          if (QUC.state.open) QUC.renderPanel();
        }
      }
    } catch (e) { /* 结构不认识，忽略 */ }
  }

  document.addEventListener('quc:api', (e) => { if (e.detail) ingestApi(e.detail); });

  let scrapeTimer = null;
  function scheduleAutoScrape() {
    if (QUC.state.busy) return;
    clearTimeout(scrapeTimer);
    scrapeTimer = setTimeout(async () => {
      QUC.panel.syncQuota();
      if (QUC.state.busy) return;
      try {
        const res = QUC.scrape.records();
        if (!res.records.length) return;
        const n = await QUC.store.merge(res.records);
        if (n) {
          await QUC.reloadRecords();
          QUC.log('页面变化自动补抓：新增 ' + n + ' 条');
          if (QUC.state.open) QUC.renderPanel();
        }
      } catch (e) { /* noop */ }
    }, 2500);
  }

  async function boot() {
    if (window.__QUC_BOOTED__ || !isUsagePage()) return;
    window.__QUC_BOOTED__ = true;
    await QUC.panel.mount();

    // 补收内容脚本加载之前就已经返回的接口
    const cache = window.__QUC_API_CACHE__;
    if (Array.isArray(cache)) for (const hit of cache.slice(-12)) ingestApi(hit);

    new MutationObserver((muts) => {
      // 我们自己在页面里注入的卡片也会触发 mutation，全部命中自家节点时不用重扫
      const ours = (n) => {
        while (n) {
          if (n.id === 'quc-page-card' || n.id === 'quc-root') return true;
          n = n.parentElement;
        }
        return false;
      };
      if (muts.length && muts.every((m) => m.target.nodeType === 1 && ours(m.target))) return;
      scheduleAutoScrape();
    }).observe(document.body, { childList: true, subtree: true });

    document.addEventListener('keydown', (e) => {
      if (e.altKey && (e.key === 'u' || e.key === 'U')) { e.preventDefault(); QUC.panel.toggle(); }
    });
    for (const ev of ['popstate', 'hashchange']) {
      window.addEventListener(ev, () => {
        if (!window.__QUC_BOOTED__ && isUsagePage()) boot();
        else if (window.__QUC_BOOTED__ && QUC.state.open) QUC.renderPanel();
      });
    }
  }

  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (!msg) return;
      if (msg.type === 'quc:toggle') { QUC.panel.toggle(); sendResponse({ ok: true }); }
      if (msg.type === 'quc:grab') {
        (async () => {
          const res = QUC.scrape.records();
          const n = await QUC.store.merge(res.records);
          await QUC.reloadRecords();
          sendResponse({ parsed: res.records.length, added: n, mode: res.mode });
        })();
        return true;
      }
    });
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') setTimeout(boot, 300);
  else window.addEventListener('DOMContentLoaded', () => setTimeout(boot, 300));
  // SPA 首屏渲染可能晚于 DOMContentLoaded，再探测几次
  [1500, 3500, 7000].forEach((d) => setTimeout(boot, d));
})();
