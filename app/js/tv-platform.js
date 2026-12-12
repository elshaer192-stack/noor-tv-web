(() => {
  const platform = document.documentElement.dataset.tvPlatform;
  const lg = platform === "webos";
  const tizen = platform === "tizen";
  const web = platform === "web";
  if (!lg && !tizen && !web) return;
  if (typeof AbortSignal.timeout !== "function") AbortSignal.timeout = (ms) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    controller.signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
    return controller.signal;
  };
  async function consent() {
    if (!lg || localStorage.getItem("noor.tv.id-consent") === "yes") return;
    if (document.readyState === "loading") await new Promise((resolve) => document.addEventListener("DOMContentLoaded", resolve, { once: true }));
    const dialog = document.getElementById("tv-id-consent");
    dialog.classList.remove("hidden");
    await new Promise((resolve, reject) => {
      const yes = document.getElementById("tv-id-allow"), no = document.getElementById("tv-id-decline");
      const finish = () => {
        yes.onclick = no.onclick = null;
        dialog.classList.add("hidden");
      };
      yes.onclick = () => {
        finish();
        try {
          localStorage.setItem("noor.tv.id-consent", "yes");
          resolve();
        } catch (e) {
          reject(e);
        }
      };
      no.onclick = () => {
        finish();
        reject(Object.assign(new Error("Permission declined"), { code: "device-consent" }));
      };
      no.focus();
    });
  }
  function webDeviceId() {
    const key = "noor.tv.web-device";
    let raw = "";
    try {
      raw = localStorage.getItem(key) || "";
    } catch (e) {}
    if (!/^[0-9a-f]{32}$/.test(raw)) {
      const bytes = new Uint8Array(16);
      if (window.crypto && typeof window.crypto.getRandomValues === "function") window.crypto.getRandomValues(bytes);
      else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
      raw = Array.from(bytes, (n) => n.toString(16).padStart(2, "0")).join("");
      try {
        localStorage.setItem(key, raw);
      } catch (e) {}
    }
    return raw;
  }
  async function getId() {
    await consent();
    let raw;
    if (lg) {
      raw = await new Promise((resolve, reject) => {
        const svc = window.webOS && window.webOS.service;
        if (!svc || typeof svc.request !== "function") {
          reject(new Error("TV device API unavailable"));
          return;
        }
        const timer = setTimeout(() => reject(new Error("TV device ID timed out")), 5e3);
        const end = (callback, value) => {
          clearTimeout(timer);
          callback(value);
        };
        try {
          svc.request("luna://com.webos.service.sm", {
            method: "deviceid/getIDs",
            parameters: { idType: ["LGUDID"] },
            onSuccess: (r) => {
              const list = r && r.idList ? r.idList : [];
              const found = list.find((item) => item.idType === "LGUDID");
              end(resolve, found && found.idValue);
            },
            onFailure: () => end(reject, new Error("TV device ID unavailable"))
          });
        } catch (e) {
          end(reject, e);
        }
      });
    } else if (tizen) {
      raw = window.webapis && window.webapis.productinfo ? window.webapis.productinfo.getDuid() : void 0;
    } else {
      raw = webDeviceId();
    }
    if (typeof raw !== "string" || !raw.trim()) throw new Error("TV device ID unavailable");
    const scoped = "noor-tv:v1:" + platform + ":" + raw.trim().toLowerCase();
    if (!(window.crypto && window.crypto.subtle)) return { id: window.sha256(scoped) };
    const hash = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(scoped));
    return { id: Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, "0")).join("") };
  }
  window.NoorTVPlatform = { platform, getId, preferNativeHls: lg };
  document.addEventListener("keydown", (e) => {
    const isBack = e.keyCode === 461 || e.keyCode === 10009 || (web && (e.keyCode === 27 || e.key === "GoBack" || e.key === "BrowserBack"));
    if (!isBack) return;
    const dialog = document.getElementById("tv-id-consent");
    if (dialog && !dialog.classList.contains("hidden")) {
      e.preventDefault();
      e.stopImmediatePropagation();
      document.getElementById("tv-id-decline").click();
      return;
    }
    if (window.tayarBack && window.tayarBack.call(window)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (lg && window.webOS && window.webOS.platformBack) {
      e.preventDefault();
      e.stopImmediatePropagation();
      window.webOS.platformBack();
    } else if (tizen && window.tizen && window.tizen.application) {
      e.preventDefault();
      e.stopImmediatePropagation();
      window.tizen.application.getCurrentApplication().exit();
    }
  }, true);
})();
