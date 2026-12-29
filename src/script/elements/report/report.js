import { $create } from "../../helpers/dom/dom.js";

import Text from "/vendor/text.js";
import { addHoverTooltip } from "../../helpers/dom/tooltip.js";

import { animate, enter, fold } from "../../helpers/dom/motion.js";
import { getMemory, saveData } from "../../helpers/state/view.js";
import { hidden } from "../../helpers/report/accounts.js";
import { seededColor } from "../../helpers/util/color-seed.js";
import { getOrigin, getPageURL, getContributionsURL, getGlobalContributionsURL, getDiffURL } from "../../helpers/wiki/wiki-urls.js";

import { play } from "../../core/sound.js";

import { pinButton } from "./pin.js";

import { jellyThumb } from "../controls/jelly.js";

const ITEMS_PER_PAGE = 100, EDITS_PER_PAGE = 50, MAX_LISTED_ITEMS = 8, DRAG_THRESHOLD = 5;
const SEARCH_DEBOUNCE = 150, MAX_ANIMATED = 12;

export const numberFormatter = new Intl.NumberFormat();
export const percentFormatter = new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 1 });
export const dateFormatter = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export const formatDate = (function (timestamp) {
    const date = new Date(timestamp ?? NaN);

    return Number.isNaN(date.getTime()) ? "Unknown" : dateFormatter.format(date);
});
export const formatTimestamp = (function (timestamp) {
    const date = new Date(timestamp ?? NaN);

    return Number.isNaN(date.getTime()) ? "Unknown time" : `${dateFormatter.format(date)}, ${this.timeFormatter.format(date)} UTC`;
}).bind({
    timeFormatter: new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23", timeZone: "UTC" })
});

export const externalLink = (function (className, href, text, title) {
    return $create("a", { className, href, target: "_blank", rel: "noopener noreferrer", ...(title ? { title } : { }) }, text);
});

export const accountLabel = (function (name, home, detail) {
    return $create("span", { className: "report-account", dataset: { username: name }, style: { "--user-color": seededColor(name) } }, [
        externalLink("report-account-name", home ? getContributionsURL(home, name) : getGlobalContributionsURL(name), name, "Open user contributions"),
        detail === undefined ? null : $create("span", { className: "report-account-detail" }, detail)
    ]);
});

export const stat = (function (text, title) { return $create("span", { className: "link-stat", ...(title ? { title } : { }) }, text); });
export const empty = (function (text) { return $create("p", { className: "links-empty" }, text); });
export const note = (function (text) { return $create("p", { className: "report-note" }, text); });

export const card = (function (label, value, detail) {
    return $create("div", { className: "links-card" }, [
        $create("span", { className: "links-card-value" }, value),
        $create("span", { className: "links-card-label" }, label),
        detail ? $create("span", { className: "links-card-detail" }, detail) : null
    ]);
});

export const section = (function (title, description, $$children) {
    return $create("section", { className: "links-overview-section" }, [
        $create("h3", { className: "links-overview-title" }, title),
        description ? $create("p", { className: "links-overview-description" }, description) : null,
        ...$$children
    ]);
});

export const table = (function (columns, rows, emptyText) {
    if (rows.length === 0) return note(emptyText);

    const cell = (function (tag, value, column) {
        return $create(tag, { className: column.number ? "number" : "" }, value instanceof Node ? [ value ] : String(value ?? ""));
    });
    const $body = $create("tbody");
    const $table = $create("div", { className: "report-table-wrap" }, [
        $create("table", { className: "report-table" }, [
            $create("thead", undefined, [ $create("tr", undefined, columns.map(column => cell("th", column.label, column))) ]),
            $body
        ])
    ]);
    const $more = paged($body, rows, row => $create("tr", undefined, row.map((value, i) => cell("td", value, columns[i]))), ITEMS_PER_PAGE);

    return $more ? $create("div", undefined, [ $table, $more ]) : $table;
});

export const paged = (function ($list, items, build, size) {
    let shown = 0;
    const next = (function () {
        const from = shown;
        shown = Math.min(items.length, from + size);

        const $$items = new Array(shown - from);
        for (let i = from; i < shown; i++) $$items[i - from] = build(items[i], i);
        $list.append(...$$items);

        const len = Math.min(MAX_ANIMATED, $$items.length);
        for (let i = 0; i < len; i++)
            animate($$items[i], { opacity: [ 0, 1 ], translate: [ "0 14px", "0 0" ] }, { delay: i * 24, fill: "backwards" });
    });
    next();
    if (shown >= items.length) return null;

    const label = (() => `Show more (${numberFormatter.format(items.length - shown)} left)`);

    return $create("button", { className: "report-more", type: "button" }, label(), [
        [ "click", $self => {
            next();
            if (shown >= items.length) $self.remove();
            else $self.textContent = label();
        } ]
    ]);
});

