// 配额卡端到端测试：用 headless Chrome 打开 tools/quota-fixture.html（真实保存页抠出来的「訂閱席位 / 資源套件」DOM），
// 断言 QUC.scrape.quota() 读到的配额数字，以及我们的增强卡插在配额卡之后、熱力圖之前。
// 运行：node tools/test-quota.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'quc-quota-'));

const url = 'file:///' + path.join(root, 'tools', 'quota-fixture.html')
  .split('\\').join('/').replace(/ /g, '%20');

const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
  '--user-data-dir=' + tmp.replace(/ /g, ''),
  '--virtual-time-budget=60000', '--dump-dom', url
], { stdio: ['ignore', 'pipe', 'ignore'] });

let dom = '';
chrome.stdout.on('data', (c) => { dom += c; });
chrome.on('close', () => {
  fs.rmSync(tmp, { recursive: true, force: true });
  const m = dom.match(/@@JSON:([\s\S]*?)@@END/);
  if (!m) { console.log('FAIL  页面没有输出（Chrome 可能未启动，或设 CHROME 环境变量指定路径）'); process.exit(1); }
  // --dump-dom 会把 <pre> 里的文本按 HTML 转义，先还原再解析
  const raw = m[1].replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  let r;
  try { r = JSON.parse(raw); } catch (e) { console.log('FAIL  输出不是 JSON：' + raw.slice(0, 300)); process.exit(1); }
  if (r.err) { console.log('FAIL  夹具报错：' + r.err + ' ' + JSON.stringify(r.stack || '')); process.exit(1); }

  let failed = 0;
  const check = (name, cond, extra) => {
    if (cond) console.log('  PASS  ' + name);
    else { failed++; console.log('  FAIL  ' + name + (extra !== undefined ? '  →  ' + JSON.stringify(extra) : '')); }
  };

  console.log('\n[配额] 真实页面 DOM → QUC.scrape.quota() → 增强卡注入');
  console.log('  DOM：ant-card ' + r.domCards + ' 个 / progressbar ' + r.domBars + ' 个 / 解析出 ' + r.cardCount + ' 张配额卡');
  if (r.quotaErr) console.log('  quota() 抛错：' + r.quotaErr);
  if (r.pinErr) console.log('  注入失败：' + r.pinErr);
  check('读到 2 张配额卡', r.cardCount === 2, r.titles);
  const bar = r.seat && r.seat.bars && r.seat.bars[0];
  check('席位卡：已用 2', bar && bar.used === 2, bar);
  check('席位卡：总量 2970', bar && bar.total === 2970, bar);
  check('席位卡：已使用 1%', bar && bar.pct === 1, bar);
  check('席位卡：剩餘 2968', bar && bar.remain === 2968, bar);
  check('席位卡：只识别到 1 条进度（内层 .ant-progress 已去重）', r.seat && r.seat.bars.length === 1, r.seat && r.seat.bars);
  check('刷新时间 2027年1月7日 16:10:49', r.seat && /2027年1月7日 16:10:49/.test(r.seat.refresh || ''), r.seat && r.seat.refresh);
  check('资源套件：當月周期已用量 = 0', r.pack && r.pack.stats.some((s) => /當月周期已用量/.test(s.label) && s.num === 0), r.pack && r.pack.stats);
  check('资源套件：可用限額 = -', r.pack && r.pack.stats.some((s) => /可用限額/.test(s.label) && s.value === '-'), r.pack && r.pack.stats);
  check('资源套件：提示文案带过来', r.pack && /暫無可用的共用資源包/.test(r.pack.note || ''), r.pack && r.pack.note);
  check('熱力圖卡不被当成配额卡', !/熱力圖|热力图/.test((r.titles || []).join(',')), r.titles);

  check('增强卡已注入官方页面', r.injected === true);
  const oi = (r.order || []).indexOf('quc-page-card');
  check('插在两张配额卡之后、熱力圖之前', oi === 3, r.order);
  const t = r.cardText || '';
  check('注入页卡不重复官方席位/資源套件两张卡',
    !/訂閱席位|订阅席位|資源套件|资源套件/.test(t) && !/已使用 100%/.test(t), t.slice(0, 400));
  check('注入页卡只写我们的：本地累计 + 使用全貌 + 按客户端',
    /本地累计消耗/.test(t) && /积分使用全貌/.test(t) && /按客户端/.test(t), t.slice(0, 400));
  check('页卡分母仍取自官方额度（plan 口径下 / 2,970）', /\/ 2,970/.test(t), t.slice(0, 300));
  check('卡内有我们的参考费用 0.15', /\$0\.15/.test(t), t.slice(0, 260));
  check('卡内有累计 Credits 21.41', /21\.41/.test(t), t.slice(0, 300));
  check('卡内有已扣配额 5', /已扣配额/.test(t), t.slice(0, 400));
  check('卡内有配额内未计费 16.41', /16\.41/.test(t), t.slice(0, 400));
  check('本地累计 = Σ 明细（1.88+14.53+5）', r.totals && r.totals.credits === 21.41 && r.totals.n === 3, r.totals);
  check('参考费用逐行相加 = $0.20', r.totals && r.totals.cost === 0.2, r.totals);
  check('按客户端小计与总计对得上', r.clientSum === r.totals.credits, { clientSum: r.clientSum, totals: r.totals });
  check('按客户端分组含两个客户端', (r.clientNames || []).length === 2, r.clientNames);
  check('卡内出现「按客户端」明细', /按客户端/.test(t) && /Qoder CLI/.test(t), t.slice(0, 900));
  check('重复同步不重写 DOM（不会和页面 MutationObserver 打架）', r.stable === true);
  console.log('  卡片文字：' + JSON.stringify(t.slice(0, 200)));

  console.log('\n[分母口径] 官方额度撑满 → 切 1 亿 / ∞ / 自定义');
  check('默认口径 = 1 亿（新装不再一进来就是撑满条）', r.defaultMode === '1e8', r.defaultMode);
  const pb = r.pegged || {};
  check('反例：页面改成 2,970 / 2,970 后解析出 100%', pb.used === 2970 && pb.total === 2970 && pb.pct === 100 && pb.remain === 0, pb);
  const pp = r.panelPegged || '';
  check('面板概览里保留官方配额对照（席位撑满看得见）',
    /訂閱席位的資源/.test(pp) && /2,970\s*\/\s*2,970/.test(pp) && /占 100%/.test(pp), pp.slice(0, 400));
  check('面板概览只有一份配额卡（不会重复注入）', r.panelCardCount === 1, r.panelCardCount);
  const c1 = r.ceil1e8 || '';
  const q1 = r.panel1e8 || '';
  check('切到 1 亿：分母变成 100,000,000', /100,000,000/.test(c1), c1.slice(0, 200));
  check('切到 1 亿：面板里官方原值仍标注', /官方 2,970 \/ 2,970/.test(q1), q1.slice(0, 400));
  check('切到 1 亿：本地累计当分子（21.41）', /21\.41/.test(c1), c1.slice(0, 200));
  check('切到 1 亿：剩餘接近一亿而不是 0', /剩餘 99,99/.test(c1), c1.slice(0, 240));
  check('切到 1 亿：页卡仍然不重复官方席位行', !/訂閱席位|資源套件/.test(c1), c1.slice(0, 240));
  check('切到 1 亿：不再显示「已使用 100%」的撑满条', !/已使用 100%/.test(c1), c1.slice(0, 240));
  check('切到 1 亿：极小占比写「占 <0.001%」而不是假装 0%', /占 <0\.001%/.test(c1), c1.slice(0, 240));
  const ci = r.ceilInf || '';
  check('切到 ∞：分母与剩餘都显示 ∞', /\/ ∞/.test(ci) && /剩餘 ∞/.test(ci), ci.slice(0, 240));
  check('切到 ∞：页卡仍然不重复官方席位行', !/訂閱席位|資源套件/.test(ci), ci.slice(0, 240));
  const cc = r.ceilCustom || '';
  check('切到自定义 5 万：分母 50,000', /\/ 50,000/.test(cc), cc.slice(0, 240));
  const cop = r.ceilOverPanel || '';
  check('面板：官方席位撑满 + 分母 1,000 时标「占 297%（超 3×）」',
    /訂閱席位/.test(cop) && /占 297%（超 3×）/.test(cop), cop.slice(0, 900));
  check('面板：小分母时官方原值仍写着 2,970 / 2,970，不改数字', /官方 2,970 \/ 2,970/.test(cop), cop.slice(0, 900));
  const co = r.ceilOver || '';
  check('页卡：分母（5）小于本地累计时标「占 428.2%（超 4.3×）」', /占 428\.2%（超 4\.3×）/.test(co), co.slice(0, 520));
  check('页卡：分母小于用量时剩餘夹到 0，不出现负数', /剩餘 0/.test(co) && !/剩餘 -/.test(co), co.slice(0, 520));
  check('页卡：超支反例里仍没有官方席位行', !/訂閱席位|資源套件/.test(co), co.slice(0, 520));
  check('切到自定义后出现数字输入框', r.hasInput === true && r.inputVal === '50000', { hasInput: r.hasInput, inputVal: r.inputVal });
  check('口径会写进 chrome.storage（刷新后还在）', r.ceilMeta && r.ceilMeta.mode === 'custom' && r.ceilMeta.custom === 50000, r.ceilMeta);
  const cp = r.ceilPlanBack || '';
  check('切回官方配额后分母恢复成套餐额度（无自选 ∞/1亿/5万）',
    !/\/ ∞/.test(cp) && !/100,000,000/.test(cp) && !/\/ 50,000/.test(cp) && /\/ 2,970/.test(cp), cp.slice(0, 520));
  check('切回官方配额：口径落盘为 plan', r.planMeta && r.planMeta.mode === 'plan', r.planMeta);
  check('切口径不重建节点（监听器不会丢）', r.sameNode === true, { sameNode: r.sameNode });
  check('切完仍是 plan 模式', r.ceilMode === 'plan', r.ceilMode);
  check('HUD 官方口径下仍是套餐额度 2,970', /2,970/.test(r.hudText || ''), r.hudText);
  check('HUD 切 1 亿后缩写成「1 亿」，不撑破 240px',
    /本地累计/.test(r.hud1e8 || '') && /\/ 1 亿/.test(r.hud1e8 || '') && /剩餘 1 亿/.test(r.hud1e8 || '') && !/100,000,000/.test(r.hud1e8 || ''), r.hud1e8);
  console.log('  1 亿口径文字：' + JSON.stringify(c1.slice(0, 180)));
  console.log('  ∞ 口径文字：' + JSON.stringify(ci.slice(0, 180)));
  console.log(failed ? '\n✗ ' + failed + ' 项失败' : '\n✓ 全部通过');
  process.exit(failed ? 1 : 0);
});
