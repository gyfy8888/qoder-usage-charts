// 通用工具：时间/数字/时长解析、等待 DOM 稳定、按文本查找可点击元素。
(function () {
  const QUC = (globalThis.QUC = globalThis.QUC || {});

  const MONTH_EN = {
    jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
    jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12
  };

  const pad2 = (n) => String(n).padStart(2, '0');

  QUC.dateKey = function (d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  };

  QUC.startOfDay = function (d) {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
  };

  // 从任意文本里抽取所有数字（去掉 $ , 和千分位）
  QUC.numbersIn = function (text) {
    if (!text) return [];
    const out = [];
    const re = /<?\s*\$?\s*(\d{1,3}(?:,\d{3})*(?:\.\d+)?|\d+(?:\.\d+)?)/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      const v = parseFloat(m[1].replace(/,/g, ''));
      if (!Number.isNaN(v)) out.push(v);
    }
    return out;
  };

  QUC.parseMoney = function (text) {
    const n = QUC.numbersIn(text);
    return n.length ? n[0] : 0;
  };

  QUC.parseNum = function (text) {
    const n = QUC.numbersIn(text);
    return n.length ? n[0] : 0;
  };

  // "1min" / "37min" / "1h 20min" / "45s" / "20分钟" / "1小时5分"
  QUC.parseDurationMin = function (text) {
    if (!text) return null;
    const s = String(text);
    let total = 0;
    let hit = false;
    const h = s.match(/(\d+(?:\.\d+)?)\s*(?:h|hour|hours|小时|時)/i);
    if (h) { total += parseFloat(h[1]) * 60; hit = true; }
    const m = s.match(/(\d+(?:\.\d+)?)\s*(?:min|minute|minutes|分)/i);
    if (m) { total += parseFloat(m[1]); hit = true; }
    const sec = s.match(/(\d+(?:\.\d+)?)\s*(?:s|sec|second|秒)/i);
    if (sec) { total += parseFloat(sec[1]) / 60; hit = true; }
    if (!hit) {
      const bare = s.match(/^\s*(\d+(?:\.\d+)?)\s*$/);
      if (bare) { total = parseFloat(bare[1]); hit = true; }
    }
    return hit ? Math.round(total * 100) / 100 : null;
  };

  const DATE_PATTERNS = [
    // 2026年12月7日 22:39 / 12月7日 22:39
    { re: /(?:(\d{4})\s*年\s*)?(\d{1,2})\s*月\s*(\d{1,2})\s*日?\s*(?:(\d{1,2})[:：点](\d{2}))?/, y: 1, mo: 2, d: 3, hh: 4, mm: 5 },
    // 2026-12-07 22:39 / 2026/12/07T22:39
    { re: /(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2})[:：](\d{2}))?/, y: 1, mo: 2, d: 3, hh: 4, mm: 5 },
    // Dec 7, 2026 22:39 / Dec 7 22:39
    { re: /([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s*(\d{4})?\s*(?:(\d{1,2})[:：](\d{2}))?/, en: true, mo: 1, d: 2, y: 3, hh: 4, mm: 5 },
    // 12/07 22:39
    { re: /(\d{1,2})\/(\d{1,2})\s+(\d{1,2})[:：](\d{2})/, mo: 1, d: 2, hh: 3, mm: 4 }
  ];

  // 解析页面时间文本；hintYear 用于补全 "12月7日" 这种缺年份的写法
  QUC.parseDateTime = function (text, hintYear) {
    if (!text) return null;
    const s = String(text).replace(/\s+/g, ' ').trim();
    for (const p of DATE_PATTERNS) {
      const m = s.match(p.re);
      if (!m) continue;
      let month = p.en ? MONTH_EN[m[p.mo].slice(0, 3).toLowerCase()] : parseInt(m[p.mo], 10);
      const day = parseInt(m[p.d], 10);
      if (!month || !day || month > 12 || day > 31) continue;
      let year = p.y ? (m[p.y] ? parseInt(m[p.y], 10) : null) : null;
      if (!year) year = hintYear || new Date().getFullYear();
      const hh = p.hh && m[p.hh] ? parseInt(m[p.hh], 10) : 0;
      const mi = p.mm && m[p.mm] ? parseInt(m[p.mm], 10) : 0;
      const d = new Date(year, month - 1, day, Math.min(hh, 23), Math.min(mi, 59), 0, 0);
      if (Number.isNaN(d.getTime())) continue;
      // 页面明细按时间倒序，若解析结果比现在晚很多，说明年份推断错了一年
      if (d.getTime() > Date.now() + 86400000) d.setFullYear(d.getFullYear() - 1);
      return d;
    }
    return null;
  };

  // 从页面日期选择器文本里取年份提示，如 "Dec 1, 2026 - Dec 7, 2026"
  QUC.yearHintFromPage = function () {
    const txt = document.body ? document.body.innerText : '';
    const m = txt.match(/(\d{4})\s*年/) || txt.match(/20\d{2}/);
    return m ? parseInt(m[0].replace(/\D/g, ''), 10) : new Date().getFullYear();
  };

  QUC.wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // 等待 DOM 在 quietMs 内不再变化（用于点击后等表格刷新）
  QUC.waitForSettle = function (quietMs, maxWait) {
    quietMs = quietMs || 700;
    maxWait = maxWait || 9000;
    return new Promise((resolve) => {
      let timer = null;
      const t0 = performance.now();
      const done = () => {
        obs && obs.disconnect();
        clearTimeout(timer);
        clearTimeout(poll);
        resolve();
      };
      const schedule = () => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(done, quietMs);
      };
      const obs = new MutationObserver(schedule);
      obs.observe(document.body, { childList: true, subtree: true, characterData: true });
      schedule();
      const poll = setTimeout(done, maxWait);
    });
  };

  QUC.normText = function (s) {
    return String(s || '').replace(/\s+/g, ' ').trim();
  };

  // 找到文本完全等于（或包含）目标串、且尺寸最小的可点击元素
  QUC.findByText = function (text, opts) {
    opts = opts || {};
    const exact = opts.exact !== false;
    const want = QUC.normText(text);
    const sel = opts.selector || 'button,a,[role="button"],[role="option"],li,span,div,td,th';
    let best = null;
    let bestArea = Infinity;
    for (const el of Array.from(document.querySelectorAll(sel))) {
      const t = QUC.normText(el.innerText || el.textContent);
      if (!t) continue;
      const ok = exact ? t === want : t.includes(want);
      if (!ok) continue;
      if (el.children.length > 3 && t.length > want.length + 6) continue;
      const r = el.getBoundingClientRect();
      const area = Math.max(1, r.width * r.height);
      if (area < bestArea) { bestArea = area; best = el; }
    }
    return best;
  };

  QUC.clickEl = function (el) {
    if (!el) return false;
    el.scrollIntoView({ block: 'center', behavior: 'instant' in {} ? 'instant' : 'auto' });
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const common = { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y, button: 0 };
    el.dispatchEvent(new PointerEvent('pointerdown', common));
    el.dispatchEvent(new MouseEvent('mousedown', common));
    el.dispatchEvent(new PointerEvent('pointerup', common));
    el.dispatchEvent(new MouseEvent('mouseup', common));
    el.dispatchEvent(new MouseEvent('click', common));
    return true;
  };

  QUC.fmt = {
    credits: (v) => (Math.round((v || 0) * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 }),
    money: (v) => '$' + (Math.round((v || 0) * 10000) / 10000).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 }),
    int: (v) => (v || 0).toLocaleString('en-US'),
    dt: (ts) => {
      const d = new Date(ts);
      return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    }
  };
})();
