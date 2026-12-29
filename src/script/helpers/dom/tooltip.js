import { $create } from "./dom.js";

const GAP = 8, MARGIN = 8, FADE_MS = 150;

let $tooltip = null, $anchor = null, watcher = null, removeTimer = null;
export const hideTooltip = (function () {
    if (watcher) cancelAnimationFrame(watcher);
    watcher = $anchor = null;

    if (!$tooltip) return;
    $tooltip.classList.remove("visible");

    const $old = $tooltip;
    clearTimeout(removeTimer);
    removeTimer = setTimeout(() => {
        $old.remove();
        if ($tooltip === $old) $tooltip = null;
    }, FADE_MS);
});

const watch = (function () {
    if (watcher) cancelAnimationFrame(watcher);
    watcher = requestAnimationFrame(() => {
        watcher = null;
        if (!$anchor) return;
        if ($anchor.isConnected) watch();
        else hideTooltip();
    });
});

export const showTooltip = (function ($thisAnchor, point, title, rows) {
    $anchor = $thisAnchor;
    clearTimeout(removeTimer);

    const created = !$tooltip;
    if (created) {
        $tooltip = $create("div", { className: "hover-tooltip", role: "tooltip" });
        document.body.append($tooltip);
    }

    const $$rows = rows.map(({ color, text }) => $create("div", { className: "hover-tooltip-row" }, [
        color ? $create("span", { className: "hover-tooltip-swatch", style: { background: color } }) : null,
        $create("span", undefined, text)
    ]));
    if (title) $$rows.unshift($create("div", { className: "hover-tooltip-title" }, title));
    $tooltip.replaceChildren(...$$rows);

    const { clientWidth } = document.documentElement, { width, height } = $tooltip.getBoundingClientRect();
    const above = point.y - GAP - height >= MARGIN;
    const left = Math.min(Math.max(MARGIN, point.x - width / 2), clientWidth - width - MARGIN);

    $tooltip.style.left = `${left}px`;
    $tooltip.style.top = `${above ? point.y - GAP - height : point.y + GAP}px`;

    if (created) void($tooltip.offsetWidth);
    $tooltip.classList.add("visible");
    watch();
});

export const addHoverTooltip = (function ($el, getContent) {
    const show = (function () {
        const rect = $el.getBoundingClientRect(), { title, rows } = getContent();
        showTooltip($el, { x: rect.left + rect.width / 2, y: rect.top }, title, rows);
    });
    const hide = (() => { if ($anchor === $el) hideTooltip(); });

    $el.addEventListener("mouseenter", show);
    $el.addEventListener("focus", show);
    $el.addEventListener("mouseleave", hide);
    $el.addEventListener("blur", hide);
});
