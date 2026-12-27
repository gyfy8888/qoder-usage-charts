// 纯 SVG 图表（无外部依赖，可在扩展 Shadow DOM 内直接渲染），配色跟随 QUC.chartTheme。
(function () {
  const QUC = (globalThis.QUC = globalThis.QUC || {});
  const NS = 'http://www.w3.org/2000/svg';

  const THEMES = {
    dark: {
      grid: 'rgba(255,255,255,.07)', axis: 'rgba(255,255,255,.16)',
      text: 'rgba(226,236,247,.55)', textStrong: 'rgba(232,240,250,.92)',
      a1: '#2ee6b6', a2: '#4aa8ff', a3: '#b47cff',
      empty: 'rgba(255,255,255,.05)', cell: 'rgba(255,255,255,.05)',
      heat: ['rgba(255,255,255,.055)', 'rgba(46,230,182,.18)', 'rgba(46,230,182,.36)',
        'rgba(58,214,196,.6)', 'rgba(74,168,255,.78)', 'rgba(154,126,255,.95)'],
      heatStroke: 'rgba(255,255,255,.06)', today: '#2ee6b6', glow: 0.85
    },
    light: {
      grid: 'rgba(15,23,42,.08)', axis: 'rgba(15,23,42,.2)',
      text: 'rgba(51,65,85,.6)', textStrong: 'rgba(15,23,42,.88)',
      a1: '#0ea77a', a2: '#2f6fed', a3: '#7c4dff',
      empty: 'rgba(15,23,42,.05)', cell: 'rgba(15,23,42,.05)',
      heat: ['rgba(15,23,42,.06)', '#c8f0e2', '#8fe3c4', '#3fcbab', '#2f8ff2', '#6b46ff'],
      heatStroke: 'rgba(255,255,255,.7)', today: '#0ea77a', glow: 0.4
    }
  };

  const C = (QUC.chartTheme = Object.assign({}, THEMES.dark));
  QUC.charts = {};
  QUC.charts.setTheme = function (name) {
    Object.assign(C, THEMES[name] || THEMES.dark);
    C.name = name;
  };
  QUC.charts.setTheme('dark');

  let uid = 0;
  function s(name, attrs, parent) {
    const el = document.createElementNS(NS, name);
    if (attrs) for (const k in attrs) el.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(el);
    return el;
  }
  function txt(parent, x, y, str, attrs) {
    const t = s('text', Object.assign({ x, y, fill: C.text, 'font-size': 11, 'letter-spacing': '.2' }, attrs || {}), parent);
    t.textContent = str;
    return t;
  }
  function niceMax(v) {
    if (!isFinite(v) || v <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / p;
    const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
    return step * p;
  }
  function tipFor(host) {
    let tip = host.querySelector(':scope > .quc-tip');
    if (!tip) {
      tip = document.createElement('div');
      tip.className = 'quc-tip';
      host.style.position = 'relative';
      host.appendChild(tip);
    }
    return tip;
  }
  function showTip(host, evt, html) {
    const tip = tipFor(host);
    tip.innerHTML = html;
    tip.style.display = 'block';
    const r = host.getBoundingClientRect();
    let x = evt.clientX - r.left + 14;
    let y = evt.clientY - r.top + 14;
    x = Math.min(x, Math.max(4, r.width - tip.offsetWidth - 10));
    y = Math.min(y, Math.max(4, r.height - tip.offsetHeight - 10));
    tip.style.left = x + 'px';
    tip.style.top = y + 'px';
  }
  function hideTip(host) {
    const tip = host.querySelector(':scope > .quc-tip');
    if (tip) tip.style.display = 'none';
  }
  function clear(host) {
    host.innerHTML = '';
    const wrap = document.createElement('div');
    wrap.className = 'quc-chartwrap';
    host.appendChild(wrap);
    return wrap;
  }
  function emptyNote(host, msg) {
    host.innerHTML = '';
    const d = document.createElement('div');
    d.className = 'quc-empty';
    d.textContent = msg || '暂无数据，请先在「采集」里抓取页面。';
    host.appendChild(d);
  }
  // 发光滤镜 + 渐变，让线条和柱子有“霓虹”感
  function fx(svg) {
    const id = ++uid;
    const defs = s('defs', null, svg);
    const f = s('filter', { id: 'g' + id, x: '-30%', y: '-60%', width: '160%', height: '260%' }, defs);
    s('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: 2.6, result: 'b' }, f);
    const m = s('feMerge', null, f);
    s('feMergeNode', { in: 'b' }, m);
    s('feMergeNode', { in: 'SourceGraphic' }, m);
    return { id, defs, glow: 'url(#g' + id + ')' };
  }
  function grad(defs, id, c1, c2, vertical) {
    const g = s('linearGradient', { id, x1: vertical ? 0 : 0, y1: 0, x2: vertical ? 0 : 1, y2: vertical ? 1 : 0 }, defs);
    s('stop', { offset: '0%', 'stop-color': c1 }, g);
    s('stop', { offset: '100%', 'stop-color': c2 }, g);
    return 'url(#' + id + ')';
  }
  const fmtDay = (key) => { const p = key.split('-'); return (p[1] * 1) + '/' + (p[2] * 1); };

  // ---------- 热力图 ----------
  QUC.charts.heatmap = function (host, days, opts) {
    opts = opts || {};
    const metric = opts.metric || 'credits';
    const span = opts.span || 365;
    const byKey = new Map(days.map((d) => [d.dateKey, d]));
    if (!days.length) return emptyNote(host);

    const today = QUC.startOfDay(new Date());
    const start = new Date(today);
    start.setDate(start.getDate() - (span - 1));
    while (start.getDay() !== 0) start.setDate(start.getDate() - 1);

    const cells = [];
    const cur = new Date(start);
    while (cur <= today) {
      const key = QUC.dateKey(cur);
      const d = byKey.get(key);
      cells.push({ key, dow: cur.getDay(), date: new Date(cur), v: d ? d[metric] : 0, n: d ? d.n : 0, day: d });
      cur.setDate(cur.getDate() + 1);
    }
    const weeks = [];
    let col = [];
    for (const c of cells) {
      if (c.dow === 0 && col.length) { weeks.push(col); col = []; }
      col.push(c);
    }
    if (col.length) weeks.push(col);

    const vals = cells.map((c) => c.v).filter((v) => v > 0).sort((a, b) => a - b);
    const q = (p) => (vals.length ? vals[Math.min(vals.length - 1, Math.floor(vals.length * p))] : 1);
    const thresholds = [q(0.2), q(0.4), q(0.6), q(0.85)];
    const level = (v) => (v <= 0 ? 0 : v <= thresholds[0] ? 1 : v <= thresholds[1] ? 2 : v <= thresholds[2] ? 3 : v <= thresholds[3] ? 4 : 5);

    const cell = 13, gap = 4, left = 28, top = 20;
    const w = left + weeks.length * (cell + gap) + 12;
    const h = top + 7 * (cell + gap) + 36;
    const box = clear(host);
    const svg = s('svg', { width: w, height: h, viewBox: `0 0 ${w} ${h}`, class: 'quc-svg' }, box);
    const F = fx(svg);

    const MON = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'];
    let lastMonth = -1;
    weeks.forEach((wk, i) => {
      const m = wk[0].date.getMonth();
      if (m !== lastMonth && i < weeks.length - 1) {
        txt(svg, left + i * (cell + gap), 13, MON[m], { 'font-size': 9.5, 'letter-spacing': '.6' });
        lastMonth = m;
      }
    });
    [1, 3, 5].forEach((dow) => txt(svg, 0, top + dow * (cell + gap) + cell - 2, ['日', '一', '二', '三', '四', '五', '六'][dow], { 'font-size': 9.5 }));

    weeks.forEach((wk, i) => {
      wk.forEach((c) => {
        const y = top + c.dow * (cell + gap);
        const x = left + i * (cell + gap);
        const lv = level(c.v);
        const r = s('rect', {
          x, y, width: cell, height: cell, rx: 3,
          fill: C.heat[lv], stroke: c.key === QUC.dateKey(today) ? C.today : C.heatStroke,
          'stroke-width': c.key === QUC.dateKey(today) ? 1.4 : 0.6
        }, svg);
        if (lv >= 4) r.setAttribute('filter', F.glow);
        r.style.cursor = 'default';
        r.addEventListener('mousemove', (e) => {
          const d = c.day;
          showTip(host, e,
            '<b>' + c.key + '</b><br>Credits <b>' + QUC.fmt.credits(c.v) + '</b><br>参考费用 ' +
            QUC.fmt.money(d ? d.cost : 0) + '<br>会话 ' + (c.n || 0) + (c.n ? '' : '（无消耗）')
          );
        });
        r.addEventListener('mouseleave', () => hideTip(host));
      });
    });

    const lg = s('g', { transform: `translate(${left},${h - 17})` }, svg);
    txt(lg, 0, 9, '少', { 'font-size': 9.5 });
    C.heat.forEach((p, i) => s('rect', { x: 17 + i * (cell + 2), y: 0, width: cell, height: cell, rx: 3, fill: p, stroke: C.heatStroke, 'stroke-width': .6 }, lg));
    txt(lg, 17 + C.heat.length * (cell + 2) + 3, 9, '多', { 'font-size': 9.5 });
    txt(lg, 17 + C.heat.length * (cell + 2) + 24, 9,
      '分位 ' + QUC.fmt.credits(thresholds[0]) + ' · ' + QUC.fmt.credits(thresholds[2]) + ' · ' + QUC.fmt.credits(vals.length ? vals[vals.length - 1] : 0),
      { 'font-size': 9.5 });
  };

  // ---------- 趋势曲线（双轴） ----------
  QUC.charts.line = function (host, cfg) {
    const days = cfg.days || [];
    if (!days.length) return emptyNote(host);
    const W = cfg.width || 900, H = cfg.height || 260;
    const pad = { l: 58, r: 64, t: 22, b: 30 };
    const box = clear(host);
    const svg = s('svg', { width: '100%', height: H, viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', class: 'quc-svg' }, box);
    const F = fx(svg);
    const areaFill = grad(F.defs, 'ar' + F.id, C.a1, 'rgba(46,230,182,0)', true);

    const t0 = new Date(days[0].dateKey).getTime();
    const t1 = new Date(days[days.length - 1].dateKey).getTime();
    const span = Math.max(1, t1 - t0);
    const X = (t) => pad.l + ((t - t0) / span) * (W - pad.l - pad.r);
    const maxC = niceMax(Math.max.apply(null, days.map((d) => d.credits)));
    const maxM = niceMax(Math.max.apply(null, days.map((d) => d.cost)));
    const YC = (v) => H - pad.b - (v / maxC) * (H - pad.t - pad.b);
    const YM = (v) => H - pad.b - (v / maxM) * (H - pad.t - pad.b);

    for (let i = 0; i <= 4; i++) {
      const y = pad.t + (i / 4) * (H - pad.t - pad.b);
      s('line', { x1: pad.l, x2: W - pad.r, y1: y, y2: y, stroke: C.grid, 'stroke-width': 1, 'stroke-dasharray': i === 4 ? '0' : '2 4' }, svg);
      txt(svg, 4, y + 4, QUC.fmt.credits(maxC * (1 - i / 4)), { 'font-size': 9.5 });
      txt(svg, W - pad.r + 8, y + 4, QUC.fmt.money(maxM * (1 - i / 4)), { 'font-size': 9.5, fill: C.a2 });
    }
    const labelEvery = Math.max(1, Math.ceil(days.length / 12));
    days.forEach((d, i) => {
      if (i % labelEvery && i !== days.length - 1) return;
      txt(svg, X(new Date(d.dateKey).getTime()), H - 9, fmtDay(d.dateKey), { 'font-size': 9.5, 'text-anchor': 'middle' });
    });

    const ptsC = days.map((d) => [X(new Date(d.dateKey).getTime()), YC(d.credits)]);
    const ptsM = days.map((d) => [X(new Date(d.dateKey).getTime()), YM(d.cost)]);
    const path = (pts) => pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');

    if (ptsC.length) {
      s('path', { d: path(ptsC) + ` L ${ptsC[ptsC.length - 1][0]} ${H - pad.b} L ${ptsC[0][0]} ${H - pad.b} Z`, fill: areaFill, stroke: 'none', opacity: .55 }, svg);
      s('path', { d: path(ptsM), fill: 'none', stroke: C.a2, 'stroke-width': 1.4, 'stroke-dasharray': '5 4', opacity: .9, 'stroke-linejoin': 'round' }, svg);
      s('path', { d: path(ptsC), fill: 'none', stroke: C.a1, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', filter: F.glow, opacity: C.glow + 0.15 }, svg);
    }
    if (days.length <= 45) {
      days.forEach((d, i) => {
        s('circle', { cx: ptsC[i][0], cy: ptsC[i][1], r: 3.2, fill: 'rgba(8,12,20,.9)', stroke: C.a1, 'stroke-width': 1.8 }, svg);
      });
    }

    const guide = s('line', { y1: pad.t, y2: H - pad.b, stroke: C.a1, 'stroke-width': 1, 'stroke-dasharray': '3 3', opacity: 0 }, svg);
    const dot = s('circle', { r: 4.5, fill: C.a1, opacity: 0, filter: F.glow }, svg);
    const hit = s('rect', { x: pad.l, y: pad.t, width: W - pad.l - pad.r, height: H - pad.t - pad.b, fill: 'transparent' }, svg);
    hit.style.cursor = 'crosshair';
    hit.addEventListener('mousemove', (e) => {
      const r = svg.getBoundingClientRect();
      const px = ((e.clientX - r.left) / r.width) * W;
      let bi = 0, bd = Infinity;
      ptsC.forEach((p, i) => { const d = Math.abs(p[0] - px); if (d < bd) { bd = d; bi = i; } });
      const d = days[bi];
      guide.setAttribute('x1', ptsC[bi][0]); guide.setAttribute('x2', ptsC[bi][0]); guide.setAttribute('opacity', .7);
      dot.setAttribute('cx', ptsC[bi][0]); dot.setAttribute('cy', ptsC[bi][1]); dot.setAttribute('opacity', 1);
      showTip(host, e, '<b>' + d.dateKey + '</b><br>Credits <b>' + QUC.fmt.credits(d.credits) + '</b><br>参考费用 <b>' + QUC.fmt.money(d.cost) + '</b><br>实际计费 ' + QUC.fmt.money(d.billed) + '<br>会话 ' + d.n + ' · ' + QUC.fmt.credits(d.dur) + 'min');
    });
    hit.addEventListener('mouseleave', () => { guide.setAttribute('opacity', 0); dot.setAttribute('opacity', 0); hideTip(host); });

    const lg = s('g', { transform: `translate(${pad.l},12)` }, svg);
    s('line', { x1: 0, x2: 14, y1: 0, y2: 0, stroke: C.a1, 'stroke-width': 2, filter: F.glow }, lg);
    txt(lg, 20, 3.5, '每日 Credits（左轴）', { 'font-size': 10, fill: C.textStrong });
    s('line', { x1: 152, x2: 166, y1: 0, y2: 0, stroke: C.a2, 'stroke-width': 2, 'stroke-dasharray': '5 4' }, lg);
    txt(lg, 172, 3.5, '每日参考费用（右轴）', { 'font-size': 10, fill: C.textStrong });
  };

  // ---------- 横向条形图 ----------
  QUC.charts.bars = function (host, items, opts) {
    opts = opts || {};
    const list = (items || []).slice(0, opts.top || 8);
    if (!list.length) return emptyNote(host, opts.emptyText);
    const labelW = opts.labelW || 112, W = opts.width || 900;
    const rowH = 42, padT = 20, padR = 104;
    const H = padT + list.length * rowH + 24;
    const box = clear(host);
    const svg = s('svg', { width: '100%', height: H, viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', class: 'quc-svg' }, box);
    const F = fx(svg);
    const gA = grad(F.defs, 'b1' + F.id, C.a3, C.a1, false);
    const gB = grad(F.defs, 'b2' + F.id, 'rgba(74,168,255,.35)', C.a2, false);
    const area = W - labelW - padR;
    const maxC = niceMax(Math.max.apply(null, list.map((d) => d.credits)));
    const maxM = niceMax(Math.max.apply(null, list.map((d) => d.cost)));
    const totalC = list.reduce((a, b) => a + b.credits, 0);

    s('line', { x1: labelW, x2: labelW, y1: padT - 8, y2: H - 20, stroke: C.axis }, svg);
    list.forEach((it, i) => {
      const y = padT + i * rowH;
      txt(svg, 0, y + 17, it.name.length > 10 ? it.name.slice(0, 10) + '…' : it.name, { 'font-size': 11, fill: C.textStrong });
      const wc = Math.max(2, (it.credits / maxC) * area);
      const wm = Math.max(2, (it.cost / maxM) * area);
      s('rect', { x: labelW, y: y + 3, width: area, height: 12, rx: 6, fill: C.cell }, svg);
      s('rect', { x: labelW, y: y + 19, width: area, height: 12, rx: 6, fill: C.cell }, svg);
      const rc = s('rect', { x: labelW, y: y + 3, width: wc, height: 12, rx: 6, fill: gA }, svg);
      const rm = s('rect', { x: labelW, y: y + 19, width: wm, height: 12, rx: 6, fill: gB, opacity: .92 }, svg);
      txt(svg, labelW + wc + 7, y + 12.5, QUC.fmt.credits(it.credits) + ' Cr · ' + (totalC ? Math.round((it.credits / totalC) * 100) : 0) + '%', { 'font-size': 9.5 });
      txt(svg, labelW + wm + 7, y + 28.5, QUC.fmt.money(it.cost), { 'font-size': 9.5, fill: C.a2 });
      const hover = (e) => showTip(host, e, '<b>' + it.name + '</b><br>Credits ' + QUC.fmt.credits(it.credits) + '<br>参考费用 ' + QUC.fmt.money(it.cost) + '<br>实际计费 ' + QUC.fmt.money(it.billed) + '<br>会话 ' + it.n + '<br>时长 ' + QUC.fmt.credits(it.dur) + 'min');
      [rc, rm].forEach((r) => { r.addEventListener('mousemove', hover); r.addEventListener('mouseleave', () => hideTip(host)); r.style.cursor = 'default'; });
    });
    const lg = s('g', { transform: `translate(${labelW},${H - 6})` }, svg);
    s('rect', { x: 0, y: -8, width: 9, height: 9, rx: 2.5, fill: C.a1 }, lg);
    txt(lg, 13, 0, 'Credits', { 'font-size': 9.5 });
    s('rect', { x: 62, y: -8, width: 9, height: 9, rx: 2.5, fill: C.a2 }, lg);
    txt(lg, 75, 0, '参考费用', { 'font-size': 9.5 });
  };

  // ---------- 纵向柱状图 ----------
  QUC.charts.columns = function (host, items, opts) {
    opts = opts || {};
    const list = items || [];
    if (!list.length) return emptyNote(host, opts.emptyText);
    const W = opts.width || 900, H = opts.height || 220;
    const pad = { l: 50, r: 18, t: 18, b: 32 };
    const box = clear(host);
    const svg = s('svg', { width: '100%', height: H, viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', class: 'quc-svg' }, box);
    const F = fx(svg);
    const gA = grad(F.defs, 'c1' + F.id, C.a1, C.a3, true);
    const areaW = W - pad.l - pad.r, areaH = H - pad.t - pad.b;
    const key = opts.metric || 'credits';
    const max = niceMax(Math.max.apply(null, list.map((d) => d[key] || 0)));
    const bw = Math.max(4, Math.min(34, (areaW / list.length) * 0.62));
    const step = areaW / list.length;

    for (let i = 0; i <= 4; i++) {
      const y = pad.t + (i / 4) * areaH;
      s('line', { x1: pad.l, x2: W - pad.r, y1: y, y2: y, stroke: C.grid, 'stroke-dasharray': i === 4 ? '0' : '2 4' }, svg);
      txt(svg, 4, y + 4, QUC.fmt.credits(max * (1 - i / 4)), { 'font-size': 9.5 });
    }
    const labelEvery = Math.max(1, Math.ceil(list.length / 24));
    list.forEach((it, i) => {
      const v = it[key] || 0;
      const x = pad.l + i * step + (step - bw) / 2;
      const h = Math.max(v > 0 ? 3 : 0, (v / max) * areaH);
      const y = pad.t + areaH - h;
      const rect = s('rect', { x, y, width: bw, height: h, rx: 3, fill: gA, opacity: it.dim ? .4 : .95 }, svg);
      if (v > 0) s('rect', { x, y, width: bw, height: Math.min(3, h), rx: 1.5, fill: '#eafff8', opacity: .5, filter: F.glow }, svg);
      if (i % labelEvery === 0) txt(svg, x + bw / 2, H - 12, opts.labelFn ? opts.labelFn(it) : it.name, { 'font-size': 9.5, 'text-anchor': 'middle' });
      rect.addEventListener('mousemove', (e) => showTip(host, e, '<b>' + (opts.titleFn ? opts.titleFn(it) : it.name) + '</b><br>' + (opts.unit === 'money' ? QUC.fmt.money(v) : QUC.fmt.credits(v) + ' Credits') + (it.n ? '<br>会话 ' + it.n : '')));
      rect.addEventListener('mouseleave', () => hideTip(host));
      rect.style.cursor = 'default';
    });
    s('line', { x1: pad.l, x2: W - pad.r, y1: pad.t + areaH, y2: pad.t + areaH, stroke: C.axis }, svg);
  };

  // ---------- Sparkline（mini HUD 用） ----------
  QUC.charts.sparkline = function (host, values, opts) {
    opts = opts || {};
    const W = opts.width || 200, H = opts.height || 40;
    host.innerHTML = '';
    const svg = s('svg', { width: '100%', height: H, viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', class: 'quc-svg' }, host);
    if (!values || values.length < 2) return;
    const F = fx(svg);
    const gA = grad(F.defs, 'sp' + F.id, C.a1, 'rgba(46,230,182,0)', true);
    const max = Math.max.apply(null, values) || 1;
    const min = Math.min(0, Math.min.apply(null, values));
    const X = (i) => (i / (values.length - 1)) * W;
    const Y = (v) => H - 3 - ((v - min) / (max - min || 1)) * (H - 8);
    const pts = values.map((v, i) => [X(i), Y(v)]);
    const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    s('path', { d: d + ` L ${W} ${H} L 0 ${H} Z`, fill: gA, opacity: .5 }, svg);
    s('path', { d, fill: 'none', stroke: C.a1, 'stroke-width': 1.6, filter: F.glow, 'stroke-linejoin': 'round' }, svg);
    const last = pts[pts.length - 1];
    s('circle', { cx: last[0] - 1, cy: last[1], r: 2.4, fill: '#eafff8', filter: F.glow }, svg);
  };
})();
