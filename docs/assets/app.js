(function () {
  "use strict";

  const PIN_KEY = "celadon_atlas_pins_v1";
  const MAX_PINS = 6;

  const HUE_META = [
    { key: "ALL", label: "全部色系", hex: "conic-gradient(#e58a8a,#ebc07a,#90c79e,#7ec8c8,#8aaae5,#b799e5,#e58a8a)" },
    { key: "red", label: "绯红", hex: "#D6686E" },
    { key: "orange", label: "暖橙", hex: "#E09A63" },
    { key: "yellow", label: "麦黄", hex: "#DFC066" },
    { key: "green", label: "松绿", hex: "#6BA884" },
    { key: "cyan", label: "天青", hex: "#5FA9B5" },
    { key: "blue", label: "靛蓝", hex: "#5D87C6" },
    { key: "purple", label: "烟紫", hex: "#947EC4" }
  ];

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function loadPins() {
    try {
      const raw = localStorage.getItem(PIN_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) return arr.slice(0, MAX_PINS);
      }
    } catch (_) {}
    return [];
  }
  function savePins(arr) {
    try { localStorage.setItem(PIN_KEY, JSON.stringify(arr)); } catch (_) {}
  }

  let toastTimer = null;
  function showToast(msg, hex) {
    let el = document.getElementById("el-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "el-toast";
      el.className = "el-toast";
      document.body.appendChild(el);
    }
    el.innerHTML = `<span class="el-toast-dot" style="background:${esc(hex || "#45776d")}"></span><span>${esc(msg)}</span>`;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 1900);
  }

  function copyText(text, label, hex) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast(label || `已复制 ${text}`, hex),
        () => fallbackCopy(text, label, hex)
      );
    } else {
      fallbackCopy(text, label, hex);
    }
  }
  function fallbackCopy(text, label, hex) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); showToast(label || `已复制 ${text}`, hex); } catch (_) {}
    document.body.removeChild(ta);
  }

  function getAtlas() {
    return window.FIGURE_ATLAS || { meta: { categories: [], venues: [], years: [], resources: [] }, figures: [] };
  }
  function getFigureById(id) {
    return getAtlas().figures.find((f) => f.id === String(id)) || null;
  }
  function imgThumb(fig) { return "./" + fig.thumb; }
  function imgFull(fig) { return "./" + fig.full; }
  function getPalette(fig) { return fig.colors && fig.colors.length ? fig.colors : (fig.autoColors || []); }

  /* ==================== Compare Tray & Modal ==================== */
  let pins = loadPins();
  const pinListeners = new Set();
  function notifyPins() {
    renderPinTray();
    pinListeners.forEach((fn) => { try { fn(pins.slice()); } catch (_) {} });
  }
  function isPinned(id) { return pins.includes(String(id)); }
  function togglePin(id) {
    const sid = String(id);
    if (pins.includes(sid)) {
      pins = pins.filter((x) => x !== sid);
      savePins(pins);
      notifyPins();
      showToast(`已移除 #${sid}`, "#94a3b8");
      return false;
    }
    if (pins.length >= MAX_PINS) {
      showToast(`对比篮最多放 ${MAX_PINS} 张图`, "#d97706");
      return false;
    }
    pins.push(sid);
    savePins(pins);
    notifyPins();
    showToast(`已加入对比 (${pins.length}/${MAX_PINS})`, "#45776d");
    return true;
  }
  function clearPins() {
    pins = [];
    savePins(pins);
    notifyPins();
    showToast("已清空对比篮", "#94a3b8");
  }

  function renderPinTray() {
    let tray = document.getElementById("el-pin-tray");
    if (!tray) {
      tray = document.createElement("div");
      tray.id = "el-pin-tray";
      tray.className = "el-pin-tray";
      tray.addEventListener("click", (e) => {
        const rm = e.target.closest("[data-unpin]");
        if (rm) { e.stopPropagation(); togglePin(rm.getAttribute("data-unpin")); return; }
        if (e.target.closest("#el-open-cmp")) { e.stopPropagation(); openCompareModal(); return; }
        if (e.target.closest("#el-clr-pins")) { e.stopPropagation(); clearPins(); return; }
        const chip = e.target.closest("[data-open-lb]");
        if (chip) openLightbox(chip.getAttribute("data-open-lb"));
      });
      document.body.appendChild(tray);
    }
    if (!pins.length) {
      tray.classList.remove("visible");
      tray.innerHTML = "";
      return;
    }
    tray.classList.add("visible");
    const thumbs = pins.map((id) => {
      const f = getFigureById(id);
      if (!f) return "";
      return `<div class="el-pin-chip" data-open-lb="${esc(f.id)}" title="${esc(f.title)}"><img src="${esc(imgThumb(f))}" alt="" /><button type="button" class="el-pin-rm" data-unpin="${esc(f.id)}">&times;</button></div>`;
    }).join("");
    tray.innerHTML = `
      <span style="font-size:12px;color:#6b7d76">对比 ${pins.length}/${MAX_PINS}</span>
      <div class="el-pin-thumbs">${thumbs}</div>
      <button type="button" class="el-pin-go" id="el-open-cmp">同屏对照</button>
      <button type="button" class="el-pin-clr" id="el-clr-pins">清空</button>`;
  }

  let cmpCols = 2, cmpHideDesc = false;
  function openCompareModal() {
    if (!pins.length) return;
    let modal = document.getElementById("el-cmp-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "el-cmp-modal";
      modal.className = "el-modal-backdrop";
      modal.addEventListener("click", (e) => {
        if (e.target === modal || e.target.closest("#el-cmp-close")) modal.classList.remove("open");
      });
      document.body.appendChild(modal);
    }
    const figs = pins.map(getFigureById).filter(Boolean);
    const allPal = [];
    figs.forEach((f) => getPalette(f).forEach((c) => { if (!allPal.includes(c)) allPal.push(c); }));

    modal.innerHTML = `
      <div class="el-cmp-shell">
        <div class="el-cmp-head">
          <div>
            <strong style="font-size:15px;font-weight:500">同屏多图对照</strong>
            <span style="font-size:12px;color:#768780;margin-left:10px">${figs.length} 张已选配图</span>
          </div>
          <div class="el-lb-grp">
            <button type="button" class="el-btn ${cmpCols === 2 ? "active" : ""}" id="el-cmp-2">2 列</button>
            <button type="button" class="el-btn ${cmpCols === 3 ? "active" : ""}" id="el-cmp-3">3 列</button>
            <button type="button" class="el-btn ${cmpHideDesc ? "active" : ""}" id="el-cmp-desc">${cmpHideDesc ? "显示图注" : "纯净看图"}</button>
            ${allPal.length ? `<button type="button" class="el-btn" id="el-cmp-pal">复制合集色板</button>` : ""}
            <button type="button" class="el-close" id="el-cmp-close">&times;</button>
          </div>
        </div>
        <div class="el-cmp-grid ${cmpCols === 3 ? "cols-3" : ""} ${cmpHideDesc ? "hide-desc" : ""}">
          ${figs.map((f) => {
            const pal = getPalette(f);
            return `
              <div class="el-cmp-card">
                <div class="el-cmp-img" data-cmp-zoom="${esc(f.id)}">
                  <img src="${esc(imgFull(f))}" alt="${esc(f.title)}" />
                </div>
                <div class="el-cmp-meta">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
                    <span style="font-size:13px;font-weight:500">${esc(f.title)}</span>
                    <span style="font-size:11.5px;color:#768780">${esc(f.venue)} · ${esc(f.date)}</span>
                  </div>
                  <div class="el-cmp-desc" style="font-size:12px;color:#556660;line-height:1.65">${esc(f.description)}</div>
                  ${pal.length ? `<div class="el-swatches">${pal.map((c) => `<button type="button" class="el-swatch-btn" data-hex="${esc(c)}" style="padding:2px 7px 2px 4px;font-size:10.5px"><span class="el-swatch-dot" style="width:10px;height:10px;background:${esc(c)}"></span>${esc(c)}</button>`).join("")}</div>` : ""}
                </div>
              </div>`;
          }).join("")}
        </div>
      </div>`;

    modal.classList.add("open");
    modal.querySelector("#el-cmp-2").onclick = () => { cmpCols = 2; openCompareModal(); };
    modal.querySelector("#el-cmp-3").onclick = () => { cmpCols = 3; openCompareModal(); };
    modal.querySelector("#el-cmp-desc").onclick = () => { cmpHideDesc = !cmpHideDesc; openCompareModal(); };
    const cp = modal.querySelector("#el-cmp-pal");
    if (cp) cp.onclick = () => copyText(`palette = [${allPal.map((c) => `'${c}'`).join(", ")}]`, "已复制合集 Matplotlib 色板", allPal[0]);
    modal.querySelectorAll("[data-hex]").forEach((b) => (b.onclick = () => { const hx = b.getAttribute("data-hex"); copyText(hx, `已复制 ${hx}`, hx); }));
    modal.querySelectorAll("[data-cmp-zoom]").forEach((el) => (el.onclick = () => { modal.classList.remove("open"); openLightbox(el.getAttribute("data-cmp-zoom"), figs); }));
  }

  /* ==================== High-Res Zoomable Lightbox ==================== */
  let lbList = [], lbIndex = 0, lbZoom = 1, lbPanX = 0, lbPanY = 0, lbStage = "white";
  let lbDrag = false, lbMoved = false, lbSX = 0, lbSY = 0, lbBX = 0, lbBY = 0, lbWired = false;

  function wireLbGlobals() {
    if (lbWired) return;
    lbWired = true;
    window.addEventListener("mousemove", (e) => {
      if (!lbDrag) return;
      const dx = e.clientX - lbSX, dy = e.clientY - lbSY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) lbMoved = true;
      if (lbZoom > 1.02) { lbPanX = lbBX + dx; lbPanY = lbBY + dy; applyLbTransform(); }
    });
    window.addEventListener("mouseup", () => {
      if (!lbDrag) return;
      lbDrag = false;
      const vp = document.getElementById("el-lb-vp");
      if (vp) vp.classList.remove("dragging");
    });
  }

  function applyLbTransform() {
    const img = document.getElementById("el-lb-img");
    const vp = document.getElementById("el-lb-vp");
    if (!img || !vp) return;
    img.style.transform = `translate(${lbPanX}px, ${lbPanY}px) scale(${lbZoom})`;
    vp.classList.toggle("zoomed", lbZoom > 1.02);
    const lbl = document.getElementById("el-lb-zlbl");
    if (lbl) lbl.textContent = `${Math.round(lbZoom * 100)}%`;
  }

  function openLightbox(id, list) {
    wireLbGlobals();
    lbList = list && list.length ? list : getAtlas().figures;
    lbIndex = Math.max(0, lbList.findIndex((f) => f.id === String(id)));
    lbZoom = 1; lbPanX = 0; lbPanY = 0;
    renderLightbox();
  }
  function closeLightbox() {
    const m = document.getElementById("el-lb-modal");
    if (m) m.classList.remove("open");
  }

  function renderLightbox() {
    const fig = lbList[lbIndex];
    if (!fig) return;
    let modal = document.getElementById("el-lb-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "el-lb-modal";
      modal.className = "el-modal-backdrop";
      modal.addEventListener("click", (e) => {
        if (e.target === modal || e.target.closest("#el-lb-close")) closeLightbox();
      });
      document.body.appendChild(modal);
    }
    const pal = getPalette(fig);
    const pinned = isPinned(fig.id);

    modal.innerHTML = `
      <div class="el-lb-shell">
        <div class="el-lb-stage-col">
          <div class="el-lb-bar">
            <div class="el-lb-grp">
              <button type="button" class="el-btn" id="el-zfit">适应</button>
              <button type="button" class="el-btn" id="el-zout">－</button>
              <span id="el-lb-zlbl" style="font-family:'Cascadia Mono',Consolas,monospace;font-size:11.5px;color:#768780;min-width:42px;text-align:center">100%</span>
              <button type="button" class="el-btn" id="el-zin">＋</button>
              <button type="button" class="el-btn" id="el-z2">200%</button>
            </div>
            <div class="el-lb-grp">
              <button type="button" class="el-btn ${lbStage === "white" ? "active" : ""}" data-st="white">纯白</button>
              <button type="button" class="el-btn ${lbStage === "ivory" ? "active" : ""}" data-st="ivory">象牙纸</button>
              <button type="button" class="el-btn ${lbStage === "mist" ? "active" : ""}" data-st="mist">浅青雾</button>
              <span style="font-size:11.5px;color:#82948d;margin-left:8px">${lbIndex + 1} / ${lbList.length}</span>
            </div>
          </div>
          <div class="el-lb-vp st-${lbStage}" id="el-lb-vp">
            <button type="button" class="el-lb-nav el-lb-prev" id="el-lb-prev">‹</button>
            <img class="el-lb-img" id="el-lb-img" src="${esc(imgFull(fig))}" alt="${esc(fig.title)}" draggable="false" />
            <button type="button" class="el-lb-nav el-lb-next" id="el-lb-next">›</button>
          </div>
        </div>
        <aside class="el-lb-aside">
          <div class="el-lb-head">
            <div>
              <div class="el-lb-kicker">No.${esc(fig.id)} · ${esc(fig.venue)}${fig.venueHonor ? " · " + esc(fig.venueHonor) : ""} · ${esc(fig.date)}</div>
              <h3 class="el-lb-title">${esc(fig.title)}</h3>
            </div>
            <button type="button" class="el-close" id="el-lb-close">&times;</button>
          </div>
          <div class="el-lb-body">
            <div>
              <div class="el-sec-lbl">分类与分辨率</div>
              <div class="el-tags">
                ${fig.categories.map((c) => `<span class="el-tag">${esc(c)}</span>`).join("")}
                <span class="el-tag">${fig.width} × ${fig.height}</span>
              </div>
            </div>
            <div>
              <div class="el-sec-lbl">绘图要点</div>
              <p class="el-desc">${esc(fig.description)}</p>
            </div>
            ${pal.length ? `
              <div>
                <div class="el-sec-lbl">配色方案（点击复制）</div>
                <div class="el-swatches">
                  ${pal.map((c) => `<button type="button" class="el-swatch-btn" data-hex="${esc(c)}"><span class="el-swatch-dot" style="background:${esc(c)}"></span>${esc(c)}</button>`).join("")}
                </div>
                <div style="margin-top:9px;display:flex;gap:6px;flex-wrap:wrap">
                  <button type="button" class="el-btn" id="el-copy-mpl">复制 Matplotlib 数组</button>
                  <button type="button" class="el-btn" id="el-copy-hex">复制全部 HEX</button>
                </div>
              </div>` : ""}
            <div>
              <div class="el-sec-lbl">文献出处</div>
              <div class="el-paper">
                <em>${esc(fig.paperTitle)}</em>
                <div>${esc(fig.authors)}（${esc(fig.date)}）${fig.institution ? " · " + esc(fig.institution) : ""}</div>
              </div>
            </div>
          </div>
          <div class="el-lb-foot">
            <button type="button" class="el-primary" id="el-lb-pin">${pinned ? "✓ 已加入对比" : "+ 加入同屏对比"}</button>
            ${fig.paperUrl ? `<a class="el-secondary" href="${esc(fig.paperUrl)}" target="_blank" rel="noopener">论文原文 ↗</a>` : ""}
          </div>
        </aside>
      </div>`;

    modal.classList.add("open");
    applyLbTransform();

    modal.querySelector("#el-lb-prev").onclick = (e) => { e.stopPropagation(); lbIndex = (lbIndex - 1 + lbList.length) % lbList.length; lbZoom = 1; lbPanX = 0; lbPanY = 0; renderLightbox(); };
    modal.querySelector("#el-lb-next").onclick = (e) => { e.stopPropagation(); lbIndex = (lbIndex + 1) % lbList.length; lbZoom = 1; lbPanX = 0; lbPanY = 0; renderLightbox(); };
    modal.querySelector("#el-zfit").onclick = () => { lbZoom = 1; lbPanX = 0; lbPanY = 0; applyLbTransform(); };
    modal.querySelector("#el-zin").onclick = () => { lbZoom = Math.min(4, +(lbZoom + 0.35).toFixed(2)); applyLbTransform(); };
    modal.querySelector("#el-zout").onclick = () => { lbZoom = Math.max(1, +(lbZoom - 0.35).toFixed(2)); if (lbZoom <= 1.02) { lbPanX = 0; lbPanY = 0; } applyLbTransform(); };
    modal.querySelector("#el-z2").onclick = () => { lbZoom = 2; lbPanX = 0; lbPanY = 0; applyLbTransform(); };
    modal.querySelectorAll("[data-st]").forEach((b) => {
      b.onclick = () => {
        lbStage = b.getAttribute("data-st");
        const vp = document.getElementById("el-lb-vp");
        vp.className = `el-lb-vp st-${lbStage}${lbZoom > 1.02 ? " zoomed" : ""}`;
        modal.querySelectorAll("[data-st]").forEach((x) => x.classList.toggle("active", x === b));
      };
    });
    const vp = document.getElementById("el-lb-vp");
    vp.addEventListener("wheel", (e) => {
      e.preventDefault();
      lbZoom = Math.max(1, Math.min(4.5, +(lbZoom + (e.deltaY < 0 ? 0.22 : -0.22)).toFixed(2)));
      if (lbZoom <= 1.02) { lbPanX = 0; lbPanY = 0; }
      applyLbTransform();
    }, { passive: false });
    vp.addEventListener("mousedown", (e) => {
      if (e.target.closest("button")) return;
      lbDrag = true; lbMoved = false; lbSX = e.clientX; lbSY = e.clientY; lbBX = lbPanX; lbBY = lbPanY;
      if (lbZoom > 1.02) vp.classList.add("dragging");
    });
    vp.addEventListener("click", (e) => {
      if (lbMoved || e.target.closest("button")) return;
      if (lbZoom <= 1.05) lbZoom = 1.85; else { lbZoom = 1; lbPanX = 0; lbPanY = 0; }
      applyLbTransform();
    });
    modal.querySelectorAll("[data-hex]").forEach((b) => (b.onclick = () => { const hx = b.getAttribute("data-hex"); copyText(hx, `已复制 ${hx}`, hx); }));
    const cm = modal.querySelector("#el-copy-mpl");
    if (cm) cm.onclick = () => copyText(`palette = [${pal.map((c) => `'${c}'`).join(", ")}]`, "已复制 Matplotlib 配色数组", pal[0]);
    const ch = modal.querySelector("#el-copy-hex");
    if (ch) ch.onclick = () => copyText(pal.join(", "), "已复制全部 HEX", pal[0]);
    modal.querySelector("#el-lb-pin").onclick = () => { togglePin(fig.id); renderLightbox(); };
  }

  function openResourcesModal() {
    const res = (getAtlas().meta && getAtlas().meta.resources) || [];
    let modal = document.getElementById("el-res-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "el-res-modal";
      modal.className = "el-modal-backdrop";
      modal.addEventListener("click", (e) => {
        if (e.target === modal || e.target.closest("#el-res-close")) modal.classList.remove("open");
      });
      document.body.appendChild(modal);
    }
    modal.innerHTML = `
      <div class="el-res-shell">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
          <div>
            <strong style="font-size:15px;font-weight:500">科研绘图素材网站与取色工具</strong>
            <div style="font-size:12px;color:#768780;margin-top:2px">同步自 Obsidian 网络资源笔记</div>
          </div>
          <button type="button" class="el-close" id="el-res-close">&times;</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:4px">
          ${res.map((r) => r.url
            ? `<a class="el-res-item" href="${esc(r.url)}" target="_blank" rel="noopener"><span>${esc(r.label)}</span><span style="color:#45776d;font-size:12px">访问 ↗</span></a>`
            : `<div class="el-res-item"><span>${esc(r.label)}</span><span style="color:#8c9d96;font-size:11px">技巧</span></div>`).join("")}
        </div>
      </div>`;
    modal.classList.add("open");
  }

  function init() {
    renderPinTray();
    document.addEventListener("keydown", (e) => {
      const lbOpen = document.getElementById("el-lb-modal")?.classList.contains("open");
      const cmpOpen = document.getElementById("el-cmp-modal")?.classList.contains("open");
      const resOpen = document.getElementById("el-res-modal")?.classList.contains("open");
      if (e.key === "Escape") {
        if (lbOpen) closeLightbox();
        if (cmpOpen) document.getElementById("el-cmp-modal").classList.remove("open");
        if (resOpen) document.getElementById("el-res-modal").classList.remove("open");
        return;
      }
      if (lbOpen) {
        if (e.key === "ArrowLeft") { lbIndex = (lbIndex - 1 + lbList.length) % lbList.length; lbZoom = 1; lbPanX = 0; lbPanY = 0; renderLightbox(); }
        else if (e.key === "ArrowRight") { lbIndex = (lbIndex + 1) % lbList.length; lbZoom = 1; lbPanX = 0; lbPanY = 0; renderLightbox(); }
      }
    });
  }

  window.CeladonAtlas = {
    HUE_META,
    esc,
    showToast,
    copyText,
    getAtlas,
    getFigureById,
    imgThumb,
    imgFull,
    getPalette,
    isPinned,
    togglePin,
    clearPins,
    onPinsChange: (fn) => { pinListeners.add(fn); return () => pinListeners.delete(fn); },
    openCompareModal,
    openLightbox,
    closeLightbox,
    openResourcesModal,
    init
  };
})();
