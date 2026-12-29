import { $ } from "../helpers/dom/dom.js";
import { Storage } from "../helpers/storage/storage.js";

const PACK = "zen", VOLUME = 0.6;

const read = (function () {
    try { return Storage.getItem("sound") !== "off"; }
    catch { return true; }
});
let enabled = read();

const load = (async function () {
    try {
        const { createUISFX } = await import("/vendor/uisfx.js");
        return createUISFX({ pack: PACK, volume: VOLUME, enabled });
    } catch (err) { console.warn("The sounds could not be loaded", err); }
});
const loading = load();

export const play = (async function (cue) {
    if (!enabled || navigator.userActivation?.hasBeenActive === false) return;
    try { (await loading)?.play(cue); }
    catch (err) { console.warn(`The sound "${cue}" could not be played`, err); }
});

document.addEventListener("click", (function (evt) {
    if (!evt.isTrusted) return;

    const $$path = evt.composedPath().filter($el => $el instanceof Element);
    for (const [ selector, attribute, on, off ] of this.cues) {
        const $el = $$path.find($el => $el.matches(selector));
        if (!$el) continue;

        const cue = !attribute || $el.getAttribute(attribute) === "true" ? on : off;
        if (cue) play(cue);
        return;
    }
}).bind({
    cues: [
        [ ".link-item-header, #sound-button" ],
        [ "[role=switch]", "aria-checked", "toggle-on", "toggle-off" ],
        [ ".pin-button, .accounts-toggle, .draft-account", "aria-pressed", "check", "uncheck" ],
        [ "[aria-haspopup]", "aria-expanded", "open", "close" ],
        [ "#accounts-toggle", "aria-expanded", "expand", "collapse" ],
        [ ".pane-close", null, "close" ],
        [ ".saved-open", null, "open" ],
        [ "#new-search-button", null, "back" ],
        [ ".tab-button, .select-option, .layout-preset, [aria-pressed]", null, "select" ],
        [ "button", null, "press" ]
    ]
}));

const $button = $("#sound-button");
const update = (function () {
    $("i", $button).className = `fas fa-volume-${enabled ? "high" : "xmark"}`;
    $button.title = enabled ? "Turn the sounds off" : "Turn the sounds on";
    $button.setAttribute("aria-label", $button.title);
});
update();
$button.addEventListener("click", async () => {
    enabled = !enabled;
    update();
    try { Storage.setItem("sound", enabled ? "on" : "off"); }
    catch (err) { console.warn("The sound setting could not be saved", err); }
    (await loading)?.setEnabled(enabled);
    play("toggle-on");
});
