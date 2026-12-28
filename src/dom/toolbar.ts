import {
  ACTION_TYPE,
  BACKGROUND,
  FOREGROUND,
  HALO,
  FIELD_ATTRIBUTE,
  ID_ATTRIBUTE,
  ROW_TYPE,
  isRowAction,
} from "../shared.js";
import type {
  ClickToEditActionMessage,
  ClickToEditRowMessage,
  RowAction,
  RowState,
} from "../shared.js";
import { getRect } from "./rect.js";

export type ToolbarLabel =
  | "moveUp"
  | "moveDown"
  | "remove"
  | "confirmRemove"
  | "saveToUpdate"
  | "updating";

/**
 * How long the preview gets to show a change before we say it needs a save:
 * Payload's autosave waits 2000 ms by default, then saves and refreshes.
 */
export const UPDATE_DELAY = 4000;

/** Stop waiting for an admin that never says how an action went. */
export const ACTION_TIMEOUT = 10_000;

/** How long "Sure?" stays. */
export const CONFIRM_DELAY = 3000;

const GAP = 4;

const markers = () => [...document.querySelectorAll(`[${ID_ATTRIBUTE}]`)];

/** The element of a block: its own marker, else the first field marked in it. */
const findBlock = (id: string): Element | null => {
  // Compared in JS, so the id never becomes part of a selector.
  const found = markers().filter((el) => el.getAttribute(ID_ATTRIBUTE) === id);
  return (
    found.find((el) => !el.hasAttribute(FIELD_ATTRIBUTE)) ?? found[0] ?? null
  );
};

/** Changes when blocks are reordered, removed or rewritten. */
const snapshot = () =>
  JSON.stringify(
    markers().map((el) => [el.getAttribute(ID_ATTRIBUTE), el.textContent])
  );

const createButton = (text: string, label: string) => {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = text;
  button.title = label;
  button.setAttribute("aria-label", label);
  button.style.cssText =
    "font:inherit;color:inherit;background:transparent;border:0;border-radius:3px;" +
    "min-width:24px;height:24px;margin:0;padding:0 6px;cursor:pointer";
  return button;
};

export interface Toolbar {
  /** The host element; events from inside the toolbar are retargeted to it. */
  element: HTMLElement;
  /** Follow the block with this id, or `null` to dismiss. */
  select: (id: string | null) => void;
  /** The toolbar's bottom edge when it covers this area, else `null`. */
  coveredUntil: (
    area: Pick<DOMRect, "left" | "right" | "top" | "bottom">
  ) => number | null;
  destroy: () => void;
}

/**
 * Move and remove buttons on the clicked block. Shown once the admin says which
 * of them are allowed; the admin checks again before doing anything.
 */
