"use strict";

(() => {
  const columns = document.querySelector(".columns");
  const groups = [...columns.children].map((node, index) => ({
    id: ["day", "tasks", "company"][index],
    title: node.querySelector("h2").textContent,
    node
  }));
  const widgetIds = [
    ["agenda", "mail"],
    ["jira", "tasks", "todos", "ci"],
    ["management", "calendar", "leaves", "news", "contacts", "salary"]
  ];
  const widgets = new Map();
  const defaults = groups.map((group, index) => ({
    id: group.id,
    items: [...group.node.querySelectorAll("article")].map((node, widgetIndex) => {
      const id = widgetIds[index][widgetIndex];
      widgets.set(id, {node, title: node.querySelector("h3").textContent});
      return {id, visible: true};
    })
  }));
  const storageKey = () => "portal.desktop.v1." + state.active;
  const sessionKey = "portal.signed-out";
  const settings = $("settingsPanel");
  const signedOut = $("signedOut");
  let draft;
  let dragged = null;

  // Preserve known widgets once and append newly introduced widgets to their original section.
  function normalize(saved) {
    const seenGroups = new Set(), seenWidgets = new Set();
    const result = [];
    for (const group of Array.isArray(saved) ? saved : []) {
      if (!groups.some(g => g.id === group?.id) || seenGroups.has(group.id)) continue;
      seenGroups.add(group.id);
      const items = [];
      for (const item of Array.isArray(group.items) ? group.items : []) {
        if (!widgets.has(item?.id) || seenWidgets.has(item.id)) continue;
        seenWidgets.add(item.id);
        items.push({id: item.id, visible: item.visible !== false});
      }
      result.push({id: group.id, items});
    }
    for (const original of defaults) {
      let target = result.find(group => group.id === original.id);
      if (!target) {
        target = {id: original.id, items: []};
        result.push(target);
      }
      for (const item of original.items) {
        if (!seenWidgets.has(item.id)) {
          target.items.push({...item});
          seenWidgets.add(item.id);
        }
      }
    }
    return result;
  }

  function loadLayout() {
    try { return normalize(JSON.parse(localStorage.getItem(storageKey()))); }
    catch { return normalize(null); }
  }

  function applyLayout() {
    const layout = loadLayout();
    for (const group of layout) {
      const {node} = groups.find(g => g.id === group.id);
      for (const item of group.items) {
        const widget = widgets.get(item.id).node;
        widget.hidden = !item.visible;
        node.append(widget);
      }
      node.hidden = !group.items.some(item => item.visible);
      columns.append(node);
    }
    $("desktopEmpty").hidden = layout.some(g => g.items.some(item => item.visible));
  }

  function positionSettings() {
    const anchor = $("settingsButton").getBoundingClientRect();
    settings.style.left = Math.max(8, Math.min(anchor.left, innerWidth - settings.offsetWidth - 8)) + "px";
    settings.style.top = (anchor.bottom + 8) + "px";
  }
  settings.addEventListener("toggle", event => {
    if (event.newState === "open") positionSettings();
  });
  window.addEventListener("resize", positionSettings);
  window.addEventListener("scroll", () => {
    if (settings.matches(":popover-open")) positionSettings();
  }, {passive: true});

  function paintEditor(focusId) {
    const board = $("desktopBoard");
    board.innerHTML = draft.map((group, index) => {
      const title = groups.find(g => g.id === group.id).title;
      return '<section class="desktop-group" data-group="' + group.id + '"><div class="desktop-group-head"><h4>' + esc(title) + '</h4>' +
        '<div><button type="button" data-layout="group-up" data-group="' + group.id + '" aria-label="Раздел ' + esc(title) + ' левее" ' + (index === 0 ? "disabled" : "") + '>←</button>' +
        '<button type="button" data-layout="group-down" data-group="' + group.id + '" aria-label="Раздел ' + esc(title) + ' правее" ' + (index === draft.length - 1 ? "disabled" : "") + '>→</button></div></div>' +
        '<div class="desktop-widget-list">' + group.items.map((item, itemIndex) => {
          const name = esc(widgets.get(item.id).title);
          return '<div class="desktop-widget" data-widget="' + item.id + '">' +
            '<div class="desktop-widget-head"><span class="desktop-grip" aria-hidden="true">⠿</span><label><input type="checkbox" data-visible="' + item.id + '" ' + (item.visible ? "checked" : "") + '><b>' + name + '</b></label></div>' +
            '<div class="desktop-widget-controls"><select aria-label="Раздел для ' + name + '" data-target="' + item.id + '">' +
            draft.map(g => '<option value="' + g.id + '" ' + (g.id === group.id ? "selected" : "") + '>' + esc(groups.find(x => x.id === g.id).title) + '</option>').join("") + '</select>' +
            '<button type="button" data-layout="up" data-widget="' + item.id + '" aria-label="' + name + ' выше" ' + (itemIndex === 0 ? "disabled" : "") + '>↑</button>' +
            '<button type="button" data-layout="down" data-widget="' + item.id + '" aria-label="' + name + ' ниже" ' + (itemIndex === group.items.length - 1 ? "disabled" : "") + '>↓</button></div></div>';
        }).join("") + '</div><span class="desktop-drop-hint">Перетащите виджет сюда</span></section>';
    }).join("");
    if (focusId) board.querySelector('[data-visible="' + focusId + '"]')?.focus();
  }

  function moveWidget(id, targetGroup, beforeId) {
    const source = draft.find(g => g.items.some(item => item.id === id));
    const target = draft.find(g => g.id === targetGroup);
    if (!source || !target || id === beforeId) return;
    const [item] = source.items.splice(source.items.findIndex(item => item.id === id), 1);
    const index = target.items.findIndex(item => item.id === beforeId);
    target.items.splice(index < 0 ? target.items.length : index, 0, item);
  }

  function openEditor() {
    draft = loadLayout();
    settings.hidePopover();
    modal.classList.add("desktop-editor");
    show("Настройки рабочего стола", '<p class="desktop-instruction">Перетаскивайте виджеты внутри разделов и между ними. Галочка включает виджет, стрелки меняют порядок.</p>' +
      '<div id="desktopBoard" class="desktop-board"></div><div class="checkmsg" role="alert" id="desktopError"></div>' +
      '<div class="desktop-footer"><button type="button" class="link" data-layout="reset">Вернуть стандартный вид</button><div>' +
      '<button type="button" class="desktop-cancel" data-act="close">Отмена</button><button type="button" class="primary" data-layout="save">Сохранить расположение</button></div></div>');
    paintEditor();
  }

  document.addEventListener("click", event => {
    const control = event.target.closest("[data-desktop]");
    if (control) {
      if (control.dataset.desktop === "customize") openEditor();
      if (control.dataset.desktop === "logout") {
        settings.hidePopover();
        document.querySelectorAll("dialog[open]").forEach(dialog => dialog.close());
        document.querySelectorAll(":popover-open").forEach(popover => popover.hidePopover());
        try { localStorage.setItem(sessionKey, "true"); } catch { /* The current session can still exit. */ }
        setSignedOut(true);
      }
      if (control.dataset.desktop === "login") {
        state.active = Number(control.dataset.person);
        try { localStorage.removeItem(sessionKey); } catch { /* Keep the current session active. */ }
        setSignedOut(false);
        displayDate(demoDay);
        save();
        $("settingsButton").focus();
      }
    }
    const button = event.target.closest("[data-layout]");
    if (!button || !draft) return;
    const action = button.dataset.layout;
    if (action === "save") {
      try { localStorage.setItem(storageKey(), JSON.stringify(draft)); }
      catch { $("desktopError").textContent = "Не удалось сохранить расположение в браузере."; return; }
      applyLayout();
      modal.close();
      toast("Расположение рабочего стола сохранено");
      return;
    }
    if (action === "reset") draft = normalize(null);
    if (action === "group-up" || action === "group-down") {
      const index = draft.findIndex(g => g.id === button.dataset.group);
      const next = index + (action === "group-up" ? -1 : 1);
      if (next >= 0 && next < draft.length) [draft[index], draft[next]] = [draft[next], draft[index]];
    }
    if (action === "up" || action === "down") {
      const group = draft.find(g => g.items.some(item => item.id === button.dataset.widget));
      const index = group.items.findIndex(item => item.id === button.dataset.widget);
      const next = index + (action === "up" ? -1 : 1);
      if (next >= 0 && next < group.items.length) [group.items[index], group.items[next]] = [group.items[next], group.items[index]];
    }
    paintEditor(button.dataset.widget);
  });

  document.addEventListener("change", event => {
    if (!event.target.closest("#desktopBoard")) return;
    const {visible, target} = event.target.dataset;
    if (visible) draft.flatMap(g => g.items).find(item => item.id === visible).visible = event.target.checked;
    if (target) {
      moveWidget(target, event.target.value);
      paintEditor(target);
    }
  });
  modal.addEventListener("pointerdown", event => {
    const card = event.target.closest(".desktop-widget");
    if (!card || event.button !== 0 || !event.isPrimary || event.target.closest("input,select,button,label")) return;
    dragged = {id: card.dataset.widget, card, pointer: event.pointerId, x: event.clientX, y: event.clientY, moved: false};
    card.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  modal.addEventListener("pointermove", event => {
    if (!dragged || dragged.pointer !== event.pointerId) return;
    if (Math.hypot(event.clientX - dragged.x, event.clientY - dragged.y) > 5) dragged.moved = true;
    if (!dragged.moved) return;
    dragged.card.classList.add("desktop-dragging");
    modal.querySelectorAll(".desktop-drop,.desktop-insert").forEach(node => node.classList.remove("desktop-drop", "desktop-insert"));
    const target = document.elementFromPoint(event.clientX, event.clientY);
    target?.closest(".desktop-group")?.classList.add("desktop-drop");
    const before = target?.closest(".desktop-widget");
    if (before && before !== dragged.card) before.classList.add("desktop-insert");
    const bounds = modal.getBoundingClientRect();
    if (event.clientY < bounds.top + 45) modal.scrollTop -= 14;
    if (event.clientY > bounds.bottom - 70) modal.scrollTop += 14;
  });
  function cancelDrag() {
    dragged = null;
    modal.querySelectorAll(".desktop-drop,.desktop-dragging,.desktop-insert").forEach(node =>
      node.classList.remove("desktop-drop", "desktop-dragging", "desktop-insert"));
  }
  modal.addEventListener("pointerup", event => {
    if (!dragged || dragged.pointer !== event.pointerId) return;
    const target = document.elementFromPoint(event.clientX, event.clientY);
    const group = target?.closest(".desktop-group");
    const id = dragged.id;
    const moved = dragged.moved && group;
    if (moved) moveWidget(id, group.dataset.group, target.closest(".desktop-widget")?.dataset.widget);
    cancelDrag();
    if (moved) paintEditor(id);
  });
  for (const name of ["pointercancel", "lostpointercapture"]) modal.addEventListener(name, cancelDrag);
  modal.addEventListener("close", () => {
    modal.classList.remove("desktop-editor");
    draft = null;
    dragged = null;
  });

  function setSignedOut(value) {
    document.body.classList.toggle("portal-signed-out", value);
    signedOut.hidden = !value;
    if (value) signedOut.querySelector("button")?.focus();
  }
  $("loginProfiles").innerHTML = people.map(([name, role], index) =>
    '<button type="button" class="choice" data-desktop="login" data-person="' + index + '"><b>' + esc(name) + '</b><small>' + esc(role) + '</small></button>').join("");
  const emptyDesktop = document.createElement("div");
  emptyDesktop.id = "desktopEmpty";
  emptyDesktop.innerHTML = '<p>Все виджеты скрыты</p><button class="link" type="button" data-desktop="customize">Настроить рабочий стол</button>';
  columns.after(emptyDesktop);
  document.addEventListener("portal-render", applyLayout);
  window.addEventListener("storage", event => {
    if (event.key === storageKey() || event.key === null) applyLayout();
    if (event.key === sessionKey || event.key === null) setSignedOut(event.newValue === "true");
  });
  applyLayout();
  try { setSignedOut(localStorage.getItem(sessionKey) === "true"); } catch { setSignedOut(false); }
})();
