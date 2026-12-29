import { $$, $create } from "../helpers/dom/dom.js";

const USERS = new Set([ "GoldRomean", "SilverRomean", "GoldRomaen" ]), CHANCE = 1 / 67;
const NAME = "GoldRomean", LOGO = "/icons/hippo.png";

let isFound = false;
export const getBrandName = (function () { return isFound ? NAME : "acorns"; });

const show = (function () {
    isFound = true;

    for (const $el of $$("[data-brand]"))
        $el.textContent = $el.textContent.replace(/acorns/i, name => name[0] === "A" ? NAME : NAME.toLowerCase());
    for (const $img of $$("[data-logo]")) $img.src = LOGO;

    for (const $icon of $$('link[rel="icon"], link[rel="apple-touch-icon"]')) $icon.remove();
    document.head.append(...[ "icon", "apple-touch-icon" ].map(rel => $create("link", { rel, type: "image/png", href: LOGO })));
});

export const initEasterEgg = (async function (oauth) {
    if (Math.random() >= CHANCE) return;

    try {
        const { access } = await oauth.access();
        const url = "https://login.wikimedia.org/w/api.php?crossorigin=", res = await fetch(url, {
            method: "POST",
            headers: {
                "Api-User-Agent": "Acorns-Client/1.0 (https://github.com/LuniZunie/Acorns)",
                "Authorization": `Bearer ${access}`
            },
            body: new URLSearchParams({ action: "query", meta: "globaluserinfo", format: "json", formatversion: "2" })
        });
        if (!res.ok) throw new Error(`POST ${url} failed: HTTP ${res.status}`);
        if (USERS.has((await res.json()).query?.globaluserinfo?.name)) show();
    } catch (err) { console.warn("Could not check who is signed in", err); }
});