export const countBar = (function (counts, max, unit) {
    return $create("div", { className: "links-domain-bar report-bar" }, Array.from(counts, ([ name, n ]) => {
        const $segment = $create("span", {
            className: "links-domain-segment",
            dataset: { username: name },
            style: { "--user-color": seededColor(name), width: `${n / max * 100}%` }
        });
        addHoverTooltip($segment, () => ({
            rows: [ { color: seededColor(name), text: `${name}: ${Text.count(unit, n)}` } ]
        }));

        return $segment;
    }));
});

export const shareBar = (function (parts) {
    const total = parts.reduce((sum, part) => sum + part.count, 0);

    return $create("div", { className: "links-domain-bar report-share-bar" }, parts.filter(part => part.count > 0).map(part => {
        const $segment = $create("span", { className: "links-domain-segment", tabIndex: 0, style: { background: part.color, "flex-grow": part.count } });
        addHoverTooltip($segment, () => ({
            rows: [ { color: part.color, text: `${part.label}: ${numberFormatter.format(part.count)} (${percentFormatter.format(part.count / total)})` } ]
        }));

        return $segment;
    }));
});

export const editList = (function (edits) {
    const $list = $create("div", { className: "links-edit-list" });
    const $more = paged($list, edits, (edit, i) => $create(
        "article",
        {
            className: `links-edit-row report-edit-row ${i % 2 ? "even" : ""}`,
            dataset: { username: edit.name },
            style: { "--user-color": seededColor(edit.name) }
        },
        [
            $create("div", { className: "links-edit-meta" }, [
                externalLink("links-edit-timestamp", getDiffURL(edit.project, edit.revid, edit.parentid), formatTimestamp(edit.timestamp), "View edit"),
                externalLink("links-edit-account", getContributionsURL(edit.project, edit.name), edit.name, "Open user contributions")
            ]),
            $create("div", { className: "report-edit-text" }, [
                $create("div", { className: "links-edit-page" }, [
                    externalLink("links-edit-project", getOrigin(edit.project), edit.project, "Open project"),
                    $create("span", { className: "links-edit-separator", "aria-hidden": "true" }),
                    externalLink("links-edit-title", getPageURL(edit.project, edit.title ?? ""), edit.title ?? "Unknown page", "Open page")
                ]),
                edit.comment ? $create("div", { className: "report-edit-comment", title: edit.comment }, edit.comment) : null
            ]),
            pinButton(edit)
        ]
    ), EDITS_PER_PAGE);

    return $more ? $create("div", undefined, [ $list, $more ]) : $list;
});

export const itemList = (function (items, { open, unit, emptyText, listAccounts = true }) {
    if (items.length === 0) return empty(emptyText);

    const max = Math.max(1, ...items.map(item => item.total));
    const $list = $create("div", { className: "links-list" });
    const $more = paged($list, items, item => {
        const drag = { dragging: false, x: 0, y: 0 }, isOpen = open.has(item.key);

        const $body = $create("div", { className: `report-item-body ${isOpen ? "" : "hidden"}` });
        const fill = (() => $body.replaceChildren(
            ...(listAccounts
                ? [ $create("div", { className: "report-accounts" }, Array.from(item.counts, ([ name, n ]) => accountLabel(name, item.project, numberFormatter.format(n)))) ]
                : [ ]),
            ...item.body()
        ));
        if (isOpen) fill();

        const $button = $create("button", { className: "link-button", type: "button", "aria-expanded": String(isOpen) }, [
            $create("span", { className: "link-chevron", "aria-hidden": "true" }, "▾"),
            $create("span", { className: "link-label" }, item.label)
        ]);

        return $create("article", { className: "link-item", dataset: { key: item.key } }, [
            $create("div", { className: `link-item-header ${isOpen ? "expanded" : ""}` }, [
                $button,
                $create("div", { className: "link-breakdown" }, [ countBar(item.counts, max, unit), ...item.stats ])
            ], [
                [ "mousedown", ($self, evt) => {
                    drag.dragging = false;
                    drag.x = evt.clientX;
                    drag.y = evt.clientY;
                    if (evt.detail > 1) evt.preventDefault();
                } ],
                [ "mousemove", ($self, evt) => {
                    if (!drag.dragging && Math.hypot(drag.x - evt.clientX, drag.y - evt.clientY) >= DRAG_THRESHOLD)
                        drag.dragging = true;
                } ],
                [ "click", $self => {
                    if (drag.dragging) return;

                    const expand = !open.has(item.key);
                    if (expand) open.add(item.key);
                    else open.delete(item.key);
                    $self.classList.toggle("expanded", expand);
                    $button.setAttribute("aria-expanded", String(expand));
                    play(expand ? "expand" : "collapse");
                    fold($body, expand, { fill, empty: () => $body.replaceChildren() });
                } ]
            ]),
            $body
        ]);
    }, ITEMS_PER_PAGE);

    return $more ? $create("div", undefined, [ $list, $more ]) : $list;
});

