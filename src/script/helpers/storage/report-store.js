import { ObjectURLList } from "./object-url-store.js";

const NAME = "acorns-reports", VERSION = 1;

let opening = null;
const open = (function () {
    return opening ??= new Promise((res, rej) => {
        const request = indexedDB.open(NAME, VERSION);
        request.onupgradeneeded = () => {
            const { result: db } = request;
            for (const name of Array.from(db.objectStoreNames)) db.deleteObjectStore(name);
            db.createObjectStore("reports", { keyPath: "key" });
            db.createObjectStore("data");
        };
        request.onsuccess = () => {
            const { result: db } = request;
            db.onversionchange = db.onclose = () => {
                db.close();
                opening = null;
            };
            res(db);
        };
        request.onerror = () => rej(request.error);
    }).catch(err => {
        opening = null;
        throw err;
    });
});

const run = (async function (mode, work) {
    const db = await open();

    return new Promise((res, rej) => {
        const transaction = db.transaction([ "reports", "data" ], mode);
        let request;
        transaction.oncomplete = () => res(request?.result);
        transaction.onabort = () => rej(transaction.error ?? new Error("The transaction was aborted"));
        try { request = work(transaction.objectStore("reports"), transaction.objectStore("data")); }
        catch (err) {
            rej(err);
            transaction.abort();
        }
    });
});

export const getReportKey = (function (users, projects) { return JSON.stringify([ users.toSorted(), projects ]); });

export const saveReport = (function ({ users, projects }, results, savedAt) {
    const report = { key: getReportKey(users, projects), users, projects, savedAt, accounts: results.length, edits: 0, size: 0 };
    const data = results.map(user => ({
        ...user,
        projects: user.projects?.map(project => {
            const chunks = project.edits.chunks;
            report.edits += project.edits.length;
            for (const { blob } of chunks) report.size += blob.size;

            return { ...project, edits: chunks };
        })
    }));

    return run("readwrite", (reports, store) => {
        reports.put(report);
        store.put(data, report.key);
    });
});

export const listReports = (async function () {
    const reports = await run("readonly", reports => reports.getAll());

    return reports.sort((a, b) => b.savedAt - a.savedAt);
});
export const findReport = (function (key) { return run("readonly", reports => reports.get(key)); });

export const loadReport = (async function (key) {
    const data = await run("readonly", (_, store) => store.get(key));
    for (const user of data ?? [ ])
        for (const project of user.projects ?? [ ]) {
            const edits = new ObjectURLList();
            for (const { blob, count } of project.edits) edits.addChunk(blob, count);
            project.edits = edits;
        }

    return data;
});

export const deleteReports = (function (keys) {
    return run("readwrite", (reports, store) => {
        for (const key of keys) {
            reports.delete(key);
            store.delete(key);
        }
    });
});
