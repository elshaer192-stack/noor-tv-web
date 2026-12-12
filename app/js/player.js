(function() {
  const { tr } = NoorLocale;
  const video = () => document.getElementById("video");
  let hls = null;
  let current = null;
  let saveTimer = null, sleepTimer = null, sleepMins = 0;
  function savePosition() {
    if (!current || current.item.type === "live" || current.item.type === "radio") return;
    const v = video();
    if (!v.duration || !isFinite(v.duration)) return;
    window.DB.addRecent({ subId: current.sub.id, type: current.item.type, streamId: current.item.streamId, name: current.item.name, icon: current.item.icon, url: current.item.url, extra: current.item.extra }, v.currentTime, v.duration);
  }
  function say(msg) {
    window.dispatchEvent(new CustomEvent("tayar-toast", { detail: msg }));
  }
  function setSleep(m) {
    clearTimeout(sleepTimer);
    sleepMins = m;
    document.getElementById("player-sleep").classList.toggle("sleep-on", !!m);
    if (m) sleepTimer = setTimeout(() => {
      sleepMins = 0;
      document.getElementById("player-sleep").classList.remove("sleep-on");
      close();
      say(tr("\u0642\u0641\u0644\u0646\u0627 \u0627\u0644\u062A\u0634\u063A\u064A\u0644 \u0628\u0645\u0624\u0642\u0651\u062A \u0627\u0644\u0646\u0648\u0645"));
    }, m * 6e4);
  }
  function hasNativeHttp() {
    return !!(window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.CapacitorHttp);
  }
  function makeNativeLoader(Hls, allowHttp) {
    const Http = window.Capacitor.Plugins.CapacitorHttp;
    return class NativeLoader {
      constructor() {
        this.stats = new Hls.DefaultConfig.loader({}).stats;
        this.context = null;
      }
      destroy() {
        this.abort();
        this.context = null;
      }
      abort() {
        this.stats.aborted = true;
      }
      load(context, config, callbacks) {
        var _a;
        this.context = context;
        const stats = this.stats;
        stats.aborted = false;
        stats.loading.start = performance.now();
        const binary = context.responseType === "arraybuffer";
        const headers = {};
        if (Number.isFinite(context.rangeEnd) && context.rangeEnd > context.rangeStart) headers.Range = "bytes=" + context.rangeStart + "-" + (context.rangeEnd - 1);
        const timeout = ((_a = config.loadPolicy) == null ? void 0 : _a.maxLoadTimeMs) || config.timeout || 2e4;
        Sources.http(context.url, binary ? "arraybuffer" : "text", timeout, headers, allowHttp).then((res) => {
          if (stats.aborted) return;
          const data = binary ? Uint8Array.from(atob(res.data), (x) => x.charCodeAt(0)).buffer : res.data;
          stats.loading.first = stats.loading.end = performance.now();
          stats.loaded = stats.total = data.byteLength || data.length || 0;
          callbacks.onSuccess({ url: res.url, data, code: res.status }, stats, context, null);
        }).catch(() => {
          if (!stats.aborted) callbacks.onError({ code: 0, text: "Stream request failed" }, context, null, stats);
        });
      }
    };
  }
  function showLoading(on) {
    document.getElementById("player-loading").classList.toggle("hidden", !on);
  }
  function showError(msg) {
    const el = document.getElementById("player-error");
    if (msg) {
      el.textContent = msg;
      el.classList.remove("hidden");
    } else el.classList.add("hidden");
  }
  const byId = (id) => document.getElementById(id);
  const modes = [["balanced", tr("\u062A\u0643\u0628\u064A\u0631 \u062E\u0641\u064A\u0641")], ["contain", tr("\u0627\u0644\u0635\u0648\u0631\u0629 \u0643\u0627\u0645\u0644\u0629")], ["cover", tr("\u0645\u0644\u0621 \u0627\u0644\u0634\u0627\u0634\u0629")], ["fill", tr("\u062A\u0645\u062F\u064A\u062F")]];
  let fitMode = 0;
  try {
    fitMode = Math.max(0, modes.findIndex(([fit]) => fit === localStorage.getItem("noor-player-fit")));
  } catch (_) {
  }
  function updateBalancedSize() {
    const over = byId("player-overlay"), v = video();
    const w = over.clientWidth, h = over.clientHeight;
    let scale = 1, originY = "50%";
    if (over.dataset.fit === "balanced" && over.classList.contains("playback-full") && w && h && v.videoWidth && v.videoHeight) {
      const relativeAspect = w / h / (v.videoWidth / v.videoHeight);
      scale = Math.min(1.06, Math.max(relativeAspect, 1 / relativeAspect));
      if (relativeAspect > 1) originY = "20%";
    }
    over.style.setProperty("--balanced-scale", String(scale));
    over.style.setProperty("--balanced-origin-y", originY);
  }
  function applyFit() {
    const [fit, label] = modes[fitMode];
    byId("player-overlay").dataset.fit = fit;
    updateBalancedSize();
    const button = byId("player-aspect");
    button.textContent = label;
    button.setAttribute("aria-label", tr("\u0623\u0628\u0639\u0627\u062F \u0627\u0644\u0635\u0648\u0631\u0629: ") + label + tr(". \u0627\u0636\u063A\u0637 \u0644\u062A\u063A\u064A\u064A\u0631 \u0627\u0644\u0645\u0642\u0627\u0633"));
  }
  let chromeTimer = 0;
  function setChrome(show) {
    const o = byId("player-overlay");
    o.classList.toggle("chrome-off", !show);
    for (const el of [o.querySelector(".player-top"), byId("player-bottom"), byId("track-panel")]) el.inert = !show;
    if (!show) {
      byId("track-panel").classList.add("hidden");
      if (o.contains(document.activeElement)) byId("player-tap").focus({ preventScroll: true });
    }
  }
  function revealChrome() {
    if (!byId("player-overlay").classList.contains("playback-full")) return;
    setChrome(true);
    clearTimeout(chromeTimer);
    chromeTimer = setTimeout(() => {
      if (video().paused && !isLiveItem()) return;
      setChrome(false);
    }, 4200);
  }
  function isLiveItem() {
    return ["live", "radio"].includes(current == null ? void 0 : current.item.type);
  }
  function clock(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
  }
  function updateTransport() {
    const v = video(), seek = byId("player-seek");
    const ok = Number.isFinite(v.duration) && v.duration > 0;
    seek.disabled = !ok;
    seek.max = String(ok ? Math.floor(v.duration) : 0);
    seek.value = String(v.currentTime || 0);
    byId("player-clock").textContent = clock(v.currentTime);
    byId("player-length").textContent = clock(ok ? v.duration : 0);
    byId("player-toggle").textContent = v.paused ? "\u25B6" : "\u2161";
    byId("player-toggle").setAttribute("aria-label", v.paused ? tr("\u062A\u0634\u063A\u064A\u0644") : tr("\u0625\u064A\u0642\u0627\u0641 \u0645\u0624\u0642\u062A"));
  }
  function playbackFullscreen(enabled) {
    var _a, _b, _c, _d, _e;
    byId("player-overlay").classList.toggle("playback-full", enabled);
    byId("player-tap").classList.toggle("hidden", !enabled);
    updateBalancedSize();
    byId("player-transport").classList.toggle("hidden", !enabled || isLiveItem());
    video().controls = false;
    clearTimeout(chromeTimer);
    setChrome(true);
    if (enabled) revealChrome();
    (_e = (_d = (_c = (_b = (_a = window.Capacitor) == null ? void 0 : _a.Plugins) == null ? void 0 : _b.TayarDevice) == null ? void 0 : _c.setFullscreen) == null ? void 0 : _d.call(_c, { enabled })) == null ? void 0 : _e.catch(() => {
    });
  }
  function isDocked() {
    return byId("player-overlay").classList.contains("docked");
  }
  function canDock() {
    return !!(current == null ? void 0 : current.dockable) && !isDocked() && document.body.dataset.page === "live";
  }
  function place(docked) {
    const o = byId("player-overlay"), target = docked ? byId("live-dock") : byId("full-player-host");
    if (o.parentElement !== target) target.append(o);
    playbackFullscreen(Boolean(current) && !docked);
    byId("player-back").setAttribute("aria-label", !docked && (current == null ? void 0 : current.dockable) ? tr("\u0631\u062C\u0648\u0639 \u0644\u0642\u0627\u0626\u0645\u0629 \u0627\u0644\u0642\u0646\u0648\u0627\u062A") : tr("\u0631\u062C\u0648\u0639"));
    o.classList.toggle("docked", docked);
    byId("live-pick").classList.toggle("hidden", docked);
    byId("live-full").classList.toggle("hidden", !docked);
    byId("player-compact").classList.toggle("hidden", docked || !(current == null ? void 0 : current.dockable));
  }
  function expand() {
    if (!isDocked()) return;
    place(false);
    const v = video();
    if (v.paused) v.play().catch(() => {
    });
    byId("player-back").focus();
  }
  function dock() {
    if (!canDock()) return;
    place(true);
    const v = video();
    if (v.paused) v.play().catch(() => {
    });
    byId("live-full").focus();
  }
  async function play(sub, item, urlOverride, inPreview = false) {
    savePosition();
    stopEngine();
    document.getElementById("track-panel").classList.add("hidden");
    const session = current = { sub, item, dockable: inPreview || (current == null ? void 0 : current.dockable) && item.type === "live" };
    place(inPreview);
    document.getElementById("series-panel").classList.add("hidden");
    const v = video();
    showError("");
    showLoading(true);
    document.getElementById("player-title").textContent = item.name || "";
    document.getElementById("player-overlay").classList.remove("hidden");
    if (!inPreview) byId("player-back").focus();
    updateFavStar();
    const ident = { subId: sub.id, type: item.type, streamId: item.streamId, name: item.name, icon: item.icon, url: item.url, extra: item.extra };
    const prior = window.DB.getRecent(ident);
    window.DB.addRecent(ident);
    const isLive = item.type === "live" || item.type === "radio";
    document.getElementById("player-prev").classList.toggle("hidden", !isLive);
    document.getElementById("player-next").classList.toggle("hidden", !isLive);
    if (!isLive && prior && prior.pos > 15 && (!prior.dur || prior.pos < prior.dur - 30)) {
      v.onloadedmetadata = () => {
        if (session === current && (!Number.isFinite(v.duration) || prior.pos < v.duration - 5)) try {
          v.currentTime = prior.pos;
        } catch (e) {
        }
      };
    }
    clearInterval(saveTimer);
    if (!isLive) saveTimer = setInterval(savePosition, 1e4);
    window.dispatchEvent(new Event("tayar-playing"));
    const epgEl = document.getElementById("epg-now");
    epgEl.classList.add("hidden");
    epgEl.innerHTML = "";
    byId("live-guide-content").textContent = tr("\u0627\u0644\u0645\u0648\u0627\u0639\u064A\u062F \u0628\u062A\u0638\u0647\u0631 \u0644\u0645\u0627 \u0627\u0644\u0645\u0632\u0648\u0651\u062F \u064A\u0648\u0641\u0651\u0631\u0647\u0627.");
    if (item.type === "live") {
      window.EPG.nowNext(sub, item).then((html) => {
        if (html && session === current) {
          epgEl.innerHTML = html;
          epgEl.classList.remove("hidden");
          if (session.dockable) byId("live-guide-content").innerHTML = html;
        }
      });
    }
    const url = Sources.mediaUrl(urlOverride || Sources.streamUrl(sub, item), void 0, sub.allowHttp === true);
    if (!url) {
      showLoading(false);
      showError(tr("\u0631\u0627\u0628\u0637 \u0627\u0644\u062A\u0634\u063A\u064A\u0644 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D \u0623\u0648 \u063A\u064A\u0631 \u0645\u0633\u0645\u0648\u062D."));
      return;
    }
    try {
      const isHls = /\.m3u8(\?|$)/i.test(url);
      if (isHls && !(window.NoorTVPlatform.preferNativeHls && v.canPlayType("application/vnd.apple.mpegurl")) && window.Hls && window.Hls.isSupported()) {
        const cfg = { enableWorker: false, lowLatencyMode: false };
        if (hasNativeHttp()) {
          const L = makeNativeLoader(window.Hls, sub.allowHttp === true);
          cfg.loader = L;
          cfg.fLoader = L;
          cfg.pLoader = L;
        }
        hls = new window.Hls(cfg);
        hls.loadSource(url);
        hls.attachMedia(v);
        hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
          showLoading(false);
          v.play().catch(() => {
          });
        });
        hls.on(window.Hls.Events.ERROR, (ev, data) => {
          if (data && data.fatal) {
            showLoading(false);
            showError(tr("\u0645\u0634\u0643\u0644\u0629 \u0641\u064A \u0627\u0644\u062A\u0634\u063A\u064A\u0644. \u0627\u0644\u0642\u0646\u0627\u0629 \u0645\u0645\u0643\u0646 \u062A\u0643\u0648\u0646 \u0648\u0627\u0642\u0641\u0629 \u062F\u0644\u0648\u0642\u062A\u064A\u060C \u062C\u0631\u0628 \u0642\u0646\u0627\u0629 \u062A\u0627\u0646\u064A\u0629."));
          }
        });
      } else {
        v.src = url;
        v.oncanplay = () => {
          showLoading(false);
        };
        v.onerror = () => {
          showLoading(false);
          showError(tr("\u0645\u0634\u0643\u0644\u0629 \u0641\u064A \u062A\u0634\u063A\u064A\u0644 \u0627\u0644\u0641\u064A\u062F\u064A\u0648."));
        };
        await v.play().catch(() => {
        });
      }
    } catch (e) {
      showLoading(false);
      showError(tr("\u062D\u0635\u0644 \u062E\u0637\u0623 \u0623\u062B\u0646\u0627\u0621 \u0627\u0644\u062A\u0634\u063A\u064A\u0644."));
    }
  }
  function stopEngine() {
    if (hls) {
      try {
        hls.destroy();
      } catch (e) {
      }
      hls = null;
    }
    const v = video();
    v.pause();
    v.onerror = v.oncanplay = v.onloadedmetadata = null;
    v.removeAttribute("src");
    try {
      v.load();
    } catch (e) {
    }
  }
  function close() {
    savePosition();
    clearInterval(saveTimer);
    setSleep(0);
    stopEngine();
    document.getElementById("player-overlay").classList.add("hidden");
    document.getElementById("series-panel").classList.add("hidden");
    current = null;
    place(false);
    byId("live-guide-content").textContent = tr("\u0627\u0644\u0645\u0648\u0627\u0639\u064A\u062F \u0628\u062A\u0638\u0647\u0631 \u0644\u0645\u0627 \u0627\u0644\u0645\u0632\u0648\u0651\u062F \u064A\u0648\u0641\u0651\u0631\u0647\u0627.");
    document.getElementById("quick-channels").classList.add("hidden");
    window.dispatchEvent(new Event("tayar-player-close"));
  }
  function updateFavStar() {
    if (!current) return;
    const on = window.DB.isFav({ subId: current.sub.id, type: current.item.type, streamId: current.item.streamId });
    document.getElementById("player-fav").textContent = on ? "\u2605" : "\u2606";
  }
  function showTracks() {
    var _a, _b, _c;
    const panel = document.getElementById("track-panel");
    if (!panel.classList.contains("hidden")) {
      panel.classList.add("hidden");
      return;
    }
    panel.replaceChildren();
    const v = video();
    const audio = (hls == null ? void 0 : hls.audioTracks) || Array.from(v.audioTracks || []);
    const subs = ((_a = hls == null ? void 0 : hls.subtitleTracks) == null ? void 0 : _a.length) ? hls.subtitleTracks : Array.from(v.textTracks || []).filter((t) => ["subtitles", "captions"].includes(t.kind));
    const add = (title, tracks, current2, change, off) => {
      if (!tracks.length) return;
      const label = document.createElement("label"), select = document.createElement("select");
      label.textContent = title;
      const option = (name, id) => {
        const op = document.createElement("option");
        op.value = id;
        op.textContent = name;
        select.append(op);
      };
      if (off) option(tr("\u0645\u062A\u0648\u0642\u0641\u0629"), -1);
      tracks.forEach((x, i) => option(x.name || x.label || x.lang || x.language || String(i + 1), i));
      select.value = String(current2);
      select.onchange = () => change(Number(select.value));
      label.append(select);
      panel.append(label);
    };
    add(tr("\u0627\u0644\u0635\u0648\u062A"), audio, hls ? hls.audioTrack : audio.findIndex((t) => t.enabled), (i) => {
      if (hls) hls.audioTrack = i;
      else audio.forEach((t, j) => t.enabled = i === j);
    });
    const hlsSubs = Boolean((_b = hls == null ? void 0 : hls.subtitleTracks) == null ? void 0 : _b.length);
    add(tr("\u0627\u0644\u062A\u0631\u062C\u0645\u0629"), subs, hlsSubs ? hls.subtitleTrack : subs.findIndex((t) => t.mode === "showing"), (i) => {
      if (hlsSubs) {
        hls.subtitleTrack = i;
        hls.subtitleDisplay = i >= 0;
      } else subs.forEach((t, j) => t.mode = i === j ? "showing" : "disabled");
    }, true);
    if (!panel.childElementCount) panel.textContent = tr("\u0627\u0644\u0645\u0635\u062F\u0631 \u0645\u0648\u0641\u0651\u0631\u0634 \u0645\u0633\u0627\u0631\u0627\u062A \u0635\u0648\u062A \u0623\u0648 \u062A\u0631\u062C\u0645\u0629 \u0644\u0644\u0627\u062E\u062A\u064A\u0627\u0631.");
    panel.classList.remove("hidden");
    (_c = panel.querySelector("select")) == null ? void 0 : _c.focus();
  }
  function bind() {
    document.getElementById("player-tracks").addEventListener("click", showTracks);
    applyFit();
    const volume = byId("player-volume"), v = video(), over = byId("player-overlay");
    for (const event of ["loadedmetadata", "resize", "emptied"]) v.addEventListener(event, updateBalancedSize);
    new ResizeObserver(updateBalancedSize).observe(over);
    byId("player-tap").addEventListener("click", () => {
      revealChrome();
    });
    byId("player-compact").addEventListener("click", dock);
    byId("player-toggle").addEventListener("click", () => {
      if (v.paused) v.play().catch(() => {
      });
      else v.pause();
    });
    byId("player-seek").addEventListener("input", (e) => {
      if (Number.isFinite(v.duration)) v.currentTime = Number(e.target.value);
      revealChrome();
    });
    for (const event of ["timeupdate", "loadedmetadata", "pause", "play", "emptied"]) v.addEventListener(event, () => {
      updateTransport();
      if (event === "play" || event === "pause") revealChrome();
    });
    over.addEventListener("pointerdown", (e) => {
      if (!e.target.closest("#player-tap")) revealChrome();
    });
    document.addEventListener("keydown", (e) => {
      if (!over.classList.contains("playback-full") || !["Enter", " ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "MediaPlayPause"].includes(e.key)) return;
      if (over.classList.contains("chrome-off")) {
        e.preventDefault();
        e.stopImmediatePropagation();
        revealChrome();
        byId("player-back").focus({ preventScroll: true });
      } else revealChrome();
    }, true);
    v.volume = 1;
    v.muted = false;
    volume.addEventListener("input", () => {
      v.volume = Number(volume.value) / 100;
      v.muted = v.volume === 0;
    });
    v.addEventListener("volumechange", () => {
      volume.value = String(Math.round((v.muted ? 0 : v.volume) * 100));
    });
    byId("player-aspect").addEventListener("click", () => {
      fitMode = (fitMode + 1) % modes.length;
      applyFit();
      try {
        localStorage.setItem("noor-player-fit", modes[fitMode][0]);
      } catch (_) {
      }
      say(tr("\u0623\u0628\u0639\u0627\u062F \u0627\u0644\u0635\u0648\u0631\u0629: ") + modes[fitMode][1]);
    });
    document.getElementById("player-sleep").addEventListener("click", () => {
      const steps = [0, 15, 30, 60], next = steps[(steps.indexOf(sleepMins) + 1) % steps.length];
      setSleep(next);
      say(next ? tr("\u0645\u0624\u0642\u0651\u062A \u0627\u0644\u0646\u0648\u0645: ") + next + tr(" \u062F\u0642\u064A\u0642\u0629") : tr("\u0645\u0624\u0642\u0651\u062A \u0627\u0644\u0646\u0648\u0645 \u0645\u062A\u0648\u0642\u0641"));
    });
    document.getElementById("player-prev").addEventListener("click", () => window.dispatchEvent(new CustomEvent("tayar-step", { detail: -1 })));
    document.getElementById("player-next").addEventListener("click", () => window.dispatchEvent(new CustomEvent("tayar-step", { detail: 1 })));
    document.getElementById("player-back").addEventListener("click", () => canDock() ? dock() : close());
    document.getElementById("player-fav").addEventListener("click", () => {
      if (!current) return;
      window.DB.toggleFav({ subId: current.sub.id, type: current.item.type, streamId: current.item.streamId, name: current.item.name, icon: current.item.icon, url: current.item.url, extra: current.item.extra });
      updateFavStar();
    });
  }
  window.Player = { play, close, bind, expand, dock, canDock, isDocked, current: () => current };
})();
