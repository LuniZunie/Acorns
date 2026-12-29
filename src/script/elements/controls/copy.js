import { $create } from "../../helpers/dom/dom.js";

import { swapText } from "../../helpers/dom/motion.js";

const COPIED_TIMEOUT = 2500;

export const copyButton = (function (label, getText, className = "") {
    let timer;

    return $create("button", { className: `report-action ${className}`, type: "button" }, label, [ [ "click", async $self => {
        clearTimeout(timer);
        try {
            await navigator.clipboard.writeText(getText());
            swapText($self, "Copied");
        } catch (err) {
            console.error("Failed to copy to the clipboard.", err);
            swapText($self, "Couldn't copy");
        }
        timer = setTimeout(() => { swapText($self, label); }, COPIED_TIMEOUT);
    } ] ]);
});
