// The tab strip: reaching tabs that don't fit (arrows and a list of all of them), and dragging a tab to reorder it, into
// another window, or out into a new one.
//
// Dragging follows the mouse itself (pointer events), not the browser's drag-and-drop: on Windows, a real mouse dragging
// a tab never got the "drag over" or "drop" events, so nothing could be reordered and every drag tore the tab off.

const DRAG_START = 5;          // pixels before a press becomes a drag, so a click is still a click
const EDGE = 36;               // this close to either end of the strip, a drag scrolls it

const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

export function createTabStrip({ strip, list, addButton, api, getTabs, activeId, activate, moveTab, dropOut }) {
  const make = (tag, props) => Object.assign(document.createElement(tag), props);

  // ---------------------------------------------------------------- more tabs than fit
  const button = (cls, label, path) => {
    const b = make('button', { type: 'button', className: cls, title: label, hidden: true, innerHTML: svg(path) });
    b.setAttribute('aria-label', label);
    return b;
  };
  const left = button('tab-scroll tab-scroll-left', 'Scroll tabs left', 'M15 5l-7 7 7 7');
  const right = button('tab-scroll tab-scroll-right', 'Scroll tabs right', 'M9 5l7 7-7 7');
  const all = button('tab-all', 'All open tabs', 'M6 9l6 6 6-6');
  all.setAttribute('aria-haspopup', 'true');
  all.setAttribute('aria-expanded', 'false');
  strip.insertBefore(left, list);
  strip.insertBefore(right, addButton);
  strip.insertBefore(all, addButton);

  const activeButton = () => getTabs().find((t) => t.id === activeId())?.btn;
  let overflowing = false;

  function ends() {
    left.disabled = list.scrollLeft <= 1;
    right.disabled = list.scrollLeft >= list.scrollWidth - list.clientWidth - 1;
  }
  function measure({ reveal = false } = {}) {
    // What the three buttons take is counted back, so showing them can't be the only reason they stay.
    const spare = overflowing ? left.offsetWidth + right.offsetWidth + all.offsetWidth + 12 : 0;
    const now = list.scrollWidth > list.clientWidth + spare + 1;
    if (now !== overflowing) {
      overflowing = now;
      left.hidden = right.hidden = all.hidden = !now;
      if (!now) closeList();
      reveal = true;
    }
    if (reveal) activeButton()?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    ends();
  }
  new ResizeObserver(() => measure({ reveal: true })).observe(strip);
  new MutationObserver(() => measure({ reveal: true })).observe(list, { childList: true });
  new MutationObserver(() => measure()).observe(list, { subtree: true, characterData: true, childList: true });
  list.addEventListener('scroll', ends);
  left.addEventListener('click', () => list.scrollBy({ left: -list.clientWidth * 0.7, behavior: 'smooth' }));
  right.addEventListener('click', () => list.scrollBy({ left: list.clientWidth * 0.7, behavior: 'smooth' }));
  // The wheel, over the strip.
  list.addEventListener('wheel', (e) => {
    if (list.scrollWidth <= list.clientWidth) return;
    e.preventDefault();
    list.scrollLeft += e.deltaY || e.deltaX;
  }, { passive: false });

  // ---------------------------------------------------------------- the list of all tabs
  let menu = null;
  function closeList({ focus = false } = {}) {
    if (!menu) return;
    menu.remove();
    menu = null;
    all.setAttribute('aria-expanded', 'false');
    if (focus) all.focus();
  }
  function openList() {
    menu = make('div', { className: 'popover tab-list', id: 'tab-list' });
    menu.setAttribute('role', 'menu');
    for (const tab of getTabs()) {
      const row = make('button', { type: 'button', className: 'tab-list-row' });
      row.setAttribute('role', 'menuitem');
      if (tab.id === activeId()) row.setAttribute('aria-current', 'true');
      const name = make('span', { className: 'tab-list-name', textContent: tab.btn.querySelector('.tab-label').textContent + (tab.dirty ? ' ●' : '') });
      const where = make('span', { className: 'tab-list-path', textContent: tab.doc.path || '' });
      name.setAttribute('translate', 'no');
      where.setAttribute('translate', 'no');
      row.append(name, where);
      row.addEventListener('click', () => { closeList(); activate(tab.id); });
      menu.append(row);
    }
    document.body.append(menu);
    all.setAttribute('aria-expanded', 'true');
    const current = menu.querySelector('[aria-current]') || menu.firstElementChild;
    current?.focus();
    current?.scrollIntoView({ block: 'nearest' });
    menu.addEventListener('keydown', (e) => {
      const rows = [...menu.children];
      const i = rows.indexOf(document.activeElement);
      const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: rows.length - 1 }[e.key];
      if (to != null) { e.preventDefault(); rows[(to + rows.length) % rows.length].focus(); }
      else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); closeList({ focus: true }); }
    });
  }
  all.addEventListener('click', () => (menu ? closeList() : openList()));
  document.addEventListener('pointerdown', (e) => { if (menu && !menu.contains(e.target) && !all.contains(e.target)) closeList(); }, true);
  window.addEventListener('blur', () => closeList());

  // ---------------------------------------------------------------- where a drop would land
  const line = make('div', { className: 'tab-drop-line', hidden: true });
  const ghost = make('div', { className: 'tab-ghost', hidden: true });
  ghost.setAttribute('translate', 'no');
  document.body.append(line, ghost);

  /** The position (0 … number of tabs) a tab dropped at this x goes to. */
  function indexAt(x) {
    const buttons = [...list.children];
    for (let i = 0; i < buttons.length; i++) {
      const r = buttons[i].getBoundingClientRect();
      if (x < r.left + r.width / 2) return i;
    }
    return buttons.length;
  }
  const nearStrip = (y) => { const r = strip.getBoundingClientRect(); return r.height > 0 && y >= r.top - 16 && y <= r.bottom + 40; };

  let edgeTimer = 0;
  let lineX = 0;
  function showLine(x) {
    lineX = x;
    const buttons = list.children;
    const area = list.getBoundingClientRect();
    const i = indexAt(x);
    const at = buttons[i] ? buttons[i].getBoundingClientRect().left - 1 : buttons[buttons.length - 1]?.getBoundingClientRect().right ?? area.left;
    line.style.left = `${Math.round(Math.max(area.left, Math.min(at, area.right)) - 2)}px`;
    line.style.top = `${Math.round(area.top + 2)}px`;
    line.style.height = `${Math.round(area.height - 2)}px`;
    line.hidden = false;
  }
  function hideLine() {
    line.hidden = true;
    clearInterval(edgeTimer);
    edgeTimer = 0;
  }
  function pointAt(x) {
    showLine(x);
    const area = list.getBoundingClientRect();
    const step = x < area.left + EDGE ? -14 : x > area.right - EDGE ? 14 : 0;
    clearInterval(edgeTimer);
    edgeTimer = step ? setInterval(() => { list.scrollLeft += step; showLine(lineX); }, 30) : 0;
  }

  // ---------------------------------------------------------------- dragging
  let drag = null;
  let lastSent = 0;
  const outsideWindow = (e) => e.screenX < window.screenX || e.screenX > window.screenX + window.outerWidth
    || e.screenY < window.screenY || e.screenY > window.screenY + window.outerHeight;

  function tellOthers(e) {
    // The other window under the pointer draws the line; the main process knows where the windows are.
    const now = performance.now();
    if (e && now - lastSent < 40) return;
    lastSent = now;
    api.tabDrag(e ? { screenX: e.screenX, screenY: e.screenY } : null);
  }
  function endDrag() {
    if (!drag) return;
    const { btn, moved, pointerId } = drag;
    drag = null;
    if (!moved) return;
    btn.classList.remove('dragging');
    document.body.classList.remove('tab-dragging');
    ghost.hidden = true;
    hideLine();
    tellOthers(null);
    if (btn.hasPointerCapture(pointerId)) btn.releasePointerCapture(pointerId);
  }

  list.addEventListener('dragstart', (e) => e.preventDefault());        // the icon must not start a drag of its own
  list.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('.tab-close')) return;
    const btn = e.target.closest('.tab');
    const tab = btn && getTabs().find((t) => t.btn === btn);
    if (tab) drag = { tab, btn, pointerId: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < DRAG_START) return;
      drag.moved = true;
      drag.btn.setPointerCapture(e.pointerId);
      drag.btn.classList.add('dragging');
      document.body.classList.add('tab-dragging');
      ghost.textContent = drag.btn.querySelector('.tab-label').textContent;
    }
    if (outsideWindow(e)) {
      ghost.hidden = true;
      hideLine();
      tellOthers(e);
      return;
    }
    tellOthers(null);
    ghost.style.left = `${e.clientX + 12}px`;
    ghost.style.top = `${e.clientY + 14}px`;
    ghost.hidden = false;
    if (nearStrip(e.clientY)) pointAt(e.clientX); else hideLine();
  });
  window.addEventListener('pointerup', (e) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const { tab, moved } = drag;
    const outside = moved && outsideWindow(e);
    const onStrip = moved && !outside && nearStrip(e.clientY);
    const at = onStrip ? indexAt(e.clientX) : 0;
    endDrag();
    if (onStrip) moveTab(tab.id, at);
    else if (outside) dropOut(tab.id, { x: e.screenX, y: e.screenY });
  });
  window.addEventListener('pointercancel', endDrag);
  window.addEventListener('lostpointercapture', (e) => { if (drag?.moved && e.pointerId === drag.pointerId) endDrag(); }, true);
  window.addEventListener('keydown', (e) => { if (drag?.moved && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); endDrag(); } }, true);

  return {
    /** Another window's tab is over this one (x, y in this page), or has left (null). */
    dragOver(point) {
      strip.classList.toggle('tab-receiving', !!point);
      if (!point) return hideLine();
      if (nearStrip(point.y)) pointAt(point.x); else { hideLine(); showLine(Number.MAX_SAFE_INTEGER); }
    },
    /** Where a tab dropped here from another window goes: by the pointer on the strip, otherwise at the end. */
    indexForDrop: (point) => (point && nearStrip(point.y) ? indexAt(point.x) : getTabs().length),
    refresh: () => measure({ reveal: true }),
  };
}
