import { $$ } from "./dom.js";

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
export const isStill = (function () { return reduced.matches; });

export const SPRING = "linear(0, 0.055, 0.188, 0.358, 0.534, 0.697, 0.834, 0.941, 1.016, 1.064, 1.088, 1.095, 1.09, 1.077, 1.061, 1.044, 1.029, 1.016, 1.006, 0.998, 0.994, 0.992, 0.991, 0.992, 0.993, 0.994, 0.996, 0.997, 1)";
export const SMOOTH = "linear(0, 0.071, 0.222, 0.393, 0.552, 0.685, 0.789, 0.866, 0.919, 0.956, 0.979, 0.992, 1, 1.004, 1.005, 1.005, 1.004, 1.003, 1.003, 1.002, 1)";

const MAX_STAGGERED = 12, STAGGER = 26;

export const animate = (function ($el, keyframes, { duration = 420, easing = SMOOTH, ...options } = { }) {
    if (reduced.matches || !$el?.isConnected) return null;
    try { return $el.animate(keyframes, { duration, easing, ...options }); }
    catch { return $el.animate(keyframes, { duration, easing: "ease-out", ...options }); }
});

export class Spring {
    constructor (value, stiffness = 380, damping = 26) {
        this.value = this.target = value;
        this.velocity = 0;
        this.stiffness = stiffness;
        this.damping = damping;
    }
    step (seconds) {
        for (let left = Math.min(seconds, 0.05); left > 0; left -= 0.004) {
            const dt = Math.min(left, 0.004);
            this.velocity += (this.stiffness * (this.target - this.value) - this.damping * this.velocity) * dt;
            this.value += this.velocity * dt;
        }
    }
    snap (value = this.target) {
        this.value = this.target = value;
        this.velocity = 0;
    }
    get settled () { return Math.abs(this.target - this.value) < 0.1 && Math.abs(this.velocity) < 2; }
}

export const loop = (function (frame) {
    let last = performance.now(), id;
    const tick = (function (now) {
        const seconds = Math.max(0, (now - last) / 1000);
        last = now;
        id = frame(seconds) === false ? null : requestAnimationFrame(tick);
    });
    id = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(id);
});

export const jelly = (function ($el, strength = 0.12) {
    const s = strength;
    animate($el, [
        { scale: "1 1" },
        { scale: `${1 + s} ${1 - s}`, offset: 0.2 },
        { scale: `${1 - s * 0.6} ${1 + s * 0.6}`, offset: 0.45 },
        { scale: `${1 + s * 0.25} ${1 - s * 0.25}`, offset: 0.7 },
        { scale: "1 1" }
    ], { duration: 520, easing: "ease-in-out" });
});

export const swapText = (function ($el, text) {
    if ($el.textContent === text) return;
    $el.textContent = text;
    animate($el, { opacity: [ 0, 1 ], translate: [ "0 0.45em", "0 0" ] }, { duration: 320 });
});

const folding = new WeakMap();
export const fold = (function ($body, expand, { fill, empty }) {
    const from = $body.classList.contains("hidden") ? 0 : $body.getBoundingClientRect().height;
    folding.get($body)?.cancel();
    folding.delete($body);
    if (expand) {
        fill();
        $body.classList.remove("hidden");
    }

    const done = (function () {
        $body.style.overflow = "";
        if (expand) return;
        $body.classList.add("hidden");
        empty();
    });
    const { height, paddingTop, paddingBottom } = getComputedStyle($body);
    const open = { height, paddingTop, paddingBottom, opacity: 1 }, closed = { height: "0px", paddingTop: "0px", paddingBottom: "0px", opacity: 0 };
    const start = from === 0 ? closed : { ...open, height: `${from}px` };
    const animation = animate($body, [ start, expand ? open : closed ], { duration: 340 });
    if (!animation) return done();

    $body.style.overflow = "clip";
    folding.set($body, animation);
    animation.onfinish = () => {
        folding.delete($body);
        done();
    };
});

const PEAK = 0.095;
export const getSpring = (function (t, over = PEAK) {
    if (t >= 1) return 1;
    const log = Math.log(Math.max(0.0005, Math.min(PEAK, over))), damping = -log / Math.hypot(Math.PI, log), swing = Math.sqrt(1 - damping ** 2);

    return 1 - Math.exp(-10 * damping * t) * (Math.cos(10 * swing * t) + damping / swing * Math.sin(10 * swing * t));
});
export const FILL_TIME = 1300, FILL_DELAY = 100;
const BOUNCE = 8, RISE = 18;
const getFill = (function (size, most) { return Array.from({ length: 41 }, (_, i) => getSpring(i / 40, most / Math.max(1, size))); });

