import { getBrandName } from "../../core/easter-egg.js";
import { $create } from "../../helpers/dom/dom.js";

import Text from "/vendor/text.js";
import { Storage } from "../../helpers/storage/storage.js";
import { listenWhile } from "../../helpers/dom/listen.js";
import { copyButton } from "../../elements/controls/copy.js";

const KEY = "notepad";

let notes = null, saved = true;
const read = (function () {
    try { return Storage.getItem(KEY) ?? ""; }
    catch { return ""; }
});
const write = (function (value) {
    notes = value;
    try {
        if (value) Storage.setItem(KEY, value);
        else Storage.removeItem(KEY);
        saved = true;
    } catch (err) {
        console.warn("The notes could not be saved", err);
        saved = false;
    }
    document.dispatchEvent(new CustomEvent("notepad-changed"));
});
window.addEventListener("storage", evt => {
    if (evt.key !== null && !evt.key.endsWith(`-${KEY}`)) return;
    notes = read();
    document.dispatchEvent(new CustomEvent("notepad-changed"));
});

export const renderNotepad = (function () {
    notes ??= read();

    const $status = $create("span", { className: "report-note", role: "status" });
    const update = (function () {
        const words = notes.match(/\S+/g)?.length ?? 0;
        $status.textContent = `${Text.count("word", words)}. ${saved ? "Saved in this browser." : "This browser is not saving your notes. Copy them before you close the page."}`;
    });
    const $text = $create("textarea", { className: "notepad-text", "aria-label": "Notes", placeholder: "Start typing..." }, "", [ [ "input", $self => write($self.value) ] ]);
    $text.value = notes;
    update();

    const $page = $create("section", { className: "notepad-page", "aria-label": "Notepad" }, [
        $text,
        $create("div", { className: "notepad-bar" }, [
            $status,
            copyButton("Copy", () => notes, "quiet"),
            $create("button", { className: "report-action quiet", type: "button" }, "Download", [ [ "click", () => {
                const url = URL.createObjectURL(new Blob([ notes ], { type: "text/plain" }));
                $create("a", { href: url, download: `${getBrandName()}-notes.txt` }).click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            } ] ])
        ])
    ]);
    listenWhile($page, "notepad-changed", () => {
        if ($text.value !== notes) $text.value = notes;
        update();
    });

    return $page;
});
