import { $create } from "../../../helpers/dom/dom.js";

import { isStill, loop, Spring } from "../../../helpers/dom/motion.js";

const REACH = 3, STIFFNESS = 240, DAMPING = 21, NOTCH = 40, LINE_HEIGHT = 16;

export const createWheel = (function (labels, onTurn) {
    const len = labels.length, spring = new Spring(0, STIFFNESS, DAMPING), $$buttons = new Map();
    let selected = 0, spun = 0, stop = null;

    const createButton = (function (i) {
        const label = labels[i];
        const $button = $create("button", { className: "edit-timeline-date-button", type: "button", "aria-label": `Show ${label}` }, label, [ [ "click", () => onTurn(i) ] ]);

        let next = Infinity;
        for (const j of $$buttons.keys()) if (j > i && j < next) next = j;
        $wheel.insertBefore($button, $$buttons.get(next) ?? null);
        $$buttons.set(i, $button);

        return $button;
    });

    const draw = (function () {
        const at = spring.value, from = Math.max(0, Math.ceil(at - REACH)), to = Math.min(len - 1, Math.floor(at + REACH));
        let hadFocus = false;
        for (const [ i, $button ] of $$buttons) {
            if (i >= from && i <= to) continue;
            hadFocus ||= $button === document.activeElement;
            $button.remove();
            $$buttons.delete(i);
        }

        for (let i = from; i <= to; i++) {
            const $button = $$buttons.get(i) ?? createButton(i);
            $button.style.setProperty("--turn", (i - at).toFixed(3));
            $button.setAttribute("aria-current", i === selected ? "date" : "false");
        }
        if (hadFocus) ($$buttons.get(selected) ?? $wheel.firstElementChild)?.focus({ preventScroll: true });
    });
    const spin = (function (seconds) {
        if (!$wheel.isConnected) {
            stop = null;
            return false;
        }

        spring.step(seconds);
        const isDone = Math.abs(spring.target - spring.value) < 0.002 && Math.abs(spring.velocity) < 0.02;
        if (isDone) {
            spring.snap();
            stop = null;
        }
        draw();

        return !isDone;
    });

    const turnTo = (function (i, isInstant = false) {
        selected = spring.target = i;
        if (isInstant || isStill()) {
            stop?.();
            stop = null;
            spring.snap();
            draw();
        } else stop ??= loop(spin);
    });

    const $wheel = $create("div", { className: "edit-timeline-wheel" });
    const $nav = $create("nav", { className: "edit-timeline-navigation", "aria-label": "Choose a date" }, [ $wheel ], [
        [ "wheel", (_, evt) => {
            if (evt.deltaY === 0) return;
            evt.preventDefault();
            spun += evt.deltaY * (evt.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 1 : LINE_HEIGHT * 3);
            if (Math.abs(spun) < NOTCH) return;
            onTurn(selected + Math.sign(spun));
            spun = 0;
        }, { passive: false } ],
        [ "keydown", (_, evt) => {
            if (evt.key !== "ArrowUp" && evt.key !== "ArrowDown") return;
            evt.preventDefault();
            onTurn(selected + (evt.key === "ArrowDown" ? 1 : -1));
            $$buttons.get(selected)?.focus({ preventScroll: true });
        } ]
    ]);

    return { $nav, turnTo };
});
