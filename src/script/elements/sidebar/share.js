import { $ } from "../../helpers/dom/dom.js";

import { getState } from "../../helpers/state/history.js";

const $share = $("#share-button"), $copied = $("#share-copied-tooltip");
let hideCopiedTooltipTimeout;

const joinList = (function (names) {
    return names.some(name => name.includes(",")) ? `${names.join("|")}|` : names.join(",");
});

$share.addEventListener("click", async () => {
    const state = getState(), url = new URL(`${location.origin}${location.pathname}`);

    if ("users" in state) url.searchParams.set("users", joinList(state.users));
    if ("projects" in state) url.searchParams.set("projects", state.projects.join(","));
    if ("tab" in state) url.searchParams.set("tab", state.tab);
    if ("data" in state) url.searchParams.set("data", state.data);
    if (state.layout) url.searchParams.set("layout", state.layout);
    if ("seed" in state) url.searchParams.set("seed", state.seed);
    if ("submit" in state) url.searchParams.set("submit", +state.submit);

    try {
        await navigator.clipboard.writeText(url.toString());

        clearTimeout(hideCopiedTooltipTimeout);
        $copied.setAttribute("aria-hidden", "false");
        $copied.classList.add("visible");
        hideCopiedTooltipTimeout = setTimeout(() => {
            $copied.classList.remove("visible");
            $copied.setAttribute("aria-hidden", "true");
        }, 3000);
    } catch (err) { console.error("Failed to copy share text to the clipboard.", err); }
});
