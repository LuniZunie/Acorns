import { $$, $create } from "../../../helpers/dom/dom.js";

import { enter } from "../../../helpers/dom/motion.js";
import { getMemory, saveData } from "../../../helpers/state/view.js";

import { jellyThumb } from "../../../elements/controls/jelly.js";
import { getLinkEdits } from "./data.js";
import { renderLinkList } from "./list.js";
import { renderLinksOverlap } from "./overlap.js";
import { renderLinksOverview } from "./overview.js";

const MODES = [
    [ "overview", "Overview" ],
    [ "domain", "Domains" ],
    [ "full", "Full links" ],
    [ "overlap", "Overlap" ]
];

const serialize = (function ({ mode, reverts, sharedLinks, commonLinks, search }) {
    const filters = [ String(Boolean(reverts)) ];
    if (sharedLinks) filters.push("shared");
    if (commonLinks) filters.push("common");

    return `${mode ?? ""};${filters.join(",")};${search || ""}`;
});
const parse = (function (data) {
    const [ , mode, filters = "", search = "" ] = String(data).match(/^([^;]*)(?:;([^;]*))?(?:;([\s\S]*))?$/), names = filters.split(",");

    return {
        mode: MODES.some(([ value ]) => value === mode) ? mode : MODES[0][0],
        reverts: names[0] === "true",
        sharedLinks: names.includes("shared"),
        commonLinks: names.includes("common"),
        search
    };
});

export const renderLinks = (async function ($content, results, requested) {
    const view = getMemory($content, "links"), data = await getLinkEdits(results);
    view.expanded ??= { domain: new Set(), full: new Set() };
    Object.assign(view, parse(requested ?? serialize(view)));

    const save = (function () { saveData($content, "links", serialize(view)); });
    const renderMain = (function () {
        switch (view.mode) {
            case "overview": return renderLinksOverview(data, view);
            case "overlap": return renderLinksOverlap(data, view);
            default: return renderLinkList($content, data, view, save);
        }
    });
    save();

    let $main = renderMain();
    const setMode = (function (mode, $button) {
        if (mode === view.mode) return;
        view.mode = mode;
        save();
        for (const $other of $$("button", $modes)) $other.setAttribute("aria-pressed", String($other === $button));

        const $next = renderMain();
        $main.replaceWith($next);
        $main = $next;
        requestAnimationFrame(() => enter($next, $content));
    });

    const $modes = $create("div", { className: "links-controls", role: "group", "aria-label": "View" }, MODES.map(([ mode, label ]) => $create(
        "button",
        { className: "links-mode-button", type: "button", "aria-pressed": String(mode === view.mode) },
        label,
        [ [ "click", $self => setMode(mode, $self) ] ]
    )));
    jellyThumb($modes);

    return $create("section", { className: "links-page", tabIndex: 0, "aria-label": "External links added by accounts" }, [ $modes, $main ]);
});
