// Shadow DOM 界面：mini HUD + 玻璃拟态面板（概览 / 热力图 / 趋势 / 分布 / 明细 / 采集 / 接口）。
(function () {
  const QUC = (globalThis.QUC = globalThis.QUC || {});

  const CSS = `
  :host{all:initial}
  *{box-sizing:border-box}
  .quc-root{
    --a1:#2ee6b6;--a2:#4aa8ff;--a3:#b47cff;--a4:#ff7ad9;
    --txt:#e9f1fb;--mut:rgba(206,222,240,.56);--faint:rgba(206,222,240,.34);
    --glass:rgba(255,255,255,.045);--glass2:rgba(255,255,255,.075);
    --line:rgba(255,255,255,.10);--line2:rgba(255,255,255,.18);
    --bg:linear-gradient(160deg,rgba(9,13,22,.86),rgba(12,18,32,.78) 45%,rgba(18,12,30,.82));
    --grad:linear-gradient(120deg,var(--a1),var(--a2) 52%,var(--a3));
    --shadow:0 24px 70px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.07);
    --mono:ui-monospace,"SFMono-Regular",Consolas,"Liberation Mono",monospace;
    font-family:-apple-system,"Segoe UI","Microsoft YaHei",sans-serif;color:var(--txt)
  }
  .quc-root[data-theme="light"]{
    --a1:#0ea77a;--a2:#2f6fed;--a3:#7c4dff;--a4:#e0447f;
    --txt:#0f172a;--mut:rgba(23,35,54,.6);--faint:rgba(23,35,54,.36);
    --glass:rgba(255,255,255,.55);--glass2:rgba(255,255,255,.72);
    --line:rgba(23,35,54,.12);--line2:rgba(23,35,54,.2);
    --bg:linear-gradient(160deg,rgba(255,255,255,.7),rgba(226,239,251,.62) 45%,rgba(238,231,251,.68));
    --grad:linear-gradient(120deg,var(--a1),var(--a2) 52%,var(--a3));
    --shadow:0 22px 60px rgba(24,40,70,.18),inset 0 1px 0 rgba(255,255,255,.9)
  }
  .quc-glass{background:var(--bg);backdrop-filter:blur(26px) saturate(170%);-webkit-backdrop-filter:blur(26px) saturate(170%);
    border:1px solid var(--line);box-shadow:var(--shadow)}
  .quc-glass::before{content:"";position:absolute;inset:0;pointer-events:none;border-radius:inherit;
    background:
      radial-gradient(700px 320px at 100% 0%,rgba(74,168,255,.16),transparent 70%),
      radial-gradient(520px 300px at 0% 100%,rgba(180,124,255,.14),transparent 70%),
      repeating-linear-gradient(0deg,transparent 0 23px,rgba(255,255,255,.022) 23px 24px),
      repeating-linear-gradient(90deg,transparent 0 23px,rgba(255,255,255,.022) 23px 24px)}
  .quc-root[data-theme="light"] .quc-glass::before{
    background:
      radial-gradient(700px 320px at 100% 0%,rgba(47,111,237,.13),transparent 70%),
      radial-gradient(520px 300px at 0% 100%,rgba(124,77,255,.11),transparent 70%),
      repeating-linear-gradient(0deg,transparent 0 23px,rgba(23,35,54,.03) 23px 24px),
      repeating-linear-gradient(90deg,transparent 0 23px,rgba(23,35,54,.03) 23px 24px)}

  /* ---------- 右侧唤起条 ---------- */
  .quc-pill{position:fixed;right:14px;top:50%;transform:translateY(-50%);z-index:3;pointer-events:auto;cursor:pointer;
    display:flex;flex-direction:column;align-items:center;gap:8px;padding:14px 9px;border-radius:16px;
    background:var(--bg);backdrop-filter:blur(18px) saturate(160%);border:1px solid var(--line);
    box-shadow:0 14px 40px rgba(0,0,0,.4),inset 0 1px 0 rgba(255,255,255,.08);transition:.22s}
  .quc-pill:hover{border-color:var(--a1);transform:translateY(-50%) scale(1.04)}
  .quc-pill .dot{width:8px;height:8px;border-radius:50%;background:var(--grad);box-shadow:0 0 12px var(--a1)}
  .quc-pill .vt{writing-mode:vertical-rl;font-size:11px;letter-spacing:2.5px;color:var(--mut);font-weight:600}
  .quc-root[data-theme="light"] .quc-pill{border-color:rgba(23,35,54,.16);
    box-shadow:0 14px 34px rgba(24,40,70,.2),inset 0 1px 0 rgba(255,255,255,.9)}
  .quc-root[data-theme="light"] .quc-pill .vt{color:rgba(23,35,54,.62)}

  /* ---------- mini HUD ---------- */
  .quc-hud{position:fixed;right:14px;bottom:14px;width:268px;z-index:3;pointer-events:auto;border-radius:18px;
    padding:13px 14px 11px;overflow:hidden;transition:opacity .2s,transform .2s}
  .quc-hud:hover{border-color:var(--line2)}
  .quc-hud .top{display:flex;align-items:center;gap:7px;position:relative}
  .quc-hud .lg{width:16px;height:16px;border-radius:5px;background:var(--grad);box-shadow:0 0 14px rgba(46,230,182,.55);flex:0 0 auto}
  .quc-hud .ttl{font-size:11px;letter-spacing:1.6px;text-transform:uppercase;color:var(--mut);font-weight:700}
  .quc-hud .exp{margin-left:auto;cursor:pointer;color:var(--mut);font-size:14px;line-height:1;padding:3px 5px;border-radius:7px;
    border:1px solid var(--line);background:var(--glass);transition:.18s}
  .quc-hud .exp:hover{color:var(--a1);border-color:var(--a1);box-shadow:0 0 14px rgba(46,230,182,.25)}
  .quc-hud .big{font-family:var(--mono);font-size:31px;font-weight:700;letter-spacing:-1.4px;margin:9px 0 0;
    background:var(--grad);-webkit-background-clip:text;background-clip:text;color:transparent;line-height:1.05}
  .quc-hud .unit{font-size:10px;color:var(--faint);letter-spacing:1.4px;margin-left:6px;-webkit-text-fill-color:var(--faint)}
  .quc-hud .row{display:flex;align-items:center;gap:8px;margin-top:6px;font-size:11px;color:var(--mut);font-family:var(--mono)}
  .quc-hud .chip{padding:1px 7px;border-radius:20px;border:1px solid var(--line);background:var(--glass);font-size:10.5px}
  .quc-hud .up{color:var(--a1);border-color:rgba(46,230,182,.4)}
  .quc-hud .dn{color:var(--a4);border-color:rgba(255,122,217,.4)}
  .quc-hud .spark{margin:9px -2px 2px;height:40px}
  .quc-hud .quota{margin-top:9px;padding-top:8px;border-top:1px solid var(--line)}
  .quc-hud .quota .qt{display:flex;align-items:center;gap:6px;font:10.5px var(--mono);color:var(--mut)}
  .quc-hud .quota .qt b{color:var(--txt);font-weight:600}
  .quc-hud .quota .qt .r{margin-left:auto;color:var(--faint)}
  .quc-hud .quota .track{height:5px;border-radius:5px;background:var(--glass);border:1px solid var(--line);
    overflow:hidden;margin-top:5px}
  .quc-hud .quota .fill{height:100%;border-radius:5px;background:var(--grad);transition:width .4s;box-shadow:0 0 10px rgba(46,230,182,.5)}
  .quc-hud .quota.warn .fill{background:linear-gradient(90deg,var(--a4),var(--a3));box-shadow:0 0 10px rgba(255,122,217,.5)}
  .quc-hud .foot{display:flex;justify-content:space-between;border-top:1px solid var(--line);margin-top:8px;padding-top:7px;
    font-size:10px;color:var(--faint);letter-spacing:.4px}
  .quc-hud .foot b{display:block;font-family:var(--mono);font-size:12.5px;color:var(--txt);font-weight:600;margin-top:1px}

  /* ---------- 主面板 ---------- */
  .quc-panel{position:fixed;right:0;top:0;height:100vh;width:min(1180px,96vw);z-index:4;pointer-events:auto;
    display:flex;flex-direction:column;border-radius:22px 0 0 22px;overflow:hidden}
  .quc-head{display:flex;align-items:center;gap:12px;padding:15px 20px;border-bottom:1px solid var(--line);position:relative}
  .quc-mark{width:26px;height:26px;border-radius:9px;background:var(--grad);position:relative;flex:0 0 auto;
    box-shadow:0 0 22px rgba(46,230,182,.4)}
  .quc-mark::after{content:"";position:absolute;inset:7px;border-radius:4px;border:2px solid rgba(8,12,20,.55);border-top-color:transparent;border-right-color:transparent}
  .quc-head h1{margin:0;font-size:14px;font-weight:700;letter-spacing:.4px}
  .quc-head .sub{font-size:10.5px;color:var(--faint);letter-spacing:1.1px;text-transform:uppercase;font-family:var(--mono)}
  .quc-spacer{flex:1}
  .quc-btn{position:relative;border:1px solid var(--line);background:var(--glass);color:var(--txt);border-radius:9px;
    padding:6px 12px;font-size:11.5px;cursor:pointer;font-family:inherit;white-space:nowrap;transition:.18s;letter-spacing:.3px}
  .quc-btn:hover{border-color:var(--a1);color:var(--a1);box-shadow:0 0 18px rgba(46,230,182,.22);transform:translateY(-1px)}
  .quc-btn.pri{background:var(--grad);border-color:transparent;color:#06121b;font-weight:700}
  .quc-btn.pri:hover{color:#06121b;filter:brightness(1.1)}
  .quc-btn:disabled{opacity:.4;cursor:not-allowed;transform:none;box-shadow:none}
  .quc-btn.danger:hover{border-color:var(--a4);color:var(--a4);box-shadow:0 0 18px rgba(255,122,217,.2)}

  .quc-toolbar{display:flex;align-items:center;gap:12px;padding:11px 20px;border-bottom:1px solid var(--line);flex-wrap:wrap;position:relative}
  .quc-seg{display:flex;position:relative;padding:3px;border-radius:11px;background:var(--glass);border:1px solid var(--line)}
  .quc-seg button{position:relative;z-index:1;border:0;background:transparent;color:var(--mut);font:600 11px/1 inherit;
    font-family:var(--mono);padding:5px 11px;border-radius:8px;cursor:pointer;transition:.16s;letter-spacing:.4px}
  .quc-seg button.on{color:#06121b}
  .quc-seg .ind{position:absolute;top:3px;height:calc(100% - 6px);border-radius:8px;background:var(--grad);
    transition:left .26s cubic-bezier(.3,.8,.3,1),width .26s cubic-bezier(.3,.8,.3,1);box-shadow:0 0 16px rgba(46,230,182,.35)}
  .quc-lbl{font-size:9.5px;letter-spacing:1.6px;text-transform:uppercase;color:var(--faint);font-weight:700}

  .quc-tabs{display:flex;align-items:center;gap:4px;padding:0 20px;border-bottom:1px solid var(--line);position:relative;overflow-x:auto;scrollbar-width:none}
  .quc-tabs::-webkit-scrollbar{display:none}
  .quc-tab{padding:12px 14px;font-size:12.5px;color:var(--mut);cursor:pointer;border-bottom:1px solid transparent;
    white-space:nowrap;transition:.18s;position:relative;letter-spacing:.4px}
  .quc-tab:hover{color:var(--txt)}
  .quc-tab.on{color:var(--a1)}
  .quc-tab .n{font-family:var(--mono);font-size:9px;color:var(--faint);margin-left:5px}
  .quc-underline{position:absolute;bottom:-1px;height:2px;background:var(--grad);border-radius:2px;
    transition:left .3s cubic-bezier(.3,.8,.3,1),width .3s cubic-bezier(.3,.8,.3,1);box-shadow:0 0 12px var(--a1)}

  .quc-body{flex:1;overflow:auto;padding:16px 20px 40px;scrollbar-width:thin;scrollbar-color:var(--line2) transparent}
  .quc-body::-webkit-scrollbar{width:9px;height:9px}
  .quc-body::-webkit-scrollbar-thumb{background:var(--line2);border-radius:9px;border:3px solid transparent;background-clip:content-box}

  .quc-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(176px,1fr));gap:11px;margin-bottom:13px}
  .quc-card{position:relative;background:var(--glass);border:1px solid var(--line);border-radius:14px;padding:12px 14px;
    overflow:hidden;transition:.2s}
  .quc-card::after{content:"";position:absolute;left:0;top:0;height:2px;width:100%;background:var(--grad);opacity:0;transition:.2s}
  .quc-card:hover{border-color:var(--line2);transform:translateY(-2px);background:var(--glass2)}
  .quc-card:hover::after{opacity:.9}
  .quc-card .k{font-size:9.5px;color:var(--faint);letter-spacing:1.3px;text-transform:uppercase;font-weight:700}
  .quc-card .v{font-family:var(--mono);font-size:23px;font-weight:700;letter-spacing:-.9px;margin-top:5px}
  .quc-card .n{font-size:10px;color:var(--mut);margin-top:3px;font-family:var(--mono)}
  .quc-card.hi .v{color:var(--a1);text-shadow:0 0 22px rgba(46,230,182,.35)}
  .quc-card.money .v{color:var(--a2);text-shadow:0 0 22px rgba(74,168,255,.3)}
  .quc-card.vio .v{color:var(--a3)}

  .quc-sec{position:relative;background:var(--glass);border:1px solid var(--line);border-radius:16px;padding:14px 16px;margin-bottom:13px}
  .quc-sec:hover{border-color:var(--line2)}
  .quc-sec h3{margin:0 0 3px;font-size:12.5px;font-weight:700;letter-spacing:.5px;display:flex;align-items:center;gap:8px}
  .quc-sec h3::before{content:"";width:3px;height:13px;border-radius:2px;background:var(--grad);box-shadow:0 0 10px var(--a1)}
  .quc-sec .hint{color:var(--mut);font-size:11px;margin:0 0 12px;line-height:1.6}
  .quc-chartwrap{overflow-x:auto;scrollbar-width:thin}
  .quc-svg{display:block;max-width:none}
  .quc-tip{position:absolute;display:none;pointer-events:none;background:rgba(6,10,18,.92);color:#eaf3ff;border:1px solid var(--line2);
    border-radius:10px;padding:7px 10px;font-size:11px;line-height:1.6;box-shadow:0 12px 34px rgba(0,0,0,.5);z-index:9;
    white-space:nowrap;backdrop-filter:blur(8px);font-family:var(--mono)}
  .quc-tip b{color:var(--a1);font-weight:700}
  .quc-root[data-theme="light"] .quc-tip{background:rgba(255,255,255,.94);color:#0f172a}
  .quc-root[data-theme="light"] .quc-tip b{color:var(--a1)}
  .quc-empty{padding:26px;text-align:center;color:var(--faint);font-size:11.5px;border:1px dashed var(--line2);border-radius:14px;letter-spacing:.4px}

  table.quc-tb{width:100%;border-collapse:collapse;font-size:11.5px}
  table.quc-tb th{text-align:left;padding:7px 9px;border-bottom:1px solid var(--line2);color:var(--faint);font-weight:700;
    font-size:9.5px;letter-spacing:1.2px;text-transform:uppercase;cursor:pointer;white-space:nowrap;position:sticky;top:0;background:rgba(10,14,22,.72);backdrop-filter:blur(8px)}
  .quc-root[data-theme="light"] table.quc-tb th{background:rgba(255,255,255,.86)}
  table.quc-tb th:hover{color:var(--a1)}
  table.quc-tb td{padding:6px 9px;border-bottom:1px solid var(--line);white-space:nowrap;font-family:var(--mono);color:var(--mut)}
  table.quc-tb td:first-child,table.quc-tb td:nth-child(2),table.quc-tb td:nth-child(3){color:var(--txt);font-family:inherit}
  table.quc-tb tr:hover td{background:var(--glass2)}
  .num{text-align:right}

  .quc-log{background:rgba(4,8,14,.62);border:1px solid var(--line);border-radius:12px;padding:11px 13px;
    font:10.5px/1.75 var(--mono);color:rgba(180,240,215,.85);max-height:200px;overflow:auto;white-space:pre-wrap;word-break:break-all}
  .quc-root[data-theme="light"] .quc-log{background:rgba(240,246,252,.8);color:rgba(15,50,40,.8)}
  .quc-kv{display:grid;grid-template-columns:170px 1fr;gap:5px 12px;font-size:11.5px}
  .quc-kv .kk{color:var(--faint);font-size:10px;letter-spacing:1px;text-transform:uppercase;font-weight:700;align-self:center}
  .quc-kv .vv{font-family:var(--mono);color:var(--txt)}
  .quc-pre{background:rgba(4,8,14,.6);border:1px solid var(--line);border-radius:12px;padding:11px;color:rgba(200,230,255,.85);
    font:10.5px/1.6 var(--mono);max-height:250px;overflow:auto;white-space:pre-wrap;word-break:break-all}
  .quc-root[data-theme="light"] .quc-pre{background:rgba(240,246,252,.85);color:rgba(20,40,70,.85)}
  .quc-row{display:flex;gap:13px;flex-wrap:wrap}
  .quc-row>.quc-sec{flex:1 1 430px;min-width:0}
  .quc-btns{display:flex;gap:8px;flex-wrap:wrap;position:relative}
  `;

  const TABS = [
    ['overview', '概览'], ['heatmap', '热力图'], ['trend', '趋势'],
    ['dist', '分布'], ['detail', '明细'], ['collect', '采集'], ['api', '接口']
  ];
  const RANGES = [['all', '全部'], ['7', '7D'], ['30', '30D'], ['90', '90D'], ['month', '本月'], ['last', '上月']];

  const state = {
    open: false, tab: 'overview', range: 'all', records: [], apiHits: [],
    sortKey: 'ts', sortDesc: true, busy: false, logs: [], hud: true, theme: 'dark',
    quota: [], pageCard: true, quotaCeil: { mode: '1e8', custom: 1e8 }
  };
  QUC.state = state;

  // 内联样式版卡片要在 Shadow DOM 之外也能长同样样子，所以这份配色不走 CSS 变量
  const PAL = {
    dark: {
      a1: '#2ee6b6', a2: '#4aa8ff', a3: '#b47cff', a4: '#ff7ad9',
      txt: '#e9f1fb', mut: 'rgba(206,222,240,.62)', faint: 'rgba(206,222,240,.38)',
      line: 'rgba(255,255,255,.13)', soft: 'rgba(255,255,255,.05)',
      bg: 'linear-gradient(160deg,rgba(10,15,25,.84),rgba(14,20,34,.74) 48%,rgba(20,13,32,.80))',
      shadow: '0 16px 44px rgba(0,0,0,.4)'
    },
    light: {
      a1: '#0ea77a', a2: '#2f6fed', a3: '#7c4dff', a4: '#e0447f',
      txt: '#0f172a', mut: 'rgba(23,35,54,.62)', faint: 'rgba(23,35,54,.42)',
      line: 'rgba(23,35,54,.13)', soft: 'rgba(255,255,255,.6)',
      bg: 'linear-gradient(160deg,rgba(255,255,255,.82),rgba(231,242,252,.74) 48%,rgba(241,235,251,.8))',
      shadow: '0 14px 36px rgba(24,40,70,.16)'
    }
  };
  const MONO = 'ui-monospace,"SFMono-Regular",Consolas,"Liberation Mono",monospace';
  const SANS = '-apple-system,"Segoe UI","Microsoft YaHei",sans-serif';
  // innerHTML 拼出来的 style="…" 里不能出现双引号，否则属性提前闭合、后面的标记被当成属性值吞掉
  const MONOH = 'ui-monospace,SFMono-Regular,Consolas,monospace';
  const SANSH = '-apple-system,Segoe UI,Microsoft YaHei,sans-serif';

  let root = null, els = {};

  function log(msg) {
    const t = new Date().toLocaleTimeString('zh-CN', { hour12: false });
    state.logs.push('[' + t + '] ' + msg);
    if (state.logs.length > 220) state.logs.shift();
    if (els.log) { els.log.textContent = state.logs.join('\n'); els.log.scrollTop = els.log.scrollHeight; }
  }
  QUC.log = log;

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function html(el2, s) { el2.innerHTML = s; return el2; }

  function filtered() {
    const now = new Date();
    let lo = -Infinity, hi = Infinity;
    const day = QUC.startOfDay(now).getTime();
    if (state.range === '7') lo = day - 6 * 86400000;
    else if (state.range === '30') lo = day - 29 * 86400000;
    else if (state.range === '90') lo = day - 89 * 86400000;
    else if (state.range === 'month') lo = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    else if (state.range === 'last') { lo = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime(); hi = new Date(now.getFullYear(), now.getMonth(), 1).getTime(); }
    return state.records.filter((r) => r.ts >= lo && r.ts < hi);
  }

  function dayMap(recs) {
    const m = new Map();
    for (const r of recs) {
      let o = m.get(r.dateKey);
      if (!o) m.set(r.dateKey, (o = { dateKey: r.dateKey, credits: 0, cost: 0, billed: 0, n: 0, dur: 0 }));
      o.credits += r.credits; o.cost += r.cost; o.billed += r.costBilled; o.n++; o.dur += r.durationMin || 0;
    }
    return Array.from(m.values()).sort((a, b) => (a.dateKey < b.dateKey ? -1 : 1));
  }
  const heatmapDays = () => dayMap(state.records);

  function card(k, v, n, cls) {
    const c = el('div', 'quc-card' + (cls ? ' ' + cls : ''));
    c.appendChild(el('div', 'k', k));
    c.appendChild(el('div', 'v', v));
    if (n) c.appendChild(el('div', 'n', n));
    return c;
  }
  function section(title, hint) {
    const s = el('div', 'quc-sec');
    s.appendChild(el('h3', null, title));
    if (hint) s.appendChild(el('p', 'hint', hint));
    return s;
  }

  // ---------------- 官方「我的用量」同款配额卡（Shadow 内外通用，全内联样式） ----------------
  function st(node, css) { node.style.cssText = css; return node; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function readQuota() {
    try { state.quota = QUC.scrape.quota() || []; state.quotaErr = null; }
    catch (e) { state.quota = []; state.quotaErr = String(e && e.stack ? e.stack.split('\n').slice(0, 2).join(' | ') : e); }
    return state.quota;
  }

  function quotaBlockEl(opts) {
    // 注入官方页时 official=false：席位/資源套件两张卡页面上面就是原件，不重复抄一遍
    const showOfficial = !opts || opts.official !== false;
    const p = PAL[state.theme] || PAL.dark;
    const cards = state.quota || [];
    const recs = state.records;
    const agg = QUC.aggregate(recs);
    const ceil = ceilValue();
    const planTotal = cards.reduce((a, c) => a + (c.bars.reduce((x, b) => x + (b.total || 0), 0)), 0);
    const headlineCeil = ceil === null ? (planTotal || null) : ceil;

    const wrap = document.createElement('div');
    wrap.className = 'quc-quotacard';
    st(wrap, 'font:12px/1.5 ' + SANS + ';color:' + p.txt + ';background:' + p.bg +
      ';border:1px solid ' + p.line + ';border-radius:16px;padding:13px 15px;box-shadow:' + p.shadow +
      ';backdrop-filter:blur(20px) saturate(165%);-webkit-backdrop-filter:blur(20px) saturate(165%);min-width:250px');

    const head = document.createElement('div');
    st(head, 'display:flex;align-items:center;gap:8px');
    head.innerHTML = '<span style="width:14px;height:14px;border-radius:5px;flex:0 0 auto;' +
      'background:linear-gradient(120deg,' + p.a1 + ',' + p.a2 + ');box-shadow:0 0 12px ' + p.a1 + '66"></span>' +
      '<b style="font-size:13px;letter-spacing:.3px">我的用量</b>' +
      '<span style="font-size:10.5px;color:' + p.faint + '">' + (showOfficial ? '配额 + 本地明细' : '本地明细 · 官方配额见上方原卡') + '</span>' +
      '<span style="margin-left:auto;font:9.5px ' + MONOH + ';letter-spacing:1.2px;color:' + p.faint + '">QODER USAGE+</span>';
    wrap.appendChild(head);
    wrap.appendChild(ceilPicker());
    bindCeil(wrap);

    if (showOfficial && !cards.length) {
      const empty = document.createElement('div');
      st(empty, 'font-size:11px;color:' + p.mut + ';padding:6px 0 2px;border-bottom:1px solid ' + p.line);
      empty.textContent = '没读到官方配额卡（页面可能还在加载或未登录），下面只显示本地已抓到的明细。';
      wrap.appendChild(empty);
    }

    const line = (o) => {
      const box = document.createElement('div');
      const inf = o.total === Infinity;
      const pct = inf || !o.total ? null : (o.used / o.total) * 100;
      const over = pct != null && pct >= 90;
      const wide = o.big;
      st(box, 'padding:' + (wide ? '10px 0 2px' : '7px 0 2px') + ';margin-top:' + (wide ? '2px' : '4px'));
      box.innerHTML =
        (o.title ? '<div style="display:flex;align-items:baseline;gap:8px;flex-wrap:wrap">' +
          '<b style="font-size:12.5px">' + esc(o.title) + '</b>' +
          (o.sub ? '<span style="font-size:10.5px;color:' + p.faint + '">' + esc(o.sub) + '</span>' : '') + '</div>' : '') +
        '<div style="display:flex;align-items:baseline;gap:7px;font-family:' + MONOH + '">' +
        '<span style="font:700 ' + (wide ? 20 : 15) + 'px/' + (wide ? 25 : 19) + 'px ' + MONOH + ';letter-spacing:-.8px;color:' + (over ? p.a4 : p.txt) + '">' +
        QUC.fmt.credits(o.used) + '</span>' +
        '<span style="font-size:11.5px;color:' + p.mut + '">/ ' + fmtBig(o.total) + '</span>' +
        (pct != null ? '<span style="font-size:10.5px;color:' + p.faint + '">占 ' + fmtPct(pct) +
          (pct > 100 ? '（超 ' + (Math.round(pct / 10) / 10) + '×）' : '') + '</span>' : '') +
        (o.remain !== undefined ? '<span style="margin-left:auto;font-size:11px;color:' + (over ? p.a4 : p.mut) + '">剩餘 ' +
          (inf ? '∞' : QUC.fmt.int(Math.max(o.remain, 0))) + '</span>' : '') +
        '</div>';
      const track = document.createElement('div');
      st(track, 'height:' + (wide ? 7 : 6) + 'px;border-radius:6px;background:' + p.soft + ';border:1px solid ' + p.line +
        ';overflow:hidden;margin-top:5px');
      const fill = document.createElement('div');
      st(fill, 'height:100%;border-radius:6px;transition:width .45s;background:linear-gradient(90deg,' +
        (over ? p.a4 + ',' + p.a3 : p.a1 + ',' + p.a2) + ');box-shadow:0 0 10px ' + (over ? p.a4 : p.a1) + '80');
      fill.style.width = Math.max(pct != null ? Math.min(pct, 100) : 0, 1.5) + '%';
      track.appendChild(fill);
      box.appendChild(track);
      return box;
    };

    // 本地累计（这才是"所有积分用掉多少"）
    const head8 = line({
      big: true,
      title: '本地累计消耗 · 全部明细',
      sub: agg.totals.n + ' 条 · 覆盖 ' + agg.days.length + ' 天 · 参考费用 ' + QUC.fmt.money(agg.totals.cost) +
        ' · 实际计费 ' + QUC.fmt.money(agg.totals.billed),
      used: agg.totals.credits,
      total: headlineCeil === null ? 0 : headlineCeil,
      remain: headlineCeil == null ? undefined : headlineCeil - agg.totals.credits
    });
    head8.style.borderBottom = '1px solid ' + p.line;
    head8.style.paddingBottom = '10px';
    wrap.appendChild(head8);
    if (ceil === null && planTotal) {
      const tip = document.createElement('div');
      tip.style.cssText = 'font-size:10.5px;color:' + p.faint + ';margin:2px 0 6px';
      tip.textContent = '口径 = 官方套餐额度 ' + QUC.fmt.int(planTotal) + ' Cr；本地累计含超出配额后仍计费消耗的部分，所以会大于套餐数。想看总消耗规模就切 1 亿 或 ∞。';
      wrap.appendChild(tip);
    }

    // 官方配额卡（注入官方页时跳过：席位/資源套件原件就在上面，不重复抄）
    for (const c of showOfficial ? cards : []) {
      const row = document.createElement('div');
      st(row, 'padding:8px 0;border-bottom:1px solid ' + p.line);
      const t = document.createElement('div');
      st(t, 'display:flex;align-items:baseline;gap:8px;flex-wrap:wrap');
      t.innerHTML = '<b style="font-size:12.5px">' + esc(c.title) + '</b>' +
        (c.refresh ? '<span style="font-size:10.5px;color:' + p.faint + '">將於 ' + esc(c.refresh) + ' 刷新</span>' : '') +
        (ceil !== null ? '<span style="margin-left:auto;font:9.5px ' + MONOH + ';color:' + p.faint + '">官方 ' +
          QUC.fmt.credits(c.used) + ' / ' + QUC.fmt.credits(c.total) + '</span>' : '');
      row.appendChild(t);

      for (const b of c.bars) {
        row.appendChild(line({
          title: null,
          used: b.used || 0,
          total: ceil === null ? (b.total || 0) : ceil,
          remain: ceil === null ? b.remain : ceil - (b.used || 0)
        }));
      }

      if (c.stats.length) {
        const chips = document.createElement('div');
        st(chips, 'display:flex;gap:6px;flex-wrap:wrap;margin-top:8px');
        chips.innerHTML = c.stats.map((s) =>
          '<span style="font:10.5px ' + MONOH + ';padding:2px 8px;border-radius:20px;border:1px solid ' + p.line +
          ';background:' + p.soft + ';color:' + p.mut + '">' + esc(s.label) + ' <b style="color:' + p.txt + '">' +
          esc(s.value) + '</b></span>').join('');
        row.appendChild(chips);
      }
      if (c.note) {
        const nt = document.createElement('div');
        st(nt, 'font-size:10.5px;color:' + p.faint + ';margin-top:6px;line-height:1.5');
        nt.textContent = c.note;
        row.appendChild(nt);
      }
      wrap.appendChild(row);
    }

    // 我们的统计
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const weekStart = QUC.startOfDay(new Date(now.getTime() - 6 * 86400000)).getTime();
    let mCr = 0, mCost = 0, mBill = 0, wCr = 0;
    for (const r of recs) {
      if (r.ts >= weekStart) wCr += r.credits;
      if (r.ts >= monthStart) { mCr += r.credits; mCost += r.cost; mBill += r.costBilled; }
    }
    const ours = document.createElement('div');
    st(ours, 'padding-top:10px');
    ours.innerHTML = '<div style="display:flex;align-items:center;gap:6px;font-size:10px;letter-spacing:1.3px;' +
      'color:' + p.faint + ';font-weight:700;text-transform:uppercase;margin-bottom:8px">' +
      '<span style="width:3px;height:11px;border-radius:2px;background:linear-gradient(180deg,' + p.a1 + ',' + p.a2 + ')"></span>' +
      '积分使用全貌 · 参考费用逐行相加</div>';

    const grid = document.createElement('div');
    st(grid, 'display:grid;grid-template-columns:repeat(auto-fit,minmax(104px,1fr));gap:8px');
    const cell = (k, v, sub, col) =>
      '<div style="border:1px solid ' + p.line + ';background:' + p.soft + ';border-radius:12px;padding:8px 10px">' +
      '<div style="font-size:9.5px;color:' + p.faint + ';letter-spacing:.8px">' + esc(k) + '</div>' +
      '<div style="font:700 17px/' + (state.theme === 'light' ? '22' : '21') + 'px ' + MONOH + ';letter-spacing:-.7px;margin-top:3px;color:' + col + '">' + esc(v) + '</div>' +
      (sub ? '<div style="font-size:9.5px;color:' + p.faint + ';margin-top:2px">' + esc(sub) + '</div>' : '') + '</div>';
    grid.innerHTML =
      cell('累计 Credits', QUC.fmt.credits(agg.totals.credits), agg.totals.n + ' 条 · 全部区间', p.a1) +
      cell('累计参考费用', QUC.fmt.money(agg.totals.cost), '市场价值口径', p.a2) +
      cell('实际计费', QUC.fmt.money(agg.totals.billed), agg.totals.billed <= 0 ? '全部未计费' : '已扣配额 ' + QUC.fmt.credits(agg.totals.billedCredits) + ' Cr', p.a3) +
      cell('配额内未计费', QUC.fmt.credits(agg.totals.credits - agg.totals.billedCredits), agg.totals.freeN + ' / ' + agg.totals.n + ' 条', p.a4) +
      cell('本月', QUC.fmt.credits(mCr), QUC.fmt.money(mCost) + ' 参考费用', p.a2) +
      cell('近 7 天', QUC.fmt.credits(wCr), '平均 ' + QUC.fmt.credits(wCr / 7) + ' / 天', p.a1);
    ours.appendChild(grid);

    if (agg.byClient.length) {
      const tb = document.createElement('div');
      st(tb, 'margin-top:10px');
      const maxC = Math.max(0.0001, ...agg.byClient.map((c) => c.credits));
      tb.innerHTML = '<div style="font-size:9.5px;color:' + p.faint + ';letter-spacing:1px;text-transform:uppercase;font-weight:700;margin-bottom:5px">按客户端</div>' +
        agg.byClient.slice(0, 6).map((c) =>
          '<div style="display:flex;align-items:center;gap:8px;padding:3px 0;font-family:' + MONOH + ';font-size:11px">' +
          '<span style="flex:0 0 96px;font-family:' + SANSH + ';overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(c.name) + '</span>' +
          '<span style="flex:1;height:5px;border-radius:5px;background:' + p.soft + ';border:1px solid ' + p.line + ';overflow:hidden">' +
          '<span style="display:block;height:100%;width:' + Math.max((c.credits / maxC) * 100, 1.5) + '%;background:linear-gradient(90deg,' + p.a1 + ',' + p.a2 + ')"></span></span>' +
          '<span style="flex:0 0 74px;text-align:right;color:' + p.txt + '">' + QUC.fmt.credits(c.credits) + '</span>' +
          '<span style="flex:0 0 62px;text-align:right;color:' + p.a2 + '">' + QUC.fmt.money(c.cost) + '</span>' +
          '<span style="flex:0 0 62px;text-align:right;color:' + (c.billed > 0 ? p.a3 : p.faint) + '">' + QUC.fmt.money(c.billed) + '</span>' +
          '</div>').join('') +
        '<div style="display:flex;gap:8px;font-family:' + MONOH + ';font-size:9.5px;color:' + p.faint + ';margin-top:2px">' +
        '<span style="flex:0 0 96px"></span><span style="flex:1"></span>' +
        '<span style="flex:0 0 74px;text-align:right">Credits</span>' +
        '<span style="flex:0 0 62px;text-align:right">参考费用</span>' +
        '<span style="flex:0 0 62px;text-align:right">实际计费</span></div>';
      ours.appendChild(tb);
    }

    const days = agg.days.slice(-14);
    if (days.length) {
      const strip = document.createElement('div');
      st(strip, 'display:flex;align-items:flex-end;gap:3px;height:34px;max-width:300px;margin-top:10px');
      const max = Math.max(0.0001, ...days.map((d) => d.credits));
      strip.innerHTML = days.map((d) => {
        const h = Math.max(3, Math.round((d.credits / max) * 30));
        return '<div title="' + esc(d.dateKey) + ' · ' + QUC.fmt.credits(d.credits) + ' Cr · ' + QUC.fmt.money(d.cost) +
          '" style="flex:1;height:' + h + 'px;border-radius:3px;background:linear-gradient(180deg,' + p.a1 + 'cc,' + p.a2 + '55)"></div>';
      }).join('');
      ours.appendChild(strip);
      const lab = document.createElement('div');
      st(lab, 'font-size:9.5px;color:' + p.faint + ';margin-top:4px;font-family:' + MONO);
      lab.textContent = '近 ' + days.length + ' 天（有明细的日子）· 悬停看当日 Credits / 参考费用';
      ours.appendChild(lab);
    }
    wrap.appendChild(ours);
    return wrap;
  }

  const CEILS = [['plan', '官方配额'], ['1e8', '1 亿'], ['inf', '∞ 无限'], ['custom', '自定义']];
  function ceilValue() {
    const c = state.quotaCeil || { mode: '1e8' };
    if (c.mode === 'inf') return Infinity;
    if (c.mode === '1e8') return 1e8;
    if (c.mode === 'custom') return Math.max(1, parseFloat(c.custom) || 1e8);
    return null;
  }
  function fmtBig(n) {
    if (n === Infinity) return '∞';
    if (!n) return '—';
    return QUC.fmt.int(Math.round(n));
  }
  // HUD 只有 240px 宽，大数用万/亿缩写，卡里保留完整精度
  function shortBig(n) {
    if (n === Infinity) return '∞';
    if (!n || n < 0) return '0';
    if (n >= 9.5e7) return (Math.round(n / 1e6) / 100) + ' 亿';
    if (n >= 1e4) return (Math.round(n / 1e2) / 100) + ' 万';
    return QUC.fmt.int(Math.round(n));
  }
  function fmtPct(x) {
    if (x == null || !isFinite(x)) return '0%';
    if (x >= 10) return (Math.round(x * 10) / 10) + '%';
    if (x >= 1) return (Math.round(x * 100) / 100) + '%';
    if (x > 0 && x < 0.001) return '&lt;0.001%';
    return (Math.round(x * 10000) / 10000) + '%';
  }
  function applyCeil(mode, custom) {
    state.quotaCeil = { mode, custom: custom != null ? custom : (state.quotaCeil && state.quotaCeil.custom) || 1e8 };
    QUC.store.setMeta({ quotaCeil: state.quotaCeil });
    lastQuotaSync = 0;
    syncQuota(true);
    if (state.open && state.tab === 'overview') render();
  }
  function ceilPicker() {
    const p = PAL[state.theme] || PAL.dark;
    const mode = (state.quotaCeil || {}).mode || '1e8';
    const bar = document.createElement('div');
    st(bar, 'display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin:8px 0 2px');
    const chip = (m, lab) => {
      const on = mode === m;
      return '<span data-ceil="' + m + '" style="cursor:pointer;user-select:none;font:10.5px ' + MONOH +
        ';padding:2px 8px;border-radius:20px;transition:.16s;border:1px solid ' + (on ? p.a1 : p.line) +
        ';background:' + (on ? p.a1 + '22' : p.soft) + ';color:' + (on ? p.a1 : p.mut) + '">' + lab + '</span>';
    };
    bar.innerHTML = '<span style="font:9.5px ' + MONOH + ';letter-spacing:1px;color:' + p.faint + '">分母</span>' +
      CEILS.map(([m, lab]) => chip(m, lab)).join('') +
      (mode === 'custom'
        ? '<input data-ceil-input="1" type="number" min="1" step="1000000" value="' +
          esc(String((state.quotaCeil || {}).custom || 1e8)) + '" style="width:122px;font:10.5px ' + MONOH +
          ';padding:2px 7px;border-radius:8px;border:1px solid ' + p.line + ';background:' + p.soft + ';color:' + p.txt + '">'
        : '') +
      '<span style="font-size:10px;color:' + p.faint + ';margin-left:auto">' +
      (mode === 'plan' ? '按套餐额度算占比 · 官方原文照抄' : '按自选额度算占比 · 官方数字仍原样显示') + '</span>';
    return bar;
  }
  // 事件挂在卡片根上：页面里的增强卡走 innerHTML 增量更新，根节点不重建，委托不会丢
  function bindCeil(wrap) {
    wrap.addEventListener('click', (e) => {
      const t = e.target && e.target.closest ? e.target.closest('[data-ceil]') : null;
      if (t) applyCeil(t.getAttribute('data-ceil'));
    });
    wrap.addEventListener('change', (e) => {
      const t = e.target;
      if (t && t.dataset && t.dataset.ceilInput) {
        applyCeil('custom', Math.max(1, parseFloat(t.value) || 1e8));
      }
    });
  }

  // ---------------- 注入到官方用量页（.usageContainer 里，紧跟配额卡） ----------------
  let pageCard = null;
  function quotaAnchor() {
    const cards = Array.from(document.querySelectorAll('.ant-card, [class*="baseCard"]'));
    let last = null;
    for (const c of cards) {
      const t = cardTitleText(c);
      if (/訂閱席位|订阅席位|資源套件|资源套件|配額|配额|席位|套餐/.test(t || '')) last = c;
    }
    if (last) return last;
    const heat = document.querySelector('[class*="heatmapCard"], [class*="usageContainer"]');
    return heat || null;
  }
  function cardTitleText(c) {
    const t = c.querySelector('[class*="title--"], .ant-card-head-title, h3, h4');
    return t ? (t.innerText || t.textContent || '') : '';
  }

  function quotaSig() {
    let c = 0, n = 0;
    for (const r of state.records) { c += r.cost; n++; }
    const ceil = state.quotaCeil || { mode: '1e8' };
    return JSON.stringify(state.quota) + '|' + n + '|' + Math.round(c * 100) + '|' + state.theme + '|' +
      state.pageCard + '|' + ceil.mode + ':' + ceil.custom;
  }

  function mountPageCard() {
    if (!state.pageCard) return unmountPageCard();
    const sig = quotaSig();
    if (pageCard && pageCard.isConnected && pageCard.dataset.qucSig === sig) return true;
    const anchor = quotaAnchor();
    if (!anchor || !anchor.parentElement) return false;
    if (!pageCard || !pageCard.isConnected) {
      pageCard = quotaBlockEl({ official: false });
      pageCard.id = 'quc-page-card';
      st(pageCard, pageCard.style.cssText + ';margin:14px 0;max-width:980px');
      anchor.parentElement.insertBefore(pageCard, anchor.nextSibling);
    } else {
      const fresh = quotaBlockEl({ official: false });
      pageCard.style.cssText = fresh.style.cssText + ';margin:14px 0;max-width:980px';
      pageCard.innerHTML = fresh.innerHTML;
    }
    pageCard.dataset.qucSig = sig;
    return true;
  }
  function unmountPageCard() {
    if (pageCard && pageCard.isConnected) pageCard.remove();
    pageCard = null;
    return true;
  }

  // ---------------- mini HUD ----------------
  function renderHud() {
    if (!els.hud) return;
    const recs = state.records;
    const days = heatmapDays();
    const todayKey = QUC.dateKey(new Date());
    const today = days[days.length - 1] && days[days.length - 1].dateKey === todayKey ? days[days.length - 1] : null;
    const yday = days[days.length - 2];
    const tc = today ? today.credits : 0;
    const tcost = today ? today.cost : 0;
    const prev = yday ? yday.credits : 0;
    const delta = prev > 0 ? ((tc - prev) / prev) * 100 : null;

    els.hudBig.textContent = QUC.fmt.credits(tc);
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
    let mc = 0, mcost = 0, mn = 0;
    for (const r of recs) if (r.ts >= monthStart) { mc += r.credits; mcost += r.cost; mn++; }
    els.hudCost.textContent = QUC.fmt.money(tcost);
    els.hudMonth.textContent = QUC.fmt.credits(mc);
    els.hudMcost.textContent = QUC.fmt.money(mcost);
    els.hudN.textContent = String(mn);
    els.hudDelta.className = 'chip ' + (delta == null ? '' : delta >= 0 ? 'up' : 'dn');
    els.hudDelta.textContent = delta == null ? '昨日无数据' : (delta >= 0 ? '▲ ' : '▼ ') + Math.abs(Math.round(delta)) + '% vs 昨日';
    const spark = days.slice(-14).map((d) => d.credits);
    while (spark.length < 14) spark.unshift(0);
    QUC.charts.sparkline(els.hudSpark, spark, { width: 240, height: 40 });

    syncQuota();
  }

  let lastQuotaSync = 0;
  function syncQuota(force) {
    const now = Date.now();
    if (!force && now - lastQuotaSync < 4000) return;
    lastQuotaSync = now;
    readQuota();
    if (els.hudQuota) {
      const bars = [];
      for (const c of state.quota) for (const b of c.bars) if (b.total) bars.push({ c, b });
      const ceil = ceilValue();
      if (!bars.length) {
        els.hudQuota.style.display = 'none';
      } else {
        els.hudQuota.style.display = 'block';
        const used = bars.reduce((a, x) => a + (x.b.used || 0), 0);
        const planTotal = bars.reduce((a, x) => a + (x.b.total || 0), 0);
        let local = 0;
        for (const r of state.records) local += r.credits;
        const numerator = ceil === null ? used : local;
        const total = ceil === null ? planTotal : ceil;
        const inf = total === Infinity;
        const pct = inf || !total ? 0 : Math.round(numerator / total * 10000) / 100;
        els.hudQuota.classList.toggle('warn', ceil === null && pct >= 90);
        els.hudQLabel.textContent = ceil === null
          ? state.quota[0].title.replace(/\s*的資源$/, '').replace(/\s*的资源$/, '')
          : '本地累计';
        els.hudQVal.textContent = QUC.fmt.credits(numerator) + ' / ' + (inf ? '∞' : shortBig(total));
        els.hudQRemain.textContent = inf ? '剩餘 ∞' : '剩餘 ' + shortBig(Math.max(total - numerator, 0));
        els.hudQFill.style.width = Math.max(Math.min(pct, 100), 1.5) + '%';
      }
    }
    if (state.pageCard) {
      try { state.pinErr = mountPageCard() ? null : 'no-anchor'; }
      catch (e) { state.pinErr = String(e && e.stack ? e.stack.split('\n').slice(0, 2).join(' | ') : e); }
    }
  }

  // ---------------- Tabs ----------------
  function renderOverview(body) {
    const recs = filtered();
    if (!recs.length) return body.appendChild(el('div', 'quc-empty', '还没有数据。到「采集」标签点「抓取当前页」或「自动采集」。'));
    const a = QUC.aggregate(recs);
    const t = a.totals;
    const dayCount = a.days.length || 1;
    const cards = el('div', 'quc-cards');
    cards.appendChild(card('会话数', QUC.fmt.int(t.n), '覆盖 ' + a.days.length + ' 天'));
    cards.appendChild(card('Credits 合计', QUC.fmt.credits(t.credits), '日均 ' + QUC.fmt.credits(t.credits / dayCount), 'hi'));
    cards.appendChild(card('参考费用合计', QUC.fmt.money(t.cost), '「參考費用」列直接相加', 'money'));
    cards.appendChild(card('实际计费', QUC.fmt.money(t.billed), t.billed <= 0 ? '该区间全部未计费' : '已扣配额'));
    cards.appendChild(card('未计费占比', (t.n ? Math.round((t.freeN / t.n) * 100) : 0) + '%', t.freeN + ' / ' + t.n + ' 条', 'vio'));
    cards.appendChild(card('平均单次', QUC.fmt.credits(t.n ? t.credits / t.n : 0), QUC.fmt.money(t.n ? t.cost / t.n : 0) + ' / 次'));
    cards.appendChild(card('累计时长', QUC.fmt.credits(t.dur) + '′', t.n ? '平均 ' + Math.round(t.dur / t.n) + '′/次' : ''));
    body.appendChild(cards);

    const qs = el('div', 'quc-sec');
    qs.style.padding = '0';
    qs.style.background = 'transparent';
    qs.style.border = '0';
    qs.style.marginBottom = '13px';
    readQuota();
    qs.appendChild(quotaBlockEl());
    body.appendChild(qs);

    const note = el('div', 'quc-sec');
    note.appendChild(el('h3', null, '口径说明'));
    const p = el('p', 'hint',
      '· 金额 = 逐行「參考費用」左侧数值相加（$0.01 / 0.00 取 0.01），全部来自页面显示值，插件不按单价或 Credits 反推估算。\n' +
      '· Credits = 逐行「Credits」左侧数值（1.32 / 0.00 取 1.32）；斜杠右侧是实际计费，单列为「实际计费」。\n' +
      '· 页面显示「<$0.01」的行按 $0.01 计入，所以合计是上限，真实值略低。\n' +
      '· 官方注明：本页面仅统计 Qoder 配额用量，内建 API Key 的消耗需在对应供应商处查看，插件无法获取。\n' +
      '· 数据来自页面已加载明细，按「时间+数值」去重累积在本地 chrome.storage，不上传任何内容。'
    );
    p.style.whiteSpace = 'pre-line';
    note.appendChild(p);
    body.appendChild(note);

    const s1 = section('近 30 天 Credits / 参考费用', '左轴 Credits，右轴参考费用');
    const h1 = el('div');
    s1.appendChild(h1); body.appendChild(s1);
    QUC.charts.line(h1, { days: a.days.slice(-30), height: 230 });

    const s2 = section('消耗最高的 10 次会话', '按 Credits 排序');
    s2.appendChild(detailTable(a.top, ['ts', 'client', 'op', 'tier', 'billType', 'durationMin', 'credits', 'cost']));
    body.appendChild(s2);
  }

  function renderHeatmap(body) {
    const days = heatmapDays();
    if (!days.length) { body.appendChild(el('div', 'quc-empty', '暂无数据。用「采集 → 自动采集」把时间范围切到 30 天 / 上月，多攒几天。')); return; }
    const s = section('Credits 消耗热力图', '近一年每日分布 · 官方同款布局 · 空格 = 当天没有已采集数据');
    const host = el('div'); s.appendChild(host); body.appendChild(s);
    QUC.charts.heatmap(host, days, { span: 365, metric: 'credits' });

    const s2 = section('参考费用热力图', '同样的格子，数值换成当天等值市场费用');
    const host2 = el('div'); s2.appendChild(host2); body.appendChild(s2);
    QUC.charts.heatmap(host2, days, { span: 365, metric: 'cost' });

    const s3 = section('活跃统计');
    const kv = el('div', 'quc-kv');
    const stats = QUC.aggregate(state.records);
    const maxDay = stats.days.slice().sort((x, y) => y.credits - x.credits)[0];
    const withData = days.filter((d) => d.credits > 0).length;
    [['已采集天数', String(days.length)], ['有消耗天数', String(withData)],
     ['单日最高 Credits', maxDay ? QUC.fmt.credits(maxDay.credits) + '（' + maxDay.dateKey + '）' : '-'],
     ['日均 Credits', withData ? QUC.fmt.credits(stats.totals.credits / withData) : '-'],
     ['日均参考费用', withData ? QUC.fmt.money(stats.totals.cost / withData) : '-']]
      .forEach(([k, v]) => { kv.appendChild(el('div', 'kk', k)); const d = el('div', 'vv', v); kv.appendChild(d); });
    s3.appendChild(kv);
    body.appendChild(s3);
  }

  function renderTrend(body) {
    const recs = filtered();
    if (!recs.length) return body.appendChild(el('div', 'quc-empty', '当前范围没有数据。'));
    const days = dayMap(recs);
    const s1 = section('每日消耗曲线', 'Credits 实线+面积（左轴）· 参考费用虚线（右轴）· 悬停看当天明细');
    const h1 = el('div'); s1.appendChild(h1); body.appendChild(s1);
    QUC.charts.line(h1, { days, height: 290 });

    const s2 = section('累计消耗曲线', '看「这个周期已经烧了多少」');
    const h2 = el('div'); s2.appendChild(h2); body.appendChild(s2);
    let c1 = 0, c2 = 0;
    QUC.charts.line(h2, { days: days.map((d) => { c1 += d.credits; c2 += d.cost; return { dateKey: d.dateKey, credits: c1, cost: c2, billed: 0, n: d.n, dur: d.dur }; }), height: 250 });

    const s3 = section('7 日滚动平均', '抹掉单日毛刺，判断趋势是否在上行');
    const h3 = el('div'); s3.appendChild(h3); body.appendChild(s3);
    QUC.charts.line(h3, { days: days.map((d, i) => { const w = days.slice(Math.max(0, i - 6), i + 1); return { dateKey: d.dateKey, credits: w.reduce((a, b) => a + b.credits, 0) / w.length, cost: w.reduce((a, b) => a + b.cost, 0) / w.length, billed: 0, n: d.n, dur: d.dur }; }), height: 250 });
  }

  function renderDist(body) {
    const recs = filtered();
    if (!recs.length) return body.appendChild(el('div', 'quc-empty', '当前范围没有数据。'));
    const a = QUC.aggregate(recs);
    const mk = (title, hint, list) => {
      const s = section(title, hint);
      const h = el('div'); s.appendChild(h);
      QUC.charts.bars(h, list, { top: 10 });
      return s;
    };
    const row = el('div', 'quc-row');
    row.appendChild(mk('按客户端', 'Qoder / CLI / JetBrains 等入口占比', a.byClient));
    row.appendChild(mk('按模型分级', '经济 / 性能 / 极致 档位', a.byTier));
    body.appendChild(row);
    const row2 = el('div', 'quc-row');
    row2.appendChild(mk('按操作', '智能体、对话、补全等类型', a.byOp));
    row2.appendChild(mk('按计费类型', '未计费 / 已计费', a.byBill));
    body.appendChild(row2);

    const s3 = section('按时段分布 0–23 点', '哪个时间段最费 Credits');
    const h3 = el('div'); s3.appendChild(h3); body.appendChild(s3);
    const hours = [];
    for (let i = 0; i < 24; i++) {
      const k = String(i).padStart(2, '0');
      hours.push(a.byHour.find((x) => x.name === k) || { name: k, credits: 0, cost: 0, n: 0 });
    }
    QUC.charts.columns(h3, hours, { metric: 'credits', height: 240, labelFn: (it) => it.name });

    const s4 = section('单日消耗 Top 15', '最舍得花钱的那些天');
    const h4 = el('div'); s4.appendChild(h4); body.appendChild(s4);
    QUC.charts.columns(h4, a.days.slice().sort((x, y) => y.credits - x.credits).slice(0, 15).reverse(), { metric: 'credits', height: 230, labelFn: (it) => it.dateKey.slice(5) });
  }

  const COLS = {
    ts: '时间', client: '客户端', op: '操作', tier: '分级', billType: '类型',
    durationMin: '时长′', credits: 'Credits', creditsBilled: '已计费Cr', cost: '参考费用', costBilled: '已计费$'
  };
  const NUMK = ['credits', 'cost', 'durationMin', 'creditsBilled', 'costBilled'];

  function detailTable(recs, cols) {
    const tb = el('table', 'quc-tb');
    const hr = el('tr');
    cols.forEach((c) => {
      const th = el('th', NUMK.includes(c) ? 'num' : null, COLS[c] + (state.sortKey === c ? (state.sortDesc ? ' ↓' : ' ↑') : ''));
      th.addEventListener('click', () => {
        if (state.sortKey === c) state.sortDesc = !state.sortDesc; else { state.sortKey = c; state.sortDesc = true; }
        render();
      });
      hr.appendChild(th);
    });
    const thead = el('thead'); thead.appendChild(hr); tb.appendChild(thead);
    const tbody = el('tbody');
    for (const r of recs) {
      const tr = el('tr');
      for (const c of cols) {
        let v = r[c];
        if (c === 'ts') v = QUC.fmt.dt(r.ts);
        else if (c === 'cost' || c === 'costBilled') v = QUC.fmt.money(v);
        else if (c === 'credits' || c === 'creditsBilled') v = QUC.fmt.credits(v);
        else if (c === 'durationMin') v = v == null ? '-' : v;
        tr.appendChild(el('td', NUMK.includes(c) ? 'num' : null, v == null ? '' : String(v)));
      }
      tbody.appendChild(tr);
    }
    tb.appendChild(tbody);
    return tb;
  }

  function renderDetail(body) {
    const recs = filtered().slice().sort((a, b) => {
      const k = state.sortKey, d = state.sortDesc ? -1 : 1;
      const av = a[k] == null ? -Infinity : a[k], bv = b[k] == null ? -Infinity : b[k];
      return av < bv ? -d : av > bv ? d : 0;
    });
    if (!recs.length) return body.appendChild(el('div', 'quc-empty', '当前范围没有数据。'));
    const s = section('明细 ' + recs.length + ' 条', '点表头排序 · 页面显示前 800 条，导出 CSV 拿全部');
    body.appendChild(s);
    s.appendChild(detailTable(recs.slice(0, 800), ['ts', 'client', 'op', 'tier', 'billType', 'durationMin', 'credits', 'creditsBilled', 'cost', 'costBilled']));
  }

  let lastPageState = null;

  async function waitTableChange(prevSig) {
    for (let k = 0; k < 34; k++) {
      await QUC.wait(300);
      const sig = QUC.scrape.records().records.map((r) => r.id).join('#');
      if (sig && sig !== prevSig) return true;
    }
    return false;
  }

  async function collectPages(maxPages) {
    const cap = maxPages || 200;
    let added = 0, seen = 0;
    for (let page = 1; page <= cap; page++) {
      await QUC.waitForSettle(450, 6000);
      const res = QUC.scrape.records();
      if (!res.records.length) { log('第 ' + page + ' 页未解析到明细行（模式 ' + res.mode + '）'); break; }
      const sig = res.records.map((r) => r.id).join('#');
      const n = await QUC.store.merge(res.records);
      added += n; seen += res.records.length;
      const st = QUC.scrape.pageState();
      lastPageState = st;
      log('第 ' + (st.current || page) + ' 页：解析 ' + res.records.length + ' 条（' + res.mode + '），新增 ' + n +
        (st.totalRows ? ' ／ 页面共 ' + st.totalRows + ' 項' + (st.pages ? '（' + st.pages + ' 页 × ' + st.pageSize + ' 条）' : '') : ''));
      if (st.pages && st.current >= st.pages) { log('已到最后一页 ' + st.current + '/' + st.pages); break; }
      const next = QUC.scrape.nextPageButton();
      if (!next) {
        if (st.totalRows && seen >= st.totalRows) break;
        log('没找到可点击的「下一页」，停止（已见 ' + seen + ' / 共 ' + (st.totalRows || '?') + '）');
        break;
      }
      QUC.clickEl(next);
      if (!(await waitTableChange(sig))) { log('点击下一页后表格未变化，停止'); break; }
    }
    if (lastPageState && lastPageState.totalRows && seen < lastPageState.totalRows) {
      log('⚠ 本范围抓到 ' + seen + ' 条，页面显示共 ' + lastPageState.totalRows + ' 項，可能漏了 ' + (lastPageState.totalRows - seen) + ' 条');
    }
    return added;
  }

  async function grabCurrentPage() {
    const res = QUC.scrape.records();
    if (!res.records.length) { log('当前页没解析到明细 → 试试「接口抓包」标签从 JSON 导入'); return 0; }
    const n = await QUC.store.merge(res.records);
    log('抓取当前页：解析 ' + res.records.length + ' 条（' + res.mode + '），新增 ' + n);
    return n;
  }

  async function autoCollect() {
    if (state.busy) return;
    state.busy = true;
    setBusy(true);
    try {
      log('开始自动采集…');
      const ok = await QUC.scrape.setPageSizeToMax();
      log(ok ? '每页条数已设为最大' : '未能自动改每页条数，按当前值继续');
      const presets = QUC.scrape.rangePresets();
      log('页面可用时间范围：' + (presets.join(' / ') || '未识别'));
      for (const p of presets) {
        if (!QUC.scrape.pickRangePreset(p)) { log('无法点击「' + p + '」，跳过'); continue; }
        await QUC.waitForSettle(800, 8000);
        log('切换时间范围：' + p);
        log('「' + p + '」新增 ' + (await collectPages()) + ' 条');
      }
      await reload();
      render();
      log('采集结束，本地共 ' + state.records.length + ' 条');
    } catch (e) {
      log('采集出错：' + (e && e.message ? e.message : e));
    } finally {
      state.busy = false;
      setBusy(false);
    }
  }
  function setBusy(on) {
    if (els.btnAuto) els.btnAuto.disabled = on;
    if (els.btnAuto2) els.btnAuto2.disabled = on;
  }

  function renderCollect(body) {
    const s0 = section('本地数据集', '每次抓到的明细按「时间+数值」去重后累积在浏览器本地，越用越全');
    const kv = el('div', 'quc-kv');
    const days = heatmapDays();
    const span = days.length ? days[0].dateKey + ' ~ ' + days[days.length - 1].dateKey : '（空）';
    [['已存储记录', QUC.fmt.int(state.records.length) + ' 条'], ['日期跨度', span],
     ['有消耗天数', String(days.filter((d) => d.credits > 0).length)],
     ['来源', state.records.filter((r) => r.src === 'api').length + ' 接口 / ' + state.records.filter((r) => r.src !== 'api').length + ' 表格'],
     ['最近一次分页', lastPageState ? ('第 ' + lastPageState.current + (lastPageState.pages ? ' / ' + lastPageState.pages : ' ?') + ' 页 · 共 ' + (lastPageState.totalRows || '?') + ' 項 · 每页 ' + (lastPageState.pageSize || '?') + ' 条') : '尚未采集'],
     ['是否漏页', lastPageState && lastPageState.totalRows ? (state.records.length >= lastPageState.totalRows ? '本地 ' + state.records.length + ' ≥ 页面 ' + lastPageState.totalRows + ' ✓' : '⚠ 本地 ' + state.records.length + ' < 页面 ' + lastPageState.totalRows) : '—']]
      .forEach(([k, v]) => { kv.appendChild(el('div', 'kk', k)); kv.appendChild(el('div', 'vv', v)); });
    s0.appendChild(kv);
    body.appendChild(s0);

    const s1 = section('操作');
    const row = el('div', 'quc-btns');
    const mkBtn = (label, fn, cls) => { const b = el('button', 'quc-btn' + (cls ? ' ' + cls : ''), label); b.addEventListener('click', fn); return b; };
    row.appendChild(mkBtn('抓取当前页', async () => { await grabCurrentPage(); await reload(); render(); }));
    els.btnAuto = mkBtn('自动采集 · 遍历范围+翻页', autoCollect, 'pri');
    row.appendChild(els.btnAuto);
    row.appendChild(mkBtn('翻完当前范围', async () => { if (state.busy) return; state.busy = true; setBusy(true); await collectPages(); await reload(); render(); state.busy = false; setBusy(false); }));
    row.appendChild(mkBtn('每页设为最大', async () => { log(await QUC.scrape.setPageSizeToMax() ? '已设为最大' : '未找到每页条数下拉'); }));
    row.appendChild(mkBtn('从接口数据导入', async () => { log('接口导入新增 ' + (await importFromApi()) + ' 条'); await reload(); render(); }));
    row.appendChild(mkBtn('导出 CSV', exportCsv));
    row.appendChild(mkBtn('导出 JSON', exportJson));
    const del = mkBtn('清空本地数据', async () => { await QUC.store.clear(); state.records = []; log('已清空'); render(); }, 'danger');
    row.appendChild(del);
    s1.appendChild(row);
    const hint = el('p', 'hint', '官方页面一次只显示所选时间范围。想要一整年的热力图，就多点几次「自动采集」，或在页面上手动把日期区间往前拖，插件每次都会把新数据并入本地库。');
    hint.style.marginTop = '11px';
    s1.appendChild(hint);
    body.appendChild(s1);

    const s2 = section('采集日志');
    els.log = el('div', 'quc-log');
    els.log.textContent = state.logs.join('\n');
    s2.appendChild(els.log);
    body.appendChild(s2);
  }

  function renderApi(body) {
    const s = section('接口旁听', '只读监听页面自己发出的请求；表格解析不准时，这里是最可靠的数据源');
    body.appendChild(s);
    const kv = el('div', 'quc-kv');
    [['捕获响应', state.apiHits.length + ' 个'],
     ['最近一次', state.apiHits.length ? new Date(state.apiHits[state.apiHits.length - 1].at).toLocaleString('zh-CN', { hour12: false }) : '-']]
      .forEach(([k, v]) => { kv.appendChild(el('div', 'kk', k)); kv.appendChild(el('div', 'vv', v)); });
    s.appendChild(kv);
    if (!state.apiHits.length) { s.appendChild(el('p', 'hint', '还没捕获到请求。刷新用量页或切换时间范围，插件就能听到接口。')); return; }
    for (const hit of state.apiHits.slice(-8).reverse()) {
      const one = section(hit.url.slice(0, 150));
      const ex = QUC.extractFromJson(hit.json);
      one.appendChild(el('p', 'hint', '可识别明细 ' + ex.records.length + ' 条' + (ex.array ? ' · 候选数组长度 ' + ex.array.length : ' · 未找到含 credits+time 的数组')));
      one.appendChild(el('pre', 'quc-pre', JSON.stringify(ex.array ? ex.array.slice(0, 3) : hit.json, null, 2).slice(0, 4000)));
      body.appendChild(one);
    }
  }

  async function importFromApi() {
    let added = 0;
    for (const hit of state.apiHits) {
      const ex = QUC.extractFromJson(hit.json);
      if (ex.records.length) added += await QUC.store.merge(ex.records);
    }
    return added;
  }

  function download(name, text, mime) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: mime }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  function exportCsv() { download('qoder-usage-' + QUC.dateKey(new Date()) + '.csv', QUC.toCSV(filtered()), 'text/csv;charset=utf-8'); log('已导出 CSV'); }
  function exportJson() { download('qoder-usage.json', JSON.stringify(filtered(), null, 2), 'application/json'); log('已导出 JSON'); }

  // ---------------- 指示器动画 ----------------
  function moveIndicators() {
    if (!state.open) return;
    const seg = els.seg;
    const on = seg.querySelector('button.on');
    if (on) {
      els.segInd.style.left = on.offsetLeft + 'px';
      els.segInd.style.width = on.offsetWidth + 'px';
    }
    const tab = els.nav.querySelector('.quc-tab.on');
    if (tab) {
      els.underline.style.left = tab.offsetLeft + 'px';
      els.underline.style.width = tab.offsetWidth + 'px';
    }
  }

  function render() {
    if (!state.open) { renderHud(); return; }
    els.body.innerHTML = '';
    els.log = null;
    for (const t of TABS) els.nav.querySelector('[data-tab="' + t[0] + '"]').classList.toggle('on', t[0] === state.tab);
    els.count.textContent = state.records.length + ' records · ' + filtered().length + ' in range';
    try {
      if (state.tab === 'overview') renderOverview(els.body);
      else if (state.tab === 'heatmap') renderHeatmap(els.body);
      else if (state.tab === 'trend') renderTrend(els.body);
      else if (state.tab === 'dist') renderDist(els.body);
      else if (state.tab === 'detail') renderDetail(els.body);
      else if (state.tab === 'collect') renderCollect(els.body);
      else renderApi(els.body);
    } catch (e) {
      els.body.appendChild(el('div', 'quc-empty', '渲染出错：' + (e && e.message ? e.message : e)));
      log('渲染出错：' + (e && e.stack ? e.stack.split('\n')[0] : e));
    }
    renderHud();
    requestAnimationFrame(moveIndicators);
  }
  QUC.renderPanel = render;

  async function reload() { state.records = await QUC.store.load(); }
  QUC.reloadRecords = reload;

  function applyTheme(name) {
    state.theme = name;
    root.querySelector('.quc-root').dataset.theme = name;
    QUC.charts.setTheme(name);
    QUC.store.setMeta({ theme: name });
    lastQuotaSync = 0;
    render();
  }

  function build() {
    const hostEl = document.createElement('div');
    hostEl.id = 'quc-root';
    hostEl.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;z-index:2147483647;pointer-events:none';
    document.documentElement.appendChild(hostEl);
    root = hostEl.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = CSS;
    root.appendChild(style);

    const shell = el('div', 'quc-root');
    shell.dataset.theme = 'dark';
    root.appendChild(shell);

    // 唤起条
    const pill = el('div', 'quc-pill');
    pill.appendChild(el('div', 'dot'));
    pill.appendChild(el('div', 'vt', 'USAGE'));
    pill.addEventListener('click', () => toggle());
    shell.appendChild(pill);
    els.pill = pill;

    // mini HUD
    const hud = el('div', 'quc-hud quc-glass');
    const top = el('div', 'top');
    top.appendChild(el('div', 'lg'));
    top.appendChild(el('div', 'ttl', 'Credits 今日'));
    const exp = el('div', 'exp', '⤢');
    exp.title = '展开完整面板';
    exp.addEventListener('click', () => toggle(true));
    top.appendChild(exp);
    hud.appendChild(top);
    const bigWrap = el('div');
    els.hudBig = el('span', null, '0');
    els.hudBig.style.cssText = 'font-family:var(--mono);font-size:31px;font-weight:700;letter-spacing:-1.4px;background:var(--grad);-webkit-background-clip:text;background-clip:text;color:transparent';
    bigWrap.appendChild(els.hudBig);
    bigWrap.appendChild(el('span', 'unit', 'CR'));
    hud.appendChild(bigWrap);
    const row1 = el('div', 'row');
    els.hudCost = el('span', null, '$0.00');
    row1.appendChild(els.hudCost);
    els.hudDelta = el('span', 'chip', '—');
    row1.appendChild(els.hudDelta);
    hud.appendChild(row1);
    els.hudSpark = el('div', 'spark');
    hud.appendChild(els.hudSpark);
    const quota = el('div', 'quota');
    const qt = el('div', 'qt');
    els.hudQLabel = el('span', null, '套餐');
    els.hudQLabel.style.cssText = 'font-weight:600;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
    els.hudQVal = el('b', '0 / 0');
    els.hudQVal.style.whiteSpace = 'nowrap';
    els.hudQRemain = el('span', 'r', '—');
    els.hudQRemain.style.whiteSpace = 'nowrap';
    qt.appendChild(els.hudQLabel); qt.appendChild(els.hudQVal); qt.appendChild(els.hudQRemain);
    quota.appendChild(qt);
    const qTrack = el('div', 'track');
    els.hudQFill = el('div', 'fill');
    els.hudQFill.style.width = '2%';
    qTrack.appendChild(els.hudQFill);
    quota.appendChild(qTrack);
    hud.appendChild(quota);
    els.hudQuota = quota;
    const foot = el('div', 'foot');
    const f1 = el('div'); f1.appendChild(el('div', null, '本月 Cr')); els.hudMonth = el('b', '0'); f1.appendChild(els.hudMonth);
    const f2 = el('div'); f2.appendChild(el('div', null, '本月价值')); els.hudMcost = el('b', '$0.00'); f2.appendChild(els.hudMcost);
    const f3 = el('div'); f3.appendChild(el('div', null, '本月会话')); els.hudN = el('b', '0'); f3.appendChild(els.hudN);
    foot.appendChild(f1); foot.appendChild(f2); foot.appendChild(f3);
    hud.appendChild(foot);
    hud.addEventListener('click', (e) => { if (e.target === exp) return; toggle(true); });
    shell.appendChild(hud);
    els.hud = hud;

    // 主面板
    const panel = el('div', 'quc-panel quc-glass');
    panel.style.display = 'none';

    const head = el('div', 'quc-head');
    head.appendChild(el('div', 'quc-mark'));
    const titles = el('div');
    titles.appendChild(el('h1', null, 'Qoder Credits 用量分析'));
    els.count = el('div', 'sub', '');
    titles.appendChild(els.count);
    head.appendChild(titles);
    head.appendChild(el('div', 'quc-spacer'));
    const themeBtn = el('button', 'quc-btn', '◐ 深色');
    themeBtn.addEventListener('click', () => applyTheme(state.theme === 'dark' ? 'light' : 'dark'));
    head.appendChild(themeBtn);
    const btnClose = el('button', 'quc-btn', '收起 ▾');
    btnClose.addEventListener('click', () => toggle(false));
    head.appendChild(btnClose);
    panel.appendChild(head);

    const bar = el('div', 'quc-toolbar');
    bar.appendChild(el('div', 'quc-lbl', '时间范围'));
    const seg = el('div', 'quc-seg');
    els.segInd = el('div', 'ind');
    seg.appendChild(els.segInd);
    RANGES.forEach(([v, t]) => {
      const b = el('button', null, t);
      b.dataset.range = v;
      if (v === state.range) b.classList.add('on');
      b.addEventListener('click', () => {
        state.range = v;
        for (const x of seg.querySelectorAll('button')) x.classList.toggle('on', x.dataset.range === v);
        moveIndicators();
        render();
      });
      seg.appendChild(b);
    });
    els.seg = seg;
    bar.appendChild(seg);
    bar.appendChild(el('div', 'quc-spacer'));
    const b1 = el('button', 'quc-btn pri', '抓取当前页');
    b1.addEventListener('click', async () => { await grabCurrentPage(); await reload(); render(); });
    bar.appendChild(b1);
    els.btnAuto2 = el('button', 'quc-btn', '自动采集');
    els.btnAuto2.addEventListener('click', autoCollect);
    bar.appendChild(els.btnAuto2);
    const b3 = el('button', 'quc-btn', '导出 CSV');
    b3.addEventListener('click', exportCsv);
    bar.appendChild(b3);
    const b4 = el('button', 'quc-btn', '刷新');
    b4.addEventListener('click', async () => { await reload(); lastQuotaSync = 0; syncQuota(true); render(); });
    bar.appendChild(b4);
    els.btnPin = el('button', 'quc-btn', '');
    els.btnPin.title = '把「我的用量」增强卡插进官方用量页的配额卡区（不改动页面其它部分）';
    els.btnPin.addEventListener('click', () => {
      state.pageCard = !state.pageCard;
      updatePinBtn();
      if (state.pageCard) { lastQuotaSync = 0; syncQuota(true); }
      else unmountPageCard();
      QUC.store.setMeta({ pageCard: state.pageCard });
      log(state.pageCard ? '已把用量卡钉进官方页面' : '已从官方页面移除用量卡');
    });
    bar.appendChild(els.btnPin);
    updatePinBtn();
    panel.appendChild(bar);

    const nav = el('div', 'quc-tabs');
    TABS.forEach(([k, t]) => {
      const d = el('div', 'quc-tab', t);
      d.dataset.tab = k;
      if (k === state.tab) d.classList.add('on');
      d.addEventListener('click', () => { state.tab = k; render(); });
      nav.appendChild(d);
    });
    els.underline = el('div', 'quc-underline');
    nav.appendChild(els.underline);
    panel.appendChild(nav);
    els.nav = nav;

    els.body = el('div', 'quc-body');
    panel.appendChild(els.body);
    shell.appendChild(panel);
    els.panel = panel;
  }

  function updatePinBtn() {
    if (!els.btnPin) return;
    const on = !!state.pageCard;
    els.btnPin.textContent = on ? '📌 已钉官方页' : '钉到官方页';
    els.btnPin.style.borderColor = on ? 'var(--a1)' : '';
    els.btnPin.style.color = on ? 'var(--a1)' : '';
  }

  function toggle(force) {
    state.open = force === undefined ? !state.open : force;
    els.panel.style.display = state.open ? 'flex' : 'none';
    els.hud.style.display = state.open || !state.hud ? 'none' : 'block';
    els.pill.style.display = state.open ? 'none' : 'flex';
    if (state.open) render();
    else renderHud();
  }

  QUC.panel = {
    async mount() {
      if (root) return;
      const meta = await QUC.store.getMeta();
      state.hud = meta.hud !== false;
      state.pageCard = meta.pageCard !== false;
      if (meta.quotaCeil && meta.quotaCeil.mode) state.quotaCeil = meta.quotaCeil;
      build();
      if (meta.theme) applyTheme(meta.theme); else QUC.charts.setTheme('dark');
      await reload();
      root.querySelector('.quc-root').dataset.theme = state.theme;
      QUC.charts.setTheme(state.theme);
      window.__QUC_READY__ = true;
      log('面板已就绪，本地 ' + state.records.length + ' 条');
      lastQuotaSync = 0; syncQuota(true); updatePinBtn();
      const n = await grabCurrentPage();
      if (n) { await reload(); log('自动抓取当前页新增 ' + n + ' 条'); renderHud(); }
    },
    open: () => toggle(true),
    toggle: (v) => toggle(v),
    renderHud,
    setTheme: applyTheme,
    syncQuota: (force) => syncQuota(force),
    quota: () => state.quota,
    setCeil: applyCeil,
    ceil: () => state.quotaCeil,
    onPageCard: (on) => { state.pageCard = !!on; updatePinBtn(); if (on) { lastQuotaSync = 0; syncQuota(true); } else unmountPageCard(); },
    onApiHit: () => { if (state.open && state.tab === 'api') render(); }
  };
})();