export const pairTable = (function (pairs, unit, emptyText) {
    return table(
        [ { label: "Account" }, { label: "Account" }, { label: "Shared", number: true }, { label: "Overlap", number: true }, { label: `Shared ${Text.pluralize(unit, 2)}` } ],
        pairs.map(pair => {
            const listed = pair.items.slice(0, MAX_LISTED_ITEMS);
            const rest = pair.items.length - listed.length;

            return [
                accountLabel(pair.a),
                accountLabel(pair.b),
                numberFormatter.format(pair.items.length),
                percentFormatter.format(pair.similarity),
                $create("span", { className: "report-items" }, `${listed.join(", ")}${rest ? `, and ${numberFormatter.format(rest)} more` : ""}`)
            ];
        }),
        emptyText
    );
});

export const toggle = (function (options, value, onChange) {
    const $toggle = $create(
        "div",
        { className: "links-reverts-toggle", role: "group" },
        options.map(([ option, label, title ]) => $create(
            "button",
            { className: "links-reverts-button", type: "button", "aria-pressed": String(option === value), ...(title ? { title } : { }) },
            label,
            [
                [ "click", $self => {
                    for (const $button of $self.parentElement.children) $button.setAttribute("aria-pressed", String($button === $self));
                    onChange(option);
                } ]
            ]
        ))
    );
    jellyThumb($toggle);

    return $toggle;
});

export const search = (function (value, onChange) {
    let debounce;

    return $create("input", { className: "links-search", type: "text", placeholder: "Search", "aria-label": "Search", value }, undefined, [
        [ "input", $self => {
            clearTimeout(debounce);
            debounce = setTimeout(() => onChange($self.value), SEARCH_DEBOUNCE);
        } ]
    ]);
});

export const renderReport = (function ({ $content, tab, label, modes, requested }) {
    const state = getMemory($content, tab);
    if (requested !== undefined) {
        const [ mode, option, search ] = String(requested).match(/^([^;]*)(?:;([^;]*))?(?:;([\s\S]*))?$/).slice(1);
        Object.assign(state, { mode, option, search });
    }

    const getMode = (function () { return modes.find(({ value }) => value === state.mode) ?? modes[0]; });
    const saveState = (function () {
        const mode = getMode();
        state.mode = mode.value;
        state.option = mode.options?.some(([ value ]) => value === state.option) ? state.option : mode.options?.[0][0] ?? "";
        state.search ??= "";
        saveData($content, tab, `${state.mode};${state.option};${state.search}`);
    });
    saveState();

    const $main = $create("div", { className: "links-main" });
    const $results = $create("div", { className: "report-results" });
    const renderResults = (function () { $results.replaceChildren(...getMode().render({ hidden, state }).filter(Boolean)); });
    const renderMain = (function () {
        const { options, searchable } = getMode();
        $main.replaceChildren(...[
            options || searchable
                ? $create("div", { className: "links-filter-bar" }, [
                    searchable ? search(state.search, value => {
                        state.search = value;
                        saveState();
                        renderResults();
                    }) : null,
                    options ? toggle(options, state.option, value => {
                        state.option = value;
                        saveState();
                        renderResults();
                    }) : null
                ])
                : null,
            $results
        ].filter(Boolean));
        renderResults();
    });
    renderMain();

    const $modes = modes.length > 1
        ? $create("div", { className: "links-controls", role: "group", "aria-label": "View" }, modes.map(({ value, label }) => $create(
            "button",
            { className: "links-mode-button", type: "button", "aria-pressed": String(value === state.mode) },
            label,
            [
                [ "click", $self => {
                    if (value === state.mode) return;
                    state.mode = value;
                    state.search = "";
                    saveState();

                    for (const $button of $self.parentElement.children)
                        $button.setAttribute("aria-pressed", String($button === $self));
                    renderMain();
                    enter($main, $content);
                } ]
            ]
        )))
        : null;
    if ($modes) jellyThumb($modes);

    return $create("section", { className: "links-page report-page", tabIndex: 0, "aria-label": label }, [ $modes, $main ]);
});
