import { $, $$ } from "../../helpers/dom/dom.js";

const RATE = 4, INSET = 2.5, OUTSET = 0.5;

export const createProgress = (function () {
    const $progress = $("#input-screen-progress"), $$bars = $$("path", $progress), $status = $("#input-screen-status");
    let target = 0, shown = 0, last = 0, frame = null, onFull = null;

    const layout = (function () {
        const $card = $progress.parentElement, { width, height } = $card.getBoundingClientRect();
        const w = width + 6, h = height + 6, x = w / 2, o = INSET, r = Number.parseFloat(getComputedStyle($card).borderTopRightRadius) + OUTSET;
        $progress.setAttribute("width", w);
        $progress.setAttribute("height", h);
        $$bars[0].setAttribute("d", `M${x} ${o}H${w - o - r}A${r} ${r} 0 0 1 ${w - o} ${o + r}V${h - o - r}A${r} ${r} 0 0 1 ${w - o - r} ${h - o}H${x}`);
        $$bars[1].setAttribute("d", `M${x} ${o}H${o + r}A${r} ${r} 0 0 0 ${o} ${o + r}V${h - o - r}A${r} ${r} 0 0 0 ${o + r} ${h - o}H${x}`);
    });
    new ResizeObserver(layout).observe($progress.parentElement);

    const draw = (function () {
        const offset = 1 - shown;
        for (const $bar of $$bars) {
            $bar.classList.toggle("hidden", offset === 1);
            $bar.style.strokeDashoffset = offset;
        }
        $status.textContent = `${Math.trunc(shown * 100)}%`;

        if (shown === 1 && onFull)
            requestAnimationFrame(() => {
                const cb = onFull;
                onFull = null;
                cb?.();
            });
    });
    const tick = (function (now) {
        const dt = Math.min((now - last) / 1000, 0.1);
        last = now;
        shown += (target - shown) * (1 - Math.exp(-RATE * dt));
        if (target - shown < 0.0005) shown = target;
        draw();
        frame = shown === target ? null : requestAnimationFrame(tick);
    });

    const set = (function (value, instant = false, force = false) {
        target = value;
        if (instant) {
            if (frame !== null) cancelAnimationFrame(frame);
            frame = null;
            shown = value;
            draw();
        } else if (frame === null && (shown !== value || force)) {
            last = performance.now();
            frame = requestAnimationFrame(tick);
        }
    });

    return {
        get target () { return target; },
        set,
        finish: cb => {
            onFull = cb;
            set(1, false, true);
        },
        cancel: () => { onFull = null; },
        setStatus: text => { $status.textContent = text; },
        setState: state => {
            $progress.classList.remove("success", "error");
            if (state) $progress.classList.add(state);
        },
        toggle: shown => {
            $progress.classList.toggle("hidden", !shown);
            $status.classList.toggle("hidden", !shown);
        }
    };
});
