(function() {
  const { tr } = NoorLocale;
  const cache = /* @__PURE__ */ new Map();
  const decode = (s) => {
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(atob(s), (x) => x.charCodeAt(0)));
    } catch {
      return String(s || "");
    }
  };
  const fmt = (seconds) => new Date(seconds * 1e3).toLocaleTimeString(NoorLocale.lang === "en" ? "en-US" : "ar-EG", { hour: "2-digit", minute: "2-digit" });
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  function xmltime(s) {
    const m = String(s || "").match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})\s*([+-])(\d\d)(\d\d)$/);
    if (!m) return NaN;
    return Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5], m[6]) / 1e3 - (m[7] === "-" ? -1 : 1) * (+m[8] * 3600 + +m[9] * 60);
  }
  async function xmlGuide(url, allowHttp) {
    let v = cache.get(url);
    if (v && v.until > Date.now()) return v.work;
    const work = (async () => {
      var _a, _b;
      const s = await Sources.httpText(url, 3e4, allowHttp);
      if (s.length > 18e6 || /<!DOCTYPE|<!ENTITY/i.test(s)) return /* @__PURE__ */ new Map();
      const doc = new DOMParser().parseFromString(s, "application/xml");
      const by = /* @__PURE__ */ new Map();
      if (!doc.documentElement || doc.documentElement.localName !== "tv") return by;
      for (const e of doc.getElementsByTagName("programme")) {
        const channel = e.getAttribute("channel"), start = xmltime(e.getAttribute("start")), end = xmltime(e.getAttribute("stop"));
        if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
        if (!by.has(channel)) by.set(channel, []);
        const list = by.get(channel);
        if (list.length < 500) list.push({ title: ((_a = e.querySelector("title")) == null ? void 0 : _a.textContent) || "", desc: ((_b = e.querySelector("desc")) == null ? void 0 : _b.textContent) || "", start, end });
      }
      return by;
    })();
    cache.set(url, { until: Date.now() + 6e5, work });
    try {
      return await work;
    } catch (e) {
      cache.delete(url);
      throw e;
    }
  }
  async function fullGuide(sub, item, short) {
    var _a;
    let list = [];
    if (sub.kind === "xtream") {
      const u = new URL(Sources.epgUrl(sub, item));
      if (!short) u.searchParams.set("action", "get_simple_data_table");
      const result = await Sources.httpJSON(u.href, 18e3, sub.allowHttp === true);
      list = (Array.isArray(result == null ? void 0 : result.epg_listings) ? result.epg_listings : []).map((e) => ({ title: decode(e.title), desc: decode(e.description), start: Number(e.start_timestamp), end: Number(e.end_timestamp) }));
    } else if (sub.epgUrl && ((_a = item.extra) == null ? void 0 : _a.tvgId)) {
      list = (await xmlGuide(sub.epgUrl, sub.allowHttp === true)).get(item.extra.tvgId) || [];
    }
    const n = Date.now() / 1e3;
    return list.filter((x) => x.end > n && x.start > 0 && x.start < x.end).sort((a, b) => a.start - b.start);
  }
  async function nowNext(sub, item) {
    try {
      const n = Date.now() / 1e3;
      const list = await fullGuide(sub, item, true);
      const now = list.find((x) => x.start <= n), next = list.find((x) => x.start > n);
      return [[now, tr("\u0627\u0644\u0622\u0646")], [next, tr("\u0627\u0644\u062A\u0627\u0644\u064A")]].filter(([x]) => x).map(([x, k]) => "<div><b>" + k + ":</b> " + esc(x.title) + " (" + fmt(x.start) + ")</div>").join("");
    } catch {
      return "";
    }
  }
  window.EPG = { fullGuide, nowNext, fmt, forget: (url) => cache.delete(url) };
  window.escapeHtml = esc;
})();
