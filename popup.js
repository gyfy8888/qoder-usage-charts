(async function () {
  const $ = (id) => document.getElementById(id);
  const USAGE_URL = 'https://qoder.com/account/usage';
  try {
    const recs = await QUC.store.load();
    const a = QUC.aggregate(recs);
    $('credits').textContent = QUC.fmt.credits(a.totals.credits);
    $('cost').textContent = QUC.fmt.money(a.totals.cost);
    $('billed').textContent = QUC.fmt.money(a.totals.billed);
    const day = QUC.startOfDay(new Date).getTime();
    const week = recs.filter((r) => r.ts >= day - 6 * 86400000).reduce((s, r) => s + r.credits, 0);
    $('week').textContent = QUC.fmt.credits(week);
    $('meta').textContent = recs.length
      ? recs.length + ' 条记录 · ' + a.days.length + ' 天 · ' + (a.days[0] ? a.days[0].dateKey : '') + ' ~ ' + (a.days[a.days.length - 1] ? a.days[a.days.length - 1].dateKey : '')
      : '还没有数据，先到用量明细页抓取';
  } catch (e) {
    $('meta').textContent = '读取本地数据失败：' + e.message;
  }

  async function usageTab() {
    const tabs = await chrome.tabs.query({ url: ['*://qoder.com/*', '*://*.qoder.com/*', '*://qoder.com.cn/*', '*://*.qoder.com.cn/*'] });
    return tabs.find((t) => /usage/.test(t.url || '')) || tabs[0] || null;
  }

  $('open').addEventListener('click', async () => {
    const t = await usageTab();
    if (t) chrome.tabs.update(t.id, { active: true });
    else chrome.tabs.create({ url: USAGE_URL });
    window.close();
  });

  async function ping(msg) {
    const t = await usageTab();
    if (!t) { $('tip').textContent = '还没有打开 qoder.com 页面，请先点「打开用量页」。'; return; }
    await chrome.tabs.update(t.id, { active: true });
    try { await chrome.tabs.sendMessage(t.id, msg); } catch (e) { $('tip').textContent = '页面脚本还没就绪，刷新用量页后再试。'; }
  }

  $('panel').addEventListener('click', async () => { await ping({ type: 'quc:toggle' }); window.close(); });
  $('grab').addEventListener('click', async () => {
    $('tip').textContent = '抓取中…';
    const t = await usageTab();
    if (!t) { $('tip').textContent = '请先打开用量明细页。'; return; }
    try {
      const res = await chrome.tabs.sendMessage(t.id, { type: 'quc:grab' });
      $('tip').textContent = res ? ('解析 ' + res.parsed + ' 条，新增 ' + res.added + ' 条（模式 ' + res.mode + '）') : '无响应';
    } catch (e) { $('tip').textContent = '抓取失败：刷新用量页后重试。'; }
  });
})();
