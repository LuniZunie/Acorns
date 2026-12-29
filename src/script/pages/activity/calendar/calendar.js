import { $create } from "../../../helpers/dom/dom.js";

import { isStill } from "../../../helpers/dom/motion.js";
import { hideTooltip } from "../../../helpers/dom/tooltip.js";
import { getMemory, saveData } from "../../../helpers/state/view.js";
import { hidden } from "../../../helpers/report/accounts.js";

import { getCalendar } from "./data.js";
import { getBusiestDay, renderYear } from "./year.js";

const MOBILE_BREAKPOINT = 760, SHORT_BREAKPOINT = 480, SLIDE_TIME = 360;

export const renderCalendar = (async function ($content, data, requested) {
    const memory = getMemory($content, "calendar"), { oldest, newest, activity, events } = await getCalendar(data);
    const names = data.map(user => user.name).filter(name => !hidden.has(name)), max = getBusiestDay(activity, names);
    const len = newest - oldest + 1;

    const wanted = Number(requested ?? memory.year) - oldest;
    let selected = wanted >= 0 && wanted < len ? wanted : len - 1, queued = selected, moving = false, wheelLocked = false;

    const save = (function () {
        memory.year = oldest + selected;
        saveData($content, "calendar", memory.year);
    });
    save();

    const createYear = (function (i) {
        const year = oldest + i;

        return [
            $create("h1", { className: "calendar-year" }, String(year)),
            renderYear(year, { activity: activity.get(year), events: events.get(year), max, names })
        ];
    });

    const markYear = (function (behavior) {
        for (let i = 0; i < len; i++) {
            $$buttons[i].classList.toggle("active", i === selected);
            $$buttons[i].setAttribute("aria-current", i === selected ? "date" : "false");
        }
        $nav.style.setProperty("--active-year-index", selected);

        const $button = $$buttons[selected];
        $nav.scrollTo({ top: $button.offsetTop - ($nav.clientHeight - $button.offsetHeight) / 2, behavior });
    });

    let $$current = createYear(selected);
    const advance = (function () {
        if (selected === queued) return void(moving = false);
        moving = true;

        const direction = queued < selected ? "older" : "newer", $$old = $$current, $$next = createYear(queued);
        selected = queued;
        $$current = $$next;
        hideTooltip();
        markYear("smooth");

        $title.append($$next[0]);
        $months.append($$next[1]);
        for (const $el of $$old) {
            $el.classList.remove("current");
            $el.classList.add(`exit-${direction}`);
        }
        for (const $el of $$next) $el.classList.add(`enter-${direction}`);

        setTimeout(() => {
            for (const $el of $$old) $el.remove();
            for (const $el of $$next) {
                $el.classList.remove(`enter-${direction}`);
                $el.classList.add("current");
            }

            wheelLocked = false;
            save();
            advance();
        }, isStill() ? 0 : SLIDE_TIME);
    });
    const goTo = (function (i) {
        queued = Math.max(0, Math.min(len - 1, i));
        if (!moving) advance();
    });

    for (const $el of $$current) $el.classList.add("current");
    const $title = $create("div", { className: "calendar-year-window" }, [ $$current[0] ]);
    const $months = $create("div", { className: "calendar-months-window" }, [ $$current[1] ]);
    const $$buttons = Array.from({ length: len }, (_, i) => $create(
        "button",
        { className: "calendar-nav-button", type: "button", "aria-label": `Show ${oldest + i}` },
        String(oldest + i),
        [ [ "click", () => goTo(i) ] ]
    ));
    const $nav = $create("nav", { className: "calendar-nav", "aria-label": "Choose a year" }, $$buttons);

    return $create("section", {
        className: "calendar-page",
        tabIndex: 0,
        "aria-label": "Calendar of account activity. Use the mouse wheel or up and down arrow keys to change years."
    }, [
        $create("div", { className: "calendar-main" }, [ $create("div", { className: "calendar-header" }, [ $title ]), $months ]),
        $nav
    ], [
        [ "wheel", (_, evt) => {
            if ($content.clientWidth <= MOBILE_BREAKPOINT || $content.clientHeight <= SHORT_BREAKPOINT || evt.deltaY === 0) return;
            evt.preventDefault();
            if (wheelLocked || moving) return;

            const i = selected + Math.sign(evt.deltaY);
            if (i < 0 || i >= len) return;
            wheelLocked = true;
            goTo(i);
        }, { passive: false } ],
        [ "keydown", (_, evt) => {
            if (evt.key !== "ArrowUp" && evt.key !== "ArrowDown") return;
            evt.preventDefault();
            goTo(queued + (evt.key === "ArrowDown" ? 1 : -1));
        } ]
    ], () => markYear("instant"));
});
