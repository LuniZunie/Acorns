import { getBlockLabel, getLockLabel } from "../../../helpers/report/log-labels.js";
import { preloaded, warm } from "../../../helpers/storage/preload.js";

const load = (async function (data) {
    const activity = new Map(), events = new Map();
    let oldest = Infinity, newest = -Infinity;

    const getDay = (function (byYear, timestamp, create) {
        const date = new Date(timestamp);
        if (Number.isNaN(date.getTime())) return null;

        const year = date.getUTCFullYear(), key = `${date.getUTCMonth()}-${date.getUTCDate()}`;
        oldest = Math.min(oldest, year);
        newest = Math.max(newest, year);

        let days = byYear.get(year);
        if (!days) byYear.set(year, days = new Map());
        let day = days.get(key);
        if (!day) days.set(key, day = create());

        return day;
    });
    const addEvent = (function (name, timestamp, kind, label) {
        getDay(events, timestamp, () => [ ])?.push({ name, kind, label, time: Date.parse(timestamp) });
    });

    for (const { name, registration, projects, blocks, locks } of data) {
        if (registration?.timestamp) addEvent(name, registration.timestamp, "registration", "Global registration");

        for (const project of projects || [ ]) {
            for await (const { timestamp } of project.edits) {
                const day = getDay(activity, timestamp, () => new Map());
                day?.set(name, (day.get(name) ?? 0) + 1);
            }
            for (const block of project.blocks || [ ])
                addEvent(name, block.timestamp, block.unblock ? "release" : "block", `${getBlockLabel(block)} (${project.code})`);
        }

        for (const block of blocks || [ ])
            addEvent(name, block.timestamp, block.unblock ? "release" : "block", `Global ${getBlockLabel(block).toLowerCase()}`);
        for (const lock of locks || [ ]) {
            const label = getLockLabel(lock);
            addEvent(name, lock.timestamp, label === "Unlock" ? "release" : "lock", label);
        }
    }

    if (oldest === Infinity) oldest = newest = new Date().getUTCFullYear();

    return { oldest, newest, activity, events };
});

export const getCalendar = (function (data) { return preloaded("calendar", data, () => load(data)); });
export const preloadCalendar = (function (data) { return warm("calendar", data, () => load(data)); });
