import { $create } from "../../../helpers/dom/dom.js";

import Text from "/vendor/text.js";
import { Time } from "../../../helpers/util/time.js";
import { glide, isStill } from "../../../helpers/dom/motion.js";
import { getMemory, saveData } from "../../../helpers/state/view.js";
import { hidden } from "../../../helpers/report/accounts.js";

import { getTimeline } from "./data.js";
import { timelineEntry, timelineGap } from "./entry.js";

const DAY = Time.days(1), LONG_GAP = Time.minutes(30), SETTLE_DELAY = 140, ANCHOR_OFFSET = 24, REACH = 2;
const HEADER_HEIGHT = 2.5, ENTRY_HEIGHT = 3.25, GAP_HEIGHT = 1.1, SKIPPED_HEIGHT = 2;

const formatDate = (function (date) { return this.format(date); })
    .bind(new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }));

export const renderTimeline = (async function ($content, data, requested, isRefresh = false) {
    const memory = getMemory($content, "timeline"), dates = await getTimeline(data), len = dates.length;
    if (len === 0) return $create("p", { className: "edit-timeline-empty", role: "status" }, "No activity to display for these users and projects.");

    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
    const days = new Array(len), $$sections = [ ];
    let height = 0;
    for (let i = 0; i < len; i++) {
        const { date, entries: all } = dates[i], entries = all.filter(entry => !hidden.has(entry.name)), n = entries.length;
        const skipped = i ? (date - dates[i - 1].date) / DAY - 1 : 0, label = formatDate(date);
        if (skipped) {
            const text = Text.count("day", skipped);
            height += SKIPPED_HEIGHT * rem;
            $$sections.push($create("div", { className: "edit-timeline-date-gap", "aria-label": `${text} without activity` }, [ $create("span", undefined, `${text} skipped`) ]));
        }

        let gaps = 0;
        for (let j = 1; j < n; j++) if (entries[j].timestamp - entries[j - 1].timestamp >= LONG_GAP) gaps++;

        const size = (HEADER_HEIGHT + n * ENTRY_HEIGHT + gaps * GAP_HEIGHT) * rem + 1;
        const $day = $create("section", { className: "edit-timeline-day", "aria-label": label, style: { height: `${size}px` } });
        days[i] = { date, label, entries, offset: height, end: height + size, $day };
        $$sections.push($day);
        height += size;
    }

    const findDate = (function (value) {
        const time = Date.parse(value), date = Math.floor(time / DAY) * DAY;

        return Number.isNaN(time) ? -1 : days.findIndex(day => day.date === date);
    });
    const findAt = (function (offset) {
        let a = 0, b = len - 1;
        while (a < b) {
            const mid = (a + b) >> 1;
            if (days[mid].end <= offset) a = mid + 1;
            else b = mid;
        }

        return a;
    });

    let selected = Math.max(0, findDate(requested ?? memory.date)), settling = null, frame = null;
    const save = (function () {
        memory.date = new Date(days[selected].date).toISOString().slice(0, 10);
        saveData($content, "timeline", memory.date);
    });
    save();

    const addRange = (function (set, from, to) {
        const end = Math.min(len - 1, to);
        for (let i = Math.max(0, from); i <= end; i++) set.add(i);
    });
    const getTop = (function () {
        let top = 0;
        for (let $el = days[0].$day; $el && $el !== $content; $el = $el.offsetParent) top += $el.offsetTop;

        return top;
    });

    const drawDay = (function ({ $day, label, entries }) {
        const $$els = [ $create("h2", { className: "edit-timeline-date" }, label) ], n = entries.length;
        for (let i = 0; i < n; i++) {
            const gap = i ? entries[i].timestamp - entries[i - 1].timestamp : 0;
            if (gap >= LONG_GAP) $$els.push(timelineGap(gap));
            $$els.push(timelineEntry(entries[i]));
        }
        $day.replaceChildren(...$$els);
    });

    let loaded = new Set();
    const drawDays = (function () {
        const next = new Set(), top = Math.max(0, $content.scrollTop - getTop());
        addRange(next, selected - REACH, selected + REACH);
        addRange(next, findAt(top) - 1, findAt(top + $content.clientHeight) + 1);

        for (const i of next) if (!loaded.has(i)) drawDay(days[i]);
        for (const i of loaded) if (!next.has(i)) days[i].$day.replaceChildren();
        loaded = next;
    });

    const $$buttons = new Map();
    const drawNavigation = (function () {
        const visible = new Set();
        addRange(visible, selected - REACH, selected + REACH);
        glide($nav, () => {
            for (const i of visible) {
                const { label } = days[i];
                let $button = $$buttons.get(i);
                if (!$button)
                    $$buttons.set(i, $button = $create("button", { type: "button", "aria-label": `Show ${label}`, dataset: { key: i } }, label, [ [ "click", () => goTo(i) ] ]));

                $button.className = `edit-timeline-date-button position-${i - selected + REACH}`;
                $button.setAttribute("aria-current", i === selected ? "date" : "false");
                $nav.append($button);
            }

            for (const [ i, $button ] of $$buttons) {
                if (visible.has(i)) continue;
                $button.remove();
                $$buttons.delete(i);
            }
        }, { ghosts: false });
    });

    const remember = (function () { memory.shift = $content.scrollTop - getTop() - days[selected].offset; });
    const follow = (function () {
        const i = findAt($content.scrollTop + ANCHOR_OFFSET - getTop());
        if (i === selected) return;
        selected = i;
        save();
        drawDays();
        drawNavigation();
    });
    const settle = (function () {
        clearTimeout(settling);
        settling = setTimeout(() => {
            settling = null;
            if (!$page.isConnected) return;
            follow();
            remember();
        }, SETTLE_DELAY);
    });
    const goTo = (function (i) {
        if (i < 0 || i >= len) return;
        $content.scrollTo({ top: getTop() + days[i].offset, behavior: isStill() ? "auto" : "smooth" });
        settle();
    });

    const $tail = $create("div", { className: "edit-timeline-scroll-tail", "aria-hidden": "true" });
    const drawTail = (function () {
        const { offset, end } = days[len - 1];
        $tail.style.height = `${Math.max(0, $content.clientHeight - end + offset)}px`;
    });

    const $nav = $create("nav", { className: "edit-timeline-navigation", "aria-label": "Choose a date" }, [ ], [
        [ "wheel", (_, evt) => {
            if (evt.deltaY === 0) return;
            evt.preventDefault();
            if (settling === null) goTo(selected + Math.sign(evt.deltaY));
        }, { passive: false } ],
        [ "keydown", (_, evt) => {
            if (evt.key !== "ArrowUp" && evt.key !== "ArrowDown") return;
            evt.preventDefault();
            goTo(selected + (evt.key === "ArrowDown" ? 1 : -1));
        } ]
    ]);

    const $page = $create("section", { className: "edit-timeline-page", tabIndex: 0, "aria-label": "User activity timeline" }, [
        $create("div", { className: "edit-timeline-days", "aria-label": "Activity by date" }, [ ...$$sections, $tail ]),
        $nav
    ], undefined, () => {
        drawTail();
        const { offset, end } = days[selected];
        $content.scrollTop = getTop() + offset + (isRefresh ? Math.min(memory.shift ?? 0, end - offset) : 0);
        remember();
        drawDays();
        drawNavigation();

        const controller = new AbortController(), options = { passive: true, signal: controller.signal };
        $content.addEventListener("scroll", () => {
            frame ??= requestAnimationFrame(() => {
                frame = null;
                if (!$page.isConnected) return controller.abort();
                drawDays();
                if (settling === null) follow();
                else settle();
                remember();
            });
        }, options);
        $content.addEventListener("pane-resize", () => {
            if (!$page.isConnected) return controller.abort();
            drawTail();
            drawDays();
        }, options);
    });

    return $page;
});
