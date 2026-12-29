import { $ } from "../helpers/dom/dom.js";

import { getState, setState } from "../helpers/state/history.js";
import { releaseResults } from "../helpers/storage/object-url-store.js";
import { saveReport } from "../helpers/storage/report-store.js";

import { createProgress } from "../elements/start/progress.js";

import { getUserData } from "./get-user-data.js";
import { play } from "./sound.js";

const $retry = $("#input-screen-retry"), progress = createProgress();

export const createLookup = (function (getToken, onDone) {
    let current = null;

    const stop = (function () {
        if (!current) return;
        const { close, results } = current;
        current = null;
        close();
        progress.cancel();
        releaseResults(results);
    });

    const start = (function ({ users, projects }) {
        stop();
        const lookup = current = { failed: false, instant: false, results: null, close: () => { } };
        const fail = (function (text) {
            lookup.failed = true;
            progress.setState("error");
            progress.finish(() => {
                play("error");
                progress.setStatus(text);
                $retry.classList.remove("hidden");
            });
        });

        $retry.classList.add("hidden");
        progress.setState();
        progress.set(0, true);

        const { close } = getUserData(getToken, users, projects, ({ status, data }) => {
            if (lookup !== current || lookup.failed) return;
            switch (status) {
                case "start": setState(data); break;
                case "progress": progress.set(data); break;
                case "done": {
                    if (data.length === 0) return fail("No data returned");

                    lookup.results = data;
                    const savedAt = Date.now(), saving = saveReport(getState(), data, savedAt);
                    saving.catch(() => { });
                    progress.setState("success");
                    progress.finish(() => {
                        current = null;
                        play("complete");
                        onDone(data, savedAt, saving, lookup.instant);
                    });
                } break;
                case "error": {
                    console.error(data);
                    fail(String(data.message));
                } break;
            }
        });
        lookup.close = close;
    });

    window.addEventListener("focus", () => {
        if (!current || current.failed) return;
        current.instant = progress.target === 1;
        progress.set(progress.target, true);
    });

    return { start, stop };
});

export const showProgress = progress.toggle;
