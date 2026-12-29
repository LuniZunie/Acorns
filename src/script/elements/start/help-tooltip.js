import { $, $$ } from "../../helpers/dom/dom.js";

const widgets = Array.from($$(".help")).map($help => {
    const $button = $(".help-button", $help);

    const id = $button?.getAttribute("aria-controls"), $tooltip = id && $(`#${id}`);

    if (!$button || !$tooltip)
        throw new Error("Each .help widget must have a .help-button and its controlled tooltip.");

    const setOpen = (function (open) {
        $tooltip.classList.toggle("hidden", !open);
        $button.setAttribute("aria-expanded", String(open));
    });

    $button.addEventListener("click", () => setOpen($tooltip.classList.contains("hidden")));

    return { $help, $button, $tooltip, setOpen };
});

document.addEventListener("click", evt => {
    for (const { $help, setOpen } of widgets)
        if (!$help.contains(evt.target)) setOpen(false);
});

document.addEventListener("keydown", evt => {
    if (evt.key !== "Escape") return;

    for (const { $help, $button, $tooltip, setOpen } of widgets) {
        if ($tooltip.classList.contains("hidden")) continue;

        const hasFocus = $help.contains(document.activeElement);
        setOpen(false);
        if (hasFocus) $button.focus();
    }
});
