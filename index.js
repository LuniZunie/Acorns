import crypto from "node:crypto";
import { createServer } from "node:http";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";

import { WebSocketServer } from "ws";

import { Time } from "./custom_modules/time.js";
import { TempMap } from "./custom_modules/temp-map.js";

const PORT = Number.parseInt(process.env.PORT, 10) || 8000, CLIENT = process.env.CLIENT, IS_TEAPOT = process.env.TEAPOT === "1";
if (!CLIENT) throw new Error("CLIENT environment variable is not set");

const CALLBACK_RATE_LIMIT_WINDOW = Time.minutes(1), CALLBACK_RATE_LIMIT_MAX = 3;
const SITEMATRIX_URL = "https://www.mediawiki.org/w/api.php", SITEMATRIX_INTERVAL = Time.minutes(30), SITEMATRIX_MAX_RETRY = Time.minutes(5);

const TEAPOT = String.raw`
           )
      )   (
     (   ) )
      ) ( (
    _(___)_)_
.-'         '-.
|   HTTP: 418   |
| I'm a teapot. |
|_______________|
`.replace(/(^\n+|\n+$)/g, "");

const callbackRateLimitCache = new TempMap(CALLBACK_RATE_LIMIT_WINDOW);
const oAuthCallbackCache = new TempMap(Time.minutes(5));

const isCallbackRateLimited = (function (ip) {
    let entry = callbackRateLimitCache.get(ip);
    if (!entry) {
        entry = { count: 0 };
        callbackRateLimitCache.set(ip, entry);
    }

    return ++entry.count > CALLBACK_RATE_LIMIT_MAX;
});

const getRetryDelay = (function (res) {
    const value = res.headers.get("Retry-After");
    if (value === null) return null;

    const seconds = Number(value);
    if (Number.isFinite(seconds)) return seconds >= 0 ? seconds * 1000 : null;

    const time = Date.parse(value);

    return Number.isNaN(time) ? null : Math.max(0, time - Date.now());
});

const sitematrix = { };
let sitematrixJSON = "{}", retries = 0;

const updateSitematrix = (async function () {
    let delay = SITEMATRIX_INTERVAL;
    try {
        const res = await fetch(SITEMATRIX_URL, {
            method: "POST",
            headers: { "Api-User-Agent": "Acorns-Server/1.0 (https://github.com/LuniZunie/Acorns)" },
            body: new URLSearchParams({ action: "sitematrix", format: "json", formatversion: "2" })
        });

        if (res.status === 429) {
            delay = getRetryDelay(res) ?? Math.min(1000 * 2 ** retries, SITEMATRIX_MAX_RETRY);
            retries = Math.min(retries + 1, 9);
            console.warn(`MediaWiki API rate limited; retrying in ${Math.ceil(delay / 1000)} seconds`);
        } else {
            if (!res.ok) throw new Error(`POST ${SITEMATRIX_URL} failed: HTTP ${res.status}`);

            const { count, ...matrix } = (await res.json()).sitematrix ?? { };
            for (const sites of Object.values(matrix))
                for (const site of Array.isArray(sites) ? sites : sites.site ?? [ ])
                    if (!site.private) sitematrix[new URL(site.url).hostname] = site.dbname;

            sitematrixJSON = JSON.stringify(sitematrix);
            retries = 0;
        }
    } catch (err) { console.error(err); }

    setTimeout(updateSitematrix, delay);
});
updateSitematrix();

const ROOT_DIR = dirname(fileURLToPath(import.meta.url)), SRC_DIR = join(ROOT_DIR, "src"), MODULES_DIR = join(ROOT_DIR, "node_modules");
const VENDOR = new Map([
    [ "/vendor/chart.js", { path: join(MODULES_DIR, "chart.js", "dist", "chart.umd.min.js") } ],
    [ "/vendor/uisfx.js", { path: join(MODULES_DIR, "uisfx", "dist", "index.js") } ],
    [ "/vendor/text.js", { path: join(MODULES_DIR, "@lunizunie", "text", "index.js"), isCommonJS: true } ],
    [ "/vendor/sleep.js", { path: join(MODULES_DIR, "@lunizunie", "sleep", "index.js"), isCommonJS: true } ]
]);
const readVendor = (async function ({ path, isCommonJS = false }) {
    const file = await readFile(path);

    return isCommonJS ? Buffer.concat([ Buffer.from("const module = { exports: { } };\n"), file, Buffer.from("\nexport default module.exports;\n") ]) : file;
});
const MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".ico": "image/x-icon",
    ".webmanifest": "application/manifest+json",
    ".xml": "application/xml; charset=utf-8",
    ".woff2": "font/woff2",
    ".woff": "font/woff"
};