const BLOCKS = [
    ".links-cards > *", ".links-overview-section", ".links-filter-bar", ".link-item", ".evidence-item", ".evidence-empty",
    ".draft-field", ".draft-block", ".timecard", ".calendar-month", ".links-empty", ".notepad-text", ".compare-picker > *"
].join(", ");

export const enter = (function ($page, $scroller) {
    if (reduced.matches || !($page instanceof Element) || !$page.isConnected) return;

    animate($page, { opacity: [ 0, 1 ] }, { duration: 240, easing: "ease-out" });
    const { top, bottom } = $scroller.getBoundingClientRect();
    const isVisible = (function ($el) {
        const rect = $el.getBoundingClientRect();

        return rect.height > 0 && rect.bottom > top - RISE && rect.top < bottom + RISE;
    });

    let i = 0;
    for (const $block of $$(BLOCKS, $page)) {
        if ($block.parentElement.closest(BLOCKS) || !isVisible($block)) continue;
        animate($block, { opacity: [ 0, 1 ], translate: [ `0 ${RISE}px`, "0 0" ], scale: [ "0.98", "1" ] }, { duration: 560, easing: SPRING, delay: Math.min(i++, MAX_STAGGERED) * STAGGER, fill: "backwards" });
    }

    const visible = ((selector, limit) => Array.from($$(selector, $page)).slice(0, limit).filter(isVisible));
    const fill = (($el, frames, i, options) => animate($el, frames, { duration: FILL_TIME, easing: "linear", delay: FILL_DELAY + Math.min(i * 14, 280), fill: "backwards", ...options }));

    let segments = 0;
    const $$bars = visible(".links-domain-bar", 60), bars = $$bars.length;
    for (let i = 0; i < bars; i++) {
        const $bar = $$bars[i];
        const $$segments = Array.from($bar.children), $first = $$segments[0], $last = $$segments.at(-1), room = $bar.clientWidth;
        if (!$first || room === 0 || (segments += $$segments.length) > 600) continue;
        $bar.style.transformOrigin = "left";
        if ($bar.matches(".report-share-bar")) {
            const values = getFill(room, BOUNCE), arrival = values.findIndex(value => value >= 1);
            fill($bar, values.map((value, i) => ({ clipPath: `inset(0 ${i < arrival ? (1 - value) * 100 : 0}% 0 0 round 99px)`, scale: `${i < arrival ? 1 : value} 1` })), i);
            continue;
        }

        const start = $first.offsetLeft, width = $last.offsetLeft + $last.offsetWidth - start;
        const values = getFill(width, BOUNCE), most = room / Math.max(1, width);
        for (const $segment of $$segments) {
            $segment.style.transformOrigin = `${start - $segment.offsetLeft}px 50%`;
            fill($segment, values.map(value => ({ scale: `${Math.min(value, most)} 1` })), i);
        }
        if (Math.max(...values) > most) fill($bar, values.map(value => ({ scale: `${Math.max(1, value / most)} 1` })), i);
    }

    const $$days = visible(".calendar-fill", 120), days = $$days.length;
    for (let i = 0; i < days; i++)
        fill($$days[i], getFill($$days[i].offsetHeight, 3).map(value => ({ scale: `1 ${value}` })), i);

    const $$hours = visible(".hours-bar > span", 96), hours = $$hours.length;
    for (let i = 0; i < hours; i++) {
        const $bar = $$hours[i];
        $bar.style.transformOrigin = $bar.closest(".hours-bar:last-child") ? "top" : "bottom";
        fill($bar, getFill($bar.offsetHeight, 4).map(value => ({ scale: `1 ${value}` })), i / 2);
    }

    const $$cells = visible("button.map-cell", 150), cells = $$cells.length, empty = getComputedStyle($page).getPropertyValue("--heat-low");
    for (let i = 0; i < cells; i++)
        fill($$cells[i], { backgroundColor: [ empty, getComputedStyle($$cells[i]).backgroundColor ] }, i / 4, { duration: 700, easing: "ease-out" });

    for (const $picture of visible(".links-chart, .heatmap", 200)) $picture.dispatchEvent(new CustomEvent("fill"));
});

