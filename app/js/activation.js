(function() {
  const { tr } = NoorLocale;
  const c = window.TAYAR_LICENSE, el = (id) => document.getElementById(id);
  const modal = () => el("activation-gate");
  let device, busy = false, access = Boolean(c && c.mode === "preview"), refreshTimer, entry = false, lastExpiry, lastActiveAt = 0, opening = true, offline = false, confirmedLocked = false, expiryTimer;
  const gateMS = 15 * 60 * 1e3;
  function status(data) {
    const tick = el("trial-chip"), remaining = el("license-duration");
    remaining.textContent = "";
    tick.textContent = data.state === "preview" ? tr("\u0645\u0639\u0627\u064A\u0646\u0629 \u062E\u0627\u0635\u0629") : data.state === "active" ? NoorLocale.lang === "en" ? "Activated" : tr("\u0645\u0641\u0639\u0651\u0644") : data.state === "trial" ? tr("\u062A\u062C\u0631\u0628\u0629 \u0645\u062C\u0627\u0646\u064A\u0629") : data.state === "offline" ? tr("\u0645\u0634 \u0645\u062A\u0627\u062D \u062F\u0644\u0648\u0642\u062A\u064A") : tr("\u0627\u0644\u062A\u0641\u0639\u064A\u0644 \u0645\u0637\u0644\u0648\u0628");
    if (data.state === "active") remaining.textContent = tr("\u0645\u062F\u0649 \u0627\u0644\u062D\u064A\u0627\u0629");
    if (data.state === "trial") {
      const d = Math.max(0, Math.ceil((Date.parse(data.expires_at) - Date.now()) / 864e5));
      if (Number.isFinite(d)) remaining.textContent = NoorLocale.days(d);
    }
    el("activation-open").classList.toggle("hidden", data.state !== "trial");
  }
  async function identify() {
    var _a;
    if (!device) {
      const raw = (_a = await window.NoorTVPlatform.getId()) == null ? void 0 : _a.id;
      if (!/^[0-9a-f]{64}$/.test(raw || "")) throw new Error("device");
      device = raw;
      el("home-device").textContent = raw.slice(0, 12).toUpperCase().match(/.{4}/g).join("-");
      el("activation-device").textContent = el("home-device").textContent;
      el("activation-device-line").hidden = false;
    }
    return device;
  }
  async function readSales() {
    el("activation-sales").hidden = true;
    try {
      const url = new URL(c.endpoint);
      if (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url.origin)) return;
      const r = await fetch(url.origin + "/rest/v1/rpc/tayar_sales_contact", { method: "POST", headers: { "content-type": "application/json", apikey: c.anonKey }, body: "{}", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5e3) });
      if (!r.ok) return;
      const { sales_whatsapp } = await r.json();
      if (!/^\+[1-9][0-9]{7,14}$/.test(sales_whatsapp || "")) return;
      el("activation-sales-number").textContent = sales_whatsapp;
      el("activation-sales").hidden = false;
    } catch {
    }
  }
  function applyAccess(focus = false) {
    var _a;
    const wasLocked = !modal().classList.contains("hidden");
    if (!access && ((_a = window.Player) == null ? void 0 : _a.current())) window.Player.close();
    const gate = !access && !opening && !offline || entry;
    const connection = el("activation-connection");
    const showConnection = offline && !access, wasConnection = !connection.classList.contains("hidden");
    connection.classList.toggle("hidden", !showConnection);
    el("app-shell").inert = !access || entry;
    if (gate && (!wasLocked || focus)) void readSales();
    modal().classList.toggle("hidden", !gate);
    el("activation-close").classList.toggle("hidden", !access || !entry);
    if (access && !gate && (wasLocked || wasConnection || document.activeElement === document.body) && el("pin-gate").classList.contains("hidden")) el("tile-live").focus();
    if (showConnection && !wasConnection) el("activation-connection-retry").focus();
    if (gate && (focus || !wasLocked)) el("activation-code").focus();
  }
  function schedule(expiresAt) {
    clearTimeout(refreshTimer);
    if (!access) return;
    const remaining = expiresAt ? Date.parse(expiresAt) - Date.now() : gateMS;
    refreshTimer = setTimeout(() => verify(), Math.min(gateMS, Math.max(1e3, remaining)));
  }
  async function verify(code) {
    if (busy) return;
    busy = true;
    const message = el("activation-msg"), button = el("activation-submit"), retry = el("activation-connection-retry");
    button.disabled = retry.disabled = true;
    clearTimeout(refreshTimer);
    if (entry || !modal().classList.contains("hidden")) message.textContent = tr("\u062C\u0627\u0631\u064A \u0627\u0644\u062A\u062D\u0642\u0642\u2026");
    try {
      if (!c || c.mode !== "production" || !Sources.httpsUrl(c.endpoint)) throw new Error();
      await identify();
      const r = await fetch(c.endpoint, { method: "POST", headers: { "content-type": "application/json", apikey: c.anonKey }, body: JSON.stringify({ p_device: device, p_code: code || null }), cache: "no-store", credentials: "omit", redirect: "error", signal: AbortSignal.timeout(12e3) });
      if (!r.ok) throw new Error();
      const data = await r.json();
      if (!data || !["active", "trial", "locked", "rate_limited", "code_invalid"].includes(data.state)) throw new Error();
      if (!code && ["rate_limited", "code_invalid"].includes(data.state)) throw new Error();
      if (data.state === "trial" && !(Date.parse(data.expires_at) > Date.now())) data.state = "locked";
      opening = offline = false;
      if (data.state === "locked") confirmedLocked = true;
      else if (["active", "trial"].includes(data.state)) confirmedLocked = false;
      if (data.state === "active") lastActiveAt = Date.now();
      else if (data.state === "trial" || data.state === "locked") lastActiveAt = 0;
      const denied = entry && access && ["rate_limited", "code_invalid"].includes(data.state);
      if (!denied) {
        access = ["active", "trial"].includes(data.state);
        status(data);
        if (data.state === "active") entry = false;
      }
      if (!access) entry = false;
      if (!access || entry) {
        message.textContent = data.state === "rate_limited" ? tr("\u0645\u062D\u0627\u0648\u0644\u0627\u062A \u0643\u062A\u064A\u0631. \u062C\u0631\u0651\u0628 \u0628\u0639\u062F \u0639\u0634\u0631 \u062F\u0642\u0627\u064A\u0642.") : data.state === "code_invalid" ? tr("\u0627\u0644\u0643\u0648\u062F \u063A\u064A\u0631 \u0635\u0627\u0644\u062D \u0623\u0648 \u0627\u062A\u0633\u062A\u062E\u062F\u0645 \u0642\u0628\u0644 \u0643\u062F\u0647.") : tr("\u0627\u0644\u062A\u062C\u0631\u0628\u0629 \u062E\u0644\u0635\u062A. \u0627\u0643\u062A\u0628 \u0643\u0648\u062F \u0627\u0644\u062A\u0641\u0639\u064A\u0644 \u0639\u0634\u0627\u0646 \u062A\u0643\u0645\u0644.");
      }
      applyAccess();
      if (access) el("activation-code").value = "";
      if (!denied) {
        clearTimeout(expiryTimer);
        lastExpiry = data.state === "trial" ? data.expires_at : null;
        if (lastExpiry) expiryTimer = setTimeout(() => {
          access = false;
          entry = offline = false;
          confirmedLocked = true;
          status({ state: "locked" });
          message.textContent = tr("\u0627\u0644\u062A\u062C\u0631\u0628\u0629 \u062E\u0644\u0635\u062A. \u0627\u0643\u062A\u0628 \u0643\u0648\u062F \u0627\u0644\u062A\u0641\u0639\u064A\u0644 \u0639\u0634\u0627\u0646 \u062A\u0643\u0645\u0644.");
          applyAccess();
          verify();
        }, Math.max(0, Date.parse(lastExpiry) - Date.now()));
      }
      schedule(lastExpiry);
    } catch (err) {
      opening = false;
      const permission = (err == null ? void 0 : err.code) === "device-consent";
      el("activation-connection-title").textContent = tr(permission ? "\u0627\u0644\u0625\u0630\u0646 \u0645\u0637\u0644\u0648\u0628 \u0644\u0644\u062A\u0641\u0639\u064A\u0644" : "\u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u063A\u064A\u0631 \u0645\u062A\u0627\u062D");
      el("activation-connection-copy").textContent = tr(permission ? "\u0648\u0627\u0641\u0642 \u0639\u0644\u0649 \u0627\u0633\u062A\u062E\u062F\u0627\u0645 \u0645\u0639\u0631\u0651\u0641 \u0627\u0644\u062A\u0644\u0641\u0632\u064A\u0648\u0646 \u0639\u0634\u0627\u0646 \u062A\u0643\u0645\u0651\u0644." : "\u0627\u062A\u0623\u0643\u062F \u0645\u0646 \u0627\u062A\u0635\u0627\u0644 \u0627\u0644\u0625\u0646\u062A\u0631\u0646\u062A \u0648\u0627\u0636\u063A\u0637 \u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629.");
      const retryUntil = lastExpiry ? Date.parse(lastExpiry) : lastActiveAt ? lastActiveAt + gateMS + 6e4 : 0;
      const timeLeft = retryUntil - Date.now();
      if (access && timeLeft > 0) {
        if (entry) message.textContent = tr("\u0645\u0634 \u0642\u0627\u062F\u0631\u064A\u0646 \u0646\u062A\u062D\u0642\u0642 \u062F\u0644\u0648\u0642\u062A\u064A. \u0627\u062A\u0623\u0643\u062F \u0645\u0646 \u0627\u0644\u0646\u062A \u0648\u0627\u0636\u063A\u0637 \u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629.");
        refreshTimer = setTimeout(() => verify(), Math.max(1e3, Math.min(15e3, timeLeft)));
      } else {
        access = false;
        entry = false;
        offline = !confirmedLocked;
        status({ state: offline ? "offline" : "locked" });
        applyAccess();
        if (confirmedLocked) message.textContent = tr("\u0645\u0634 \u0642\u0627\u062F\u0631\u064A\u0646 \u0646\u062A\u062D\u0642\u0642 \u062F\u0644\u0648\u0642\u062A\u064A. \u0627\u062A\u0623\u0643\u062F \u0645\u0646 \u0627\u0644\u0646\u062A \u0648\u0627\u0636\u063A\u0637 \u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629.");
      }
    } finally {
      button.disabled = retry.disabled = false;
      busy = false;
    }
  }
  const close = () => {
    if (!entry || !access) return false;
    entry = false;
    el("activation-code").value = "";
    applyAccess();
    return true;
  };
  window.TayarActivation = { close };
  document.addEventListener("DOMContentLoaded", () => {
    if (access) {
      status({ state: "preview" });
      void identify().catch(() => {
      });
      return;
    }
    el("activation-close").onclick = close;
    el("activation-open").onclick = () => {
      entry = true;
      el("activation-msg").textContent = tr("\u0627\u0643\u062A\u0628 \u0643\u0648\u062F \u0646\u0648\u0631 TV \u0639\u0634\u0627\u0646 \u062A\u0641\u0639\u0651\u0644 \u0627\u0644\u062A\u0637\u0628\u064A\u0642 \u0645\u062F\u0649 \u0627\u0644\u062D\u064A\u0627\u0629.");
      applyAccess(true);
    };
    applyAccess(true);
    el("activation-form").onsubmit = (e) => {
      e.preventDefault();
      verify(el("activation-code").value.trim());
    };
    el("activation-retry").onclick = () => verify();
    el("activation-connection-retry").onclick = () => verify();
    window.addEventListener("online", () => {
      if (offline || access) verify();
    });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && access) verify();
    });
    verify();
  });
})();
