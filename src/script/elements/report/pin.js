import { $$, $create } from "../../helpers/dom/dom.js";

import { swapText } from "../../helpers/dom/motion.js";
import { getEditId, isPinned, togglePin } from "../../helpers/state/evidence.js";

const update = (function ($button) {
    const pinned = isPinned($button.dataset.pin);
    swapText($button, pinned ? "Pinned" : "Pin");
    $button.title = pinned ? "Remove this edit from the evidence" : "Add this edit to the evidence";
    $button.setAttribute("aria-pressed", String(pinned));
});
export const refreshPins = (function () { for (const $button of $$(".pin-button")) update($button); });

export const pinButton = (function (edit) {
    if (edit.revid === undefined) return null;

    const $button = $create("button", { className: "pin-button", type: "button", dataset: { pin: getEditId(edit) } }, "", [ [ "click", () => togglePin(edit) ] ]);
    update($button);

    return $button;
});
