import { ObjectURLList } from "../helpers/storage/object-url-store.js";

export const getUserData = (function (getToken, users, projectRules, cb = () => { }) {
    if (typeof getToken !== "function")
        throw new TypeError("(get-user-data) Token getter must be a function");
    if (!Array.isArray(users))
        throw new TypeError("(get-user-data) Usernames must be an array");
    if (!Array.isArray(projectRules))
        throw new TypeError("(get-user-data) Project rules must be an array");
    if (typeof cb !== "function")
        throw new TypeError("(get-user-data) Invalid callback");

    const worker = new Worker(new URL("../worker/get-user-data.js", import.meta.url), { type: "module" });

    const editLists = new Map();
    const getEditList = (function (user, project) {
        if (!editLists.has(user)) editLists.set(user, new Map());
        const projects = editLists.get(user);
        if (!projects.has(project)) projects.set(project, new ObjectURLList());

        return projects.get(project);
    });
    const revokeEditLists = (function () {
        for (const projects of editLists.values())
            for (const list of projects.values()) list.revoke();
        editLists.clear();
    });

    let closed = false, delivered = false;
    const close = (function () {
        if (closed) return;
        closed = true;
        worker.terminate();
        if (!delivered) revokeEditLists();
    });

    worker.addEventListener("message", async ({ data: message }) => {
        if (closed) return;
        switch (message.type) {
            case "token-request": {
                try {
                    worker.postMessage({ type: "token-response", id: message.id, token: await getToken() });
                } catch (err) { worker.postMessage({ type: "token-response", id: message.id, error: String(err) }); }
            } break;
            case "start": cb({ status: "start", data: message.input }); break;
            case "edits": getEditList(message.user, message.project).addChunk(message.blob, message.count); break;
            case "result": {
                const { status, data } = message.result;
                if (status === "error") {
                    const err = new Error(data.message);
                    err.name = data.name;
                    if (data.stack) err.stack = data.stack;
                    if (data.cause) err.cause = data.cause;

                    close();
                    return cb({ status, data: err });
                }
                if (status === "done") {
                    for (const user of data)
                        for (const project of user.projects ?? [ ])
                            project.edits = getEditList(user.name, project.project);

                    delivered = true;
                    close();
                }

                cb(message.result);
            } break;
            default: console.warn(`Unknown message type from WebWorker: ${message.type}.`, message);
        }
    });

    worker.addEventListener("error", err => {
        close();
        cb({ status: "error", data: new Error(`WebWorker error: ${err.message || err}`, { cause: err }) });
    });

    worker.postMessage({ type: "start", users, projectRules });

    return { close };
});
