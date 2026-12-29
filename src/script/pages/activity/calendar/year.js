import { $create } from "../../../helpers/dom/dom.js";

import Text from "/vendor/text.js";
import { addHoverTooltip } from "../../../helpers/dom/tooltip.js";
import { seededColor } from "../../../helpers/util/color-seed.js";
import { openTab } from "../../../helpers/state/navigate.js";

const MAX_LISTED_EVENTS = 5, MIN_FILL = 16, MAX_FILL = 58;

const getUTCDate = (function (year, month, day) {
    const date = new Date(0);
    date.setUTCFullYear(year, month, day);

    return date;
});

const dayFill = (function (edits, max) {
    let total = 0;
    for (const [ , n ] of edits) total += n;
    const share = max > 1 ? Math.log(total) / Math.log(max) : 1;

    return $create("span", { className: "calendar-fill", "aria-hidden": "true", style: { height: `${MIN_FILL + (MAX_FILL - MIN_FILL) * share}%` } },
        edits.map(([ name, n ]) => $create("span", { style: { background: seededColor(name), "flex-grow": n } }))
    );
});

const eventIcon = (function (events) {
    for (const [ kind, icon ] of this)
        if (events.some(evt => evt.kind === kind))
            return $create("i", { className: `calendar-event ${kind} fas fa-${events.length > 1 ? "layer-group" : icon}`, "aria-hidden": "true" });
}).bind([
    [ "lock", "lock" ],
    [ "block", "ban" ],
    [ "release", "lock-open" ],
    [ "registration", "user-plus" ]
]);

const listEvents = (function (events) {
    const ret = events.toSorted((a, b) => a.time - b.time).map(({ name, label }) => `${name}: ${label}`), rest = ret.length - MAX_LISTED_EVENTS + 1;
    if (rest > 1) ret.splice(MAX_LISTED_EVENTS - 1, rest, `and ${Text.count("other event", rest)}`);

    return ret;
});

const activeDay = (function (date, edits, events, max, className) {
    const title = this.format(date), eventRows = listEvents(events);
    const editRows = edits.map(([ name, n ]) => ({ color: seededColor(name), text: `${name}: ${Text.count("edit", n)}` }));
    const rows = editRows.concat(eventRows.map(text => ({ text })));

    const $day = $create("button", {
        className: `calendar-day active ${className}`,
        type: "button",
        "aria-label": `${title}. ${rows.map(({ text }) => text).join(". ")}`
    }, [
        edits.length ? dayFill(edits, max) : null,
        $create("span", { className: "calendar-date" }, String(date.getUTCDate())),
        eventIcon(events)
    ], [ [ "click", () => openTab("timeline", date.toISOString().slice(0, 10)) ] ]);
    addHoverTooltip($day, () => ({ title, rows }));

    return $day;
}).bind(new Intl.DateTimeFormat("en", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }));

const renderMonth = (function (year, month, { activity, events, max, names }) {
    const today = Date.now(), first = getUTCDate(year, month, 1), title = this.format.format(first);
    const offset = (first.getUTCDay() + 6) % 7, len = getUTCDate(year, month + 1, 0).getUTCDate();

    const $$days = this.weekdays.map(weekday => $create("span", { className: "calendar-weekday", "aria-hidden": "true" }, weekday));
    for (let i = 0; i < offset; i++) $$days.push($create("span", { className: "calendar-day-spacer", "aria-hidden": "true" }));
    for (let day = 1; day <= len; day++) {
        const date = getUTCDate(year, month, day), key = `${month}-${day}`, className = date > today ? "future" : "";
        const counts = activity?.get(key), edits = counts ? names.filter(name => counts.has(name)).map(name => [ name, counts.get(name) ]) : [ ];
        const eventsToday = events?.get(key)?.filter(({ name }) => names.includes(name)) ?? [ ];

        $$days.push(edits.length || eventsToday.length
            ? activeDay(date, edits, eventsToday, max, className)
            : $create("span", { className: `calendar-day ${className}`, "aria-hidden": "true" }, [ $create("span", { className: "calendar-date" }, String(day)) ]));
    }

    return $create("section", { className: `calendar-month ${first > today ? "future" : ""}` }, [
        $create("h2", { className: "calendar-month-title" }, title),
        $create("div", { className: "calendar-month-grid", role: "group", "aria-label": `${title} ${year}` }, $$days)
    ]);
}).bind({
    format: new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" }),
    weekdays: [ "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun" ]
});

export const getBusiestDay = (function (activity, names) {
    let max = 0;
    for (const days of activity.values())
        for (const counts of days.values()) {
            let total = 0;
            for (const name of names) total += counts.get(name) ?? 0;
            if (total > max) max = total;
        }

    return max;
});

export const renderYear = (function (year, options) {
    const $$months = new Array(12);
    for (let i = 0; i < 12; i++) $$months[i] = renderMonth(year, i, options);

    return $create("div", { className: "calendar-year-panel", "aria-label": `${year} calendar`, dataset: { year } }, $$months);
});
