(function() {
  const { tr } = NoorLocale;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => window.escapeHtml(String(s == null ? "" : s));
  const state = {
    view: "home",
    cats: { live: [], movies: [], series: [], radio: [] },
    items: { live: [], movies: [], series: [], radio: [] },
    activeCat: { live: null, movies: null, series: null, radio: null },
    loading: false
  };
  function toast(msg, ms) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.remove("hidden");
    clearTimeout(t._h);
    t._h = setTimeout(() => t.classList.add("hidden"), ms || 2500);
  }
  function showEmptyIfNeeded() {
    const home = state.view === "home";
    const settings = state.view === "settings";
    document.body.dataset.page = state.view;
    $("view-title").textContent = { live: tr("\u0628\u062B \u0645\u0628\u0627\u0634\u0631"), movies: tr("\u0623\u0641\u0644\u0627\u0645"), series: tr("\u0645\u0633\u0644\u0633\u0644\u0627\u062A"), favorites: tr("\u0627\u0644\u0645\u0641\u0636\u0644\u0629"), search: tr("\u0628\u062D\u062B"), epg: tr("\u062F\u0644\u064A\u0644 \u0627\u0644\u0642\u0646\u0648\u0627\u062A") }[state.view] || "";
    $("view-title").hidden = home || settings;
    $("empty-state").classList.toggle("hidden", !home && !settings);
    $("empty-state").inert = settings;
    $("sub-navigation").classList.toggle("hidden", home || settings);
    $("top-home").classList.toggle("hidden", home || settings);
    for (const key of ["epg", "live", "movies", "series", "radio", "favorites", "search", "settings"]) $("view-" + key).classList.toggle("hidden", state.view !== key);
    renderHome();
  }
  const day = 864e5;
  const count = NoorLocale.formatCount;
  function renderHome() {
    var _a, _b;
    const sub = DB.getActiveSub();
    $("provider-name").textContent = (sub == null ? void 0 : sub.name) || tr("\u0645\u0641\u064A\u0634 \u0642\u0627\u0626\u0645\u0629 \u0645\u0636\u0627\u0641\u0629");
    const status = String(((_a = sub == null ? void 0 : sub.accountInfo) == null ? void 0 : _a.status) || "").toLowerCase(), exp = String(((_b = sub == null ? void 0 : sub.accountInfo) == null ? void 0 : _b.expDate) || "");
    const end = /^\d{10,13}$/.test(exp) ? Number(exp) * (exp.length === 13 ? 1 : 1e3) : 0;
    $("provider-state").textContent = status === "expired" || end && end <= Date.now() ? tr("\u0645\u0646\u062A\u0647\u064A") : status === "active" ? tr("\u0646\u0634\u0637") : status ? tr("\u063A\u064A\u0631 \u0646\u0634\u0637") : "";
    const days = Math.ceil((end - Date.now()) / day);
    $("provider-duration").textContent = end && days > 0 ? NoorLocale.days(days) : "";
    $("btn-refresh").disabled = !sub;
    $("btn-add-first").hidden = !!sub;
  }
  function railCard(it, withBar) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "rail-card";
    const img = Sources.artworkImage(it.icon, DB.getSubs().find((x) => x.id === it.subId));
    b.innerHTML = "<b>" + esc(it.name) + "</b>" + (withBar && it.dur > 0 && it.pos > 0 ? '<progress class="bar" max="100" value="' + Math.min(100, Math.round(it.pos / it.dur * 100)) + '"></progress>' : "");
    if (img) b.prepend(img);
    b.onclick = () => openItem(it);
    return b;
  }
  function renderRails() {
    const subs = new Set(DB.getSubs().map((s) => s.id));
    const live = state.items.live.filter((i) => i.subId === DB.getActiveSubId()).slice(0, 12);
    const recents = DB.getRecents().filter((r) => subs.has(r.subId)).slice(0, 10), favs = DB.getFavs().filter((f) => subs.has(f.subId)).slice(0, 12);
    for (const [box, row, list, bar] of [["rail-recent-box", "rail-recent", recents.slice(0, 1), true], ["rail-fav-box", "rail-fav", favs, false], ["rail-live-box", "rail-live", live, false]]) {
      const el = $(row);
      el.replaceChildren(...list.map((it) => railCard(it, bar)));
      $(box).classList.toggle("hidden", !list.length);
    }
    $("home-rails").classList.toggle("hidden", !recents.length && !favs.length && !live.length);
  }
  const channelItems = async (cur) => {
    const section = cur.item.type === "radio" ? "radio" : "live";
    const active = cur.sub.id === DB.getActiveSubId();
    const items = sorted(active ? state.items[section].filter((i) => i.subId === cur.sub.id) : await DB.getContent(cur.sub.id, section) || [], "items");
    const cat = active ? state.activeCat[section] : null;
    const filtered = items.filter((i) => cat == null || String(i.catId) === String(cat));
    return filtered.some((i) => String(i.streamId) === String(cur.item.streamId)) ? filtered : items;
  };
  async function stepChannel(d) {
    const cur = Player.current();
    if (!cur) return;
    const items = await channelItems(cur);
    const i = items.findIndex((x) => String(x.streamId) === String(cur.item.streamId));
    if (i < 0 || items.length < 2 || cur !== Player.current()) return;
    Player.play(cur.sub, items[(i + d + items.length) % items.length], null, Player.isDocked());
  }
  async function renderQuick() {
    const row = $("quick-channels"), cur = Player.current();
    row.classList.add("hidden");
    row.replaceChildren();
    if (!cur || !["live", "radio"].includes(cur.item.type)) return;
    const items = await channelItems(cur);
    if (cur !== Player.current() || items.length < 2) return;
    const i = Math.max(0, items.findIndex((x) => String(x.streamId) === String(cur.item.streamId)));
    for (const it of items.slice(Math.max(0, i - 3), Math.max(8, i + 5))) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip" + (it.streamId === cur.item.streamId ? " active" : "");
      b.textContent = it.name;
      b.onclick = () => Player.play(cur.sub, it);
      row.append(b);
    }
    row.classList.remove("hidden");
  }
  const sorted = (arr, mode) => TayarPrefs.get(mode) === "az" ? [...arr].sort((a, b) => String(a.name).localeCompare(String(b.name), "ar", { numeric: true })) : arr;
  const sections = ["live", "movies", "series", "radio"];
  const cacheKeys = [...sections, "liveCats", "movieCats", "seriesCats", "radioCats"];
  async function saveContent(sub, data) {
    sub.refreshedAt = Date.now();
    DB.saveSub(sub);
    await Promise.all(cacheKeys.map((k) => DB.setContent(sub.id, k, data[k] || [])));
  }
  const dirtyLists = new Set(sections);
  function ensureList(k) {
    if (dirtyLists.delete(k)) {
      renderCats(k);
      renderGrid(k);
    }
  }
  function renderLists() {
    for (const k of sections) dirtyLists.add(k);
    ensureList(state.view);
  }
  async function autoRefresh() {
    const sub = DB.getActiveSub();
    if (document.hidden || !sub || state.loading || TayarPrefs.get("refresh") !== "daily" || Date.now() - (sub.refreshedAt || 0) < day || Date.now() - (state.autoAttempt || 0) < 10 * 60 * 1e3) return;
    state.autoAttempt = Date.now();
    await loadActiveContent(true);
  }
  function renderCats(section) {
    const row = $(section + "-cats");
    row.innerHTML = "";
    const cats = [{ id: null, name: tr("\u0627\u0644\u0643\u0644") }].concat(sorted(state.cats[section] || [], "cats"));
    for (const c of cats.slice(0, 80)) {
      const b = document.createElement("button");
      b.className = "chip" + (String(state.activeCat[section]) === String(c.id) ? " active" : "");
      b.textContent = c.name;
      b.onclick = () => {
        var _a;
        state.activeCat[section] = c.id;
        renderCats(section);
        renderGrid(section);
        (_a = [...row.children].find((x) => x.classList.contains("active"))) == null ? void 0 : _a.focus();
      };
      row.appendChild(b);
    }
  }
  function cardFor(item, posterMode) {
    const div = document.createElement("div");
    div.tabIndex = 0;
    div.setAttribute("role", "group");
    div.className = "card" + (posterMode ? " poster" : "");
    const favOn = DB.isFav(item);
    div.innerHTML = '<button type="button" aria-label=tr("\u0627\u0644\u0645\u0641\u0636\u0644\u0629") class="fav-star' + (favOn ? " on" : "") + '">' + (favOn ? "\u2605" : "\u2606") + '</button><span class="name">' + esc(item.name) + "</span>";
    const image = Sources.artworkImage(item.icon, DB.getSubs().find((x) => x.id === item.subId));
    if (image) div.prepend(image);
    if (posterMode) {
      const mark = document.createElement("span");
      mark.setAttribute("aria-hidden", "true");
      mark.className = "poster-placeholder";
      mark.textContent = "\u25B7";
      div.prepend(mark);
    }
    div.querySelector(".fav-star").addEventListener("click", (ev) => {
      ev.stopPropagation();
      const on = DB.toggleFav(item);
      ev.target.textContent = on ? "\u2605" : "\u2606";
      ev.target.classList.toggle("on", on);
      if (state.view === "favorites") renderFavorites();
    });
    div.addEventListener("click", () => openItem(item));
    div.addEventListener("keydown", (e) => {
      if (e.target === div && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        openItem(item);
      }
    });
    return div;
  }
  function renderGrid(section) {
    const grid = $(section + "-grid");
    grid.innerHTML = "";
    let items = sorted(state.items[section] || [], "items");
    const cat = state.activeCat[section];
    if (cat != null && state.cats[section].some((c) => String(c.id) === String(cat))) items = items.filter((i) => String(i.catId) === String(cat));
    else state.activeCat[section] = null;
    if (!items.length) {
      grid.innerHTML = '<p class="hint">' + esc(tr("\u0645\u0641\u064A\u0634 \u0645\u062D\u062A\u0648\u0649 \u0641\u064A \u0627\u0644\u0642\u0633\u0645 \u062F\u0647 \u0645\u0646 \u0627\u0644\u0627\u0634\u062A\u0631\u0627\u0643 \u0627\u0644\u062D\u0627\u0644\u064A.")) + "</p>";
      return;
    }
    const poster = section !== "live" && section !== "radio";
    let shown = 0;
    const more = document.createElement("button");
    more.type = "button";
    more.className = "btn ghost grid-more";
    function appendPage(focus) {
      const start = shown, end = Math.min(start + (poster ? 42 : 58), items.length);
      const frag = document.createDocumentFragment();
      for (let i = start; i < end; i++) frag.appendChild(cardFor(items[i], poster));
      const first = frag.firstElementChild;
      if (more.isConnected) grid.insertBefore(frag, more);
      else grid.append(frag);
      shown = end;
      if (shown < items.length) {
        more.textContent = tr("\u0639\u0631\u0636 \u0627\u0644\u0645\u0632\u064A\u062F (") + count(items.length - shown) + ")";
        if (!more.isConnected) grid.append(more);
      } else more.remove();
      if (focus) first == null ? void 0 : first.focus({ preventScroll: true });
    }
    more.onclick = () => appendPage(true);
    appendPage(false);
  }
  function renderFavorites() {
    const grid = $("favorites-grid");
    grid.innerHTML = "";
    const favs = DB.getFavs();
    const recentIds = new Set(DB.getSubs().map((s) => s.id));
    const recent = DB.getRecents().filter((r) => recentIds.has(r.subId));
    $("recent-fav-section").classList.toggle("hidden", !recent.length);
    $("recent-fav-grid").replaceChildren(...recent.slice(0, 8).map((it) => railCard(it, true)));
    $("favorites-empty").classList.toggle("hidden", favs.length > 0);
    const frag = document.createDocumentFragment();
    for (const f of favs) {
      frag.appendChild(cardFor({ subId: f.subId, type: f.type, streamId: f.streamId, name: f.name, icon: f.icon, url: f.url, extra: f.extra }, f.type !== "live"));
    }
    grid.appendChild(frag);
  }
  function renderSettings() {
    const list = $("subs-list");
    list.innerHTML = "";
    const subs = DB.getSubs();
    const activeId = DB.getActiveSubId();
    for (const s of subs) {
      const div = document.createElement("div");
      div.className = "sub-item" + (s.id === activeId ? " active-sub" : "");
      const meta = s.kind === "xtream" ? "Xtream \xB7 " + esc(new URL(s.server).hostname) : "M3U \xB7 " + esc(new URL(s.url).hostname);
      div.innerHTML = '<div><div class="sub-name">' + esc(s.name || tr("\u0627\u0634\u062A\u0631\u0627\u0643")) + (s.id === activeId ? " \u2713" : "") + '</div><div class="sub-meta ltr">' + meta + "</div></div>";
      const actions = document.createElement("div");
      actions.className = "sub-actions";
      if (s.id !== activeId) {
        const use = document.createElement("button");
        use.className = "use";
        use.textContent = tr("\u0627\u0633\u062A\u062E\u062F\u0627\u0645");
        use.onclick = () => activateSub(s.id, true);
        actions.appendChild(use);
      }
      const del = document.createElement("button");
      del.className = "del";
      del.textContent = tr("\u062D\u0630\u0641");
      del.onclick = () => {
        if (confirm(tr("\u062A\u062D\u0630\u0641 \u0627\u0644\u0627\u0634\u062A\u0631\u0627\u0643 \u062F\u0647 \u0645\u0646 \u0627\u0644\u062C\u0647\u0627\u0632\u061F"))) {
          EPG.forget(s.epgUrl);
          DB.deleteSub(s.id);
          renderSettings();
          showEmptyIfNeeded();
          if (DB.getSubs().length) activateSub(DB.getSubs()[0].id, false);
          else void loadActiveContent();
          toast(tr("\u0627\u062A\u062D\u0630\u0641"));
        }
      };
      actions.appendChild(del);
      div.appendChild(actions);
      list.appendChild(div);
    }
  }
  async function activateSub(id, announce) {
    DB.setActiveSubId(id);
    await loadActiveContent();
    if (announce) toast(tr("\u0627\u0644\u0627\u0634\u062A\u0631\u0627\u0643 \u0627\u0644\u0641\u0639\u0627\u0644 \u0627\u062A\u063A\u064A\u0631"));
    renderSettings();
  }
  async function loadActiveContent(force) {
    var _a;
    const sub = DB.getActiveSub();
    if (!sub) {
      for (const k of sections) {
        state.items[k] = [];
        state.cats[k] = [];
        state.activeCat[k] = null;
      }
      renderLists();
      showEmptyIfNeeded();
      return;
    }
    if (state.loading) {
      if (!force && state.loading !== sub.id) state.queued = true;
      return false;
    }
    state.loading = sub.id;
    for (const k of sections) {
      const g = $(k + "-grid");
      if (g && !g.children.length) g.innerHTML = '<div class="skeleton"></div>'.repeat(6);
    }
    try {
      if (force || !await DB.getContent(sub.id, "live")) {
        const data = await Sources.testAndLoad(sub);
        if (DB.getSubs().some((s) => s.id === sub.id)) await saveContent(sub, data);
      }
      if (DB.getActiveSubId() !== sub.id) return false;
      const keys = [["live", "liveCats"], ["movies", "movieCats"], ["series", "seriesCats"], ["radio", "radioCats"]];
      const rows = await Promise.all(keys.map(([k, c]) => Promise.all([DB.getContent(sub.id, k), DB.getContent(sub.id, c)])));
      if (DB.getActiveSubId() !== sub.id) return false;
      keys.forEach(([k], i) => {
        state.items[k] = rows[i][0] || [];
        state.cats[k] = rows[i][1] || [];
      });
      renderLists();
    } catch {
      if (DB.getSubs().some((s) => s.id === sub.id) && ((_a = sub.accountInfo) == null ? void 0 : _a.status)) DB.saveSub(sub);
      renderLists();
      renderHome();
      toast(tr("\u0645\u0634\u0643\u0644\u0629 \u0641\u064A \u062A\u062D\u062F\u064A\u062B \u0627\u0644\u0642\u0627\u0626\u0645\u0629. \u0627\u062A\u0623\u0643\u062F \u0645\u0646 \u0627\u0644\u0627\u0634\u062A\u0631\u0627\u0643 \u0648\u0627\u0644\u0646\u062A."), 4500);
      return false;
    } finally {
      state.loading = false;
      if (state.queued) {
        state.queued = false;
        void loadActiveContent(false);
      }
    }
    showEmptyIfNeeded();
    if (state.view === "epg") renderGuide();
    return true;
  }
  async function openItem(item) {
    const sub = DB.getSubs().find((s) => s.id === item.subId);
    if (!sub) return;
    if (item.type === "series") {
      openSeries(sub, item);
      return;
    }
    if (state.view === "live" && item.type === "live") {
      if (!Player.current() || Player.current().item.streamId !== item.streamId || Player.current().sub.id !== sub.id) Player.play(sub, item, null, true);
      else Player.expand();
      return;
    }
    Player.play(sub, item);
  }
  async function openSeries(sub, item) {
    if (sub.kind !== "xtream") {
      Player.play(sub, item);
      return;
    }
    const panel = $("series-panel");
    panel.innerHTML = '<p class="hint">' + esc(tr("\u062C\u0627\u0631\u064A \u062A\u062D\u0645\u064A\u0644 \u0627\u0644\u062D\u0644\u0642\u0627\u062A...")) + "</p>";
    panel.classList.remove("hidden");
    $("player-overlay").classList.remove("hidden");
    $("player-title").textContent = item.name;
    try {
      const data = await Sources.seriesInfo(sub, item.streamId);
      panel.innerHTML = "";
      if (!data.seasons.length) {
        panel.innerHTML = '<p class="hint">' + esc(tr("\u0645\u0641\u064A\u0634 \u062D\u0644\u0642\u0627\u062A \u0645\u062A\u0627\u062D\u0629.")) + "</p>";
        return;
      }
      const seasonsRow = document.createElement("div");
      seasonsRow.className = "season-row";
      const epsBox = document.createElement("div");
      const showSeason = (s) => {
        epsBox.innerHTML = "";
        for (const ep of s.episodes) {
          const row = document.createElement("div");
          row.className = "episode-row";
          row.tabIndex = 0;
          row.setAttribute("role", "button");
          row.onkeydown = (e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              row.click();
            }
          };
          row.innerHTML = (Sources.httpsUrl(ep.img) ? '<img loading="lazy" src="' + esc(Sources.httpsUrl(ep.img)) + `" onerror="this.style.display='none'">` : "") + '<span class="ep-name">' + esc(ep.title) + "</span>";
          row.onclick = () => Player.play(sub, { subId: sub.id, type: "episode", streamId: ep.id, name: item.name + " \u2014 " + ep.title, icon: ep.img, extra: { ext: ep.ext } });
          epsBox.appendChild(row);
        }
      };
      data.seasons.forEach((s, i) => {
        const b = document.createElement("button");
        b.className = "chip" + (i === 0 ? " active" : "");
        b.textContent = tr("\u0645\u0648\u0633\u0645 ") + s.season;
        b.onclick = () => {
          seasonsRow.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
          b.classList.add("active");
          showSeason(s);
        };
        seasonsRow.appendChild(b);
      });
      panel.appendChild(seasonsRow);
      panel.appendChild(epsBox);
      showSeason(data.seasons[0]);
    } catch (e) {
      panel.innerHTML = '<p class="hint">' + esc(tr("\u062D\u0635\u0644 \u062E\u0637\u0623 \u0641\u064A \u062A\u062D\u0645\u064A\u0644 \u0627\u0644\u062D\u0644\u0642\u0627\u062A.")) + "</p>";
    }
  }
  function doSearch(q) {
    const grid = $("search-grid");
    grid.innerHTML = "";
    q = (q || "").trim().toLowerCase();
    if (q.length < 2) return;
    const all = [].concat(state.items.live, state.items.movies, state.items.series, state.items.radio);
    const seen = /* @__PURE__ */ new Set();
    const results = [];
    for (const it of all) {
      const k = it.type + ":" + it.streamId;
      if (seen.has(k)) continue;
      if ((it.name || "").toLowerCase().indexOf(q) !== -1) {
        seen.add(k);
        results.push(it);
      }
      if (results.length >= 120) break;
    }
    if (!results.length) {
      grid.innerHTML = '<p class="hint">' + esc(tr("\u0644\u0627 \u0646\u062A\u0627\u0626\u062C.")) + "</p>";
      return;
    }
    const frag = document.createDocumentFragment();
    for (const it of results) frag.appendChild(cardFor(it, it.type !== "live"));
    grid.appendChild(frag);
  }
  let sheetKind = "xtream";
  function openSheet() {
    showPassword(false);
    $("sub-error").classList.add("hidden");
    $("sub-sheet").classList.remove("hidden");
    $("chip-" + sheetKind).focus();
  }
  function showPassword(on) {
    const input = $("x-pass"), btn = $("x-pass-toggle");
    input.type = on ? "text" : "password";
    btn.setAttribute("aria-pressed", String(on));
  }
  function closeSheet() {
    showPassword(false);
    $("allow-http").checked = false;
    $("http-warning").classList.add("hidden");
    $("sub-sheet").classList.add("hidden");
    for (const id of ["x-name", "x-server", "x-user", "x-pass", "m-name", "m-url"]) $(id).value = "";
    (state.view === "settings" ? $("btn-add-sub") : $("btn-add-first")).focus();
  }
  function syncHttpWarning(reset = false) {
    if (reset) $("allow-http").checked = false;
    const input = $(sheetKind === "xtream" ? "x-server" : "m-url");
    $("http-warning").classList.toggle("hidden", !/^http:\/\//i.test(input.value.trim()));
  }
  function setKind(k) {
    sheetKind = k;
    showPassword(false);
    $("chip-xtream").classList.toggle("active", k === "xtream");
    $("chip-m3u").classList.toggle("active", k === "m3u");
    $("form-xtream").classList.toggle("hidden", k !== "xtream");
    $("form-m3u").classList.toggle("hidden", k !== "m3u");
    syncHttpWarning(true);
  }
  async function saveSub() {
    const err = $("sub-error");
    err.classList.add("hidden");
    let sub;
    const endpoint = $(sheetKind === "xtream" ? "x-server" : "m-url").value.trim();
    const insecure = Sources.mediaUrl(endpoint, void 0, true).startsWith("http:");
    const allowHttp = false;
    if (insecure && !allowHttp) {
      err.textContent = tr("\u0646\u0633\u062E\u0629 \u0627\u0644\u062A\u0644\u0641\u0632\u064A\u0648\u0646 \u0628\u062A\u062D\u062A\u0627\u062C \u0631\u0627\u0628\u0637 HTTPS.");
      err.classList.remove("hidden");
      $("allow-http").focus();
      return;
    }
    if (sheetKind === "xtream") {
      const server = $("x-server").value.trim(), user = $("x-user").value.trim(), pass = $("x-pass").value;
      if (!server || !user || !pass) {
        err.textContent = tr("\u0627\u0645\u0644\u0623 \u0631\u0627\u0628\u0637 \u0627\u0644\u0633\u064A\u0631\u0641\u0631 \u0648\u0627\u0633\u0645 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u0648\u0643\u0644\u0645\u0629 \u0627\u0644\u0633\u0631.");
        err.classList.remove("hidden");
        return;
      }
      try {
        Sources.normalizeServer(server, allowHttp);
      } catch {
        err.textContent = tr("\u0627\u0643\u062A\u0628 \u0631\u0627\u0628\u0637 \u0633\u064A\u0631\u0641\u0631 \u0635\u0627\u0644\u062D \u064A\u0628\u062F\u0623 \u0628\u0640 HTTP \u0623\u0648 HTTPS.");
        err.classList.remove("hidden");
        return;
      }
      sub = { id: "sub-" + Date.now(), kind: "xtream", name: $("x-name").value.trim() || tr("\u0627\u0634\u062A\u0631\u0627\u0643 Xtream"), server, username: user, password: pass, allowHttp };
    } else {
      const url = $("m-url").value.trim();
      if (!Sources.mediaUrl(url, void 0, allowHttp)) {
        err.textContent = tr("\u062D\u0637 \u0631\u0627\u0628\u0637 HTTP \u0623\u0648 HTTPS \u0635\u0627\u0644\u062D \u0644\u0645\u0644\u0641 M3U.");
        err.classList.remove("hidden");
        return;
      }
      sub = { id: "sub-" + Date.now(), kind: "m3u", name: $("m-name").value.trim() || tr("\u0642\u0627\u0626\u0645\u0629 M3U"), url, allowHttp };
    }
    const btn = $("btn-save-sub");
    btn.disabled = true;
    btn.textContent = tr("\u062C\u0627\u0631\u064A \u0627\u0644\u0641\u062D\u0635...");
    try {
      const data = await Sources.testAndLoad(sub);
      await saveContent(sub, data);
      DB.setActiveSubId(sub.id);
      closeSheet();
      toast(tr("\u062A\u0645\u0627\u0645! \u0627\u062A\u062D\u0641\u0638 \u0627\u0644\u0627\u0634\u062A\u0631\u0627\u0643"));
      await loadActiveContent(false);
      renderSettings();
    } catch (e) {
      err.textContent = tr("\u0645\u0634 \u0642\u0627\u062F\u0631 \u0623\u0648\u0635\u0644 \u0644\u0644\u0627\u0634\u062A\u0631\u0627\u0643. \u0627\u062A\u0623\u0643\u062F \u0645\u0646 \u0627\u0644\u0631\u0627\u0628\u0637 \u0648\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u062F\u062E\u0648\u0644 \u0648\u0627\u0644\u0646\u062A.");
      err.classList.remove("hidden");
    } finally {
      btn.disabled = false;
      btn.textContent = tr("\u062D\u0641\u0638 \u0648\u0641\u062A\u062D");
    }
  }
  function renderGuide() {
    const grid = $("guide-grid"), sub = DB.getActiveSub();
    grid.replaceChildren();
    const status = $("guide-instruction");
    status.textContent = tr("\u0627\u062E\u062A\u0627\u0631 \u0642\u0646\u0627\u0629 \u0639\u0634\u0627\u0646 \u062A\u0634\u0648\u0641 \u0645\u0648\u0627\u0639\u064A\u062F \u0627\u0644\u0628\u0631\u0627\u0645\u062C.");
    for (const item of state.items.live.slice(0, 400)) {
      const b = document.createElement("button");
      b.className = "btn ghost";
      b.textContent = item.name;
      grid.append(b);
      b.onclick = async () => {
        status.textContent = tr("\u062C\u0627\u0631\u064A \u062A\u062D\u0645\u064A\u0644 \u0627\u0644\u062F\u0644\u064A\u0644...");
        grid.replaceChildren();
        const back = document.createElement("button");
        back.className = "btn ghost";
        back.textContent = tr("\u0631\u062C\u0648\u0639 \u0644\u0644\u0642\u0646\u0648\u0627\u062A");
        back.onclick = renderGuide;
        grid.append(back);
        back.focus();
        let list;
        try {
          list = (await EPG.fullGuide(sub, item)).slice(0, 48);
        } catch {
          if (back.isConnected) status.textContent = tr("\u0627\u0644\u062F\u0644\u064A\u0644 \u0645\u0634 \u0645\u062A\u0627\u062D \u062F\u0644\u0648\u0642\u062A\u064A.");
          return;
        }
        if (!back.isConnected) return;
        status.textContent = list.length ? item.name : tr("\u0627\u0644\u0645\u0635\u062F\u0631 \u0645\u0648\u0641\u0651\u0631\u0634 \u0645\u0648\u0627\u0639\u064A\u062F \u0644\u0644\u0642\u0646\u0627\u0629 \u062F\u064A.");
        for (const x of list) {
          const p = document.createElement("p");
          p.className = "guide-program";
          p.textContent = EPG.fmt(x.start) + " \xB7 " + x.title;
          grid.append(p);
        }
      };
    }
  }
  window.tayarBack = () => {
    var _a;
    if (!$("activation-gate").classList.contains("hidden")) return ((_a = window.TayarActivation) == null ? void 0 : _a.close()) || false;
    if (!$("pin-gate").classList.contains("hidden")) return TayarPrefs.closePin();
    if (!$("sub-sheet").classList.contains("hidden")) {
      closeSheet();
      return true;
    }
    if (!$("player-overlay").classList.contains("hidden")) {
      if (Player.canDock()) Player.dock();
      else Player.close();
      return true;
    }
    if (state.view !== "home") {
      showView("home");
      return true;
    }
    return false;
  };
  function bindRemote() {
    document.addEventListener("keydown", (e) => {
      var _a;
      const overlay = ["tv-id-consent", "activation-connection", "activation-gate", "pin-gate", "sub-sheet", "player-overlay", "view-settings"].map($).find((x) => !x.classList.contains("hidden") && !(x.id === "player-overlay" && x.classList.contains("docked")));
      if (e.key === "Escape" || e.key === "GoBack" || e.key === "BrowserBack") {
        if (window.tayarBack()) e.preventDefault();
        return;
      }
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!d || /^(VIDEO|TEXTAREA)$/.test(e.target.tagName) || ["INPUT", "SELECT"].includes(e.target.tagName) && d[0]) return;
      const controls = [...(overlay || document).querySelectorAll('button:not(:disabled),input,select,[tabindex="0"]')].filter((x) => x.getClientRects().length && !x.closest("[inert]"));
      const current = document.activeElement;
      if (!controls.includes(current)) {
        (_a = controls[0]) == null ? void 0 : _a.focus();
        return;
      }
      const g = (x) => {
        const r = x.getBoundingClientRect();
        return [r.left + r.width / 2, r.top + r.height / 2];
      };
      const [a, b] = g(current);
      let best, score = Infinity;
      for (const el of controls) {
        if (el === current) continue;
        const [x, y] = g(el);
        const along = (x - a) * d[0] + (y - b) * d[1], cross = Math.abs((x - a) * d[1] + (y - b) * d[0]);
        if (along < 6) continue;
        const cost = along + 3 * cross;
        if (cost < score) {
          score = cost;
          best = el;
        }
      }
      if (best) {
        e.preventDefault();
        best.focus();
      }
    });
  }
  function showView(view) {
    var _a, _b;
    if (view !== state.view && Player.current() && Player.isDocked()) Player.close();
    state.view = view;
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.dataset.view === view));
    showEmptyIfNeeded();
    ensureList(view);
    if (view === "favorites") renderFavorites();
    if (view === "settings") renderSettings();
    if (view === "epg") renderGuide();
    if (view === "search") $("search-input").focus();
    else if (view === "home") $("tile-live").focus();
    else if (view === "settings") $("settings-close").focus();
    else (_b = (_a = $(view + "-cats")) == null ? void 0 : _a.querySelector("button")) == null ? void 0 : _b.focus();
  }
  document.addEventListener("DOMContentLoaded", async () => {
    Player.bind();
    bindRemote();
    for (const t of document.querySelectorAll("button[data-view],button[data-home-view]")) t.onclick = () => showView(t.dataset.view || t.dataset.homeView);
    $("top-home").onclick = () => showView("home");
    $("btn-settings").onclick = () => showView("settings");
    $("btn-manage").onclick = () => {
      if (!DB.getSubs().length) openSheet();
      else {
        showView("settings");
        $("btn-add-sub").focus();
      }
    };
    $("settings-close").onclick = () => showView("home");
    $("live-full").onclick = () => Player.expand();
    window.addEventListener("tayar-preference", (e) => {
      if (e.detail === "refresh") void autoRefresh();
      else renderLists();
    });
    window.addEventListener("tayar-toast", (e) => toast(e.detail));
    window.addEventListener("tayar-step", (e) => stepChannel(e.detail));
    window.addEventListener("tayar-playing", renderQuick);
    window.addEventListener("tayar-player-close", () => {
      renderRails();
      if (state.view === "favorites") renderFavorites();
    });
    window.addEventListener("focus", autoRefresh);
    document.addEventListener("visibilitychange", autoRefresh);
    setInterval(autoRefresh, 15 * 60 * 1e3);
    $("btn-add-first").addEventListener("click", openSheet);
    $("btn-add-sub").addEventListener("click", openSheet);
    $("btn-cancel-sub").addEventListener("click", closeSheet);
    $("btn-save-sub").addEventListener("click", saveSub);
    for (const id of ["x-server", "m-url"]) $(id).addEventListener("input", () => syncHttpWarning(true));
    $("chip-xtream").addEventListener("click", () => setKind("xtream"));
    $("x-pass-toggle").addEventListener("pointerdown", (e) => {
      if (document.activeElement === $("x-pass")) e.preventDefault();
    });
    $("x-pass-toggle").addEventListener("click", () => showPassword($("x-pass").type === "password"));
    $("chip-m3u").addEventListener("click", () => setKind("m3u"));
    $("btn-refresh").addEventListener("click", async () => {
      const sub = DB.getActiveSub();
      if (!sub) return;
      toast(tr("\u062C\u0627\u0631\u064A \u062A\u062D\u062F\u064A\u062B \u0627\u0644\u0642\u0648\u0627\u0626\u0645..."));
      if (await loadActiveContent(true)) toast(tr("\u0627\u062A\u062D\u062F\u062B\u062A"));
    });
    let searchTimer = null;
    $("search-input").addEventListener("input", (ev) => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => doSearch(ev.target.value), 300);
    });
    showEmptyIfNeeded();
    await loadActiveContent(false);
    await autoRefresh();
    if (TayarPrefs.get("last") === "on" && !$("app-shell").inert && document.activeElement === document.body && ["activation-gate", "pin-gate"].every((id) => $(id).classList.contains("hidden"))) {
      const last = DB.getRecents().find((i) => i.type === "live" && i.subId === DB.getActiveSubId());
      if (last) openItem(last);
    }
    if (document.activeElement === document.body) $("tile-live").focus();
  });
})();
