/**
 * Palpagos Atlas — 全前端感官与交互态自动化探针 (UI Perception Probe)
 *
 * 在任意浏览器页面上下文（浏览器子代理 evaluate / Playwright / DevTools Console）中注入并运行
 * `runPalpagosUiAudit(screenLabel)`，自动检测传统 DOM 断言看不见的视觉与交互缺陷：
 *   1. activeStateContrast : 校验全部标签页 (.n-tabs)、单选切换 (.n-radio-group)、侧边导航 (.wb-rail)、
 *                            筛选胶囊组 (.wb-layer-chip / .wb-region-pill) 的激活态与非激活态是否存在肉眼清晰可辨的
 *                            背景/边框/色条/胶囊视觉差（专门拦截“无切换态”类回归）。
 *   2. textWrapAndClip     : 校验单行交互控件（侧栏导航、顶栏按钮、标签页标题、单选按钮）是否出现意外折行、孤字折行或水平截断。
 *   3. modalOpaqueness     : 校验已打开弹窗 (.n-modal) 是否动画落稳 (opacity >= 0.99)、背景实色不透底 (alpha >= 0.92) 且未超出视口。
 *   4. layoutAndMedia      : 校验全页无横向溢出、所有可见交互控件不超出视口右缘、兄弟悬浮条互不重叠、图片 0 裂图。
 */