export const createToolbar = ({
  adminOrigin,
  labels,
  ignore,
  onRender,
}: {
  adminOrigin: string;
  labels: Partial<Record<ToolbarLabel | "edit" | "block", string>>;
  /** An element whose changes are our own and need no repositioning. */
  ignore: Node;
  /** Called after the toolbar was shown, moved or hidden. */
  onRender: () => void;
}): Toolbar => {
  const text = {
    confirmRemove: labels.confirmRemove ?? "Sure?",
    moveDown: labels.moveDown ?? "Move down",
    moveUp: labels.moveUp ?? "Move up",
    remove: labels.remove ?? "Remove",
    saveToUpdate: labels.saveToUpdate ?? "Save to update the preview",
    updating: labels.updating ?? "Updating the preview",
  };

  // A shadow root and `all: initial` keep the site's CSS out.
  const host = document.createElement("div");
  host.style.cssText =
    "all:initial;position:fixed;z-index:2147483647;display:block;width:max-content";
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent =
    `button:focus-visible{outline:2px solid ${FOREGROUND};outline-offset:-2px}[role=toolbar]:focus{outline:none}` +
    `.loader{box-sizing:border-box;width:12px;height:12px;margin:0 6px;border:2px solid ${FOREGROUND};` +
    "border-right-color:transparent;border-radius:50%;animation:spin .7s linear infinite}" +
    "@keyframes spin{to{transform:rotate(1turn)}}@keyframes pulse{50%{opacity:.3}}" +
    "@media (prefers-reduced-motion:reduce){.loader{border-right-color:inherit;animation:pulse 1.2s infinite}}";
  const bar = document.createElement("div");
  bar.setAttribute("role", "toolbar");
  // Holds the focus while the buttons are away.
  bar.tabIndex = -1;
  bar.setAttribute(
    "aria-label",
    `${labels.edit ?? "Edit"}: ${labels.block ?? "block"}`
  );
  bar.style.cssText =
    "display:flex;align-items:center;justify-content:center;box-sizing:border-box;min-height:28px;" +
    `gap:2px;padding:2px;border-radius:5px;background:${BACKGROUND};color:${FOREGROUND};` +
    `font:600 12px/1 system-ui,sans-serif;white-space:nowrap;box-shadow:${HALO},0 1px 4px rgb(0 0 0/.3)`;
  const up = createButton("↑", text.moveUp);
  const down = createButton("↓", text.moveDown);
  const remove = createButton(text.remove, text.remove);
  // Keeps "Remove" apart from the moves, so it isn't hit by accident.
  const divider = document.createElement("span");
  divider.setAttribute("role", "separator");
  divider.setAttribute("aria-orientation", "vertical");
  divider.style.cssText = `width:1px;height:14px;margin:0 2px;background:${FOREGROUND};opacity:.4`;
  const status = document.createElement("span");
  status.setAttribute("role", "status");
  /** Turns from the click until the preview shows the change. */
  const loader = document.createElement("span");
  loader.className = "loader";
  loader.setAttribute("role", "progressbar");
  loader.setAttribute("aria-label", text.updating);
  loader.title = text.updating;
  // First: the toolbar is anchored on the right, so the buttons stay put.
  bar.append(loader, status, up, down, divider, remove);
  shadow.append(style, bar);

  let selected: string | null = null;
  let state: RowState | null = null;
  /** An action was sent and the admin hasn't answered yet. */
  let pending = false;
  let removed = false;
  let needsSave = false;
  let confirming = false;
  /** The last action sent, and the preview as it was then. */
  let sent: { id: string; action: RowAction; snapshot: string } | null = null;
  /** Moves made while the preview still showed `snapshot`: -1 up, +1 down. */
  let unseen = { moves: 0, snapshot: "" };
  /** The toolbar as wide as when the action was sent, so it doesn't jump. */
  let heldWidth = 0;
  /** The button that had the focus when the action was sent. */
  let returnTo: HTMLElement | null = null;
  let confirmTimer: ReturnType<typeof setTimeout> | undefined;
  let updateTimer: ReturnType<typeof setTimeout> | undefined;

  const setConfirming = (value: boolean) => {
    confirming = value;
    clearTimeout(confirmTimer);
    const label = confirming ? text.confirmRemove : text.remove;
    remove.textContent = label;
    remove.title = label;
    remove.setAttribute("aria-label", label);
    if (confirming) {
      confirmTimer = setTimeout(() => setConfirming(false), CONFIRM_DELAY);
    }
  };

  const hide = () => {
    host.remove();
  };

  const position = (anchor: Element) => {
    const rect = getRect(anchor);
    if (!rect) {
      hide();
      return;
    }
    const { width, height } = host.getBoundingClientRect();
    const viewport =
      document.documentElement.clientWidth || window.innerWidth || 0;
    const left = Math.max(
      GAP,
      Math.min(rect.right - width - GAP, viewport - width - GAP)
    );
    // In the block's top right corner, staying in view while a tall block scrolls.
    let top = Math.min(
      Math.max(rect.top + GAP, GAP),
      rect.bottom - height - GAP
    );
    // A small block would disappear under it, so sit above or below instead.
    if (rect.height < 2 * height + 2 * GAP) {
      top =
        rect.top >= height + GAP ? rect.top - height - GAP : rect.bottom + GAP;
    }
    host.style.left = `${left}px`;
    host.style.top = `${top}px`;
  };

  const render = () => {
    const anchor = selected === null ? null : findBlock(selected);
    // Only the loader until the preview shows the change: the arrows already
    // follow the form, not what is on screen.
    const loading = pending || (sent !== null && !needsSave);
    const allowed = loading || removed ? null : state;
    up.hidden = !allowed?.canMoveUp;
    down.hidden = !allowed?.canMoveDown;
    remove.hidden = !allowed?.canRemove;
    divider.hidden = (up.hidden && down.hidden) || remove.hidden;
    const message = needsSave ? text.saveToUpdate : "";
    // Only when it changes, or screen readers repeat it on every scroll.
    if (status.textContent !== message) {
      status.textContent = message;
    }
    status.style.padding = needsSave ? "6px" : "0";
    loader.hidden = !loading;
    bar.style.minWidth = loading ? `${heldWidth}px` : "";
    const isEmpty = up.hidden && down.hidden && remove.hidden;
    if (!anchor || (isEmpty && !loading && !needsSave)) {
      hide();
    } else {
      if (!host.isConnected) {
        document.body.append(host);
      }
      // Keyboard users keep their place when buttons go away and come back.
      const active = shadow.activeElement as HTMLElement | null;
      if (!loading && active && (active === bar || active.hidden)) {
        [returnTo, up, down, remove]
          .find((button) => button && !button.hidden)
          ?.focus();
      }
      position(anchor);
    }
    onRender();
  };

  const stopWaiting = () => {
    clearTimeout(updateTimer);
    sent = null;
    needsSave = false;
  };

  const hasUpdated = () =>
    sent !== null &&
    (sent.action === "remove"
      ? !findBlock(sent.id)
      : snapshot() !== sent.snapshot);

  const isOwn = (node: Node) => node === host || ignore.contains(node);
  const observer = new MutationObserver((records) => {
    const foreign = records.some(
      (record) =>
        !isOwn(record.target) &&
        (record.type !== "childList" ||
          ![...record.addedNodes, ...record.removedNodes].every(isOwn))
    );
    if (!foreign) {
      return;
    }
    if (hasUpdated()) {
      stopWaiting();
    }
    render();
  });

  const select = (id: string | null) => {
    pending = false;
    setConfirming(false);
    if (id !== selected) {
      selected = id;
      state = null;
      removed = false;
      unseen = { moves: 0, snapshot: "" };
      stopWaiting();
      observer.disconnect();
      if (id !== null) {
        observer.observe(document.documentElement, {
          attributes: true,
          characterData: true,
          childList: true,
          subtree: true,
        });
      }
    }
    render();
  };

  const send = (action: RowAction) => {
    if (selected === null || pending) {
      return;
    }
    stopWaiting();
    pending = true;
    sent = { action, id: selected, snapshot: snapshot() };
    heldWidth = bar.getBoundingClientRect().width;
    returnTo = shadow.activeElement as HTMLElement | null;
    if (returnTo) {
      bar.focus();
    }
    updateTimer = setTimeout(() => {
      stopWaiting();
      pending = false;
      render();
    }, ACTION_TIMEOUT);
    const message: ClickToEditActionMessage = {
      action,
      id: selected,
      type: ACTION_TYPE,
    };
    window.parent.postMessage(message, adminOrigin);
    render();
  };

  up.addEventListener("click", () => send("move-up"));
  down.addEventListener("click", () => send("move-down"));
  remove.addEventListener("click", (event) => {
    // A double click must not confirm: there is no undo.
    if (event.detail > 1 || pending) {
      return;
    }
    if (confirming) {
      setConfirming(false);
      send("remove");
    } else {
      setConfirming(true);
      render();
    }
  });
  for (const type of ["blur", "pointerleave"]) {
    remove.addEventListener(type, () => setConfirming(false));
  }
  // The site's own click handlers have no business with these clicks.
  host.addEventListener("click", (event) => event.stopPropagation());

  /**
   * Moving there and back again before the preview got either leaves it right,
   * and it then has nothing to change.
   */
  const isUndone = (done: RowAction) => {
    if (!sent || done === "remove") {
      return false;
    }
    if (unseen.snapshot !== sent.snapshot) {
      unseen = { moves: 0, snapshot: sent.snapshot };
    }
    unseen.moves += done === "move-up" ? -1 : 1;
    return unseen.moves === 0;
  };

  const onMessage = (event: MessageEvent<Partial<ClickToEditRowMessage>>) => {
    const { data } = event;
    if (
      event.source !== window.parent ||
      event.origin !== adminOrigin ||
      data?.type !== ROW_TYPE ||
      selected === null ||
      data.id !== selected ||
      typeof data.canMoveUp !== "boolean" ||
      typeof data.canMoveDown !== "boolean" ||
      typeof data.canRemove !== "boolean" ||
      (data.done !== undefined && !isRowAction(data.done))
    ) {
      return;
    }
    const { canMoveUp, canMoveDown, canRemove, done } = data;
    state = { canMoveDown, canMoveUp, canRemove };
    // An answer to an action without `done` means it was refused.
    if (pending && !done) {
      stopWaiting();
    }
    pending = false;
    if (done) {
      removed = done === "remove";
      // A preview that updates by itself may have done so already.
      const undone = isUndone(done);
      if (hasUpdated() || undone) {
        stopWaiting();
      } else if (sent) {
        clearTimeout(updateTimer);
        updateTimer = setTimeout(() => {
          needsSave = !hasUpdated();
          render();
        }, UPDATE_DELAY);
      }
    }
    render();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape" && selected !== null) {
      select(null);
    }
  };

  const reposition = () => {
    if (selected !== null) {
      render();
    }
  };

  window.addEventListener("message", onMessage);
  window.addEventListener("scroll", reposition, true);
  window.addEventListener("resize", reposition);
  document.addEventListener("keydown", onKeyDown);

  return {
    element: host,
    select,
    coveredUntil: (area) => {
      if (!host.isConnected) {
        return null;
      }
      const own = host.getBoundingClientRect();
      const covers =
        area.left < own.right &&
        area.right > own.left &&
        area.top < own.bottom &&
        area.bottom > own.top;
      return covers ? own.bottom : null;
    },
    destroy: () => {
      select(null);
      window.removeEventListener("message", onMessage);
      window.removeEventListener("scroll", reposition, true);
      window.removeEventListener("resize", reposition);
      document.removeEventListener("keydown", onKeyDown);
    },
  };
};
