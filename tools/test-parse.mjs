// 用截图里的真实数据验证解析逻辑（表格模式 / 纯文本模式 / 接口 JSON 模式）。
// 运行：node tools/test-parse.mjs
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

// ---------- 最小 DOM 桩 ----------
class Node {
  constructor(innerText, qsa = {}) {
    this.innerText = innerText;
    this.textContent = innerText;
    this._qsa = qsa;
    this.children = [];
  }
  querySelectorAll(sel) { return this._qsa[sel] || []; }
  getAttribute() { return null; }
}

const SAMPLE = [
  'Dec 1, 2026 - Dec 7, 2026', '1天', '7天', '30天', '月初至今', '上個月',
  'Credits 記錄', '已使用', '時間', '客戶端', '操作', '模型分級', '類型', 'Credits', '參考費用',
  '12月7日 22:39', '1min', 'Qoder', '智能體', '經濟', '未計費', '1.88', '/', '0.00', '$0.01', '/', '0.00',
  '12月7日 22:38', '2min', 'Qoder', '智能體', '經濟', '未計費', '2.99', '/', '0.00', '$0.02', '/', '0.00',
  '12月7日 22:21', '20min', 'Qoder', '智能體', '經濟', '未計費', '14.53', '/', '0.00', '$0.14', '/', '0.00',
  '12月7日 22:11', '6min', 'Qoder', '智能體', '經濟', '未計費', '5.35', '/', '0.00', '$0.05', '/', '0.00',
  '12月7日 22:06', '4min', 'Qoder', '智能體', '經濟', '未計費', '3.61', '/', '0.00', '$0.03', '/', '0.00',
  '12月7日 22:03', '37min', 'Qoder', '智能體', '經濟', '未計費', '29.00', '/', '0.00', '$0.28', '/', '0.00',
  '12月7日 22:02', '1min', 'Qoder', '智能體', '經濟', '未計費', '0.34', '/', '0.00', '<$0.01', '/', '0.00',
  '12月7日 22:01', '5min', 'Qoder', '智能體', '經濟', '未計費', '3.41', '/', '0.00', '$0.03', '/', '0.00',
  '12月7日 22:01', '8min', 'Qoder', '智能體', '經濟', '未計費', '8.01', '/', '0.00', '$0.08', '/', '0.00',
  '12月7日 21:53', '5min', 'Qoder', '智能體', '經濟', '未計費', '2.54', '/', '0.00', '$0.02', '/', '0.00',
  '12月7日 21:51', '6min', 'Qoder', '智能體', '經濟', '未計費', '3.54', '/', '0.00', '$0.03', '/', '0.00',
  '12月7日 21:51', '1min', 'Qoder', '智能體', '經濟', '未計費', '0.79', '/', '0.00', '<$0.01', '/', '0.00',
  '12月7日 21:50', '2min', 'Qoder', '智能體', '經濟', '未計費', '1.89', '/', '0.00', '$0.01', '/', '0.00',
  '共 13 項', '100 條/頁'
].join('\n');

const HEADERS = ['時間', '客戶端', '操作', '模型分級', '類型', 'Credits', '參考費用'];
const ROWS = [
  ['12月7日 22:39\n1min', 'Qoder', '智能體', '經濟', '未計費', '1.88/\n0.00', '$0.01/\n0.00'],
  ['12月7日 22:21\n20min', 'Qoder', '智能體', '經濟', '未計費', '14.53/\n0.00', '$0.14/\n0.00'],
  ['12月7日 22:02\n1min', 'CLI', '智能體', '性能', '未計費', '0.34/\n0.00', '<$0.01/\n0.00'],
  ['2025年12月7日 21:50\n2min', 'JetBrains 外掛程式', '智能體', '經濟', '已計費', '1.89/0.00', '$0.01/0.00']
];

function fakeTable() {
  const headCells = HEADERS.map((h) => new Node(h));
  const trs = ROWS.map((cells) => new Node(cells.join('\n'), { td: cells.map((c) => new Node(c)) }));
  const table = new Node('', {
    'thead th': headCells,
    'tr:first-child th': headCells,
    'tbody tr': trs
  });
  table.rows = trs;
  return table;
}