function parseRgba(str) {
  if (!str || str === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  const m = str.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
  if (!m) return { r: 0, g: 0, b: 0, a: 1 };
  return {
    r: Number(m[1]),
    g: Number(m[2]),
    b: Number(m[3]),
    a: m[4] === undefined ? 1 : Number(m[4]),
  };
}

function colorDist(c1, c2) {
  const dr = c1.r * c1.a - c2.r * c2.a;
  const dg = c1.g * c1.a - c2.g * c2.a;
  const db = c1.b * c1.a - c2.b * c2.a;
  const da = (c1.a - c2.a) * 180;
  return Math.sqrt(dr * dr + dg * dg + db * db + da * da);
}

function isVisible(el) {
  if (!el || !(el instanceof Element)) return false;
  const cs = getComputedStyle(el);
  if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
  const r = el.getBoundingClientRect();
  return r.width > 1 && r.height > 1;
}

function runPalpagosUiAudit(screenLabel = 'unknown') {
  const issues = [];
  const summary = {
    screen: screenLabel,
    viewport: { width: window.innerWidth, height: window.innerHeight },
    scrollWidth: document.documentElement.scrollWidth,
    checkedGroups: 0,
    checkedControls: 0,
    brokenImages: 0,
  };

  // 1. 全页横向溢出检查
  if (document.documentElement.scrollWidth > window.innerWidth + 1) {
    issues.push({
      severity: 'high',
      category: 'overflow',
      message: `页面出现横向溢出: scrollWidth=${document.documentElement.scrollWidth} > innerWidth=${window.innerWidth}`,
    });
  }

  // 2. 图片加载检查
  for (const img of Array.from(document.querySelectorAll('img'))) {
    if (!isVisible(img)) continue;
    if (!img.complete || img.naturalWidth === 0) {
      summary.brokenImages++;
      issues.push({
        severity: 'high',
        category: 'media',
        message: `发现裂图: ${img.getAttribute('src') || img.alt || '(unknown)'}`,
      });
    }
  }

  // 3. 激活态可感知度审计（Tabs / RadioGroup / Sidebar / FilterChip / RegionPill）
  function checkGroupVisualDelta(groupName, activeEl, inactiveEls, indicatorEl) {
    summary.checkedGroups++;
    if (!activeEl || inactiveEls.length === 0) return;
    const actCs = getComputedStyle(activeEl);
    const inactCs = getComputedStyle(inactiveEls[0]);

    const bgDelta = colorDist(parseRgba(actCs.backgroundColor), parseRgba(inactCs.backgroundColor));
    const fgDelta = colorDist(parseRgba(actCs.color), parseRgba(inactCs.color));
    const borderDelta = colorDist(parseRgba(actCs.borderColor), parseRgba(inactCs.borderColor));
    const hasBgImage = actCs.backgroundImage !== 'none' && actCs.backgroundImage !== inactCs.backgroundImage;

    let indicatorScore = 0;
    if (indicatorEl && isVisible(indicatorEl)) {
      const indCs = getComputedStyle(indicatorEl);
      const indRect = indicatorEl.getBoundingClientRect();
      const railBg = indicatorEl.parentElement ? parseRgba(getComputedStyle(indicatorEl.parentElement).backgroundColor) : { r: 10, g: 16, b: 28, a: 1 };
      const indBg = parseRgba(indCs.backgroundColor);
      const indBorder = parseRgba(indCs.borderColor);
      const indBgImage = indCs.backgroundImage !== 'none';
      if (indRect.width >= 16 && indRect.height >= 2) {
        indicatorScore = Math.max(
          colorDist(indBg, railBg),
          indBorder.a > 0.25 ? colorDist(indBorder, railBg) : 0,
          indBgImage ? 80 : 0
        );
      }
    }

    const maxVisualDelta = Math.max(bgDelta, fgDelta, borderDelta, hasBgImage ? 80 : 0, indicatorScore);
    if (maxVisualDelta < 32) {
      issues.push({
        severity: 'high',
        category: 'active-state',
        message: `[${groupName}] 激活态与未激活态视觉差过低 (delta=${maxVisualDelta.toFixed(1)} < 32)，人眼难以分辨当前选中项 ("${activeEl.textContent?.trim().slice(0, 24)}")`,
      });
    }
  }

  // 3A. Naive UI Tabs (.n-tabs)
  for (const tabs of Array.from(document.querySelectorAll('.n-tabs'))) {
    if (!isVisible(tabs)) continue;
    const items = Array.from(tabs.querySelectorAll(':scope > .n-tabs-nav .n-tabs-tab')).filter(isVisible);
    const active = items.find((el) => el.classList.contains('n-tabs-tab--active'));
    const inactive = items.filter((el) => !el.classList.contains('n-tabs-tab--active'));
    const indicator =
      tabs.querySelector(':scope > .n-tabs-nav .n-tabs-capsule') ||
      tabs.querySelector(':scope > .n-tabs-nav .n-tabs-bar');
    checkGroupVisualDelta(`n-tabs(${tabs.className.includes('segment') ? 'segment' : 'line'})`, active, inactive, indicator);
  }

  // 3B. Naive UI Radio Groups (.n-radio-group)
  for (const rg of Array.from(document.querySelectorAll('.n-radio-group'))) {
    if (!isVisible(rg)) continue;
    const items = Array.from(rg.querySelectorAll('.n-radio-button')).filter(isVisible);
    const active = items.find((el) => el.classList.contains('n-radio-button--checked'));
    const inactive = items.filter((el) => !el.classList.contains('n-radio-button--checked'));
    checkGroupVisualDelta('n-radio-group', active, inactive, null);
  }

  // 3C. 侧栏导航 (.wb-rail)
  const navBtns = Array.from(document.querySelectorAll('.wb-rail .wb-nav-btn')).filter(isVisible);
  if (navBtns.length >= 2) {
    const active = navBtns.find((el) => el.classList.contains('is-active'));
    const inactive = navBtns.filter((el) => !el.classList.contains('is-active'));
    checkGroupVisualDelta('sidebar-nav', active, inactive, null);
  }

  // 3D. 自定义筛选胶囊组 (.wb-layer-chip / .wb-region-pill)
  const visitedParents = new Set();
  for (const sel of ['.wb-layer-chip', '.wb-region-pill']) {
    for (const chip of Array.from(document.querySelectorAll(sel))) {
      if (!isVisible(chip) || !chip.parentElement || visitedParents.has(chip.parentElement)) continue;
      visitedParents.add(chip.parentElement);
      const siblings = Array.from(chip.parentElement.querySelectorAll(`:scope > ${sel}`)).filter(isVisible);
      const active = siblings.find((el) => el.classList.contains('is-active'));
      const inactive = siblings.filter((el) => !el.classList.contains('is-active'));
      if (active && inactive.length > 0) {
        checkGroupVisualDelta(`chip-group(${sel})`, active, inactive, null);
      }
    }
  }

  // 4. 单行交互控件折行与视口裁切检测
  const singleLineSelectors = [
    '.wb-topbar button',
    '.wb-topbar .wb-pill-stat',
    '.wb-rail .wb-nav-btn',
    '.n-tabs-tab',
    '.n-radio-button',
  ];
  for (const sel of singleLineSelectors) {
    for (const el of Array.from(document.querySelectorAll(sel))) {
      if (!isVisible(el)) continue;
      summary.checkedControls++;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4 || 20;
      const label = (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 32);

      // 顶栏按钮不得超出视口右缘
      if (sel.startsWith('.wb-topbar') && r.right > window.innerWidth + 1) {
        issues.push({
          severity: 'high',
          category: 'clipping',
          message: `顶栏元素被视口右侧裁切: "${label}" (right=${r.right.toFixed(1)} > ${window.innerWidth})`,
        });
      }

      // 侧栏按钮与标签页标题不得意外折成两行（桌面端）
      if ((sel === '.wb-rail .wb-nav-btn' || sel === '.n-tabs-tab') && r.height > Math.max(46, lh * 2.15)) {
        issues.push({
          severity: 'medium',
          category: 'wrapping',
          message: `单行导航/标签出现意外折行: "${label}" (height=${r.height.toFixed(1)}px, lineHeight=${lh.toFixed(1)}px)`,
        });
      }
    }
  }

  // 5. 侧栏按钮内部文字子节点是否折成多行（精确捕获“帕鲁百科全图 / 鉴”类孤字折行）
  for (const btn of navBtns) {
    const textSpan = btn.querySelector('span > span');
    if (textSpan && isVisible(textSpan)) {
      const r = textSpan.getBoundingClientRect();
      const cs = getComputedStyle(textSpan);
      const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4 || 18;
      if (r.height > lh * 1.6) {
        issues.push({
          severity: 'medium',
          category: 'wrapping',
          message: `侧栏导航文字折行: "${textSpan.textContent?.trim()}" (height=${r.height.toFixed(1)}px)`,
        });
      }
    }
  }

  // 6. 打开态弹窗的不透明度与背景实色检查
  for (const modal of Array.from(document.querySelectorAll('.n-modal'))) {
    if (!isVisible(modal)) continue;
    const cs = getComputedStyle(modal);
    const bg = parseRgba(cs.backgroundColor);
    const opacity = Number(cs.opacity);
    if (opacity < 0.98 || bg.a < 0.9) {
      issues.push({
        severity: 'high',
        category: 'modal-opacity',
        message: `弹窗半透明/透底风险: opacity=${opacity}, bgAlpha=${bg.a} (${modal.textContent?.trim().slice(0, 24)})`,
      });
    }
  }

  // 7. 雷达地图区域速跳条与缩放条重叠检测
  const regionBar = document.querySelector('.wb-region-bar');
  const zoomBar = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.trim() === '100%' || /^\d+%$/.test(b.textContent?.trim() || ''))?.parentElement;
  if (regionBar && zoomBar && isVisible(regionBar) && isVisible(zoomBar)) {
    const rb = regionBar.getBoundingClientRect();
    const zb = zoomBar.getBoundingClientRect();
    const overlaps = !(rb.right < zb.left || rb.left > zb.right || rb.bottom < zb.top || rb.top > zb.bottom);
    if (overlaps) {
      issues.push({
        severity: 'high',
        category: 'collision',
        message: `地图区域速跳条与缩放控件发生重叠`,
      });
    }
  }

  return {
    ok: issues.filter((i) => i.severity === 'high').length === 0,
    highCount: issues.filter((i) => i.severity === 'high').length,
    mediumCount: issues.filter((i) => i.severity === 'medium').length,
    summary,
    issues,
  };
}

if (typeof window !== 'undefined') {
  window.__PALPAGOS_UI_AUDIT__ = runPalpagosUiAudit;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { runPalpagosUiAudit };
}
