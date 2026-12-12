(function() {
  const { tr } = NoorLocale;
  const $ = (id) => document.getElementById(id), store = localStorage, prefix = "tayar.pref.", keys = ["refresh", "cats", "items", "view", "size", "motion", "last"];
  const defaults = { refresh: "daily", cats: "source", items: "source", view: "grid", size: "md", motion: "on", last: "off" };
  const readPin = () => {
    try {
      return JSON.parse(store.getItem(prefix + "pin"));
    } catch {
      return null;
    }
  };
  const bytes = (v) => new TextEncoder().encode(v);
  const hash = async (pin, salt) => {
    const k = await crypto.subtle.importKey("raw", bytes(pin), "PBKDF2", false, ["deriveBits"]);
    return Array.from(new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", iterations: 21e4, salt: bytes(salt) }, k, 256)), (b) => b.toString(16).padStart(2, "0")).join("");
  };
  let step = "", pending = "", busy = false, tries = 0, retryAt = 0;
  function show(mode) {
    step = mode;
    pending = "";
    $("pin-gate").classList.remove("hidden");
    $("pin-shell").inert = true;
    $("pin-value").value = "";
    $("pin-cancel").classList.toggle("hidden", mode === "unlock");
    $("pin-message").textContent = mode === "new" ? tr("\u0627\u062E\u062A\u0627\u0631 \u0631\u0642\u0645 \u0633\u0631\u064A \u0645\u0646 \u0664 \u0625\u0644\u0649 \u0668 \u0623\u0631\u0642\u0627\u0645.") : mode === "unlock" ? tr("\u0627\u0643\u062A\u0628 \u0627\u0644\u0631\u0642\u0645 \u0627\u0644\u0633\u0631\u064A \u0639\u0634\u0627\u0646 \u062A\u0641\u062A\u062D \u0646\u0648\u0631 TV.") : tr("\u0627\u0643\u062A\u0628 \u0627\u0644\u0631\u0642\u0645 \u0627\u0644\u0633\u0631\u064A \u0627\u0644\u062D\u0627\u0644\u064A.");
    $("pin-value").focus();
  }
  function close() {
    if (step === "unlock") return false;
    step = "";
    pending = "";
    $("pin-value").value = "";
    $("pin-shell").inert = false;
    $("pin-gate").classList.add("hidden");
    $("pin-manage").focus();
    return true;
  }
  function sync() {
    const has = !!readPin();
    $("pin-state").textContent = has ? tr("\u0645\u0641\u0639\u0651\u0644") : tr("\u0645\u062A\u0648\u0642\u0641");
    $("pin-disable").classList.toggle("hidden", !has);
    $("pin-manage").textContent = has ? tr("\u062A\u063A\u064A\u064A\u0631 \u0627\u0644\u0631\u0642\u0645 \u0627\u0644\u0633\u0631\u064A") : tr("\u062A\u0639\u064A\u064A\u0646 \u0631\u0642\u0645 \u0633\u0631\u064A");
  }
  const Pref = { get: (k) => store.getItem(prefix + k) || defaults[k], closePin: close };
  window.TayarPrefs = Pref;
  document.addEventListener("DOMContentLoaded", () => {
    const applyLook = () => {
      const r = document.documentElement.dataset;
      r.theme = "dark";
      r.view = Pref.get("view");
      r.size = Pref.get("size");
      r.motion = Pref.get("motion");
    };
    applyLook();
    sync();
    for (const k of keys) {
      const n = $("pref-" + k);
      n.value = Pref.get(k);
      n.onchange = () => {
        store.setItem(prefix + k, n.value);
        applyLook();
        window.dispatchEvent(new CustomEvent("tayar-preference", { detail: k }));
      };
    }
    $("pin-manage").onclick = () => show(readPin() ? "change" : "new");
    $("pin-disable").onclick = () => show("disable");
    $("pin-cancel").onclick = close;
    $("pin-form").onsubmit = async (e) => {
      e.preventDefault();
      if (busy) return;
      const field = $("pin-value"), msg = $("pin-message");
      const n = field.value.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) >= 1776 ? d.charCodeAt(0) - 1776 : d.charCodeAt(0) - 1632));
      field.value = "";
      field.focus();
      if (!/^[0-9]{4,8}$/.test(n)) {
        msg.textContent = tr("\u0627\u0643\u062A\u0628 \u0645\u0646 \u0664 \u0625\u0644\u0649 \u0668 \u0623\u0631\u0642\u0627\u0645.");
        return;
      }
      if (Date.now() < retryAt) {
        msg.textContent = tr("\u0645\u062D\u0627\u0648\u0644\u0627\u062A \u0643\u062A\u064A\u0631. \u062C\u0631\u0651\u0628 \u0628\u0639\u062F \u0646\u0635 \u062F\u0642\u064A\u0642\u0629.");
        return;
      }
      busy = true;
      try {
        if (step === "new") {
          pending = n;
          step = "confirm";
          msg.textContent = tr("\u0627\u0643\u062A\u0628 \u0646\u0641\u0633 \u0627\u0644\u0631\u0642\u0645 \u0645\u0631\u0629 \u062A\u0627\u0646\u064A\u0629 \u0644\u0644\u062A\u0623\u0643\u064A\u062F.");
          return;
        }
        if (step === "confirm") {
          if (n !== pending) {
            step = "new";
            pending = "";
            msg.textContent = tr("\u0627\u0644\u0631\u0642\u0645\u064A\u0646 \u0645\u062E\u062A\u0644\u0641\u064A\u0646. \u0627\u062E\u062A\u0627\u0631 \u0631\u0642\u0645 \u0648\u062C\u0631\u0651\u0628 \u062A\u0627\u0646\u064A.");
            return;
          }
          const salt = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, "0")).join("");
          store.setItem(prefix + "pin", JSON.stringify({ salt, digest: await hash(n, salt) }));
          sync();
          close();
          return;
        }
        const saved = readPin();
        if (!saved || await hash(n, saved.salt) !== saved.digest) {
          if (++tries >= 5) {
            retryAt = Date.now() + 3e4;
            tries = 0;
          }
          msg.textContent = tr("\u0627\u0644\u0631\u0642\u0645 \u0627\u0644\u0633\u0631\u064A \u0645\u0634 \u0635\u062D\u064A\u062D.");
          return;
        }
        tries = 0;
        if (step === "unlock") {
          step = "unlocked";
          close();
          $("tile-live").focus();
        } else if (step === "change") show("new");
        else if (step === "disable") {
          store.removeItem(prefix + "pin");
          sync();
          close();
        }
      } catch {
        msg.textContent = tr("\u0645\u0642\u062F\u0631\u0646\u0627\u0634 \u0646\u0643\u0645\u0651\u0644. \u062C\u0631\u0651\u0628 \u062A\u0627\u0646\u064A.");
      } finally {
        busy = false;
      }
    };
    if (readPin()) show("unlock");
  });
})();
