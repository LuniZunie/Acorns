import { scheduler, waitUntil } from "./scheduler.js";

const MAX_RETRIES = 5, INITIAL_BACKOFF = 1000, MAX_BACKOFF = 60_000;
const USER_AGENT = "Acorns-Client/1.0 (https://github.com/LuniZunie/Acorns)";

const getRetryAfterDelay = (function (res, retryCount) {
    const retryAfter = res.headers.get("Retry-After")?.trim();
    if (retryAfter) {
        const seconds = Number(retryAfter);
        if (Number.isFinite(seconds) && seconds >= 0)
            return seconds * 1000;

        const retryAt = Date.parse(retryAfter);
        if (Number.isFinite(retryAt))
            return Math.max(0, retryAt - Date.now());
    }

    return Math.min(INITIAL_BACKOFF * 2 ** retryCount, MAX_BACKOFF);
});

export const mwFetch = (async function (getToken, project, params) {
    const url = `https://${project}/w/api.php?crossorigin=`;
    let retryUnauthorized = true, rateLimitRetries = 0;

    while (true) {
        const token = await getToken();
        let res;
        try {
            res = await fetch(url, {
                method: "POST",
                headers: {
                    "Api-User-Agent": USER_AGENT,
                    "Authorization": `Bearer ${token.access}`
                },
                body: new URLSearchParams({ ...params, format: "json", formatversion: "2" })
            });
        } catch (err) { throw new Error(`Network or CORS error (no HTTP response received): ${err.message}`, { cause: err }); }

        if (res.status === 401 && retryUnauthorized) {
            retryUnauthorized = false;
            continue;
        }

        if (res.status === 429 && rateLimitRetries < MAX_RETRIES) {
            const retryAt = performance.now() + getRetryAfterDelay(res, rateLimitRetries++);
            scheduler.deferUntil(retryAt);
            await waitUntil(retryAt);
            continue;
        }

        if (!res.ok)
            throw new Error(`POST ${url} failed: HTTP ${res.status}`);

        const json = await res.json();
        if (json.error) throw new Error(`API error (${json.error.code}): ${json.error.info}`);
        return json;
    }
});
