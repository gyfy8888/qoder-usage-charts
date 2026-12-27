// 页面抓取：优先解析表格，失败时退回到 innerText 行解析；另提供翻页/改每页条数等辅助。
(function () {
  const QUC = (globalThis.QUC = globalThis.QUC || {});
  QUC.scrape = {};

  const HEADER_ALIASES = {
    time: ['时间', '時間', 'time', 'date'],
    client: ['客户端', '客戶端', 'client', '端'],
    op: ['操作', 'operation', 'action'],
    tier: ['模型分级', '模型分級', 'tier', 'model tier', '级别', '級別'],
    billType: ['类型', '類型', 'type', '计费类型'],
    credits: ['credits', '用量', '积分'],
    cost: ['参考费用', '參考費用', 'reference cost', 'cost', '费用', '費用']
  };

  function matchHeader(text) {
    const t = QUC.normText(text).toLowerCase();
    if (!t) return null;
    for (const key of Object.keys(HEADER_ALIASES)) {
      for (const alias of HEADER_ALIASES[key]) {
        if (t === alias || t.startsWith(alias + ' ') || t.includes(alias)) return key;
      }
    }
    return null;
  }

  function splitPair(text) {
    // "1.88 / 0.00" 或 "$0.01 / 0.00" 或 "<$0.01 / 0.00"
    const nums = QUC.numbersIn(text);
    if (nums.length === 0) return [0, 0];
    if (nums.length === 1) return [nums[0], 0];
    return [nums[0], nums[1]];
  }

  function makeRecord(fields) {
    const r = Object.assign({
      ts: 0, durationMin: null, client: '', op: '', tier: '', billType: '',
      credits: 0, creditsBilled: 0, cost: 0, costBilled: 0, src: 'dom'
    }, fields);
    if (!r.ts) return null;
    const d = new Date(r.ts);
    r.dateKey = QUC.dateKey(d);
    r.hour = d.getHours();
    r.id = [r.ts, r.durationMin, r.client, r.op, r.tier, r.credits, r.cost].join('|');
    return r;
  }

  // 表头单元格：优先本表的 thead；组件库（固定表头 / 横向滚动）会把表头与表体拆成两张 table，
  // 这时向上找同层容器的 thead，并要求列数与表体一致，避免列序错位。
  function headCellsOf(table, rows) {
    const q = (sel) => Array.from(table.querySelectorAll(sel));
    const own = q('thead th').concat(q('thead td'), q('tr:first-child th'));
    if (own.length) return own;
    const bodyCols = rows.length ? rows[0].querySelectorAll('td').length : 0;
    let up = table.parentElement;
    for (let d = 0; d < 5 && up; d++, up = up.parentElement) {
      const ths = Array.from(up.querySelectorAll('thead th, thead td'));
      if (ths.length && ths.length === bodyCols) return ths;
    }
    return [];
  }

  // ---------- 方案 A：真实 <table> ----------
  function scrapeTables(hintYear) {
    const out = [];
    for (const table of Array.from(document.querySelectorAll('table'))) {
      const bodyRows = Array.from(table.querySelectorAll('tbody tr'));
      const rows = bodyRows.length ? bodyRows : Array.from(table.querySelectorAll('tr')).slice(1);
      const headCells = headCellsOf(table, rows);
      const cols = {};
      headCells.forEach((th, i) => {
        const key = matchHeader(th.innerText);
        if (key && cols[key] === undefined) cols[key] = i;
      });
      if (cols.credits === undefined || headCells.length < 4) continue;
      for (const tr of rows) {
        const cells = Array.from(tr.querySelectorAll('td'));
        if (cells.length < 4) continue;
        const cellText = (idx) => (idx === undefined ? '' : QUC.normText(cells[idx] ? cells[idx].innerText : ''));

        const timeText = cellText(cols.time !== undefined ? cols.time : 0);
        const d = QUC.parseDateTime(timeText, hintYear);
        const durText = cols.time !== undefined ? timeText.replace(/\d{4}\s*年/, '').replace(/\d{1,2}\s*月\s*\d{1,2}\s*日?/, '').replace(/\d{1,2}[:：]\d{2}/, '') : timeText;
        const durationMin = QUC.parseDurationMin(durText) ?? QUC.parseDurationMin(cellText(cells.length - 1));

        const [credits, creditsBilled] = splitPair(cellText(cols.credits));
        const [cost, costBilled] = cols.cost !== undefined ? splitPair(cellText(cols.cost)) : [0, 0];

        const rec = makeRecord({
          ts: d ? d.getTime() : 0,
          durationMin,
          client: cellText(cols.client),
          op: cellText(cols.op),
          tier: cellText(cols.tier),
          billType: cellText(cols.billType),
          credits, creditsBilled, cost, costBilled
        });
        if (rec) out.push(rec);
      }
    }
    return out;
  }

  // ---------- 方案 B：纯文本行解析（div 布局 / 未知结构） ----------
  const DATE_LINE_RE = /(\d{4}\s*年\s*\d{1,2}\s*月\s*\d{1,2}\s*日|\d{1,2}\s*月\s*\d{1,2}\s*日\s*\d{1,2}[:：]\d{2}|\d{4}[-/]\d{1,2}[-/]\d{1,2}[ T]\d{1,2}[:：]\d{2}|[A-Za-z]{3,9}\s+\d{1,2},?\s*\d{4}\s+\d{1,2}[:：]\d{2})/;
  const DUR_LINE_RE = /^\s*\d+(?:\.\d+)?\s*(min|mins|minute|s|sec|h|hr|小时|分鐘|分钟|秒)\s*$/i;
  // 明细单元格里数值只以「已使用 / 已计费」成对出现（1.88 / 0.00、<$0.01\n/\n0.00），配额、翻页、日期选择器的数字都不是这个形状
  const PAIR_RE = /<?\$?\s*(\d[\d,]*(?:\.\d+)?)\s*\/\s*<?\$?\s*(\d[\d,]*(?:\.\d+)?)/g;
  const MONEY_ONLY_RE = /<?\$\s*(\d[\d,]*(?:\.\d+)?)/g;
  // 配额/套餐区块也含日期时间（如「將於 2027年1月7日 16:10:49 重新整理配額」），必须整块跳过，否则 2/2,970 会被当成一条明细
  const QUOTA_HINT_RE = /(配額|配额|額度|额度|已使用|已用量|剩餘|剩余|可用限額|可用限额|訂閱|订阅|席位|套餐|資源套件|资源套件|重新整理|計費規則|计费规则|共\s*\d+\s*(项|項|条|條)|\bquota\b|\brenew\b)/i;

  function pairsFrom(text) {
    const found = [];
    let m;
    PAIR_RE.lastIndex = 0;
    while ((m = PAIR_RE.exec(text)) !== null) {
      found.push({
        used: parseFloat(m[1].replace(/,/g, '')),
        billed: parseFloat(m[2].replace(/,/g, '')),
        money: m[0].indexOf('$') >= 0
      });
    }
    return found;
  }
  // 页面说明当前享受折扣价，故恒有 已计费 ≤ 已使用；反过来一定是配额数字（2 / 2,970）
  function pairSane(used, billed) { return billed <= used * 1.01 + 0.5; }

  function scrapeByText(hintYear) {
    const lines = (document.body.innerText || '').split('\n').map((s) => s.trim());
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      const head = lines[i];
      if (!DATE_LINE_RE.test(head) || QUOTA_HINT_RE.test(head)) continue;
      const d = QUC.parseDateTime(head, hintYear);
      if (!d) continue;
      // 只接受形如 "X月Y日 HH:MM" 的明细行，避开日期选择器控件文本
      if (!/\d{1,2}[:：]\d{2}/.test(head) && !/^\d{4}[-/]/.test(head)) continue;

      let j = i + 1;
      let durationMin = null;
      if (lines[j] && DUR_LINE_RE.test(lines[j])) { durationMin = QUC.parseDurationMin(lines[j]); j++; }

      const labels = [];
      const chunk = [];
      for (; j < lines.length && j < i + 20; j++) {
        const ln = lines[j];
        if (QUOTA_HINT_RE.test(ln)) break;
        if (DATE_LINE_RE.test(ln) && /\d{1,2}[:：]\d{2}/.test(ln)) break;
        chunk.push(ln);
        if (ln && !QUC.numbersIn(ln).length && !/^[\/|·,.\-–—:：\s]+$/.test(ln)) labels.push(ln);
      }

      const pairs = pairsFrom(chunk.join('\n'));
      const creditsPair = pairs.filter((p) => !p.money)[0];
      const costPair = pairs.filter((p) => p.money)[0];
      if (!creditsPair) continue;
      let cost = 0, costBilled = 0;
      if (costPair) { cost = costPair.used; costBilled = costPair.billed; }
      else {
        const second = pairs.filter((p) => !p.money)[1];
        if (second) { cost = second.used; costBilled = second.billed; }
        else { const mm = MONEY_ONLY_RE.exec(chunk.join('\n')); if (mm) cost = parseFloat(mm[1].replace(/,/g, '')); }
      }
      if (!pairSane(creditsPair.used, creditsPair.billed)) continue;
      if (costBilled > cost * 1.01 + 0.5) continue;

      const rec = makeRecord({
        ts: d.getTime(),
        durationMin,
        client: labels[0] || '',
        op: labels[1] || '',
        tier: labels[2] || '',
        billType: labels[3] || '',
        credits: creditsPair.used,
        creditsBilled: creditsPair.billed,
        cost, costBilled
      });
      if (rec) { out.push(rec); i = j - 1; }
    }
    return out;
  }

  QUC.scrape.records = function () {
    const hintYear = QUC.yearHintFromPage();
    let recs = scrapeTables(hintYear);
    let mode = 'table';
    if (!recs.length) {
      // 文本兜底只在页明确实含明细表头时启用，避免把配额概览区块当明细
      const t = document.body.innerText || '';
      if (/參考費用|参考费用|reference\s*cost/i.test(t)) { recs = scrapeByText(hintYear); mode = 'text'; }
      else mode = 'none';
    }
    return { records: recs, mode };
  };

  // ---------- 配额卡（官方「我的用量」弹窗同源数据） ----------
  // 页面把进度写在 role="progressbar" 的 aria-label 里（进度：2 / 2,970，已完成 1%），
  // 比抠文案可靠；文案与 class 只作兜底。
  function toNum(s) {
    if (s == null) return null;
    const n = parseFloat(String(s).replace(/,/g, '').replace(/[^\d.]/g, ''));
    return isFinite(n) ? n : null;
  }

  function cardTitle(c) {
    const t = c.querySelector('[class*="title--"], .ant-card-head-title, h3, h4');
    return t ? QUC.normText(t.innerText || t.textContent) : '';
  }

  // 外层 wrapper 带 aria-label，内层 .ant-progress 只有百分比，取外层
  function isNestedBar(b, scope) {
    for (let p = b.parentElement; p && p !== scope; p = p.parentElement) {
      if (p.getAttribute && p.getAttribute('role') === 'progressbar') return true;
    }
    return false;
  }

  function parseBar(bar, scope) {
    const label = (bar.getAttribute && (bar.getAttribute('aria-label') || '')) || '';
    const txt = QUC.normText(scope.innerText || '');
    let used = null, total = null, pct = null;
    const frac = label.match(/([\d.,]+)\s*(?:\/|of)\s*([\d.,]+)/i) || txt.match(/([\d.,]+)\s*\/\s*([\d.,]+)/);
    if (frac) { used = toNum(frac[1]); total = toNum(frac[2]); }
    const pm = (label.match(/(\d+(?:\.\d+)?)\s*%/) || txt.match(/已使用\s*(\d+(?:\.\d+)?)\s*%/));
    if (pm) pct = parseFloat(pm[1]);
    if (pct == null) {
      const vn = bar.getAttribute && bar.getAttribute('aria-valuenow');
      if (vn != null && vn !== '') pct = parseFloat(vn);
    }
    if (used == null && pct != null && total != null) used = Math.round(total * pct / 100 * 100) / 100;
    const rm = txt.match(/(?:剩餘|剩余)\s*([\d,]+(?:\.\d+)?)/);
    return {
      used, total, pct,
      remain: rm ? toNum(rm[1]) : null,
      refresh: null,
      label: QUC.normText(label).replace(/^进度[：:]\s*/, '') || null
    };
  }

  function parseRefresh(c) {
    const el2 = c.querySelector('[class*="refreshDate"], [class*="qoderTime"]');
    const src = el2 ? QUC.normText(el2.innerText || el2.textContent) : '';
    const m = src.match(/20\d\d\s*年\s*\d{1,2}\s*月\s*\d{1,2}\s*日(?:\s*\d{1,2}[:：]\d{2}(?:[:：]\d{2})?)?/);
    if (m) return m[0].replace(/\s+/g, ' ');
    const t = QUC.normText(c.innerText || '');
    const g = t.match(/(?:將於|将于|有效期至|到期|刷新)[^0-9]{0,6}(20\d\d\s*年\s*\d{1,2}\s*月\s*\d{1,2}\s*日(?:\s*\d{1,2}[:：]\d{2}(?:[:：]\d{2})?)?)/);
    return g ? g[1].replace(/\s+/g, ' ') : null;
  }

  // 「當月周期已用量 0 / 可用限額 –」这类小数字卡
  function parseStats(c) {
    const out = [];
    for (const s of Array.from(c.querySelectorAll('[class*="statCard"], [class*="statHeader"]'))) {
      const wrap = s.closest ? s.closest('[class*="statCard"]') : s;
      if (wrap && wrap !== s) continue;
      const head = s.querySelector('[class*="statTitle"]');
      const val = s.querySelector('[class*="statValue"], [class*="capValue"], [class*="currentUsageValue"]');
      if (!head || !val) continue;
      const label = QUC.normText(head.innerText || head.textContent).replace(/\s+/g, ' ');
      const value = QUC.normText(val.innerText || val.textContent).replace(/\s+/g, ' ');
      if (label && !out.some((o) => o.label === label)) out.push({ label, value, num: toNum(value) });
    }
    return out;
  }

  QUC.scrape.quota = function () {
    const cards = [];
    const seen = new Set();
    const scopeOf = (b) => {
      for (let p = b.parentElement; p; p = p.parentElement) {
        if (p.getAttribute && p.getAttribute('role') === 'progressbar') return p;
        if (/ant-card/.test(String(p.className || ''))) return p;
      }
      return b;
    };
    for (const c of Array.from(document.querySelectorAll('.ant-card, [class*="baseCard"]'))) {
      if (seen.has(c)) continue;
      const title = cardTitle(c);
      if (!title) continue;
      if (/熱力圖|热力图|分布|趨勢|趋势|明細|明细/.test(title)) continue;
      const bars = Array.from(c.querySelectorAll('[role="progressbar"]'))
        .filter((b) => !isNestedBar(b, c))
        .map((b) => parseBar(b, scopeOf(b)))
        .filter((b) => b.used != null || b.total != null || b.pct != null);
      const stats = parseStats(c);
      if (!bars.length && !stats.length) continue;
      seen.add(c);
      const alertEl = c.querySelector('.ant-alert-message, [class*="alert"]');
      cards.push({
        title,
        bars,
        stats,
        refresh: parseRefresh(c),
        note: alertEl ? QUC.normText(alertEl.innerText || alertEl.textContent).slice(0, 120) : null,
        used: bars.reduce((a, b) => a + (b.used || 0), 0),
        total: bars.reduce((a, b) => a + (b.total || 0), 0)
      });
    }
    return cards;
  };

  // 页面顶部的配额信息（尽力而为，抓不到就留空）
  QUC.scrape.summary = function () {
    const txt = document.body.innerText || '';
    const grab = (label) => {
      const re = new RegExp(label + '[^0-9\\n]{0,20}([\\d,]+(?:\\.\\d+)?)(?:\\s*/\\s*([\\d,]+(?:\\.\\d+)?))?');
      const m = txt.match(re);
      if (!m) return null;
      return { used: parseFloat(m[1].replace(/,/g, '')), quota: m[2] ? parseFloat(m[2].replace(/,/g, '')) : null };
    };
    const total = (txt.match(/共\s*([\d,]+)\s*(项|項|条|條)/) || [])[1];
    return {
      creditsQuota: grab('已使用') || grab('当月周期已用量'),
      totalRows: total ? parseInt(total.replace(/,/g, ''), 10) : null
    };
  };

  // ---------- 翻页 / 每页条数 ----------
  const NEXT_HINTS = ['下一頁', '下一页', 'next page', 'next', '›', '>'];

  function pagingDisabled(el) {
    if (!el) return true;
    if (el.disabled === true) return true;
    if (el.getAttribute && (el.getAttribute('aria-disabled') === 'true' || el.getAttribute('data-disabled') === 'true')) return true;
    if (/pagination-disabled|pagination__disabled|is-disabled/.test(String(el.className || ''))) return true;
    const btn = el.querySelector ? el.querySelector('button') : null;
    if (btn && (btn.disabled || btn.getAttribute('aria-disabled') === 'true')) return true;
    return false;
  }

  QUC.scrape.pageInfo = function () {
    const txt = document.body.innerText || '';
    const m = txt.match(/共\s*([\d,]+)\s*(项|項|条|條)/);
    return m ? parseInt(m[1].replace(/,/g, ''), 10) : null;
  };

  // 分页状态：当前页 / 总条数 / 每页条数 / 总页数（各 UI 库的 class 都兜一遍）
  QUC.scrape.pageState = function () {
    const totalRows = QUC.scrape.pageInfo();
    const active = document.querySelector('.ant-pagination-item-active, [class*="pagination"] [aria-current="true"], [class*="pagination-item"][class*="active"]');
    let current = active ? parseInt(QUC.numbersIn(active.innerText || active.textContent)[0] || '1', 10) : 1;
    const sizeEl = document.querySelector('.ant-pagination-options-size-changer .ant-select-selection-item, [class*="size-changer"] [title]');
    let pageSize = sizeEl ? parseInt(QUC.numbersIn(sizeEl.getAttribute('title') || sizeEl.innerText)[0] || '0', 10) : 0;
    if (!pageSize) {
      const mm = (document.body.innerText || '').match(/(\d+)\s*(?:条|條)\s*\/\s*(?:页|頁)/);
      if (mm) pageSize = parseInt(mm[1], 10);
    }
    if (!current) {
      const cur = document.querySelector('li.ant-pagination-item, .ant-pagination-item');
      current = cur ? parseInt(QUC.numbersIn(cur.innerText)[0] || '1', 10) : 1;
    }
    const pages = pageSize > 0 && totalRows ? Math.ceil(totalRows / pageSize) : null;
    return { current, totalRows, pageSize, pages };
  };

  QUC.scrape.nextPageButton = function () {
    // 1) 组件库的分页“下一页”（AntD 的 li 里只有 svg 图标，innerText 为空，只能靠 class/title）
    for (const sel of ['.ant-pagination-next', '[class*="pagination-next"]', '[class*="pagination"] [aria-label="Go to next page"]', '[class*="pagination"] [aria-label="下一页"]']) {
      const li = document.querySelector(sel);
      if (li && !pagingDisabled(li)) return (li.querySelector('button') || li);
    }
    // 2) 数字页码：点当前页 +1 的项
    const st = QUC.scrape.pageState();
    if (st.current && st.totalRows) {
      const nextItem = document.querySelector('.ant-pagination-item-' + (st.current + 1)) ||
        Array.from(document.querySelectorAll('li.ant-pagination-item, .ant-pagination-item')).find((el) => el.getAttribute('title') === String(st.current + 1));
      if (nextItem && !pagingDisabled(nextItem)) return (nextItem.querySelector('a, button') || nextItem);
      const jump = document.querySelector('.ant-pagination-jump-next, [class*="pagination-jump-next"]');
      if (jump && !pagingDisabled(jump)) return (jump.querySelector('button, a, .ant-pagination-item-link') || jump);
    }
    // 3) 通用兜底：靠可见文字 / title / aria-label
    const cands = [];
    for (const el of Array.from(document.querySelectorAll('button, [role="button"], a, li'))) {
      const t = QUC.normText(el.innerText || el.textContent).toLowerCase();
      const label = QUC.normText(el.getAttribute('aria-label')).toLowerCase();
      const title = QUC.normText(el.getAttribute('title')).toLowerCase();
      if (![t, label, title].some((x) => NEXT_HINTS.includes(x))) continue;
      cands.push(el);
    }
    return cands.find((el) => !pagingDisabled(el)) || null;
  };

  QUC.scrape.setPageSizeToMax = async function () {
    const trigger = document.querySelector('.ant-pagination-options-size-changer, [class*="size-changer"]') ||
      QUC.findByText('條/頁', { exact: false }) || QUC.findByText('条/页', { exact: false }) ||
      QUC.findByText('/頁', { exact: false }) || QUC.findByText('/页', { exact: false });
    if (!trigger) return false;
    const before = QUC.scrape.pageState().pageSize;
    QUC.clickEl(trigger.querySelector('.ant-select-selector') || trigger);
    await QUC.wait(500);
    const opts = Array.from(document.querySelectorAll('.ant-select-item-option, [role="option"], [role="menuitem"], li'))
      .map((el) => ({ el, nums: QUC.numbersIn(el.innerText || el.textContent || '') }))
      .filter((o) => o.nums.length >= 1 && [10, 20, 30, 50, 100, 200, 500].includes(o.nums[0]));
    if (!opts.length) { document.body.click(); return false; }
    opts.sort((a, b) => b.nums[0] - a.nums[0]);
    QUC.clickEl(opts[0].el);
    await QUC.waitForSettle(700, 6000);
    return QUC.scrape.pageState().pageSize > before;
  };

  QUC.scrape.pickRangePreset = function (label) {
    const el = QUC.findByText(label, { exact: true });
    return el ? QUC.clickEl(el) : false;
  };

  QUC.scrape.rangePresets = function () {
    const wanted = ['1天', '7天', '30天', '月初至今', '上個月', '上个月', '1d', '7d', '30d'];
    const found = [];
    for (const w of wanted) {
      if (QUC.findByText(w, { exact: true }) && !found.includes(w)) found.push(w);
    }
    return found;
  };
})();
