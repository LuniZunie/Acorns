import { $, $create } from "../../helpers/dom/dom.js";

import { isStill, loop, Spring } from "../../helpers/dom/motion.js";

const MOVE = { stiffness: 460, share: 0.09, most: 7 }, CALM = { stiffness: 900, share: 0.05, most: 1.5 };
const getDamping = (function (distance, { stiffness, share, most }) {
    const over = Math.log(Math.min(share, most / Math.max(1, Math.abs(distance))));

    return 2 * Math.sqrt(stiffness) * -over / Math.hypot(Math.PI, over);
});
const STRETCH = 0.034, MAX_STRETCH = 19, WOBBLE = [ 800, 22 ], VOLUME = { x: 0.8, y: 0.5 }, BULGE = 4;
const getThickness = (function (rest, stretch, volume) { return Math.max(0.7, Math.min(1.15, Math.max(0.3, 1 + stretch / Math.max(1, rest)) ** -volume)); });
const PRESS = 2.5;

export const jellyThumb = (function ($group, selector = ':scope > [aria-pressed="true"]', { calm = false } = { }) {
    const $thumb = $create("span", { className: "jelly-thumb", "aria-hidden": "true" });
    $group.classList.add("has-thumb");
    $group.append($thumb);

    const feel = calm ? CALM : MOVE;
    const spring = (() => new Spring(0, feel.stiffness));
    const x = spring(), y = spring(), width = spring(), height = spring();
    const press = new Spring(0, 700, 28);
    const alongX = new Spring(0, ...WOBBLE), alongY = new Spring(0, ...WOBBLE);
    const springs = [ x, y, width, height, press, alongX, alongY ];
    let placed = false, running = false, $current = null, across = null, room = { width: 0, height: 0 };

    const getStretch = (function ({ velocity }) { return calm || Math.abs(velocity) < 2 ? 0 : Math.min(MAX_STRETCH, Math.abs(velocity) * STRETCH); });
    const fit = (function (mid, size, room, bulge) {
        if (calm) mid = Math.max(size / 2, Math.min(room - size / 2, mid));

        return [ Math.max(-bulge, mid - size / 2), Math.min(room + bulge, mid + size / 2) ];
    });
    const draw = (function () {
        const inset = 2 * press.value * PRESS;
        const w = Math.max(4, (width.value + alongX.value) * getThickness(height.value, alongY.value, VOLUME.y) - inset);
        const h = Math.max(4, (height.value + alongY.value) * getThickness(width.value, alongX.value, VOLUME.x) - inset);
        const bulgeX = across === "x" ? BULGE : 0, bulgeY = across === "y" ? BULGE : 0;
        const [ left, right ] = fit(x.value, w, room.width, bulgeX), [ top, bottom ] = fit(y.value, h, room.height, bulgeY);
        $thumb.style.translate = `${left}px ${top}px`;
        $thumb.style.width = `${right - left}px`;
        $thumb.style.height = `${bottom - top}px`;
    });
    const run = (function () {
        if (running) return;
        running = true;
        loop(seconds => {
            alongX.target = getStretch(x);
            alongY.target = getStretch(y);
            for (const spring of springs) spring.step(seconds);
            const done = press.settled && Math.abs(press.target - press.value) < 0.01 && springs.every(spring => spring.settled) || !$group.isConnected;
            if (done) for (const spring of springs) spring.snap();
            if ($group.isConnected) draw();
            running = !done;

            return !done;
        });
    });

    const update = (function (instant = false) {
        if (!$group.isConnected) return;
        const $next = $(selector, $group);
        $thumb.hidden = !$next;
        if (!$next) {
            placed = false;
            return;
        }

        const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = $next;
        if (offsetWidth === 0) return;
        x.target = offsetLeft + offsetWidth / 2;
        y.target = offsetTop + offsetHeight / 2;
        width.target = offsetWidth;
        height.target = offsetHeight;
        $thumb.style.display = "none";
        room = { width: $group.scrollWidth, height: $group.scrollHeight };
        $thumb.style.display = "";
        const byX = Math.abs(x.target - x.value), byY = Math.abs(y.target - y.value);
        if (Math.max(byX, byY) > 1) across = calm ? null : byY > byX ? "x" : "y";
        for (const spring of [ x, y, width, height ]) spring.damping = getDamping(spring.target - spring.value, feel);

        $current = $next;
        if (instant || !placed || isStill()) {
            for (const spring of [ x, y, width, height ]) spring.snap();
            alongX.snap(0);
            alongY.snap(0);
            placed = true;
            draw();
        } else run();
    });

    new MutationObserver(records => {
        if (records.some(({ type, target }) => target !== $thumb && target !== $group || type === "childList" && target === $group)) update();
    }).observe($group, { attributes: true, attributeFilter: [ "aria-pressed", "class" ], subtree: true });
    new ResizeObserver(() => update(!running)).observe($group);

    $group.addEventListener("pointerdown", evt => {
        if (isStill() || !$current?.contains(evt.target)) return;
        press.target = 1;
        run();
        const release = (function () {
            press.target = 0;
            run();
        });
        document.addEventListener("pointerup", release, { once: true });
        document.addEventListener("pointercancel", release, { once: true });
    });

    return { $thumb, update };
});

export const createSwitch = (function (label, value, onChange) {
    return $create("button", { className: "switch-toggle", type: "button", role: "switch", "aria-checked": String(value) }, [
        $create("span", { className: "switch-track", "aria-hidden": "true" }, [ $create("span", { className: "switch-knob" }) ]),
        $create("span", undefined, label)
    ], [ [ "click", $self => {
        value = !value;
        $self.setAttribute("aria-checked", String(value));
        onChange(value);
    } ] ]);
});