const end = (function (res, status, headers) {
    res.writeHead(status, headers);
    res.end(this[status]);
}).bind({
    400: "Bad Request",
    403: "Forbidden",
    404: "Not Found",
    405: "Method Not Allowed",
    418: TEAPOT,
    429: "Too Many Requests",
    500: "Internal Server Error"
});
const send = (function (req, res, type, body) {
    res.writeHead(200, { "Content-Type": type, "Content-Length": Buffer.byteLength(body) });
    res.end(req.method === "HEAD" ? undefined : body);
});

const sendFile = (async function (req, res, pathname) {
    const path = resolve(SRC_DIR, pathname === "/" || !pathname ? join("view", "index.html") : pathname.slice(1));
    if (path !== SRC_DIR && !path.startsWith(SRC_DIR + sep)) return end(res, 403);

    let file;
    try { file = await readFile(path); }
    catch (err) {
        if (err.code === "ENOENT" || err.code === "EISDIR") return end(res, 404);
        throw err;
    }
    send(req, res, MIME_TYPES[extname(path).toLowerCase()] ?? "application/octet-stream", file);
});
const answerCallback = (function (req, res, params) {
    if (isCallbackRateLimited(req.socket.remoteAddress ?? "unknown"))
        return end(res, 429, { "Retry-After": String(Math.ceil(CALLBACK_RATE_LIMIT_WINDOW / 1000)) });

    const code = params.get("code"), state = params.get("state");
    if (!code || !state || !oAuthCallbackCache.has(state)) return end(res, 400);

    oAuthCallbackCache.get(state)({ code });
    send(req, res, "text/plain; charset=utf-8", "You may close this window now.");
});

const server = createServer(async (req, res) => {
    if (IS_TEAPOT) return end(res, 418, { "Content-Type": "text/plain; charset=utf-8" });
    if (req.method !== "GET" && req.method !== "HEAD") return end(res, 405, { Allow: "GET, HEAD" });

    let pathname, params;
    try {
        const url = new URL(req.url, `http://0.0.0.0:${PORT}`);
        pathname = decodeURIComponent(url.pathname);
        params = url.searchParams;
    } catch { return end(res, 400); }

    try {
        switch (pathname) {
            case "/sitematrix": return send(req, res, MIME_TYPES[".json"], sitematrixJSON);
            case "/callback": return answerCallback(req, res, params);
            default: {
                if (VENDOR.has(pathname)) return send(req, res, MIME_TYPES[".js"], await readVendor(VENDOR.get(pathname)));
                await sendFile(req, res, pathname);
            } break;
        }
    } catch (err) {
        console.error(err);
        end(res, 500);
    }
});

const wss = new WebSocketServer({ server });
wss.on("connection", ws => {
    if (IS_TEAPOT) return ws.close();

    const state = crypto.randomUUID();
    const reply = (function (event, data) { ws.send(JSON.stringify({ event, data })); });

    ws.on("message", message => {
        switch (message.toString().trim().split(/\s/, 1)[0]) {
            case "#ping": ws.send("pong"); break;
            case "#client": reply("client", CLIENT); break;
            case "#auth": {
                if (oAuthCallbackCache.has(state)) return;

                const verifier = crypto.randomBytes(32).toString("base64url");
                const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");

                oAuthCallbackCache.set(state, ({ code }) => {
                    oAuthCallbackCache.delete(state);
                    reply("success", { code, verifier });
                });
                oAuthCallbackCache.addTimeoutListener(state, () => reply("timeout"));

                reply("ready", { state, challenge });
                ws.addEventListener("close", () => oAuthCallbackCache.delete(state));
            } break;
        }
    });
});

server.listen(PORT, "0.0.0.0", () => {
    console.log(`HTTP server running on http://0.0.0.0:${PORT}`);
    console.log(`WebSocket server running on ws://0.0.0.0:${PORT}`);
});
