import { addArrayToArray, batchArray } from "../helpers/util/array.js";

import { ObjectURLWriter } from "../helpers/storage/object-url-store.js";
import { normalizeUser } from "../helpers/wiki/normalize-user.js";

import { mwFetch } from "./api.js";
import { EDIT_BATCH, applyRevisions, createEdit, finishEdit, getExpectedEditRequests, revisionsParams } from "./edits.js";
import { blockEvent, eventBase, globalBlock, localBlock, uploadEvent } from "./logs.js";
import { loadSitematrix, resolveProjects } from "./projects.js";
import { RATE_LIMIT_EXEMPT, RATE_LIMIT_NORMAL, scheduler } from "./scheduler.js";

const PRIORITY = { normal: 0, login: 2 };

const getUserData = (async function (getToken, users, projectRules, cb = () => { }) {
    if (typeof getToken !== "function")
        throw new TypeError("(get-user-data) Token getter must be a function");
    if (!Array.isArray(users))
        throw new TypeError("(get-user-data) Usernames must be an array");
    if (!Array.isArray(projectRules))
        throw new TypeError("(get-user-data) Project rules must be an array");
    if (typeof cb !== "function")
        throw new TypeError("(get-user-data) Invalid callback");

    users = Array.from(new Set(users.filter(user => user && typeof user === "string").map(normalizeUser).filter(Boolean)));

    const sitematrix = await loadSitematrix();
    const projects = resolveProjects(projectRules, sitematrix);

    postMessage({ type: "start", input: { users: users.slice(), projects: projects.history } });

    if (users.length === 0) {
        cb({ status: "progress", data: 1 });
        cb({ status: "done", data: [ ] });
        return { close: () => { } };
    }

    let cancelled = false, finished = false;

    let releaseLoginBarrier;
    const loginBarrier = new Promise(res => { releaseLoginBarrier = res; });
    let loginResponsesRemaining = users.length;
    const initialLoginReturned = () => { if (--loginResponsesRemaining === 0) releaseLoginBarrier(); };

    const fail = (function (err) {
        if (finished) return;
        finished = true;
        cancelled = true;
        releaseLoginBarrier();
        cb({ status: "error", data: err });
    });

    const progressMap = new Map();
    let lastProgress = 0;
    const reportProgress = (function (user, { done, total } = progressMap.get(user) ?? { done: 1, total: 1 }) {
        progressMap.set(user, { done, total });

        let doneSum = 0, totalSum = 0;
        for (const p of progressMap.values()) {
            doneSum += p.done;
            totalSum += p.total;
        }
        if (totalSum === 0) return;

        const progress = doneSum / totalSum;
        if (progress <= lastProgress) return;
        lastProgress = progress;
        if (!finished) cb({ status: "progress", data: progress });
    });

    const createTracker = (function (onIdle) {
        let pending = 0;

        return (async function (requests, initialLogin = false) {
            const items = requests.map(([ project, params, handler, priority = PRIORITY.normal ]) => {
                pending++;

                let settled = false;
                const settle = (function () {
                    if (settled) return;
                    settled = true;
                    if (--pending === 0 && !cancelled) onIdle();
                });

                return {
                    priority,
                    cancelled: () => cancelled,
                    settle,
                    run: async () => {
                        try {
                            const res = await mwFetch(getToken, project, params);
                            if (!cancelled) handler(res);
                        } catch (err) { fail(err); }
                        settle();
                    }
                };
            });

            if (!initialLogin) await loginBarrier;
            scheduler.enqueue(items);
        });
    });

    const parseUser = user => new Promise(res => {
        const progress = {
            total: 0,
            done: 0,
            report () {
                reportProgress(user, this);
            },
            advance (n) {
                const done = Math.min(this.done + n, this.total);
                if (done === this.done) return;
                this.done = done;
                this.report();
            }
        };

        const data = { missing: true, name: user, groups: [ ], rights: [ ], block: [ ], blocks: [ ], uploads: [ ], locks: [ ] };
        const projectsMap = new Map(), editSinks = new Map();

        const flushEdits = (function () {
            for (const { writer, pending } of editSinks.values()) {
                for (const edit of pending) {
                    delete edit.A;
                    delete edit.B;
                    writer.push(edit);
                }
                pending.clear();
                writer.flush();
            }
        });

        const enqueue = createTracker(() => {
            if (progress.done < progress.total) {
                progress.done = progress.total;
                progress.report();
            }
            flushEdits();
            res(data);
        });

        const logEventsRequest = (function (project, params, target, mapEvent) {
            const body = { action: "query", list: "logevents", lelimit: "max", ...params };
            const handler = (function (res) {
                addArrayToArray(target, (res.query.logevents || [ ]).map(mapEvent));
                if (res.continue)
                    enqueue([ [ project, { ...body, ...res.continue }, handler ] ]);
            });

            return [ project, body, handler ];
        });

        const contribsBody = {
            action: "query",
            list: "usercontribs|blocks",
            ucuser: user,
            ucprop: "ids|title|timestamp|comment|sizediff|tags",
            uclimit: "max",
            bkusers: user,
            bkprop: "id|user|by|timestamp|reason|expiry|flags"
        };

        const handleNewEdits = (function (project, contribs) {
            if (contribs.length === 0) return;

            const { writer, pending } = editSinks.get(project), editsByRevid = new Map();
            const basesByParent = new Map(), pendingParents = new Set();
            let parentlessEdits = 0;

            const finish = (function (edit) {
                finishEdit(edit);
                editsByRevid.delete(edit.revid);
                pending.delete(edit);
                writer.push(edit);
            });

            const requestRevisions = (revids, side, other, lookup) => enqueue([ [
                project,
                revisionsParams(revids),
                res => {
                    applyRevisions(res, side, other, lookup, finish);
                    progress.advance(1);
                }
            ] ]);

            const requestParents = parentIds => requestRevisions(parentIds, "B", "A", revid =>
                Array.from(basesByParent.get(revid) ?? [ ], base => editsByRevid.get(base)).filter(Boolean)
            );

            for (const batch of batchArray(contribs, EDIT_BATCH)) {
                const revids = [ ];

                for (const contrib of batch) {
                    const edit = createEdit(contrib);
                    pending.add(edit);
                    editsByRevid.set(contrib.revid, edit);
                    revids.push(contrib.revid);

                    if (contrib.parentid) {
                        pendingParents.add(contrib.parentid);
                        if (!basesByParent.has(contrib.parentid)) basesByParent.set(contrib.parentid, new Set());
                        basesByParent.get(contrib.parentid).add(contrib.revid);
                    } else {
                        edit.B.d = true;
                        parentlessEdits = (parentlessEdits + 1) % EDIT_BATCH;
                        if (parentlessEdits === 0) progress.advance(1);
                    }
                }

                requestRevisions(revids, "A", "B", revid => editsByRevid.has(revid) ? [ editsByRevid.get(revid) ] : [ ]);

                if (pendingParents.size >= EDIT_BATCH) {
                    const parentIds = Array.from(pendingParents).slice(0, EDIT_BATCH);
                    for (const id of parentIds) pendingParents.delete(id);
                    requestParents(parentIds);
                }
            }

            if (pendingParents.size > 0) requestParents(Array.from(pendingParents));
        });

        const enqueueEdits = (function (project, params) {
            enqueue([ [
                project,
                params,
                res => {
                    if (res.query.blocks)
                        addArrayToArray(projectsMap.get(project).block, res.query.blocks.map(localBlock));

                    handleNewEdits(project, res.query.usercontribs || [ ]);
                    if (res.continue)
                        enqueueEdits(project, { ...contribsBody, ...res.continue });

                    progress.advance(1);
                }
            ] ]);
        });

        const handleLogin = (function ({ query }) {
            initialLoginReturned();

            const globalUserInfo = query.globaluserinfo;
            if (globalUserInfo.missing === true) return res(null);

            const globalUser = query.globalusers[0];

            data.home = sitematrix.hostByCode.get(globalUserInfo.home) || null;
            data.registration = { project: globalUserInfo.home, timestamp: globalUserInfo.registration };
            data.edit_count = globalUser.editcount;
            data.groups = globalUser.groups || [ ];
            data.rights = globalUser.rights || [ ];
            data.locked = globalUser.locked;
            addArrayToArray(data.block, (query.globalblocks || [ ]).map(globalBlock));
            data.projects = [ ];
            data.missing = false;

            const merged = (globalUserInfo.merged ?? [ ])
                .map(merge => ({ merge, host: new URL(merge.url).hostname }))
                .filter(({ host }) => !projects.exclude.has(host) && (projects.all || projects.include.has(host)));

            progress.total = merged.reduce((total, { merge }) => total + getExpectedEditRequests(merge.editcount), 0);

            for (const { merge, host } of merged) {
                const projectData = {
                    project: host,
                    code: merge.wiki,
                    registration: { method: merge.method, timestamp: merge.timestamp },
                    edit_count: merge.editcount,
                    block: [ ],
                    blocks: [ ]
                };
                projectsMap.set(host, projectData);
                editSinks.set(host, {
                    pending: new Set(),
                    writer: new ObjectURLWriter((blob, n) => postMessage({ type: "edits", user, project: host, blob, count: n }))
                });
                data.projects.push(projectData);

                if (merge.editcount > 0) {
                    enqueueEdits(host, contribsBody);
                    enqueue([ logEventsRequest(host, { letype: "block", letitle: `User:${user}` }, projectData.blocks, blockEvent("unblock", "reblock")) ]);
                }
            }

            progress.report();
        });

        enqueue([ [
            "login.wikimedia.org",
            {
                action: "query",
                list: "globalusers|globalblocks",
                meta: "globaluserinfo",
                gususers: user,
                gusprop: "editcount|groups|rights|locked",
                bgtargets: user,
                bglimit: "max",
                guiprop: "merged",
                guiuser: user
            },
            handleLogin,
            PRIORITY.login
        ] ], true);

        enqueue([
            logEventsRequest("commons.wikimedia.org", {
                leuser: user,
                letype: "upload",
                leaction: "upload/upload",
                leprop: "ids|title|timestamp|comment|tags"
            }, data.uploads, uploadEvent),
            logEventsRequest("meta.wikimedia.org", {
                letype: "globalauth",
                leaction: "globalauth/setstatus",
                letitle: `User:${user}@global`
            }, data.locks, eventBase),
            logEventsRequest("meta.wikimedia.org", {
                letype: "gblblock",
                letitle: `User:${user}`
            }, data.blocks, blockEvent("gunblock", "modify"))
        ]);
    });

    const run = (async function () {
        const res = await mwFetch(getToken, "login.wikimedia.org", { action: "query", meta: "globaluserinfo", guiprop: "groups" });
        if (cancelled) return;

        const groups = res.query.globaluserinfo?.groups || [ ];
        scheduler.rateLimit = groups.some(group => group === "local-bot" || group === "steward")
            ? RATE_LIMIT_EXEMPT
            : RATE_LIMIT_NORMAL;

        const results = await Promise.all(users.map(async user => {
            const ret = await parseUser(user);
            reportProgress(user);

            return ret;
        }));
        if (cancelled || finished) return;

        finished = true;
        cb({ status: "done", data: results.filter(Boolean) });
    });
    run().catch(fail);

    return {
        close: () => {
            cancelled = true;
            releaseLoginBarrier();
        }
    };
});

const tokenRequests = new Map();
let nextTokenRequestId = 0;

const requestToken = (function () {
    return new Promise((res, rej) => {
        const id = nextTokenRequestId++;
        tokenRequests.set(id, { res, rej });
        postMessage({ type: "token-request", id });
    });
});

const sendResult = (function (result) {
    if (result.status === "error") {
        const { data: err } = result;
        result.data = { message: String(err), name: err?.name || "Error", stack: err?.stack, cause: err?.cause };
    }
    postMessage({ type: "result", result });
});

self.addEventListener("message", async ({ data: message }) => {
    switch (message.type) {
        case "token-response": {
            const { id, token, error } = message, request = tokenRequests.get(id);
            if (!request) return;
            tokenRequests.delete(id);

            if (error) request.rej(new Error(error));
            else request.res(token);
        } break;
        case "start": {
            try { await getUserData(requestToken, message.users, message.projectRules, sendResult); }
            catch (err) { sendResult({ status: "error", data: err }); }
        } break;
    }
});
