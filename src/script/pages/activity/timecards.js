import { $create } from "../../helpers/dom/dom.js";

import { sum } from "../../helpers/util/math.js";
import { preloaded, warm } from "../../helpers/storage/preload.js";

import { glide } from "../../helpers/dom/motion.js";
import { getMemory, saveData } from "../../helpers/state/view.js";
import { hidden } from "../../helpers/report/accounts.js";
import { getContributionsURL, getGlobalContributionsURL } from "../../helpers/wiki/wiki-urls.js";

import { jellyThumb } from "../../elements/controls/jelly.js";
import { empty } from "../../elements/report/report.js";
import { createHeatmaps } from "../../elements/report/heatmap.js";

const VIEWS = [
    [ "full", "Full" ],
    [ "hours", "Hours" ],
    [ "days", "Days" ]
];

const computeGrids = (async function (data) {
    const grids = new Map();
    for (const user of data) {
        const days = Array.from({ length: 7 }, () => Array(24).fill(0));
        for (const project of user.projects)
            for await (const edit of project.edits) {
                const timestamp = new Date(edit.timestamp);
                if (Number.isNaN(timestamp.getTime())) continue;
                days[(timestamp.getUTCDay() + 6) % 7][timestamp.getUTCHours()]++;
            }
        grids.set(user, days);
    }

    return grids;
});

export const preloadTimecards = (function (data) { return warm("timecards", data, () => computeGrids(data)); });

export const renderTimecards = (async function ($content, data, requested) {
    const memory = getMemory($content, "timecards");
    const grids = await preloaded("timecards", data, () => computeGrids(data));

    let view;
    const setView = (function (value) {
        view = memory.view = VIEWS.some(([ name ]) => name === value) ? value : VIEWS[0][0];
        saveData($content, "timecards", view);
    });
    setView(requested ?? memory.view);

    const $view = $create("div", { className: "timecard-view", role: "group", "aria-label": "Timecard view" }, VIEWS.map(([ value, label ]) => $create(
        "button",
        { className: "timecard-view-button", type: "button", "aria-pressed": String(value === view) },
        label,
        [
            [ "click", $self => {
                setView(value);
                for (const $button of $self.parentElement.children)
                    $button.setAttribute("aria-pressed", String($button === $self));
                glide($page, () => heatmaps.setView(view));
            } ]
        ]
    )));
    jellyThumb($view);

    const users = data.filter(user => !hidden.has(user.name));
    if (users.length === 0) return empty("All accounts are hidden. Choose one in the account list.");

    const everyone = users.map(user => grids.get(user));
    const combined = Array.from({ length: 7 }, (_, day) => Array.from({ length: 24 }, (_, hour) => sum(everyone.map(days => days[day][hour]))));

    const shown = users.length > 1 ? [ this.allAccounts, ...users ] : users;
    const heatmaps = createHeatmaps($content, shown.map(user => ({ name: user.name, days: user === this.allAccounts ? combined : grids.get(user) })), view);

    const $page = $create("div", { className: "timecard-page" }, [
        $view,
        ...shown.map((user, i) => $create("section", { className: "timecard", dataset: { key: user.name } }, [
            user === this.allAccounts ? $create("span", { className: "timecard-caption" }, user.name) : $create("a", {
                className: "timecard-caption",
                href: user.home ? getContributionsURL(user.home, user.name) : getGlobalContributionsURL(user.name),
                target: "_blank",
                rel: "noopener noreferrer",
                title: `Open ${user.name}'s ${user.home ? "home" : "global"} contributions`
            }, user.name),
            heatmaps.$$maps[i]
        ]))
    ]);

    return $page;
}).bind({ allAccounts: { name: "All accounts" } });
