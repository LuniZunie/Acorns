import { $create } from "../../helpers/dom/dom.js";

import { animate, isStill, loop, Spring, SPRING } from "../../helpers/dom/motion.js";
import { closePopover } from "../../elements/controls/popover.js";
import { play } from "../sound.js";

import { FULL, place, walk } from "./tree.js";

const DRAG_THRESHOLD = 6, EDGE = 0.28;

const $target = $create("div", { className: "drop-target" });
export const startDrag = (function ($workspace, getRoot, start, label, onDrop) {
    if (start.button !== 0 || start.pointerType === "touch") return;

    const controller = new AbortController(), { signal } = controller;
    let $ghost = null, drop = null, stop = null;
    const x = new Spring(start.clientX, 420, 26), y = new Spring(start.clientY, 420, 26);

    const find = (function ({ clientX, clientY }) {
        const box = $workspace.getBoundingClientRect();
        const x = (clientX - box.left) / box.width, y = (clientY - box.top) / box.height;
        let found = null;
        walk(getRoot(), FULL, (pane, rect) => {
            const u = (x - rect.x) / rect.width, v = (y - rect.y) / rect.height;
            if (u < 0 || u > 1 || v < 0 || v > 1) return;

            const [ side, distance ] = [ [ "left", u ], [ "right", 1 - u ], [ "top", v ], [ "bottom", 1 - v ] ].reduce((a, b) => b[1] < a[1] ? b : a);
            const { width, height } = rect;
            if (distance > EDGE) found = { pane, side: "center", rect };
            else found = { pane, side, rect: {
                x: side === "right" ? rect.x + width / 2 : rect.x,
                y: side === "bottom" ? rect.y + height / 2 : rect.y,
                width: side === "left" || side === "right" ? width / 2 : width,
                height: side === "top" || side === "bottom" ? height / 2 : height
            } };
        });

        return found;
    });
    const end = (function () {
        controller.abort();
        stop?.();
        if ($ghost) {
            const $gone = $ghost, animation = animate($gone, { opacity: [ 1, 0 ], scale: [ "1", "0.6" ] }, { duration: 160, easing: "ease-in", fill: "forwards" });
            if (animation) animation.onfinish = () => $gone.remove();
            else $gone.remove();
        }
        $target.remove();
        document.body.classList.remove("dragging-tab");
    });

    document.addEventListener("pointermove", evt => {
        if (!$ghost) {
            if (Math.hypot(evt.clientX - start.clientX, evt.clientY - start.clientY) < DRAG_THRESHOLD) return;
            closePopover();
            getSelection()?.removeAllRanges();
            document.body.classList.add("dragging-tab");
            document.body.append($ghost = $create("div", { className: "drag-ghost" }, label));
            stop = loop(seconds => {
                if (isStill()) { x.snap(); y.snap(); }
                x.step(seconds);
                y.step(seconds);
                const lean = Math.max(-14, Math.min(14, x.velocity / 90)), stretch = Math.min(0.13, Math.hypot(x.velocity, y.velocity) / 12_000);
                $ghost.style.transform = `translate(${x.value}px, ${y.value}px) rotate(${lean}deg) scale(${1 + stretch}, ${1 - stretch})`;
            });
            animate($ghost, { opacity: [ 0, 1 ] }, { duration: 140 });
        }
        x.target = evt.clientX + 12;
        y.target = evt.clientY + 12;

        drop = find(evt);
        if (!drop) return $target.remove();
        place($target, drop.rect);
        if (!$target.isConnected) {
            $workspace.append($target);
            animate($target, { opacity: [ 0, 1 ], scale: [ "0.9", "1" ] }, { duration: 420, easing: SPRING });
        }
    }, { signal });
    document.addEventListener("pointerup", () => {
        const dragged = $ghost !== null;
        end();
        if (!dragged) return;
        const swallow = (evt => { evt.stopPropagation(); evt.preventDefault(); });
        document.addEventListener("click", swallow, { capture: true, once: true });
        setTimeout(() => document.removeEventListener("click", swallow, { capture: true }));
        if (!drop) return;
        play("drop");
        onDrop(drop.pane, drop.side);
    }, { signal });
    document.addEventListener("pointercancel", end, { signal });
    document.addEventListener("keydown", evt => { if (evt.key === "Escape") end(); }, { capture: true, signal });
});
