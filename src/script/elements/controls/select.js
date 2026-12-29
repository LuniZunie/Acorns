import { $, $create } from "../../helpers/dom/dom.js";

import { swapText } from "../../helpers/dom/motion.js";

import { jellyThumb } from "./jelly.js";
import { closePopover, isOpen, openPopover } from "./popover.js";

const SEARCH_FROM = 9;
let count = 0;

export const select = (function ({ label, options, value, onChange, custom = false, resetLabel, className = "" }) {
    const id = `select-${++count}`;
    const describe = (function (value) { return options.find(option => option.value === value) ?? { value, label: value }; });

    const $label = $create("span", { className: "select-label" });
    const $button = $create("button", {
        className: "select-button", type: "button", "aria-haspopup": "listbox", "aria-expanded": "false"
    }, [ $label, $create("span", { className: "select-arrow", "aria-hidden": "true" }) ]);

    const setValue = (function (next) {
        value = next;
        const option = describe(value);
        swapText($label, resetLabel ?? (option.label || "Choose"));
        $button.setAttribute("aria-label", resetLabel ?? `${label}: ${option.label || "none"}`);
        $button.classList.toggle("colored", Boolean(option.color) && !resetLabel);
        if (option.color) $button.style.setProperty("--user-color", option.color);
    });
    setValue(value);

    const open = (function () {
        let shown = [ ], active = -1;

        const $list = $create("div", { className: "select-list", id, role: "listbox", tabIndex: -1, "aria-label": label });
        const $search = options.length >= SEARCH_FROM || custom
            ? $create("input", {
                className: "select-search", type: "text", placeholder: custom ? "Search or type a name" : "Search", autocomplete: "off", spellcheck: "false",
                role: "combobox", "aria-expanded": "true", "aria-controls": id, "aria-label": `Search ${label.toLowerCase()}`
            })
            : null;
        const $focus = $search ?? $list;
        const { $thumb, update: moveThumb } = jellyThumb($list, ":scope > .select-option.active", { calm: true });

        const setActive = (function (i, scroll = true) {
            $(".select-option.active", $list)?.classList.remove("active");
            active = i;
            const $option = $(`[data-index="${i}"]`, $list);
            if (!$option) return $focus.removeAttribute("aria-activedescendant");
            $option.classList.add("active");
            $focus.setAttribute("aria-activedescendant", $option.id);
            if (scroll) $option.scrollIntoView({ block: "nearest" });
        });
        const choose = (function (option) {
            closePopover();
            $button.focus();
            if (!resetLabel) {
                if (option.value === value) return;
                setValue(option.value);
            }
            onChange(option.value);
        });

        const fill = (function () {
            const typed = $search?.value.trim() ?? "", query = typed.toLowerCase();
            shown = options.filter(option => option.label.toLowerCase().includes(query));
            if (custom && typed && !options.some(option => option.label.toLowerCase() === query))
                shown.push({ value: typed, label: `Use “${typed}”` });

            let group;
            $list.replaceChildren(...shown.flatMap((option, i) => {
                const $$els = [ ];
                if (option.group && option.group !== group) $$els.push($create("div", { className: "select-group", role: "presentation" }, option.group));
                group = option.group;

                $$els.push($create("div", {
                    className: `select-option ${option.color ? "colored" : ""}`,
                    id: `${id}-${i}`,
                    role: "option",
                    "aria-selected": String(!resetLabel && option.value === value),
                    dataset: { index: i },
                    style: option.color ? { "--user-color": option.color } : { }
                }, [
                    $create("span", { className: "select-option-label" }, option.label),
                    option.hint ? $create("span", { className: "select-option-hint" }, option.hint) : null
                ], [
                    [ "click", () => choose(option) ],
                    [ "pointermove", () => { if (active !== i) setActive(i, false); } ]
                ]));

                return $$els;
            }));
            if (shown.length === 0) $list.append($create("div", { className: "select-empty" }, "No matches"));
            $list.append($thumb);
            setActive(query ? 0 : Math.max(0, shown.findIndex(option => option.value === value)));
        });

        let typed = "", typedTimer;
        const $popover = $create("div", { className: "select-popover" }, [ $search, $list ], [ [ "keydown", ($self, evt) => {
            const last = shown.length - 1;
            switch (evt.key) {
                case "ArrowDown": setActive(active >= last ? 0 : active + 1); break;
                case "ArrowUp": setActive(active <= 0 ? last : active - 1); break;
                case "Home": if ($search) return; setActive(0); break;
                case "End": if ($search) return; setActive(last); break;
                case "Enter": if (shown[active]) choose(shown[active]); break;
                case "Tab": closePopover(); $button.focus(); return;
                case " ": if ($search) return; if (shown[active]) choose(shown[active]); break;
                default: {
                    if ($search || evt.key.length !== 1 || evt.ctrlKey || evt.metaKey || evt.altKey) return;
                    clearTimeout(typedTimer);
                    typedTimer = setTimeout(() => { typed = ""; }, 600);
                    typed += evt.key.toLowerCase();
                    const found = shown.findIndex(option => option.label.toLowerCase().startsWith(typed));
                    if (found >= 0) setActive(found);
                }
            }
            evt.preventDefault();
        } ] ]);

        fill();
        const position = openPopover($button, $popover, { matchWidth: true });
        $search?.addEventListener("input", () => { fill(); position(); });
        setActive(active);
        moveThumb(true);
        $focus.focus({ preventScroll: true });
    });

    $button.addEventListener("click", () => isOpen($button) ? closePopover() : open());
    $button.addEventListener("keydown", evt => {
        if (evt.key !== "ArrowDown" && evt.key !== "ArrowUp") return;
        evt.preventDefault();
        if (!isOpen($button)) open();
    });

    const $select = $create("div", { className: `select ${className}` }, [ $button ]);
    $select.setValue = setValue;

    return $select;
});
