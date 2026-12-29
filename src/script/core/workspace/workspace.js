import { $, $$, $create } from "../../helpers/dom/dom.js";

import { animate, isStill, loop, SMOOTH, Spring, SPRING } from "../../helpers/dom/motion.js";
import { getState, pushState, setState } from "../../helpers/state/history.js";
import { createView } from "../../helpers/state/view.js";
import { select } from "../../elements/controls/select.js";
import { closePopover, isOpen, openPopover } from "../../elements/controls/popover.js";

import { startDrag } from "./drag.js";
import { even, FULL, isSplit, place, PRESETS, walk } from "./tree.js";

const MAX_PANES = 8, MIN_WIDTH = 240, MIN_HEIGHT = 160, KEY_STEP = 0.03;

const DEFAULT_TABS = [ "overview", "timeline", "compare", "calendar", "interaction", "evidence", "draft", "notepad" ];

export const createWorkspace = (function ($workspace, { tabs, render, onChange }) {
    let root = null, active = null;

    const getLeaves = (function (node = root) { return isSplit(node) ? node.children.flatMap(getLeaves) : node ? [ node ] : [ ]; });
    const findParent = (function (target, node = root) {
        if (!isSplit(node)) return null;
        if (node.children.includes(target)) return node;
        for (const child of node.children) {
            const found = findParent(target, child);
            if (found) return found;
        }

        return null;
    });
    const replace = (function (target, next) {
        const parent = findParent(target);
        if (parent) parent.children[parent.children.indexOf(target)] = next;
        else root = next;
    });

    const serialize = (function (node) {
        return isSplit(node)
            ? { d: node.dir === "row" ? "r" : "c", s: node.sizes.map(size => Math.round(size * 1000) / 1000), c: node.children.map(serialize) }
            : { t: node.view.tab, ...(node.view.data === undefined ? { } : { v: node.view.data }) };
    });
    const getLayout = (function () { return isSplit(root) ? JSON.stringify(serialize(root)) : undefined; });
    const save = (function (isNewEntry = false) {
        if (!root || !active || !getState().submit) return;
        const { tab, data } = active.view, state = { tab, data, layout: getLayout() };
        if (isNewEntry) pushState(state);
        else setState(state);
    });

    const mark = (function (pane) {
        active = pane;
        for (const leaf of getLeaves()) leaf.$pane.classList.toggle("active", leaf === pane);
        onChange(pane.view.tab);
    });
    const setActive = (function (pane) {
        if (!pane || active === pane) return;
        mark(pane);
        save();
    });

    const arrange = (function () {
        const before = new Map(getLeaves().filter(pane => pane.placed).map(pane => [ pane, pane.$pane.getBoundingClientRect() ]));
        $workspace.classList.toggle("split", isSplit(root));
        for (const $divider of $$(":scope > .divider", $workspace)) $divider.remove();

        walk(root, FULL, (pane, rect) => place(pane.$pane, rect), (node, i, rect, area) => $workspace.append(divider(node, i, rect, area)));
        updateSplitButtons();

        for (const pane of getLeaves()) {
            const old = before.get(pane), now = pane.$pane.getBoundingClientRect();
            pane.placed = true;
            if (before.size === 0 || now.width === 0) continue;
            if (!old) {
                animate(pane.$pane, { opacity: [ 0, 1 ] }, { duration: 200, easing: "ease-out" });
                animate(pane.$pane, { scale: [ "0.9", "1" ] }, { duration: 620, easing: SPRING });
                continue;
            }
            const x = old.left - now.left, y = old.top - now.top, width = old.width / now.width, height = old.height / now.height;
            if (Math.abs(x) + Math.abs(y) < 1 && Math.abs(width - 1) + Math.abs(height - 1) < 0.01) continue;
            animate(pane.$pane, { transformOrigin: [ "0 0", "0 0" ], transform: [ `translate(${x}px, ${y}px) scale(${width}, ${height})`, "none" ] }, { duration: 560, easing: SMOOTH });
            animate(pane.$content, { opacity: [ 0.25, 1 ] }, { duration: 420, easing: "ease-out" });
        }
    });
    const reposition = (function () {
        const dividers = Array.from($$(":scope > .divider", $workspace));
        walk(root, FULL, (pane, rect) => place(pane.$pane, rect), (node, i, rect) => {
            const $divider = dividers.find($divider => $divider.node === node && $divider.index === i);
            $divider.style.left = `${rect.x * 100}%`;
            $divider.style.top = `${rect.y * 100}%`;
        });
    });

    const divider = (function (node, i, rect, area) {
        const row = node.dir === "row";
        const resize = (function (first) {
            const both = node.sizes[i] + node.sizes[i + 1];
            const pixels = row ? $workspace.clientWidth * area.width : $workspace.clientHeight * area.height;
            const min = Math.min(both / 2, (row ? MIN_WIDTH : MIN_HEIGHT) / pixels);
            node.sizes[i] = Math.min(both - min, Math.max(min, first));
            node.sizes[i + 1] = both - node.sizes[i];
            reposition();
        });

        const $divider = $create("div", {
            className: `divider ${node.dir}`,
            role: "separator",
            tabIndex: 0,
            "aria-orientation": row ? "vertical" : "horizontal",
            "aria-label": "Resize",
            title: "Drag to resize, double-click to even out",
            style: { left: `${rect.x * 100}%`, top: `${rect.y * 100}%`, ...(row ? { height: `${rect.height * 100}%` } : { width: `${rect.width * 100}%` }) }
        }, undefined, [
            [ "pointerdown", ($self, evt) => {
                if (evt.button !== 0) return;
                evt.preventDefault();
                $self.setPointerCapture(evt.pointerId);
                $self.classList.add("dragging");

                const box = $workspace.getBoundingClientRect();
                const before = node.sizes.slice(0, i).reduce((sum, size) => sum + size, 0);
                const move = (function (evt) {
                    const at = row
                        ? ((evt.clientX - box.left) / box.width - area.x) / area.width
                        : ((evt.clientY - box.top) / box.height - area.y) / area.height;
                    resize(at - before);
                });
                const end = (function () {
                    $self.classList.remove("dragging");
                    $self.removeEventListener("pointermove", move);
                    $self.removeEventListener("lostpointercapture", end);
                    updateSplitButtons();
                    save();
                });
                $self.addEventListener("pointermove", move);
                $self.addEventListener("lostpointercapture", end);
            } ],
            [ "dblclick", () => {
                const from = node.sizes, to = even(node.children.length), progress = new Spring(0, 260, 20);
                progress.target = 1;
                if (isStill()) progress.snap();
                loop(seconds => {
                    progress.step(seconds);
                    const done = !$divider.isConnected || Math.abs(1 - progress.value) < 0.001 && Math.abs(progress.velocity) < 0.01;
                    node.sizes = done ? to : from.map((size, i) => size + (to[i] - size) * progress.value);
                    if ($divider.isConnected) reposition();
                    if (done) save();

                    return !done;
                });
            } ],
            [ "keydown", ($self, evt) => {
                const step = { [row ? "ArrowLeft" : "ArrowUp"]: -KEY_STEP, [row ? "ArrowRight" : "ArrowDown"]: KEY_STEP }[evt.key];
                if (!step) return;
                evt.preventDefault();
                resize(node.sizes[i] + step);
                save();
            } ]
        ]);

        return Object.assign($divider, { node, index: i });
    });

    const createPane = (function (tab, data) {
        const $content = $create("div", { className: "pane-content" });
        const pane = { $content, view: createView($content, () => save()) };
        Object.assign(pane.view, { tab, data });

        const $tool = ((className, title, onClick) => $create("button", { className: `pane-tool ${className}`, type: "button", title, "aria-label": title }, [ $create("span", { "aria-hidden": "true" }) ], [ [ "click", onClick ] ]));
        pane.$title = $create("h1", { className: "pane-title" });
        pane.$picker = select({
            label: "Tab",
            className: "pane-picker",
            value: tab,
            options: Object.entries(tabs).map(([ value, { label, group } ]) => ({ value, label, group })),
            onChange: tab => open(pane, tab)
        });
        pane.$pane = $create("section", { className: "pane" }, [
            $create("header", { className: "pane-header" }, [
                $create("div", { className: "pane-heading" }, [ pane.$title ]),
                pane.$picker,
                $create("div", { className: "pane-tools" }, [
                    $tool("pane-split right", "Split to the right", () => split(pane, "right")),
                    $tool("pane-split down", "Split downward", () => split(pane, "bottom")),
                    $tool("pane-close", "Close this pane", () => close(pane))
                ])
            ], [ [ "pointerdown", ($self, evt) => {
                if (!isSplit(root) || evt.target.closest(".pane-tools")) return;
                startDrag($workspace, () => root, evt, tabs[pane.view.tab].label, (target, side) => move(pane, target, side));
            } ] ]),
            $content
        ]);
        pane.$pane.addEventListener("pointerdown", () => setActive(pane), { capture: true });
        pane.$pane.addEventListener("focusin", () => setActive(pane));

        pane.observer = new ResizeObserver(() => $content.dispatchEvent(new CustomEvent("pane-resize")));
        pane.observer.observe($content);

        $workspace.append(pane.$pane);

        return pane;
    });
    const fill = (function (pane, refresh = false) {
        const { title, label } = tabs[pane.view.tab];
        pane.$title.textContent = title;
        pane.$pane.setAttribute("aria-label", label);
        pane.$picker.setValue(pane.view.tab);
        render(pane, refresh);
    });
    const destroy = (function (pane) {
        pane.observer.disconnect();
        pane.closed = true;
        pane.$pane.inert = true;
        pane.$pane.classList.remove("active");
        pane.$pane.classList.add("closing");
        const animation = animate(pane.$pane, { opacity: [ 1, 0 ], scale: [ "1", "0.88" ] }, { duration: 200, easing: "ease-in", fill: "forwards" });
        if (animation) animation.onfinish = animation.oncancel = () => pane.$pane.remove();
        else pane.$pane.remove();
    });

    const open = (function (pane, tab, data) {
        if (!tabs[tab]) return;
        const { view } = pane, isNewEntry = tab !== view.tab || data !== undefined && data !== view.data;
        Object.assign(view, { tab, data });
        mark(pane);
        save(isNewEntry);
        fill(pane);
    });

    const getDirection = (function (side) { return side === "left" || side === "right" ? "row" : "column"; });
    const canSplit = (function (target, side) {
        if (getLeaves().length >= MAX_PANES) return false;
        const dir = getDirection(side), parent = findParent(target), row = dir === "row";
        const size = row ? target.$pane.offsetWidth : target.$pane.offsetHeight, min = row ? MIN_WIDTH : MIN_HEIGHT;
        if (parent?.dir !== dir) return size / 2 >= min;
        const { length } = parent.children, whole = size / parent.sizes[parent.children.indexOf(target)];

        return Math.min(...parent.sizes) * whole * length / (length + 1) >= min;
    });
    const updateSplitButtons = (function () {
        for (const pane of getLeaves()) {
            $(".pane-split.right", pane.$pane).disabled = !canSplit(pane, "right");
            $(".pane-split.down", pane.$pane).disabled = !canSplit(pane, "bottom");
        }
    });

    const insert = (function (node, target, side) {
        const dir = getDirection(side), before = side === "left" || side === "top";
        const parent = findParent(target);
        if (parent?.dir === dir) {
            const i = parent.children.indexOf(target) + (before ? 0 : 1), { length } = parent.children;
            parent.children.splice(i, 0, node);
            parent.sizes = parent.sizes.map(size => size * length / (length + 1));
            parent.sizes.splice(i, 0, 1 / (length + 1));
        } else replace(target, { dir, sizes: [ 0.5, 0.5 ], children: before ? [ node, target ] : [ target, node ] });
    });
    const remove = (function (pane) {
        const parent = findParent(pane);
        if (!parent) return;

        const i = parent.children.indexOf(pane);
        parent.children.splice(i, 1);
        parent.sizes.splice(i, 1);
        const sum = parent.sizes.reduce((sum, size) => sum + size, 0);
        parent.sizes = parent.sizes.map(size => size / sum);

        if (parent.children.length > 1) return;
        const [ only ] = parent.children, above = findParent(parent);
        if (above && isSplit(only) && only.dir === above.dir) {
            const j = above.children.indexOf(parent), size = above.sizes[j];
            above.children.splice(j, 1, ...only.children);
            above.sizes.splice(j, 1, ...only.sizes.map(part => part * size));
        } else replace(parent, only);
    });

    const split = (function (target, side, tab = target.view.tab) {
        if (!canSplit(target, side)) return;
        const pane = createPane(tab, tab === target.view.tab ? target.view.data : undefined);
        insert(pane, target, side);
        arrange();
        fill(pane);
        setActive(pane);
        save();
    });
    const close = (function (pane) {
        const leaves = getLeaves();
        if (leaves.length < 2) return;
        remove(pane);
        destroy(pane);
        arrange();
        if (active === pane) setActive(getLeaves()[Math.max(0, leaves.indexOf(pane) - 1)]);
        save();
    });
    const move = (function (pane, target, side) {
        if (pane === target) return;
        if (side === "center") {
            const [ a, b ] = [ findParent(pane), findParent(target) ];
            const [ i, j ] = [ a.children.indexOf(pane), b.children.indexOf(target) ];
            a.children[i] = target;
            b.children[j] = pane;
        } else {
            remove(pane);
            insert(pane, target, side);
        }
        arrange();
        setActive(pane);
        save();
    });

    const applyPreset = (function (preset) {
        const current = getLeaves();
        if (active) current.splice(0, 0, ...current.splice(current.indexOf(active), 1));
        const used = new Set(), added = [ ];

        const build = (function (node) {
            if (node) return { dir: node.dir, sizes: even(node.children.length), children: node.children.map(build) };
            const pane = current.shift();
            if (pane) {
                used.add(pane.view.tab);
                return pane;
            }
            const open = new Set([ ...used, ...current.map(({ view }) => view.tab) ]);
            const tab = DEFAULT_TABS.find(tab => !open.has(tab)) ?? DEFAULT_TABS[0];
            used.add(tab);
            const created = createPane(tab);
            added.push(created);

            return created;
        });
        const next = build(preset);
        for (const pane of current) destroy(pane);
        root = next;
        arrange();
        for (const pane of added) fill(pane);
        save();
    });

    const openLayoutMenu = (function ($button) {
        if (isOpen($button)) return closePopover();
        openPopover($button, $create("div", { className: "layout-menu", role: "group", "aria-label": "Layout" }, [
            $create("div", { className: "layout-presets" }, PRESETS.map(([ name, preset ]) => {
                const $$parts = [ ];
                walk(preset, FULL, (leaf, rect) => {
                    const $part = $create("span", { className: "layout-part" });
                    place($part, rect);
                    $$parts.push($part);
                });

                return $create("button", { className: "layout-preset", type: "button", title: name, "aria-label": name }, [ $create("span", { className: "layout-thumbnail" }, $$parts) ], [
                    [ "click", () => {
                        closePopover();
                        applyPreset(preset);
                    } ]
                ]);
            })),
            $create("p", { className: "layout-tip" }, "You can also drag a tab from the sidebar to any side of a pane.")
        ]));
    });

    const parse = (function (node, budget) {
        if (!node || typeof node !== "object") throw new Error("Invalid layout");
        if (!Array.isArray(node.c)) {
            if (!Object.hasOwn(tabs, node.t)) throw new Error("Unknown tab in layout");
            if (--budget.panes < 0) throw new Error("Too many panes");
            return { tab: node.t, data: node.v === undefined ? undefined : String(node.v) };
        }
        if (node.c.length < 2) throw new Error("Invalid layout");
        const children = node.c.map(child => parse(child, budget));
        const sizes = children.map((child, i) => Number(node.s?.[i])), sum = sizes.reduce((a, b) => a + b, 0);

        return { dir: node.d === "r" ? "row" : "column", children, sizes: sizes.every(size => size > 0.01) && Number.isFinite(sum) ? sizes.map(size => size / sum) : even(children.length) };
    });
    const start = (function ({ layout, tab, data }) {
        let plan;
        try { if (layout) plan = parse(JSON.parse(layout), { panes: MAX_PANES }); }
        catch (err) { console.warn("The layout in this link could not be used", err); }
        if (!plan) plan = Object.hasOwn(tabs, tab ?? "") ? { tab, data } : { tab: Object.keys(tabs)[0] };

        const build = (function (node) { return isSplit(node) ? { ...node, children: node.children.map(build) } : createPane(node.tab, node.data); });
        for (const pane of getLeaves()) destroy(pane);
        active = null;
        root = build(plan);
        arrange();
        for (const pane of getLeaves()) fill(pane);
        setActive(getLeaves().find(({ view }) => view.tab === tab) ?? getLeaves()[0]);
    });

    const restore = (function (state) {
        const { tab, data, layout } = state;
        if (!active || layout !== getLayout()) return start(state);
        if (layout) return setActive(getLeaves().find(({ view }) => view.tab === tab && view.data === data));
        if (!tabs[tab] || tab === active.view.tab && data === active.view.data) return;

        Object.assign(active.view, { tab, data });
        mark(active);
        fill(active);
    });

    new ResizeObserver(() => { if (root) updateSplitButtons(); }).observe($workspace);

    return {
        start,
        restore,
        openLayoutMenu,
        panes: () => getLeaves(),
        refresh: (isWanted = () => true) => { for (const pane of getLeaves()) if (isWanted(pane.view.tab)) fill(pane, true); },
        open: (tab, data, beside = false) => open(beside && getLeaves().find(pane => pane.view.tab === tab) || active, tab, data),
        dragTab: (evt, tab) => startDrag($workspace, () => root, evt, tabs[tab].label, (pane, side) => side === "center" ? open(pane, tab) : split(pane, side, tab))
    };
});