function installDom({ withTable, text }) {
  const body = new Node(text || SAMPLE);
  const table = fakeTable();
  globalThis.document = {
    body,
    documentElement: new Node(''),
    querySelectorAll: (sel) => (sel === 'table' && withTable ? [table] : []),
    createElement: () => new Node(''),
    addEventListener: () => {}
  };
  globalThis.window = globalThis;
  globalThis.MutationObserver = class { observe() {} disconnect() {} };
  return body;
}

// ---------- 加载插件脚本 ----------
for (const f of ['content/util.js', 'content/scrape.js', 'content/store.js', 'content/charts.js']) {
  installDom({ withTable: false });
  new Function(read(f))();
}
const QUC = globalThis.QUC;

let failed = 0;
function check(name, cond, extra) {
  if (cond) console.log('  PASS  ' + name);
  else { failed++; console.log('  FAIL  ' + name + (extra ? '  →  ' + extra : '')); }
}

// ===== 1) 纯文本行解析 =====
console.log('\n[1] 纯文本行解析（表格结构未知时的兜底）');
installDom({ withTable: false });
const textRes = QUC.scrape.records();
const sum = (rs, k) => Math.round(rs.reduce((a, r) => a + r[k], 0) * 100) / 100;
check('解析模式 = text', textRes.mode === 'text', textRes.mode);
check('13 条明细', textRes.records.length === 13, 'got ' + textRes.records.length);
check('Credits 合计 77.88', sum(textRes.records, 'credits') === 77.88, sum(textRes.records, 'credits'));
check('参考费用合计 0.72', sum(textRes.records, 'cost') === 0.72, sum(textRes.records, 'cost'));
check('实际计费合计 0', sum(textRes.records, 'costBilled') === 0);
check('字段切分正确', textRes.records[0].client === 'Qoder' && textRes.records[0].op === '智能體' &&
  textRes.records[0].tier === '經濟' && textRes.records[0].billType === '未計費', JSON.stringify(textRes.records[0]));
check('时长解析 37min', textRes.records.some((r) => r.durationMin === 37));
check('年份推断为 2026', new Date(textRes.records[0].ts).getFullYear() === 2026, new Date(textRes.records[0].ts).toISOString());
check('时间戳含时分', textRes.records[0].ts === new Date(2026, 11, 7, 22, 39).getTime());
check('id 唯一', new Set(textRes.records.map((r) => r.id)).size === 13);

// ===== 1b) 顶部配额区块不得被当成明细 =====
console.log('\n[1b] 配额/套餐区块（含「將於 2027年1月7日 16:10:49 重新整理配額」）不得污染金额');
const QUOTA_BLOCK = [
  '用量明細', '訂閱席位的資源',
  '當前計劃的月度配額與使用方式（將於 2027年1月7日 16:10:49 重新整理配額）。',
  '2 / 2,970 (已使用 1%)', '資源套件', '由組織統一購買，供團隊成員共用使用的資源集區。了解更多',
  '當月周期已用量', '0', '可用限額', '–', '剩餘 2,969',
  '暫無可用的共用資源包。管理員可在組織用量頁面購買更多資源套件'
].join('\n');
installDom({ withTable: false, text: QUOTA_BLOCK + '\n' + SAMPLE });
const qRes = QUC.scrape.records();
check('仍解析出 13 条明细', qRes.records.length === 13, 'got ' + qRes.records.length);
check('实际计费合计 0（不是 2,969）', sum(qRes.records, 'costBilled') === 0, sum(qRes.records, 'costBilled'));
check('Credits 合计未被配额数字抬高', sum(qRes.records, 'credits') === 77.88, sum(qRes.records, 'credits'));
check('单条 Credits 不超 100', qRes.records.every((r) => r.credits <= 100));

installDom({ withTable: false, text: QUOTA_BLOCK });
const noRes = QUC.scrape.records();
check('无明细表头的页面 mode = none', noRes.mode === 'none', noRes.mode);
check('无明细表头的页面 0 条', noRes.records.length === 0, noRes.records.length);

