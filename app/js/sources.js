(function() {
  const { tr } = NoorLocale;
  const hasNativeHttp = () => !!(window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.CapacitorHttp);
  function mediaUrl(value, base, allowHttp = false) {
    try {
      if (typeof value !== "string" || !value.trim()) return "";
      const u = new URL(value.trim(), base);
      return (u.protocol === "https:" || allowHttp && u.protocol === "http:") && !u.username && !u.password ? u.href : "";
    } catch {
      return "";
    }
  }
  const httpsUrl = (value, base) => mediaUrl(value, base, false);
  async function http(url, responseType, ms = 3e4, headers = {}, allowHttp = false) {
    var _a;
    let next = mediaUrl(url, void 0, allowHttp);
    if (!next) throw new Error(tr("\u0627\u0633\u062A\u062E\u062F\u0645 \u0631\u0627\u0628\u0637 HTTPS \u0635\u0627\u0644\u062D."));
    if (hasNativeHttp()) {
      for (let i = 0; i < 5; i++) {
        const res = await window.Capacitor.Plugins.CapacitorHttp.get({ url: next, responseType, headers, disableRedirects: true, connectTimeout: ms, readTimeout: ms });
        if (res.status >= 200 && res.status < 300) return { ...res, url: next };
        const loc = (_a = Object.entries(res.headers || {}).find(([k]) => k.toLowerCase() === "location")) == null ? void 0 : _a[1];
        if (![301, 302, 303, 307, 308].includes(res.status) || !loc) throw new Error("HTTP " + res.status);
        next = mediaUrl(loc, next, allowHttp);
        if (!next) throw new Error(tr("\u0627\u0644\u0645\u0635\u062F\u0631 \u062D\u0627\u0648\u0644 \u064A\u0641\u062A\u062D \u0631\u0627\u0628\u0637 \u063A\u064A\u0631 \u0645\u0634\u0641\u0651\u0631."));
      }
      throw new Error(tr("\u0625\u0639\u0627\u062F\u0629 \u062A\u0648\u062C\u064A\u0647 \u0623\u0643\u062A\u0631 \u0645\u0646 \u0645\u0631\u0629."));
    }
    const r = await fetch(next, { signal: AbortSignal.timeout(ms), credentials: "omit", referrerPolicy: "no-referrer", redirect: "error" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return { status: r.status, url: r.url, data: await r.text() };
  }
  async function httpText(url, ms, allowHttp = false) {
    const r = await http(url, "text", ms, {}, allowHttp);
    return typeof r.data === "string" ? r.data : JSON.stringify(r.data);
  }
  async function httpJSON(url, ms, allowHttp = false) {
    const t = await httpText(url, ms, allowHttp);
    return JSON.parse(t);
  }
  function normalizeServer(s, allowHttp = false) {
    s = String(s || "").trim();
    const secured = mediaUrl(s, void 0, allowHttp);
    if (!secured || new URL(secured).search || new URL(secured).hash) throw new Error(tr("\u0627\u0643\u062A\u0628 \u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0633\u064A\u0631\u0641\u0631 \u0628\u062F\u0648\u0646 \u0628\u064A\u0627\u0646\u0627\u062A \u0625\u0636\u0627\u0641\u064A\u0629."));
    return secured.replace(/\/+$/, "");
  }
  function xtreamApi(sub, action, extra) {
    let u = sub.server + "/player_api.php?username=" + encodeURIComponent(sub.username) + "&password=" + encodeURIComponent(sub.password);
    if (action) u += "&action=" + action;
    if (extra) u += extra;
    return u;
  }
  async function xtreamTest(sub) {
    const info = await httpJSON(xtreamApi(sub), 2e4, sub.allowHttp === true);
    if (!info || !info.user_info) throw new Error(tr("\u0631\u062F \u063A\u064A\u0631 \u0645\u062A\u0648\u0642\u0639 \u0645\u0646 \u0627\u0644\u0633\u064A\u0631\u0641\u0631"));
    return info.user_info;
  }
  async function xtreamLoad(sub) {
    const safe = (a) => Array.isArray(a) ? a : [];
    const [liveCats, movieCats, seriesCats] = await Promise.all([
      httpJSON(xtreamApi(sub, "get_live_categories"), 3e4, sub.allowHttp === true).then(safe).catch(() => []),
      httpJSON(xtreamApi(sub, "get_vod_categories"), 3e4, sub.allowHttp === true).then(safe).catch(() => []),
      httpJSON(xtreamApi(sub, "get_series_categories"), 3e4, sub.allowHttp === true).then(safe).catch(() => [])
    ]);
    const [live, movies, series] = await Promise.all([
      httpJSON(xtreamApi(sub, "get_live_streams"), 6e4, sub.allowHttp === true).then(safe).catch(() => []),
      httpJSON(xtreamApi(sub, "get_vod_streams"), 6e4, sub.allowHttp === true).then(safe).catch(() => []),
      httpJSON(xtreamApi(sub, "get_series"), 6e4, sub.allowHttp === true).then(safe).catch(() => [])
    ]);
    const isRadio = (it) => /^(radio|audio)$/.test(String(it.stream_type || it.type || "").toLowerCase()) || /^(1|true|yes)$/.test(String(it.radio || "").toLowerCase());
    const mapItem = (it, type) => ({
      subId: sub.id,
      type,
      streamId: type === "series" ? it.series_id : it.stream_id,
      name: String(it.name || tr("\u0628\u062F\u0648\u0646 \u0627\u0633\u0645")),
      icon: [it.stream_icon, it.cover, it.movie_image, it.poster, it.poster_path, it.cover_big].map((v) => artworkUrl(v, sub)).find(Boolean) || "",
      catId: String(it.category_id || ""),
      extra: type === "movies" ? { ext: it.container_extension || "mp4" } : null
    });
    return {
      liveCats: liveCats.map((c) => ({ id: String(c.category_id), name: c.category_name })),
      movieCats: movieCats.map((c) => ({ id: String(c.category_id), name: c.category_name })),
      seriesCats: seriesCats.map((c) => ({ id: String(c.category_id), name: c.category_name })),
      radioCats: liveCats.filter((c) => live.some((it) => isRadio(it) && String(it.category_id) === String(c.category_id))).map((c) => ({ id: String(c.category_id), name: c.category_name })),
      radio: live.filter(isRadio).map((it) => mapItem(it, "radio")),
      live: live.filter((it) => !isRadio(it)).map((it) => mapItem(it, "live")),
      movies: movies.map((it) => mapItem(it, "movies")),
      series: series.map((it) => mapItem(it, "series"))
    };
  }
  async function xtreamSeriesInfo(sub, seriesId) {
    const info = await httpJSON(xtreamApi(sub, "get_series_info", "&series_id=" + encodeURIComponent(seriesId)), 3e4, sub.allowHttp === true);
    const seasons = [];
    if (info && info.episodes) {
      const keys = Object.keys(info.episodes).sort((a, b) => Number(a) - Number(b));
      for (const k of keys) {
        seasons.push({
          season: k,
          episodes: (info.episodes[k] || []).map((ep) => ({
            id: ep.id,
            title: ep.title || tr("\u062D\u0644\u0642\u0629 ") + ep.episode_num,
            ext: ep.container_extension || "mp4",
            img: ep.info && ep.info.movie_image || ""
          }))
        });
      }
    }
    return { info: info && info.info || {}, seasons };
  }
  function xtreamStreamUrl(sub, item) {
    const base = sub.server;
    const cred = encodeURIComponent(sub.username) + "/" + encodeURIComponent(sub.password);
    if (item.type === "live" || item.type === "radio") return base + "/live/" + cred + "/" + encodeURIComponent(item.streamId) + ".m3u8";
    if (item.type === "movies") return base + "/movie/" + cred + "/" + encodeURIComponent(item.streamId) + "." + (item.extra && item.extra.ext || "mp4").replace(/[^a-z0-9]/gi, "");
    if (item.type === "episode") return base + "/series/" + cred + "/" + encodeURIComponent(item.streamId) + "." + (item.extra && item.extra.ext || "mp4").replace(/[^a-z0-9]/gi, "");
    return item.url;
  }
  function parseM3U(text, sub) {
    var _a, _b, _c, _d, _e, _f;
    const data = { live: [], movies: [], series: [], radio: [], epgUrl: "" };
    let cur = null;
    function idFor(s) {
      let h = 2166136261;
      for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
      return (h >>> 0).toString(16);
    }
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim();
      if (line.startsWith("#EXTM3U")) {
        const guide = (_b = (_a = line.match(/(?:url-tvg|x-tvg-url)="([^"]+)"/i)) == null ? void 0 : _a[1]) == null ? void 0 : _b.split(",")[0];
        data.epgUrl = guide ? mediaUrl(guide, sub.url, sub.allowHttp === true) : "";
      } else if (line.startsWith("#EXTINF:")) {
        const match = line.match(/^((?:[^",]|"[^"]*")*),(.*)$/);
        if (!match) {
          cur = null;
          continue;
        }
        const [, a, name] = match;
        const logo = (_c = a.match(/tvg-logo="([^"]*)"/i)) == null ? void 0 : _c[1], group = ((_d = a.match(/group-title="([^"]*)"/i)) == null ? void 0 : _d[1]) || tr("\u0639\u0627\u0645"), tvgId = ((_e = a.match(/tvg-id="([^"]*)"/i)) == null ? void 0 : _e[1]) || "";
        const radio = /^(true|1|yes)$/i.test(((_f = a.match(/\bradio="([^"]*)"/i)) == null ? void 0 : _f[1]) || "");
        cur = { radio, name: name.trim(), icon: logo ? mediaUrl(logo, sub.url, sub.allowHttp === true) : "", catId: group, tvgId };
      } else if (line && !line.startsWith("#") && cur) {
        const url = mediaUrl(line, sub.url, sub.allowHttp === true);
        if (url) {
          const path = new URL(url).pathname;
          const type = cur.radio ? "radio" : /\/series\//i.test(path) ? "series" : /\/movie\//i.test(path) || /\.(mp4|mkv|avi|mov|webm)$/i.test(path) ? "movies" : "live";
          data[type].push({ subId: sub.id, type, streamId: "m3u-" + idFor(url), name: cur.name || tr("\u0628\u062F\u0648\u0646 \u0627\u0633\u0645"), icon: cur.icon, catId: cur.catId, url, extra: { tvgId: cur.tvgId } });
        }
        cur = null;
      }
    }
    for (const [section, key] of [["live", "liveCats"], ["movies", "movieCats"], ["series", "seriesCats"], ["radio", "radioCats"]]) data[key] = [...new Set(data[section].map((i) => i.catId))].map((name) => ({ id: name, name }));
    if (!data.live.length && !data.movies.length && !data.series.length && !data.radio.length) throw new Error(tr("\u0627\u0644\u0642\u0627\u0626\u0645\u0629 \u0645\u0641\u064A\u0647\u0627\u0634 \u0631\u0648\u0627\u0628\u0637 \u062A\u0634\u063A\u064A\u0644 \u0635\u0627\u0644\u062D\u0629."));
    return data;
  }
  function artworkUrl(value, sub) {
    return mediaUrl(value, (sub == null ? void 0 : sub.kind) === "xtream" ? sub.server + "/" : sub == null ? void 0 : sub.url, (sub == null ? void 0 : sub.allowHttp) === true);
  }
  const artworkQueue = [];
  const artworkJobs = /* @__PURE__ */ new Map();
  let artworkActive = 0;
  function pumpArtwork() {
    while (artworkActive < 4 && artworkQueue.length) {
      const job = artworkQueue.shift();
      artworkActive++;
      http(job.url, "arraybuffer", 8e3, {}, true).then((r) => {
        const raw = r.data;
        if (typeof raw !== "string" || raw.length > 4e6) throw Error("Invalid artwork");
        const d = raw.replace(/\s/g, "");
        const t = atob(d.slice(0, 32));
        const mime = t.startsWith("\xFF\xD8\xFF") ? "jpeg" : t.startsWith("\x89PNG") ? "png" : t.startsWith("GIF8") ? "gif" : t.startsWith("RIFF") && t.slice(8, 12) === "WEBP" ? "webp" : "";
        if (!mime) throw Error("Invalid artwork type");
        job.resolve("data:image/" + mime + ";base64," + d);
      }).catch(() => job.resolve("")).finally(() => {
        artworkActive--;
        pumpArtwork();
      });
    }
  }
  const pendingArtwork = /* @__PURE__ */ new WeakMap();
  const visibleArtwork = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const img = e.target, url = pendingArtwork.get(img);
      visibleArtwork.unobserve(img);
      if (!url || !img.isConnected) continue;
      if (!artworkJobs.has(url)) {
        const p = new Promise((resolve) => artworkQueue.push({ url, resolve }));
        if (artworkJobs.size >= 24) artworkJobs.delete(artworkJobs.keys().next().value);
        artworkJobs.set(url, p);
        pumpArtwork();
      }
      artworkJobs.get(url).then((src) => {
        if (src && img.isConnected) img.src = src;
      });
    }
  });
  function artworkImage(value, sub) {
    const url = artworkUrl(value, sub);
    if (!url || !hasNativeHttp() && url.startsWith("http:")) return null;
    const img = document.createElement("img");
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    img.referrerPolicy = "no-referrer";
    img.style.visibility = "hidden";
    img.addEventListener("load", () => {
      var _a;
      img.hidden = false;
      img.style.visibility = "";
      (_a = img.parentElement) == null ? void 0 : _a.classList.add("has-artwork");
    });
    img.addEventListener("error", () => {
      img.hidden = true;
    });
    if (url.startsWith("http:")) {
      pendingArtwork.set(img, url);
      visibleArtwork.observe(img);
    } else img.src = url;
    return img;
  }
  const Sources = {
    async testAndLoad(sub) {
      if (sub.kind === "xtream") {
        sub.server = normalizeServer(sub.server, sub.allowHttp === true);
        const userInfo = await xtreamTest(sub);
        sub.accountInfo = { status: userInfo.status, expDate: userInfo.exp_date, isTrial: userInfo.is_trial };
        if (String(userInfo.status).toLowerCase() !== "active") throw new Error(tr("\u0627\u0644\u0627\u0634\u062A\u0631\u0627\u0643 \u063A\u064A\u0631 \u0641\u0639\u0627\u0644."));
        const data2 = await xtreamLoad(sub);
        return data2;
      }
      const text = await httpText(sub.url, 45e3, sub.allowHttp === true);
      if (text.indexOf("#EXTM3U") !== 0 && text.indexOf("#EXTINF") === -1) throw new Error(tr("\u0627\u0644\u0645\u0644\u0641 \u0645\u0634 M3U \u0635\u0627\u0644\u062D"));
      const data = parseM3U(text, sub);
      sub.epgUrl = data.epgUrl;
      return data;
    },
    seriesInfo: xtreamSeriesInfo,
    streamUrl(sub, item) {
      if (sub.kind === "xtream") return xtreamStreamUrl(sub, item);
      return item.url;
    },
    epgUrl(sub, item) {
      if (sub.kind === "xtream") return sub.server + "/player_api.php?username=" + encodeURIComponent(sub.username) + "&password=" + encodeURIComponent(sub.password) + "&action=get_short_epg&stream_id=" + encodeURIComponent(item.streamId);
      return null;
    },
    httpJSON,
    httpText,
    http,
    httpsUrl,
    mediaUrl,
    artworkImage,
    normalizeServer
  };
  window.Sources = Sources;
})();
