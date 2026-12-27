// MAIN world：旁听页面自身的接口响应，拿到结构化 JSON（比解析 DOM 更准）。
// 只做只读监听，不修改任何请求。
(function () {
  if (window.__QUC_SNIFFER__) return;
  window.__QUC_SNIFFER__ = true;

  const MAX_BODIES = 40;
  const bodies = [];

  function looksInteresting(url) {
    return /usage|credit|record|bill|consum|quota|metric|stat|token|session|charge|cost|account/i.test(url);
  }

  function emit(url, json) {
    let size = 0;
    try { size = JSON.stringify(json).length; } catch (e) { return; }
    if (size > 4_000_000) return;
    const payload = { url: String(url).slice(0, 400), at: Date.now(), json: json };
    bodies.push(payload);
    if (bodies.length > MAX_BODIES) bodies.shift();
    window.__QUC_API_CACHE__ = bodies;
    try {
      document.dispatchEvent(new CustomEvent('quc:api', { detail: payload }));
    } catch (e) { /* 极端情况下 detail 含循环引用，忽略 */ }
  }

  function tryParse(text, url) {
    if (!text || text.length > 4_000_000) return;
    const t = text.trim();
    if (t[0] !== '{' && t[0] !== '[') return;
    try { emit(url, JSON.parse(t)); } catch (e) { /* 非 JSON */ }
  }

  const origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = function () {
      const args = arguments;
      const reqUrl = (function () {
        try {
          const first = args[0];
          return typeof first === 'string' ? first : (first && first.url) ? first.url : String(first);
        } catch (e) { return ''; }
      })();
      const p = origFetch.apply(this, args);
      if (looksInteresting(reqUrl)) {
        p.then(function (res) {
          try {
            res.clone().text().then(function (txt) { tryParse(txt, res.url || reqUrl); }).catch(function () {});
          } catch (e) { /* noop */ }
        }).catch(function () {});
      }
      return p;
    };
  }

  const origOpen = XMLHttpRequest.prototype.open;
  const origSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url) {
    try { this.__qucUrl = String(url); } catch (e) { /* noop */ }
    return origOpen.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function () {
    const self = this;
    try {
      if (looksInteresting(self.__qucUrl || '')) {
        self.addEventListener('load', function () {
          try {
            if (self.responseType === '' || self.responseType === 'text') tryParse(self.responseText, self.__qucUrl);
          } catch (e) { /* noop */ }
        });
      }
    } catch (e) { /* noop */ }
    return origSend.apply(this, arguments);
  };

  window.__QUC_API_CACHE__ = bodies;
})();
