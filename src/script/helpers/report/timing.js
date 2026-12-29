import Text from "/vendor/text.js";
import { Time } from "../util/time.js";

const SESSION_GAP = Time.minutes(30);

export const formatDuration = (function (duration) {
    if (duration < Time.minutes(1)) return Text.count("second", Math.round(duration / Time.seconds(1)));
    if (duration < Time.hours(1)) return Text.count("minute", Math.floor(duration / Time.minutes(1)));
    if (duration < Time.days(1)) return Text.count("hour", Math.floor(duration / Time.hours(1)));

    return Text.count("day", Math.floor(duration / Time.days(1)));
});

export const getSwitches = (function (edits) {
    const switches = [ ];
    for (let i = 1; i < edits.length; i++)
        if (edits[i].name !== edits[i - 1].name)
            switches.push({ gap: edits[i].date - edits[i - 1].date, edits: [ edits[i - 1], edits[i] ] });

    return switches.sort((a, b) => a.gap - b.gap);
});

export const getClosest = (function (edits) { return getSwitches(edits)[0]?.gap ?? Infinity; });

export const getSessions = (function (edits) {
    const sessions = [ ];
    for (const { date } of edits) {
        const last = sessions.at(-1);
        if (last && date - last.end < SESSION_GAP) last.end = date;
        else sessions.push({ start: date, end: date });
    }

    return sessions;
});

export const countOverlaps = (function (a, b) {
    let n = 0, j = 0;
    for (const session of a) {
        while (j < b.length && b[j].end < session.start) j++;
        if (j < b.length && b[j].start <= session.end) n++;
    }

    return n;
});