// ===== 2) 表格解析 =====
console.log('\n[2] 真实表格解析');
installDom({ withTable: true });
const tbRes = QUC.scrape.records();
check('解析模式 = table', tbRes.mode === 'table', tbRes.mode);
check('4 行明细', tbRes.records.length === 4, 'got ' + tbRes.records.length);
check('Credits 合计 18.64', sum(tbRes.records, 'credits') === 18.64, sum(tbRes.records, 'credits'));
check('参考费用合计 0.17', sum(tbRes.records, 'cost') === 0.17, sum(tbRes.records, 'cost'));
check('时长来自单元格 20min', tbRes.records[1].durationMin === 20, tbRes.records[1].durationMin);
check('带年份写法 2025', new Date(tbRes.records[3].ts).getFullYear() === 2025, new Date(tbRes.records[3].ts).toISOString());
check('<$0.01 解析为 0.01', tbRes.records[2].cost === 0.01, tbRes.records[2].cost);

// ===== 3) 聚合 =====
console.log('\n[3] 聚合与图表输入');
const agg = QUC.aggregate(textRes.records);
check('totals.credits 77.88', Math.round(agg.totals.credits * 100) / 100 === 77.88);
check('totals.cost 0.72', Math.round(agg.totals.cost * 100) / 100 === 0.72);
check('会话数 13', agg.totals.n === 13);
check('未计费占比 100%', agg.totals.freeN === 13);
check('按天聚合 1 天', agg.days.length === 1 && agg.days[0].dateKey === '2026-12-07', JSON.stringify(agg.days.map((d) => d.dateKey)));
check('按客户端 1 组', agg.byClient.length === 1 && agg.byClient[0].name === 'Qoder');
check('时段分布含 22 点', agg.byHour.some((h) => h.name === '22'));
check('隐含单价 ≈ $9.25/1000', Math.abs(agg.totals.cost / agg.totals.credits * 1000 - 9.245) < 0.02, (agg.totals.cost / agg.totals.credits * 1000).toFixed(3));
check('CSV 14 行', QUC.toCSV(textRes.records).split('\r\n').length === 14);

// ===== 4) 接口 JSON 提取 =====
console.log('\n[4] 接口 JSON 兜底提取');
const payload = {
  code: 0,
  data: {
    quota: { totalCredits: 3000, remaining: 2900 },
    list: [
      { createdAt: '2026-12-07T22:39:00Z', creditsUsed: 1.88, referenceCost: 0.01, clientType: 'Qoder', operation: 'agent', modelTier: 'economy', billType: 'UNBILLED', durationSec: 60 },
      { createdAt: '2026-12-07T22:21:00Z', creditsUsed: 14.53, referenceCost: 0.14, clientType: 'Qoder', operation: 'agent', modelTier: 'economy', billType: 'UNBILLED', durationSec: 1200 }
    ]
  }
};
const ex = QUC.extractFromJson(payload);
check('提取 2 条', ex.records.length === 2, JSON.stringify(ex.records));
check('未把 quota.totalCredits 当消耗', ex.records[0].credits === 1.88, ex.records[0].credits);
check('参考费用字段命中', ex.records[0].cost === 0.01, ex.records[0].cost);
check('clientType 未被 billType 抢走', ex.records[0].client === 'Qoder' && ex.records[0].billType === 'UNBILLED', ex.records[0].client + ' / ' + ex.records[0].billType);
check('durationSec 换算分钟', ex.records[1].durationMin === 20, ex.records[1].durationMin);
check('modelTier 命中', ex.records[0].tier === 'economy', ex.records[0].tier);

// ===== 5) 去重合并 =====
console.log('\n[5] 去重合并');
globalThis.chrome = undefined;
await QUC.store.clear();
const a1 = await QUC.store.merge(textRes.records);
const a2 = await QUC.store.merge(textRes.records);
check('首次全部入库 13', a1 === 13, a1);
check('重复抓取 0 新增', a2 === 0, a2);
const all = await QUC.store.load();
check('存储 13 条', all.length === 13, all.length);

