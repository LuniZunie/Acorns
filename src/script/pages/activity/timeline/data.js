import { Time } from "../../../helpers/util/time.js";
import { getBlockLabel, getLockLabel } from "../../../helpers/report/log-labels.js";
import { preloaded, warm } from "../../../helpers/storage/preload.js";

const META = "meta.wikimedia.org", COMMONS = "commons.wikimedia.org", DAY = Time.days(1);

const compare = (function (a, b) {
    return a.timestamp - b.timestamp ||
        this[a.kind] - this[b.kind] ||
        a.name.localeCompare(b.name) ||
        String(a.revid ?? a.logid ?? "").localeCompare(String(b.revid ?? b.logid ?? ""));
}).bind({ "global-registration": 0, "local-registration": 1, upload: 2, edit: 3, "local-block": 4, "global-block": 5, lock: 6 });

const load = (async function (data) {
    const days = new Map();
    const add = (function (name, project, { timestamp: dateTime, ...entry }, kind, label) {
        const timestamp = Date.parse(dateTime);
        if (Number.isNaN(timestamp)) return;

        const date = Math.floor(timestamp / DAY) * DAY;
        let entries = days.get(date);
        if (!entries) days.set(date, entries = [ ]);
        entries.push({ ...entry, name, project, timestamp, dateTime, kind, label });
    });

    for (const { name, registration, projects, blocks, locks, uploads } of data) {
        const title = `User:${name}`;
        if (registration?.timestamp) add(name, META, { timestamp: registration.timestamp, title }, "global-registration", "global registration");

        for (const { project, registration, edits, blocks } of projects || [ ]) {
            if (registration?.timestamp) add(name, project, { timestamp: registration.timestamp, title }, "local-registration", "local registration");
            for await (const { title, revid, parentid, timestamp } of edits)
                add(name, project, { title, revid, parentid, timestamp }, "edit", "edit");
            for (const block of blocks || [ ]) add(name, project, block, "local-block", `local ${getBlockLabel(block).toLowerCase()}`);
        }

        for (const block of blocks || [ ]) add(name, META, block, "global-block", `global ${getBlockLabel(block).toLowerCase()}`);
        for (const lock of locks || [ ]) add(name, META, lock, "lock", getLockLabel(lock).toLowerCase());
        for (const upload of uploads || [ ]) add(name, COMMONS, upload, "upload", "file upload");
    }

    return Array.from(days, ([ date, entries ]) => ({ date, entries: entries.sort(compare) })).sort((a, b) => a.date - b.date);
});

export const getTimeline = (function (data) { return preloaded("timeline", data, () => load(data)); });
export const preloadTimeline = (function (data) { return warm("timeline", data, () => load(data)); });
