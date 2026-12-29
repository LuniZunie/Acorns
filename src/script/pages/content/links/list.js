import { $, $$, $create } from "../../../helpers/dom/dom.js";

import { animate, glide } from "../../../helpers/dom/motion.js";
import { play } from "../../../core/sound.js";

import { empty, search, toggle } from "../../../elements/report/report.js";
import { groupLinks } from "./groups.js";
import { linkEdit, linkItem } from "./item.js";

const GAP = 0.7, HEADER_HEIGHT = 3.25, ROW_HEIGHT = 3.25, OVERSCAN_ROWS = 8;

const spacer = (function (className, height) { return $create("div", { className, style: { height: `${height}px` }, "aria-hidden": "true" }); });

const createList = (function ($content, links, expanded) {
    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
    const gap = GAP * rem, headerHeight = HEADER_HEIGHT * rem, rowHeight = ROW_HEIGHT * rem;
    const len = links.length, measured = new Map(), offsets = new Array(len);
    let height = 0, start = -1, end = -1;

    const getHeight = (function (i) {
        const { label, edits } = links[i];

        return measured.get(i) ?? headerHeight + (expanded.has(label) ? 1 + edits.length * rowHeight : 0);
    });
    const measure = (function () {
        height = 0;
        for (let i = 0; i < len; i++) {
            offsets[i] = height;
            height += getHeight(i) + gap;
        }
    });
    const find = (function (offset) {
        let a = 0, b = len - 1;
        while (a < b) {
            const mid = (a + b) >> 1;
            if (offsets[mid] + getHeight(mid) + gap <= offset) a = mid + 1;
            else b = mid;
        }

        return a;
    });

    const getOverscan = (function () { return Math.max(rowHeight * OVERSCAN_ROWS, $content.clientHeight / 2); });
    const getTop = (function ($el) { return $content.getBoundingClientRect().top - $el.getBoundingClientRect().top; });

    const drawEdits = (function ($edits, { edits }) {
        const n = edits.length, top = getTop($edits), overscan = getOverscan();
        const a = Math.min(n, Math.max(0, Math.floor((top - overscan) / rowHeight)));
        const b = Math.max(a, Math.min(n, Math.ceil((top + $content.clientHeight + overscan) / rowHeight) + 1)), range = `${a}-${b}`;
        if ($edits.dataset.range === range) return;
        $edits.dataset.range = range;

        const $$els = [ ];
        if (a > 0) $$els.push(spacer("links-edit-spacer", a * rowHeight));
        for (let i = a; i < b; i++) $$els.push(linkEdit(edits[i], i));
        if (b < n) $$els.push(spacer("links-edit-spacer", (n - b) * rowHeight));
        $edits.replaceChildren(...$$els);
    });

    const toggleItem = (function (i, expand) {
        const { label } = links[i];
        play(expand ? "expand" : "collapse");
        if (expand) expanded.add(label);
        else expanded.delete(label);

        glide($list, () => {
            measured.delete(i);
            measure();
            draw(true);
        }, { selector: ":scope > .link-item", ghosts: false });

        const $edits = expand && $(`:scope > .link-item[data-index="${i}"] > .links-edit-list`, $list);
        if ($edits) animate($edits, { opacity: [ 0, 1 ], translate: [ "0 -8px", "0 0" ] });
    });

    const drawItems = (function () {
        const $$els = [ ];
        if (start > 0) $$els.push(spacer("links-virtual-spacer", offsets[start]));
        for (let i = start; i <= end; i++)
            $$els.push(linkItem(links[i], i, len, expanded.has(links[i].label), expand => toggleItem(i, expand)));
        if (end < len - 1) $$els.push(spacer("links-virtual-spacer", Math.max(0, height - offsets[end + 1])));
        $list.replaceChildren(...$$els);
    });
    const measureItems = (function ($$items) {
        let changed = false;
        for (const $item of $$items) {
            const i = Number($item.dataset.index), { height } = $item.getBoundingClientRect();
            if (Math.abs((measured.get(i) ?? 0) - height) <= 1) continue;
            measured.set(i, height);
            changed = true;
        }
        if (!changed) return;

        measure();
        if (start > 0) $list.firstElementChild.style.height = `${offsets[start]}px`;
        if (end < len - 1) $list.lastElementChild.style.height = `${Math.max(0, height - offsets[end + 1])}px`;
    });

    const draw = (function (force = false) {
        const top = Math.max(0, getTop($list)), overscan = getOverscan();
        const a = find(Math.max(0, top - overscan)), b = Math.min(len - 1, find(top + $content.clientHeight + overscan) + 1);
        if (force || a !== start || b !== end) {
            start = a;
            end = b;
            drawItems();
        }

        const $$items = $$(":scope > .link-item", $list);
        for (const $item of $$items) {
            const link = links[Number($item.dataset.index)];
            if (expanded.has(link.label)) drawEdits($item.lastElementChild, link);
        }
        measureItems($$items);
    });

    const $list = $create("div", { className: "links-list", role: "list" }, "", undefined, () => {
        const controller = new AbortController(), options = { passive: true, signal: controller.signal };
        let frame = null;
        const update = (function (force) {
            frame = null;
            if (!$list.isConnected) return controller.abort();
            if (force) measure();
            draw(force);
        });

        draw(true);
        $content.addEventListener("scroll", () => { frame ??= requestAnimationFrame(() => update(false)); }, options);
        $content.addEventListener("pane-resize", () => update(true), options);
    });
    measure();

    return $list;
});

export const renderLinkList = (function ($content, data, view, onChange) {
    const { mode } = view;
    const build = (function () {
        const links = groupLinks(data, view, mode === "full");
        if (links.length) return createList($content, links, view.expanded[mode]);

        return empty(view.search || view.sharedLinks || !view.commonLinks ? "No external links match these filters." : "No external links were found in the returned edits.");
    });
    let $results = build();

    const filter = (function (key, options) {
        return toggle(options, Boolean(view[key]), value => change(key, value));
    });
    const change = (function (key, value) {
        view[key] = value;
        const $next = build();
        $results.replaceWith($next);
        $results = $next;
        onChange();
    });

    return $create("div", { className: "links-main" }, [
        $create("div", { className: "links-filter-bar" }, [
            search(view.search, value => change("search", value)),
            filter("reverts", [ [ true, "Show reverts" ], [ false, "Hide reverts" ] ]),
            filter("sharedLinks", [ [ false, "All links" ], [ true, "Shared only", "Only links added by two or more accounts" ] ]),
            filter("commonLinks", [ [ true, "Show common" ], [ false, "Hide common", "Hides widely cited sites, such as doi.org and nytimes.com" ] ])
        ]),
        $results
    ]);
});
