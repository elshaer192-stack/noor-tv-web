(function() {
  const LS_SUBS = "iptv.subscriptions";
  const LS_ACTIVE = "iptv.activeSub";
  const LS_FAVS = "iptv.favorites";
  const LS_RECENTS = "iptv.recents";
  function readJSON(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v ? JSON.parse(v) : fallback;
    } catch (e) {
      return fallback;
    }
  }
  function writeJSON(key, val) {
    localStorage.setItem(key, JSON.stringify(val));
  }
  const DB = {
    /* ---- subscriptions ---- */
    getSubs() {
      return readJSON(LS_SUBS, []);
    },
    saveSub(sub) {
      const subs = DB.getSubs();
      const i = subs.findIndex((s) => s.id === sub.id);
      if (i >= 0) subs[i] = sub;
      else subs.push(sub);
      writeJSON(LS_SUBS, subs);
    },
    deleteSub(id) {
      writeJSON(LS_SUBS, DB.getSubs().filter((s) => s.id !== id));
      if (DB.getActiveSubId() === id) localStorage.removeItem(LS_ACTIVE);
      writeJSON(LS_FAVS, DB.getFavs().filter((f) => f.subId !== id));
      writeJSON(LS_RECENTS, DB.getRecents().filter((r) => r.subId !== id));
      return DB.clearContent(id);
    },
    getActiveSubId() {
      return localStorage.getItem(LS_ACTIVE);
    },
    setActiveSubId(id) {
      localStorage.setItem(LS_ACTIVE, id);
    },
    getActiveSub() {
      const id = DB.getActiveSubId();
      return DB.getSubs().find((s) => s.id === id) || null;
    },
    /* ---- favorites ---- */
    getFavs() {
      return readJSON(LS_FAVS, []);
    },
    isFav(item) {
      return DB.getFavs().some((f) => f.subId === item.subId && f.type === item.type && String(f.streamId) === String(item.streamId));
    },
    toggleFav(item) {
      let favs = DB.getFavs();
      const i = favs.findIndex((f) => f.subId === item.subId && f.type === item.type && String(f.streamId) === String(item.streamId));
      if (i >= 0) {
        favs.splice(i, 1);
        writeJSON(LS_FAVS, favs);
        return false;
      }
      favs.push({ subId: item.subId, type: item.type, streamId: item.streamId, name: item.name, icon: item.icon || "", url: item.url || "", extra: item.extra || null });
      writeJSON(LS_FAVS, favs);
      return true;
    },
    /* ---- recently played (on this device only) ---- */
    getRecents() {
      return readJSON(LS_RECENTS, []);
    },
    addRecent(item, pos, dur) {
      if (!item || item.streamId == null) return;
      const same = (r) => r.subId === item.subId && r.type === item.type && String(r.streamId) === String(item.streamId);
      const list = DB.getRecents(), old = list.find(same);
      const rec = { subId: item.subId, type: item.type, streamId: item.streamId, name: item.name || "", icon: item.icon || "", url: item.url || "", extra: item.extra || null, at: Date.now(), pos: pos != null ? pos : old ? old.pos : 0, dur: dur != null ? dur : old ? old.dur : 0 };
      writeJSON(LS_RECENTS, [rec].concat(list.filter((r) => !same(r))).slice(0, 20));
    },
    getRecent(item) {
      return DB.getRecents().find((r) => r.subId === item.subId && r.type === item.type && String(r.streamId) === String(item.streamId)) || null;
    },
    /* ---- IndexedDB content cache ---- */
    _db: null,
    _open() {
      if (DB._db) return Promise.resolve(DB._db);
      return new Promise((resolve, reject) => {
        const req = indexedDB.open("iptv-db", 1);
        req.onupgradeneeded = () => {
          const d = req.result;
          if (!d.objectStoreNames.contains("content")) d.createObjectStore("content", { keyPath: "key" });
        };
        req.onsuccess = () => {
          DB._db = req.result;
          resolve(DB._db);
        };
        req.onerror = () => reject(req.error);
      });
    },
    async setContent(subId, section, items) {
      const d = await DB._open();
      return new Promise((resolve, reject) => {
        const tx = d.transaction("content", "readwrite");
        tx.objectStore("content").put({ key: subId + ":" + section, items, ts: Date.now() });
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
    },
    async getContent(subId, section) {
      try {
        const d = await DB._open();
        return await new Promise((resolve, reject) => {
          const req = d.transaction("content", "readonly").objectStore("content").get(subId + ":" + section);
          req.onsuccess = () => resolve(req.result ? req.result.items : null);
          req.onerror = () => reject(req.error);
        });
      } catch (e) {
        return null;
      }
    },
    async clearContent(subId) {
      try {
        const d = await DB._open();
        const tx = d.transaction("content", "readwrite");
        const store = tx.objectStore("content");
        ["live", "movies", "series", "liveCats", "movieCats", "seriesCats", "radio", "radioCats"].forEach((sec) => store.delete(subId + ":" + sec));
      } catch (e) {
      }
    }
  };
  window.DB = DB;
})();
