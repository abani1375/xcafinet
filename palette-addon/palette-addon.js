(() => {
  if (window.__xcafinetPaletteAddonLoaded) return;
  window.__xcafinetPaletteAddonLoaded = true;

  const storageKey = "xcafinet-color-palette";
  const palettes = [
    { id: "simple", name: "ساده", description: "سبز متعادل و روشن برای تجربه‌ای خلوت و آشنا.", swatches: ["#087c5a", "#08c98f", "#dff7ed"] },
    { id: "ocean", name: "اقیانوس", description: "آبی آرام برای حس تمرکز و اطمینان.", swatches: ["#1d4ed8", "#60a5fa", "#dbeafe"] },
    { id: "forest", name: "جنگل", description: "سبز عمیق و زنده با حال‌وهوای رشد.", swatches: ["#166534", "#22c55e", "#dcfce7"] },
    { id: "lavender", name: "اسطوخودوس", description: "بنفش نرم برای فضایی آرام و خلاق.", swatches: ["#6d28d9", "#a78bfa", "#ede9fe"] },
    { id: "sunrise", name: "طلوع", description: "نارنجی گرم برای انرژی و صمیمیت.", swatches: ["#c2410c", "#f97316", "#ffedd5"] },
    { id: "rose", name: "رز", description: "صورتی ملایم با حس توجه و همراهی.", swatches: ["#be185d", "#f472b6", "#fce7f3"] },
    { id: "amber", name: "کهربا", description: "طلایی روشن برای خوش‌بینی و گرما.", swatches: ["#a16207", "#f59e0b", "#fef3c7"] },
    { id: "midnight", name: "نیمه‌شب", description: "سرمه‌ای متین برای تمرکز و رسمیت.", swatches: ["#1e3a8a", "#3b82f6", "#dbeafe"] },
    { id: "mint", name: "نعنا", description: "فیروزه‌ای تازه برای تعادل و سبکی.", swatches: ["#0f766e", "#2dd4bf", "#ccfbf1"] },
    { id: "coral", name: "مرجان", description: "مرجانی پرنشاط برای گرما و پویایی.", swatches: ["#b91c1c", "#fb7185", "#ffe4e6"] },
  ];
  const paletteIds = new Set(palettes.map(({ id }) => id));
  const originalFetch = window.fetch.bind(window);
  let authorization = "";
  let activePalette = "simple";
  let observer = null;
  let renderFrame = 0;
  let replayingThemeClick = false;

  window.fetch = (input, init) => {
    const sourceHeaders = init?.headers ?? (input instanceof Request ? input.headers : undefined);
    const requestAuthorization = new Headers(sourceHeaders).get("Authorization");
    if (requestAuthorization) authorization = requestAuthorization;
    return originalFetch(input, init);
  };

  function getStoredPalette() {
    try {
      const palette = localStorage.getItem(storageKey);
      if (!palette) return null;
      if (paletteIds.has(palette)) return palette;
      console.error("Stored XcafiNet palette is invalid; using the simple palette.");
      return "simple";
    } catch (error) {
      console.error("Could not read the XcafiNet palette preference.", error);
      return null;
    }
  }

  function saveStoredPalette(palette) {
    try {
      localStorage.setItem(storageKey, palette);
      return true;
    } catch (error) {
      console.error("Could not save the XcafiNet palette preference.", error);
      return false;
    }
  }

  function applyPalette(palette) {
    if (!paletteIds.has(palette)) {
      console.error("The XcafiNet palette is invalid.");
      return false;
    }
    activePalette = palette;
    document.querySelectorAll(".app-shell").forEach((shell) => {
      shell.dataset.colorPalette = palette;
    });
    updatePanels();
    return true;
  }

  function activeRole() {
    const selectedRole = document.querySelector(".role-switcher button.selected");
    const label = selectedRole?.getAttribute("aria-label") || document.querySelector(".sidebar-label")?.textContent || "";
    if (label.includes("مدیریت")) return "admin";
    if (label.includes("اپراتور")) return "operator";
    return "user";
  }

  function setPanelStatus(message) {
    document.querySelectorAll("[data-palette-addon-panel] .palette-addon-status").forEach((status) => {
      status.textContent = message;
    });
  }

  function updatePanels() {
    const tablists = document.querySelectorAll(".appearance-tabs[role='tablist']");
    tablists.forEach((tablist) => {
      const paletteTab = Array.from(tablist.querySelectorAll("[role='tab']")).find((tab) => {
        const label = tab.textContent.trim();
        return label === "هدر و تولبار" || label === "رنگ سایت";
      });
      if (!paletteTab) return;
      if (paletteTab.textContent.trim() !== "رنگ سایت") paletteTab.textContent = "رنگ سایت";

      const existingPanel = tablist.nextElementSibling?.matches("[data-palette-addon-panel]")
        ? tablist.nextElementSibling
        : null;
      if (paletteTab.getAttribute("aria-selected") !== "true") {
        existingPanel?.remove();
        return;
      }

      const panel = existingPanel || document.createElement("section");
      if (!existingPanel) {
        panel.className = "panel appearance-panel palette-addon-panel";
        panel.dataset.paletteAddonPanel = "true";
        panel.setAttribute("role", "tabpanel");
        panel.innerHTML = `
          <div class="panel-heading">
            <div>
              <h2>پالت رنگ سایت</h2>
              <p>۱۰ پالت هماهنگ با حالت روز و شب؛ رنگ انتخابی روی همهٔ بخش‌های سایت اعمال می‌شود.</p>
            </div>
          </div>
          <div class="palette-addon-grid" role="group" aria-label="انتخاب پالت رنگ سایت"></div>
          <p class="palette-addon-status" role="status"></p>
          <p class="palette-addon-note"></p>`;
        tablist.insertAdjacentElement("afterend", panel);
      }

      const grid = panel.querySelector(".palette-addon-grid");
      if (panel.dataset.rendered !== "true") {
        grid.innerHTML = palettes.map(({ id, name, description, swatches }) => `
          <button class="palette-addon-option" type="button" data-palette-addon-id="${id}" aria-pressed="false">
            <span class="palette-addon-swatches" aria-hidden="true">${swatches.map((color) => `<i style="background:${color}"></i>`).join("")}</span>
            <strong>${name}</strong>
            <small>${description}</small>
          </button>`).join("");
        panel.dataset.rendered = "true";
      }
      grid.querySelectorAll("[data-palette-addon-id]").forEach((option) => {
        const selected = option.getAttribute("data-palette-addon-id") === activePalette;
        option.classList.toggle("selected", selected);
        option.setAttribute("aria-pressed", String(selected));
      });
      const status = panel.querySelector(".palette-addon-status");
      const statusMessage = `پالت فعال: ${palettes.find(({ id }) => id === activePalette)?.name || "ساده"}`;
      if (status.textContent !== statusMessage) status.textContent = statusMessage;
      const note = panel.querySelector(".palette-addon-note");
      const noteMessage = activeRole() === "admin"
        ? "انتخاب مدیریت برای صفحهٔ اصلی سایت نیز ذخیره می‌شود."
        : "انتخاب شما فقط در همین مرورگر ذخیره می‌شود.";
      if (note.textContent !== noteMessage) note.textContent = noteMessage;
    });
  }

  async function saveGlobalPalette(palette) {
    if (!authorization) {
      const error = new Error("نشست مدیر برای ذخیرهٔ پالت سایت در دسترس نیست.");
      console.error("Could not save the global site palette.", error);
      setPanelStatus(error.message);
      return;
    }
    try {
      const response = await originalFetch("/api/admin/settings/site.colorPalette", {
        method: "PUT",
        credentials: "same-origin",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: authorization,
        },
        body: JSON.stringify({ value: palette }),
      });
      if (!response.ok) throw new Error(`ذخیرهٔ پالت با خطای ${response.status} انجام نشد.`);
      setPanelStatus(`پالت ${palettes.find(({ id }) => id === palette)?.name} برای سایت ذخیره شد.`);
    } catch (error) {
      console.error("Could not save the global site palette.", error);
      setPanelStatus(error instanceof Error ? error.message : "ذخیرهٔ پالت سایت انجام نشد.");
    }
  }

  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target.closest("[data-palette-addon-id]") : null;
    if (!target) return;
    const palette = target.getAttribute("data-palette-addon-id");
    if (!paletteIds.has(palette)) return;
    applyPalette(palette);
    saveStoredPalette(palette);
    if (activeRole() === "admin") void saveGlobalPalette(palette);
    else setPanelStatus(`پالت فعال: ${palettes.find(({ id }) => id === palette)?.name}`);
  });

  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target.closest(".theme-toggle-button") : null;
    if (!target || replayingThemeClick || !document.startViewTransition) return;
    if (document.visibilityState !== "visible" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    event.preventDefault();
    event.stopImmediatePropagation();
    const bounds = target.getBoundingClientRect();
    const x = bounds.left + bounds.width / 2;
    const y = bounds.top + bounds.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document.documentElement.style.setProperty("--theme-wave-x", `${x}px`);
    document.documentElement.style.setProperty("--theme-wave-y", `${y}px`);
    document.documentElement.style.setProperty("--theme-wave-radius", `${radius}px`);

    const transition = document.startViewTransition(() => {
      replayingThemeClick = true;
      try {
        target.click();
      } finally {
        replayingThemeClick = false;
      }
    });
    void transition.finished.catch((error) => console.error("Could not complete the theme wave transition.", error));
  }, true);

  window.addEventListener("storage", (event) => {
    if (event.key === storageKey) applyPalette(event.newValue || "simple");
  });

  async function loadGlobalPalette() {
    if (getStoredPalette()) return;
    try {
      const response = await originalFetch("/api/site-settings", { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error(`دریافت پالت سایت با خطای ${response.status} انجام نشد.`);
      const settings = await response.json();
      if (settings["site.colorPalette"] === undefined) return;
      if (!applyPalette(settings["site.colorPalette"])) {
        console.error("The server returned an invalid XcafiNet palette.");
        setPanelStatus("پالت ثبت‌شده در سرور معتبر نیست.");
      }
    } catch (error) {
      console.error("Could not load the global XcafiNet palette.", error);
    }
  }

  function start() {
    const root = document.getElementById("root");
    if (!root) throw new Error("Could not find the XcafiNet app root for palette setup.");
    const storedPalette = getStoredPalette();
    applyPalette(storedPalette || "simple");
    observer = new MutationObserver(() => {
      if (renderFrame) return;
      renderFrame = requestAnimationFrame(() => {
        renderFrame = 0;
        updatePanels();
        if (!document.querySelector(".app-shell[data-color-palette]")) applyPalette(activePalette);
      });
    });
    observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-selected"] });
    updatePanels();
    void loadGlobalPalette();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