export const glide = (function ($container, update, { selector = ":scope > [data-key]", ghosts = true } = { }) {
    if (reduced.matches || !$container.isConnected) return update();

    const $scroller = $container.closest(".pane-content"), top = $container.getBoundingClientRect().top;
    const before = new Map(Array.from($$(selector, $container), $el => [ $el.dataset.key, { $el, rect: $el.getBoundingClientRect() } ]));
    update();

    const shift = $scroller ? top - $container.getBoundingClientRect().top : 0;
    const limit = ($scroller?.clientHeight ?? 0) / 2;
    if (Math.abs(shift) > 0.5)
        animate($scroller.firstElementChild, { translate: [ `0 ${Math.max(-limit, Math.min(limit, shift))}px`, "0 0" ] }, { duration: 520 });

    const near = (rect => rect.bottom > -200 && rect.top < innerHeight + 200);
    for (const $el of $$(selector, $container)) {
        const old = before.get($el.dataset.key), rect = $el.getBoundingClientRect();
        before.delete($el.dataset.key);
        if (!old) {
            if (near(rect)) animate($el, { opacity: [ 0, 1 ], scale: [ "0.92", "1" ] }, { duration: 460, easing: SPRING });
            continue;
        }
        const x = old.rect.left - rect.left, y = old.rect.top - rect.top - shift;
        if ((Math.abs(x) > 0.5 || Math.abs(y) > 0.5) && (near(rect) || near(old.rect)))
            animate($el, { translate: [ `${x}px ${y}px`, "0 0" ] }, { duration: 520 });
    }

    if (!ghosts) return;
    const box = $container.getBoundingClientRect();
    for (const { $el, rect } of before.values()) {
        if (!near(rect)) continue;
        const $ghost = $el.cloneNode(true);
        delete $ghost.dataset.key;
        $ghost.inert = true;
        Object.assign($ghost.style, { position: "absolute", left: `${rect.left - box.left}px`, top: `${rect.top - box.top}px`, width: `${rect.width}px`, margin: "0", pointerEvents: "none" });
        $container.append($ghost);
        const animation = animate($ghost, { opacity: [ 1, 0 ], scale: [ "1", "0.92" ] }, { duration: 220, easing: "ease-out", fill: "forwards" });
        if (animation) animation.onfinish = animation.oncancel = () => $ghost.remove();
        else $ghost.remove();
    }
});

const PRESS = 3.5;
const findButton = (function (evt) {
    const $button = evt.composedPath().find($el => $el instanceof Element && $el.matches("button"));

    return $button && !$button.disabled ? $button : null;
});
const getDepth = (function ($button) {
    const { offsetWidth, offsetHeight } = $button;

    return { x: Math.min(0.1, PRESS / Math.max(1, offsetWidth)), y: Math.min(0.1, PRESS / Math.max(1, offsetHeight)) };
});
const letGo = (function ($button, press) {
    const { x, y } = getDepth($button), from = press ? getComputedStyle($button).scale : "1";
    press?.cancel();
    animate($button, [
        { scale: from === "none" ? "1" : from },
        { scale: `${1 + x * 0.9} ${1 - y * 0.45}`, offset: 0.35 },
        { scale: `${1 - x * 0.35} ${1 + y * 0.35}`, offset: 0.68 },
        { scale: "1" }
    ], { duration: 420, easing: "ease-in-out" });
});
document.addEventListener("pointerdown", evt => {
    const $button = evt.button === 0 && findButton(evt);
    if (!$button) return;
    const { x, y } = getDepth($button);
    const press = animate($button, { scale: `${1 - x} ${1 - y}` }, { duration: 110, easing: "ease-out", fill: "forwards" });
    if (!press) return;

    const controller = new AbortController();
    const release = (function () {
        controller.abort();
        letGo($button, press);
    });
    for (const type of [ "pointerup", "pointercancel", "dragend" ]) document.addEventListener(type, release, { capture: true, signal: controller.signal });
}, { capture: true });
document.addEventListener("click", evt => {
    const $button = evt.detail === 0 && evt.isTrusted && findButton(evt);
    if ($button) letGo($button);
}, { capture: true });
