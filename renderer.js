// 项目内置顶：在侧栏项目内的会话行上加一个「置顶到此项目」按钮。
// 置顶的会话不写入 Codex 自己的状态，只在本拓展的存储里按项目记录，再用 CSS order 把它们排到项目列表顶部。
codexPlus.extension({
  id: "project-pin",
  apply(ctx) {
    const STORAGE_KEY = "pinnedByProject";
    const LIST_SELECTOR = "[data-app-action-sidebar-project-list-id]";
    const ROW_SELECTOR = "[data-app-action-sidebar-thread-row]";
    const BUTTON_CLASS = "codex-plus-project-pin";
    const LABEL_PIN = "置顶到此项目";
    const LABEL_UNPIN = "取消项目内置顶";

    // 与 Codex 原生「置顶」同一套 16 栅格填充图标（图钉）。
    const PIN_PATH = "M9.1875 2.225c0.5375-0.7875 1.6625-0.925 2.35-0.225l2.55 2.55c0.6875 0.6875 0.5625 1.8-0.225 2.35l-2.7 1.95 0 0.0125c-0.175 0.1125-0.2875 0.2875-0.3375 0.475l-0.6625 2.9 0 0c-0.175 0.7125-0.6625 1.225-1.2625 1.4125-0.6 0.1875-1.2625 0.0375-1.75-0.45l-1.8-1.8-2.975 2.975c-0.2125 0.2-0.5375 0.2-0.75 0-0.2-0.2125-0.2-0.5375 0-0.75l2.975-2.975-1.7125-1.7125c-0.4875-0.4875-0.6375-1.15-0.45-1.7625 0.1875-0.6 0.6875-1.075 1.4125-1.25l0 0 2.9-0.675c0.1875-0.0375 0.3625-0.1625 0.475-0.325l0.0125 0 1.95-2.7 0 0z";
    const PIN_ICON = `<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false" fill="currentColor" data-codex-session-action-icon="fill"><path d="${PIN_PATH}"></path></svg>`;
    const PIN_MASK_URL = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path fill="#000" d="${PIN_PATH}"/></svg>`)}")`;

    const CSS = `
      /* 项目内置顶的行左侧显示图钉：颜色取 Codex 原生置顶后图钉的填充色，左边与项目图标对齐，再向右固定偏移 4px，不占布局 */
      ${ROW_SELECTOR}[data-codex-project-pinned="true"]::before {
        content: "";
        position: absolute;
        left: calc(var(--padding-row-cell-x, var(--padding-row-x, 8px)) + 4px);
        top: 50%;
        width: 12px;
        height: 12px;
        transform: translateY(-50%);
        background-color: var(--color-text-secondary-ghost, rgba(26, 28, 31, 0.495));
        -webkit-mask-image: ${PIN_MASK_URL};
        -webkit-mask-repeat: no-repeat;
        -webkit-mask-position: center;
        -webkit-mask-size: contain;
        mask-image: ${PIN_MASK_URL};
        mask-repeat: no-repeat;
        mask-position: center;
        mask-size: contain;
        pointer-events: none;
      }
    `;

    const loadPins = () => {
      const value = ctx.storage.get(STORAGE_KEY, {});
      return value && typeof value === "object" && !Array.isArray(value) ? value : {};
    };
    const savePins = (pins) => ctx.storage.set(STORAGE_KEY, pins);

    const listOfRow = (row) => row?.closest?.(LIST_SELECTOR) || null;
    const idOfList = (list) => list?.getAttribute?.("data-app-action-sidebar-project-list-id") || "";
    const idOfRow = (row) => row?.getAttribute?.("data-app-action-sidebar-thread-id") || "";
    const pinnedIdsOf = (pins, projectId) => {
      const ids = pins[projectId];
      return Array.isArray(ids) ? ids : [];
    };

    // 从行往上找可排序的包装节点：它的父元素是项目列表里的纵向 flex 容器（CSS order 作用在直接子项上）。
    const wrapperCache = new Map();
    const findRowWrapper = (row) => {
      if (wrapperCache.has(row)) return wrapperCache.get(row);
      let node = row;
      let wrapper = null;
      while (node && node.parentElement && node.parentElement !== document.body) {
        const parent = node.parentElement;
        const style = getComputedStyle(parent);
        if (style.display === "flex" && (style.flexDirection === "column" || style.flexDirection === "column-reverse")) {
          wrapper = node;
          break;
        }
        node = parent;
      }
      wrapperCache.set(row, wrapper);
      return wrapper;
    };

    const syncOrder = (pins) => {
      wrapperCache.clear();
      document.querySelectorAll(ROW_SELECTOR).forEach((row) => {
        const list = listOfRow(row);
        const wrapper = findRowWrapper(row);
        const pinnedIds = list ? pinnedIdsOf(pins, idOfList(list)) : [];
        const threadId = idOfRow(row);
        const index = list && threadId ? pinnedIds.indexOf(threadId) : -1;
        if (wrapper) {
          if (index >= 0) {
            // 负值保证置顶项排在所有未置顶项（默认 order: 0）和「展开显示」之前。
            const order = String(index - pinnedIds.length);
            if (wrapper.style.order !== order) wrapper.style.order = order;
            wrapper.dataset.codexProjectPinOrdered = "true";
          } else if (wrapper.dataset.codexProjectPinOrdered) {
            wrapper.style.removeProperty("order");
            delete wrapper.dataset.codexProjectPinOrdered;
          }
        }
        if (index >= 0) row.dataset.codexProjectPinned = "true";
        else if (row.dataset.codexProjectPinned) delete row.dataset.codexProjectPinned;
      });
    };

    const syncButton = (button, row, pins) => {
      const list = listOfRow(row);
      if (!row || !list) {
        if (button.style.display !== "none") button.style.display = "none";
        return;
      }
      if (button.style.display === "none") button.style.removeProperty("display");
      const pinned = pinnedIdsOf(pins, idOfList(list)).includes(idOfRow(row));
      const state = pinned ? "true" : "false";
      if (button.dataset.projectPinned !== state) button.dataset.projectPinned = state;
      const label = pinned ? LABEL_UNPIN : LABEL_PIN;
      if (button.getAttribute("aria-label") !== label) button.setAttribute("aria-label", label);
      if (button.dataset.codexActionLabel !== label) button.dataset.codexActionLabel = label;
    };

    const syncButtons = (pins) => {
      document.querySelectorAll(`button.${BUTTON_CLASS}`).forEach((button) => {
        syncButton(button, button.closest(ROW_SELECTOR), pins);
      });
    };

    const sync = () => {
      if (ctx.disposed) return;
      const pins = loadPins();
      syncOrder(pins);
      syncButtons(pins);
    };

    let timer = 0;
    const scheduleSync = () => {
      if (timer || ctx.disposed) return;
      timer = window.setTimeout(() => {
        timer = 0;
        sync();
      }, 50);
    };

    const togglePin = (row) => {
      const list = listOfRow(row);
      if (!list) return;
      const projectId = idOfList(list);
      const threadId = idOfRow(row);
      if (!projectId || !threadId) return;
      const pins = loadPins();
      const current = pinnedIdsOf(pins, projectId).slice();
      const index = current.indexOf(threadId);
      if (index >= 0) current.splice(index, 1);
      else current.unshift(threadId);
      if (current.length) pins[projectId] = current;
      else delete pins[projectId];
      savePins(pins);
      sync();
    };

    ctx.effect(() => {
      const style = document.createElement("style");
      style.setAttribute("data-codex-plus-ext", "project-pin");
      style.textContent = CSS;
      document.head.appendChild(style);
      return () => style.remove();
    });

    ctx.registerRowAction({
      label: LABEL_PIN,
      icon: PIN_ICON,
      placement: "inline",
      className: BUTTON_CLASS,
      onMount({ button, row }) {
        const list = listOfRow(row);
        if (!list) {
          button.style.display = "none";
          return;
        }
        const pins = loadPins();
        const pinned = pinnedIdsOf(pins, idOfList(list)).includes(idOfRow(row));
        button.dataset.projectPinned = pinned ? "true" : "false";
        const label = pinned ? LABEL_UNPIN : LABEL_PIN;
        button.setAttribute("aria-label", label);
        button.dataset.codexActionLabel = label;
      },
      onActivate({ row }) {
        togglePin(row);
      },
    }, { id: "project-pin" });

    ctx.onScan(sync);

    ctx.effect(() => {
      const observer = new MutationObserver(() => scheduleSync());
      observer.observe(document.body, { childList: true, subtree: true });
      return () => {
        observer.disconnect();
        if (timer) window.clearTimeout(timer);
        timer = 0;
      };
    });

    sync();
  },
});