// ===== 6) 日期解析边界 =====
console.log('\n[6] 日期/数字解析边界');
const cases = [
  ['12月7日 22:39', 2026], ['2026年12月7日 22:39', 2026], ['Dec 7, 2026 22:39', 2026],
  ['2026-12-07 22:39', 2026], ['2026/12/07T22:39:00', 2026], ['12/07 22:39', 2026]
];
for (const [s] of cases) {
  const d = QUC.parseDateTime(s, 2026);
  check('解析 ' + s, d && d.getFullYear() === 2026 && d.getMonth() === 11 && d.getDate() === 7 && d.getHours() === 22 && d.getMinutes() === 39, d && d.toString());
}
check('未来日期回退一年', QUC.parseDateTime('12月31日 23:00', new Date().getFullYear()).getFullYear() <= new Date().getFullYear());
check('千分位数字', QUC.numbersIn('1,234.56').length === 1 && QUC.numbersIn('1,234.56')[0] === 1234.56);
check('时长 1h20min', QUC.parseDurationMin('1h 20min') === 80, QUC.parseDurationMin('1h 20min'));
check('时长 45s', QUC.parseDurationMin('45s') === 0.75, QUC.parseDurationMin('45s'));
check('时长 30分鐘', QUC.parseDurationMin('30分鐘') === 30, QUC.parseDurationMin('30分鐘'));

// ===== 7) 图表渲染冒烟测试 =====
console.log('\n[7] 图表渲染（SVG 桩，验证不抛异常且产出图元）');
class F {
  constructor(tag) { this.tag = tag; this.kids = []; this.attrs = {}; this.style = {}; this._text = ''; this._cls = ''; }
  set className(v) { this._cls = v; } get className() { return this._cls; }
  set textContent(v) { this._text = String(v); } get textContent() { return this._text; }
  set innerHTML(v) { if (v === '') this.kids = []; }
  appendChild(c) { this.kids.push(c); c.parent = this; return c; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  addEventListener() {}
  querySelector() { return null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 900, height: 300 }; }
  get offsetWidth() { return 120; } get offsetHeight() { return 40; }
  count() { let n = 1; for (const k of this.kids) n += k.count(); return n; }
  findAll(tag) { let out = this.tag === tag ? [this] : []; for (const k of this.kids) out = out.concat(k.findAll(tag)); return out; }
}
globalThis.document = {
  createElement: (t) => new F(t),
  createElementNS: (ns, t) => new F(t)
};
const chartDays = [];
for (let i = 0; i < 400; i++) {
  const d = new Date(2026, 11, 7);
  d.setDate(d.getDate() - i);
  const key = QUC.dateKey(d);
  chartDays.push({ dateKey: key, credits: (i % 9) * 7.3, cost: (i % 9) * 0.07, billed: 0, n: (i % 9) + 1, dur: (i % 9) * 12 });
}
chartDays.sort((a, b) => (a.dateKey < b.dateKey ? -1 : 1));

function run(name, fn) {
  try { fn(); check(name + ' 渲染无异常', true); } catch (e) { check(name + ' 渲染无异常', false, e.message); }
}
const hmHost = new F('div');
run('热力图', () => QUC.charts.heatmap(hmHost, chartDays, { span: 365, metric: 'credits' }));
check('热力图格子数 ≈ 371', hmHost.findAll('rect').length >= 350 && hmHost.findAll('rect').length <= 400, hmHost.findAll('rect').length);
check('热力图有月份标签', hmHost.findAll('text').length > 8, hmHost.findAll('text').length);

const lnHost = new F('div');
run('趋势曲线', () => QUC.charts.line(lnHost, { days: chartDays.slice(-30), height: 260 }));
check('曲线含 path', lnHost.findAll('path').length >= 2, lnHost.findAll('path').length);
check('曲线含坐标轴文字', lnHost.findAll('text').length > 10, lnHost.findAll('text').length);

const brHost = new F('div');
const agg2 = QUC.aggregate(textRes.records.concat(tbRes.records));
run('条形图', () => QUC.charts.bars(brHost, agg2.byClient, { top: 8 }));
check('条形图每组 2 根', brHost.findAll('rect').length >= 4, brHost.findAll('rect').length);

const colHost = new F('div');
run('柱状图', () => QUC.charts.columns(colHost, agg2.days, { metric: 'credits', height: 220 }));
check('柱状图有柱子', colHost.findAll('rect').length >= 1, colHost.findAll('rect').length);

run('空数据降级', () => QUC.charts.heatmap(new F('div'), [], {}));
run('空条形图降级', () => QUC.charts.bars(new F('div'), [], {}));

console.log('\n' + (failed ? '✗ ' + failed + ' 项失败' : '✓ 全部通过'));
process.exit(failed ? 1 : 0);