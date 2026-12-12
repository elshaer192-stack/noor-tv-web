(() => {
  var _a;
  let frame = 0, activeOverlay;
  function update() {
    frame = 0;
    const field = document.activeElement, box = (field == null ? void 0 : field.matches("input:not([type=checkbox]):not([type=radio]),textarea")) && field.closest(".sheet-backdrop:not(.hidden)");
    if (activeOverlay && activeOverlay !== box) activeOverlay.removeAttribute("data-keyboard");
    activeOverlay = box;
    if (!box) return;
    const vp = window.visualViewport;
    if (vp && Math.abs(vp.scale - 1) > 0.01) {
      box.removeAttribute("data-keyboard");
      return;
    }
    const height = (vp == null ? void 0 : vp.height) || window.innerHeight, top = (vp == null ? void 0 : vp.offsetTop) || 0;
    box.style.setProperty("--typing-height", Math.round(height) + "px");
    box.style.setProperty("--typing-top", Math.round(top) + "px");
    box.dataset.keyboard = "open";
    const sheet = field.closest(".sheet"), r = field.getBoundingClientRect(), s = sheet.getBoundingClientRect(), pad = 12;
    if (r.bottom > s.bottom - pad) sheet.scrollTop += r.bottom - s.bottom + pad;
    else if (r.top < s.top + pad) sheet.scrollTop += r.top - s.top - pad;
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  for (const event of ["focusin", "focusout"]) document.addEventListener(event, schedule);
  window.addEventListener("resize", schedule);
  for (const event of ["resize", "scroll"]) (_a = window.visualViewport) == null ? void 0 : _a.addEventListener(event, schedule);
})();
