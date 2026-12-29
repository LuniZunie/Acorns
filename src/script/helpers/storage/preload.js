const WARM_HOLD = 8000, LEAVE_HOLD = 1500, USED_HOLD = 60_000;

const entries = new Map();

const hold = (function (tab, entry, ms) {
    clearTimeout(entry.timer);
    entry.timer = setTimeout(() => {
        if (entries.get(tab) === entry) entries.delete(tab);
    }, ms);
});

const get = (function (tab, results, load) {
    let entry = entries.get(tab);
    if (entry?.results === results) return entry;

    if (entry) clearTimeout(entry.timer);
    entry = { results, used: false, timer: 0 };
    entry.promise = Promise.resolve().then(load).catch(err => {
        clearTimeout(entry.timer);
        if (entries.get(tab) === entry) entries.delete(tab);
        throw err;
    });
    entries.set(tab, entry);

    return entry;
});

export const preloaded = (function (tab, results, load) {
    const entry = get(tab, results, load);
    entry.used = true;
    hold(tab, entry, USED_HOLD);

    return entry.promise;
});

export const warm = (function (tab, results, load) {
    const entry = get(tab, results, load);
    if (!entry.used) hold(tab, entry, WARM_HOLD);

    return entry.promise;
});

export const release = (function (tab) {
    const entry = entries.get(tab);
    if (entry && !entry.used) hold(tab, entry, LEAVE_HOLD);
});

export const clearPreloads = (function () {
    for (const entry of entries.values()) clearTimeout(entry.timer);
    entries.clear();
});
