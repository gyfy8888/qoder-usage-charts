// 本地累积存储 + 聚合计算 + 接口 JSON 兜底解析。
(function () {
  const QUC = (globalThis.QUC = globalThis.QUC || {});
  const KEY = 'quc:records';
  const KEY_META = 'quc:meta';

  const hasChrome = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
  let memory = null;

  QUC.store = {
    async load() {
      if (memory) return memory.slice();
      if (!hasChrome) { memory = []; return memory; }
      try {
        const o = await chrome.storage.local.get(KEY);
        memory = Array.isArray(o[KEY]) ? o[KEY] : [];
      } catch (e) { memory = []; }
      return memory.slice();
    },

    async save(records) {
      memory = records;
      if (!hasChrome) return;
      try {
        await chrome.storage.local.set({ [KEY]: records, [KEY + ':count']: records.length });
      } catch (e) {
        try { await chrome.storage.local.set({ [KEY]: records.slice(-8000) }); } catch (e2) { /* 配额满 */ }
      }
    },

    // 合并去重，返回新增条数
    async merge(incoming) {
      const cur = await QUC.store.load();
      const seen = new Set(cur.map((r) => r.id));
      let added = 0;
      const next = cur.slice();
      for (const r of incoming) {
        if (!r || !r.id || seen.has(r.id)) continue;
        seen.add(r.id);
        next.push(r);
        added++;
      }
      next.sort((a, b) => a.ts - b.ts);
      await QUC.store.save(next);
      try {
        if (chrome.runtime && chrome.runtime.sendMessage) chrome.runtime.sendMessage({ type: 'quc:count', count: next.length });
      } catch (e) { /* popup 未打开 */ }
      return added;
    },

    async clear() {
      memory = [];
      if (hasChrome) { try { await chrome.storage.local.remove([KEY, KEY_META]); } catch (e) { /* noop */ } }
    },

    async setMeta(obj) {
      if (!hasChrome) return;
      try {
        const cur = (await chrome.storage.local.get(KEY_META))[KEY_META] || {};
        await chrome.storage.local.set({ [KEY_META]: Object.assign(cur, obj) });
      } catch (e) { /* noop */ }
    },

    async getMeta() {
      if (!hasChrome) return {};
      try { return (await chrome.storage.local.get(KEY_META))[KEY_META] || {}; } catch (e) { return {}; }
    }
  };

  // 按优先级挑选字段名，已用过的键不再重复命中
  function keyPicker(obj) {
    const used = new Set();
    return function pick(patterns, reject) {
      const list = Array.isArray(patterns) ? patterns : [patterns];
      for (const re of list) {
        for (const k of Object.keys(obj)) {
          if (used.has(k)) continue;
          if (reject && reject.test(k)) continue;
          if (re.test(k)) { used.add(k); return k; }
        }
      }
      return null;
    };
  }

  function findCandidateArrays(node, out, depth) {
    depth = depth || 0;
    if (depth > 8 || !node) return;
    if (Array.isArray(node)) {
      const objs = node.filter((x) => x && typeof x === 'object' && !Array.isArray(x));
      if (objs.length) out.push(objs);
      for (const x of node) findCandidateArrays(x, out, depth + 1);
      return;
    }
    if (typeof node === 'object') for (const k of Object.keys(node)) findCandidateArrays(node[k], out, depth + 1);
  }

  QUC.extractFromJson = function (json) {
    const arrays = [];
    findCandidateArrays(json, arrays);
    let best = null;
    let bestScore = 0;
    for (const arr of arrays) {
      const hasCredit = arr.filter((o) => Object.keys(o).some((k) => /credit/i.test(k))).length;
      const hasTime = arr.filter((o) => Object.keys(o).some((k) => /(time|date|created|gmt|timestamp|ts)/i.test(k))).length;
      const score = Math.min(hasCredit, hasTime);
      if (score > bestScore) { bestScore = score; best = arr; }
    }
    if (!best || bestScore < 1) return { records: [], array: null };

    const hintYear = new Date().getFullYear();
    const records = [];
    for (const o of best) {
      const pick = keyPicker(o);
      const kTime = pick([/(start_?time|created_?at|gmt_?create|timestamp|_?ts$|time|date)/i], /expire|deadline|update/);
      const kCredit = pick([/(credits?_?(used|value|amount|total|consumed))|((used|consumed)_?credits)|total_?credits|credits?/i], /quota|limit|remain|left|balance/);
      const kBilled = pick([/(billed|charged|settled|actual|paid)/i]);
      const kCost = pick([/(reference_?(cost|price|amount))|(cost|amount|price|fee|usd)/i], /credit|quota|token/);
      const kDur = pick([/(duration|elapsed|cost_?time|time_?used|used_?time)/i]);
      const kClient = pick([/(client|source|product|platform|device)/i]);
      const kOp = pick([/(operation|action|scene|feature|mode)/i]);
      const kTier = pick([/(model_?tier|tier|level|grade|model)/i]);
      const kBill = pick([/(bill_?type|charge_?type|billing_?status|status)/i, /type/i]);

      let ts = 0;
      if (kTime) {
        const v = o[kTime];
        if (typeof v === 'number') ts = v > 1e11 ? v : v * 1000;
        else { const d = QUC.parseDateTime(String(v), hintYear); if (d) ts = d.getTime(); }
      }
      if (!ts) continue;

      const num = (k) => {
        if (!k) return 0;
        const v = o[k];
        if (typeof v === 'number') return v;
        const n = QUC.numbersIn(String(v == null ? '' : v));
        return n.length ? n[0] : 0;
      };
      let durMin = null;
      if (kDur) {
        const v = num(kDur);
        const k = kDur.toLowerCase();
        durMin = /ms|milli/.test(k) ? v / 60000 : /sec|second/.test(k) ? v / 60 : v;
        durMin = Math.round(durMin * 100) / 100;
      }

      records.push({
        ts,
        dateKey: QUC.dateKey(new Date(ts)),
        hour: new Date(ts).getHours(),
        durationMin: durMin,
        client: kClient ? String(o[kClient] || '') : '',
        op: kOp ? String(o[kOp] || '') : '',
        tier: kTier ? String(o[kTier] || '') : '',
        billType: kBill ? String(o[kBill] || '') : '',
        credits: num(kCredit),
        creditsBilled: kBilled ? num(kBilled) : 0,
        cost: num(kCost),
        costBilled: 0,
        src: 'api',
        id: [ts, durMin || '', o[kClient] || '', o[kOp] || '', o[kTier] || '', num(kCredit), num(kCost)].join('|')
      });
    }
    return { records, array: best };
  };

  // ---------- 聚合 ----------
  QUC.aggregate = function (records) {
    const byDay = new Map();
    const acc = (m, k, v) => { if (!m.has(k)) m.set(k, { credits: 0, cost: 0, billed: 0, billedCredits: 0, n: 0, dur: 0 }); const o = m.get(k); o.credits += v.credits; o.cost += v.cost; o.billed += v.costBilled; o.billedCredits += v.creditsBilled; o.n += 1; o.dur += v.durationMin || 0; return o; };

    const totals = { credits: 0, cost: 0, billed: 0, billedCredits: 0, n: 0, dur: 0, freeN: 0 };
    const byClient = new Map(), byOp = new Map(), byTier = new Map(), byBill = new Map(), byHour = new Map();

    for (const r of records) {
      acc(byDay, r.dateKey, r);
      acc(byClient, r.client || '未知', r);
      acc(byOp, r.op || '未知', r);
      acc(byTier, r.tier || '未知', r);
      acc(byBill, r.billType || '未知', r);
      acc(byHour, String(r.hour).padStart(2, '0'), r);
      totals.credits += r.credits;
      totals.cost += r.cost;
      totals.billed += r.costBilled;
      totals.billedCredits += r.creditsBilled;
      totals.n += 1;
      totals.dur += r.durationMin || 0;
      if (r.costBilled <= 0) totals.freeN += 1;
    }
    const days = Array.from(byDay.entries()).sort((a, b) => (a[0] < b[0] ? -1 : 1))
      .map(([k, v]) => Object.assign({ dateKey: k }, v));
    const mapToList = (m) => Array.from(m.entries()).map(([k, v]) => Object.assign({ name: k }, v)).sort((a, b) => b.credits - a.credits);
    const top = records.slice().sort((a, b) => b.credits - a.credits).slice(0, 10);
    return { totals, days, byClient: mapToList(byClient), byOp: mapToList(byOp), byTier: mapToList(byTier), byBill: mapToList(byBill), byHour: mapToList(byHour).sort((a, b) => (a.name < b.name ? -1 : 1)), top };
  };

  QUC.toCSV = function (records) {
    const head = ['时间', '客户端', '操作', '模型分级', '类型', '时长(分钟)', 'Credits', '已计费Credits', '参考费用USD', '已计费USD', '来源'];
    const esc = (s) => '"' + String(s == null ? '' : s).replace(/"/g, '""') + '"';
    const lines = [head.join(',')];
    for (const r of records) {
      lines.push([
        new Date(r.ts).toLocaleString('zh-CN', { hour12: false }), r.client, r.op, r.tier, r.billType,
        r.durationMin == null ? '' : r.durationMin, r.credits, r.creditsBilled, r.cost, r.costBilled, r.src || 'dom'
      ].map(esc).join(','));
    }
    return '\ufeff' + lines.join('\r\n');
  };
})();
