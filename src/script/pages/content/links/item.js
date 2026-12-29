import { $create } from "../../../helpers/dom/dom.js";

import Text from "/vendor/text.js";
import { addHoverTooltip } from "../../../helpers/dom/tooltip.js";
import { seededColor } from "../../../helpers/util/color-seed.js";
import { getContributionsURL, getDiffURL, getOrigin, getPageURL } from "../../../helpers/wiki/wiki-urls.js";

import { pinButton } from "../../../elements/report/pin.js";
import { dateFormatter, externalLink, formatTimestamp, stat } from "../../../elements/report/report.js";

const DRAG_THRESHOLD = 5, MAX_TOOLTIP_ACCOUNTS = 12;

const formatDates = (function (edits) {
    const first = edits[0].date, last = edits.at(-1).date;

    return Number.isNaN(first) || Number.isNaN(last) ? "Unknown dates" : dateFormatter.formatRange(first, last);
});

export const linkEdit = (function (edit, i) {
    const { name, project, title, revid, parentid, timestamp, count } = edit, time = formatTimestamp(timestamp);

    return $create("article", { className: `links-edit-row ${i % 2 ? "even" : ""}`, dataset: { username: name }, style: { "--user-color": seededColor(name) } }, [
        $create("div", { className: "links-edit-meta" }, [
            $create("span", { className: "links-edit-count" }, Text.count("link", count)),
            revid === undefined
                ? $create("span", { className: "links-edit-timestamp" }, time)
                : externalLink("links-edit-timestamp", getDiffURL(project, revid, parentid), time, "View edit"),
            externalLink("links-edit-account", getContributionsURL(project, name), name, "Open user contributions")
        ]),
        $create("div", { className: "links-edit-page" }, [
            externalLink("links-edit-project", getOrigin(project), project, "Open project"),
            $create("span", { className: "links-edit-separator", "aria-hidden": "true" }),
            externalLink("links-edit-title", getPageURL(project, title ?? ""), title ?? "Unknown page", "Open page")
        ]),
        pinButton(edit)
    ]);
});

const accountStat = (function (accounts) {
    const $stat = stat(Text.count("account", accounts.size)), rest = accounts.size - MAX_TOOLTIP_ACCOUNTS;
    addHoverTooltip($stat, () => {
        const top = Array.from(accounts).sort((a, b) => b[1] - a[1]).slice(0, MAX_TOOLTIP_ACCOUNTS);
        const rows = top.map(([ name, n ]) => ({ color: seededColor(name), text: `${name}: ${Text.count("addition", n)}` }));
        if (rest > 0) rows.push({ text: `and ${Text.count("other", rest)}` });

        return { rows };
    });

    return $stat;
});

export const linkItem = (function ({ label, edits, accounts, additions, pages }, i, total, isExpanded, onToggle) {
    let dragging = false, x = 0, y = 0;

    return $create("article", {
        className: "link-item",
        role: "listitem",
        dataset: { index: i, key: label },
        "aria-posinset": i + 1,
        "aria-setsize": total
    }, [
        $create("div", { className: `link-item-header ${isExpanded ? "expanded" : ""}` }, [
            $create("button", { className: "link-button", type: "button", "aria-expanded": String(isExpanded) }, [
                $create("span", { className: "link-chevron", "aria-hidden": "true" }, "▾"),
                $create("span", { className: "link-label" }, label)
            ]),
            $create("div", { className: "link-breakdown" }, [
                $create("span", { className: "link-stat link-dates", title: "First and last added" }, formatDates(edits)),
                accountStat(accounts),
                stat(Text.count("addition", additions)),
                stat(Text.count("edit", edits.length)),
                stat(Text.count("page", pages.size))
            ])
        ], [
            [ "mousedown", ($self, evt) => {
                dragging = false;
                x = evt.clientX;
                y = evt.clientY;
                if (evt.detail > 1) evt.preventDefault();
            } ],
            [ "mousemove", ($self, evt) => { dragging ||= Math.hypot(x - evt.clientX, y - evt.clientY) >= DRAG_THRESHOLD; } ],
            [ "click", () => { if (!dragging) onToggle(!isExpanded); } ]
        ]),
        $create("div", { className: `links-edit-list ${isExpanded ? "" : "hidden"}`, dataset: { index: i } })
    ]);
});
