import { $create } from "../../helpers/dom/dom.js";

import { sum } from "../../helpers/util/math.js";
import Text from "/vendor/text.js";
import { getThemeColor } from "../../helpers/dom/chart.js";
import { hideTooltip, showTooltip } from "../../helpers/dom/tooltip.js";
import { isStill, loop, Spring } from "../../helpers/dom/motion.js";

import { numberFormatter, percentFormatter } from "./report.js";

const DAYS = [ "Mo", "Tu", "We", "Th", "Fr", "Sa", "Su" ];
const FULL_DAYS = [ "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday" ];
const HOURS = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, "0"));
const formatHour = (function (hour) { return `${HOURS[hour]}:00–${HOURS[hour]}:59`; });

const DAY_TOTALS = 7 * 24, HOUR_TOTALS = DAY_TOTALS + 7, CELLS = HOUR_TOTALS + 24;

const KINDS = [ [ 0, DAY_TOTALS, 0.12 ], [ DAY_TOTALS, HOUR_TOTALS, 0.2 ], [ HOUR_TOTALS, CELLS, 0.2 ] ];
const SHADES = 24;

const LABEL_HEIGHT = 13, GAP = 3, DAYS_GAP = 7, SPACER = 8, BLEED = 4, GROWTH = 0.18, FILL_TIME = 700;
const MARGIN = "250px";

const arrange = (function (view, width) {
    const cells = Array(CELLS), labels = new Map();
    if (view === "days") {
        const size = (width - 6 * DAYS_GAP) / 7;
        for (let day = 0; day < 7; day++) {
            const x = day * (size + DAYS_GAP);
            cells[DAY_TOTALS + day] = { x, y: LABEL_HEIGHT + GAP, size };
            labels.set(DAYS[day], { x: x + size / 2, y: LABEL_HEIGHT / 2, align: "center" });
        }
        return { height: LABEL_HEIGHT + GAP + size, cells, labels };
    }

    const hoursOnly = view === "hours", left = hoursOnly ? 0 : 20 + GAP;
    const size = hoursOnly ? (width - 23 * GAP) / 24 : (width - left - SPACER - 25 * GAP) / 25;
    const step = size + GAP, top = LABEL_HEIGHT + GAP;
    const totals = hoursOnly ? top : top + 7 * step + SPACER + GAP;
    for (let hour = 0; hour < 24; hour++) {
        const x = left + hour * step;
        labels.set(HOURS[hour], { x: x + size / 2, y: LABEL_HEIGHT / 2, align: "center" });
        cells[HOUR_TOTALS + hour] = { x, y: totals, size };
        if (!hoursOnly) for (let day = 0; day < 7; day++) cells[day * 24 + hour] = { x, y: top + day * step, size };
    }
    if (!hoursOnly) for (let day = 0; day < 7; day++) {
        const y = top + day * step;
        labels.set(DAYS[day], { x: 0, y: y + size / 2, align: "left" });
        cells[DAY_TOTALS + day] = { x: left + 24 * step + SPACER + GAP, y, size };
    }

    return { height: totals + size, cells, labels };
});

export const createHeatmaps = (function ($content, items, view) {
    let width = 0, layout = null, prev = null, theme = null;
    const morph = new Spring(1, 210, 25);
    let morphing = false, moving = [ ], filled = 1, filling = false;
    const visible = new Set();

    const readTheme = (function () {
        theme = Object.fromEntries([ "heat-low", "heat-high", "accent", "muted" ].map(name => [ name, getThemeColor(name) ]));
        theme.font = getComputedStyle(document.body).fontFamily;
    });

    const maps = items.map(({ name, days }) => {
        const counts = [ ...days.flat(), ...days.map(sum), ...HOURS.map((_, hour) => sum(days.map(day => day[hour]))) ];
        const total = sum(days.flat());
        const max = KINDS.map(([ from, to ]) => Math.max(1, ...counts.slice(from, to)));
        const shades = counts.map((n, i) => Math.ceil(n / max[i < DAY_TOTALS ? 0 : i < HOUR_TOTALS ? 1 : 2] * SHADES));

        const getName = (i => i < DAY_TOTALS ? `${FULL_DAYS[Math.floor(i / 24)]}, ${formatHour(i % 24)}` : i < HOUR_TOTALS ? FULL_DAYS[i - DAY_TOTALS] : formatHour(i - HOUR_TOTALS));
        const describe = (i => `${Text.count("edit", counts[i])} (${percentFormatter.format(total ? counts[i] / total : 0)})`);
        const busiest = counts.slice(0, DAY_TOTALS).indexOf(max[0]);

        const $canvas = $create("canvas", { "aria-hidden": "true" });
        const $status = $create("span", { className: "heatmap-status", role: "status" });
        const $map = $create("div", {
            className: "heatmap",
            tabIndex: 0,
            role: "group",
            "aria-label": `${name}: ${Text.count("edit", total)}${busiest < 0 ? "" : `, most often ${getName(busiest)}`}. Use the arrow keys to read the hours.`
        }, [ $canvas, $status ]);

        let active = -1, running = false;
        const growing = new Map();

        const draw = (function () {
            const ratio = devicePixelRatio || 1;
            const w = Math.round((width + 2 * BLEED) * ratio), h = Math.round((layout.height + 2 * BLEED) * ratio);
            if ($canvas.width !== w || $canvas.height !== h) Object.assign($canvas, { width: w, height: h });
            const context = $canvas.getContext("2d");
            context.setTransform(ratio, 0, 0, ratio, 0, 0);
            context.clearRect(0, 0, width + 2 * BLEED, layout.height + 2 * BLEED);
            context.translate(BLEED, BLEED);

            const t = morph.value;
            const between = (function (from, to, keys) {
                if (!prev) return to && { ...to, alpha: 1 };
                if (from && to) {
                    const between = { ...to, alpha: 1 };
                    for (const key of keys) between[key] = from[key] + (to[key] - from[key]) * t;
                    return between;
                }
                const alpha = Math.min(1, Math.max(0, to ? t : 1 - t * 1.6));

                return alpha > 0 && (to || from) ? { ...(to ?? from), alpha } : null;
            });

            const addCell = (function ({ x, y, size }, growth = 0) {
                const grown = size * (1 + growth * GROWTH) - 1, offset = (size - grown) / 2;
                context.roundRect(x + offset, y + offset, Math.max(1, grown), Math.max(1, grown), Math.min(6, 2 + size / 14));
            });
            for (const [ from, to, border ] of KINDS) {
                const cells = [ ];
                let alpha = 1;
                for (let i = from; i < to; i++) {
                    if (growing.has(i)) continue;
                    const cell = between(prev?.cells[i], layout.cells[i], [ "x", "y", "size" ]);
                    if (!cell) continue;
                    alpha = cell.alpha;
                    cells.push([ cell, shades[i] ]);
                }
                if (cells.length === 0) continue;

                context.beginPath();
                for (const [ cell ] of cells) addCell(cell);
                context.globalAlpha = alpha;
                context.fillStyle = theme["heat-low"];
                context.fill();
                context.globalAlpha = alpha * border;
                context.strokeStyle = theme.accent;
                context.stroke();

                context.fillStyle = theme["heat-high"];
                for (const [ shade, group ] of Map.groupBy(cells, ([ , shade ]) => shade)) {
                    if (shade === 0) continue;
                    context.beginPath();
                    for (const [ cell ] of group) addCell(cell);
                    context.globalAlpha = alpha * filled * shade / SHADES;
                    context.fill();
                }
            }
            for (const [ i, { value } ] of growing) {
                const cell = layout.cells[i];
                if (!cell) continue;
                context.beginPath();
                addCell(cell, value);
                context.globalAlpha = 1;
                context.fillStyle = theme["heat-low"];
                context.fill();
                context.globalAlpha = filled * shades[i] / SHADES;
                context.fillStyle = theme["heat-high"];
                context.fill();
                context.globalAlpha = Math.min(1, 0.2 + Math.max(0, value));
                context.strokeStyle = theme.accent;
                context.stroke();
            }

            context.fillStyle = theme.muted;
            context.textBaseline = "middle";
            context.font = `${width < 340 ? 8.5 : 10.5}px ${theme.font}`;
            for (const text of new Set([ ...layout.labels.keys(), ...(prev?.labels.keys() ?? [ ]) ])) {
                const label = between(prev?.labels.get(text), layout.labels.get(text), [ "x", "y" ]);
                if (!label) continue;
                context.globalAlpha = label.alpha;
                context.textAlign = label.align;
                context.fillText(text, label.x, label.y);
            }
            context.globalAlpha = 1;
        });

        const grow = (function () {
            if (running) return;
            running = true;
            loop(seconds => {
                for (const [ i, spring ] of growing) {
                    spring.step(seconds);
                    if (Math.abs(spring.target - spring.value) < 0.004 && Math.abs(spring.velocity) < 0.05) {
                        spring.snap();
                        if (spring.value === 0) growing.delete(i);
                    }
                }
                if (visible.has(map)) draw();
                running = $map.isConnected && Array.from(growing.values()).some(spring => spring.value !== spring.target || spring.velocity !== 0);

                return running;
            });
        });
        const choose = (function (i) {
            if (i === active) return;
            if (growing.has(active)) growing.get(active).target = 0;
            active = i;
            if (i >= 0) {
                if (!growing.has(i)) growing.set(i, new Spring(0, 480, 20));
                growing.get(i).target = 1;

                const rect = $canvas.getBoundingClientRect(), { x, y, size } = layout.cells[i];
                showTooltip($map, { x: rect.left + BLEED + x + size / 2, y: rect.top + BLEED + y }, getName(i), [ { text: describe(i) } ]);
            } else hideTooltip();
            if (isStill()) for (const spring of growing.values()) spring.snap();
            grow();
        });

        $map.addEventListener("pointermove", evt => {
            if (!layout) return;
            const rect = $canvas.getBoundingClientRect(), px = evt.clientX - rect.left - BLEED, py = evt.clientY - rect.top - BLEED;
            choose(layout.cells.findIndex((cell, i) => cell && counts[i] > 0
                && px >= cell.x - GAP / 2 && px < cell.x + cell.size + GAP / 2 && py >= cell.y - GAP / 2 && py < cell.y + cell.size + GAP / 2));
        });
        $map.addEventListener("pointerleave", () => choose(-1));
        $map.addEventListener("blur", () => choose(-1));
        $map.addEventListener("keydown", evt => {
            const [ dx, dy ] = { ArrowLeft: [ -1, 0 ], ArrowRight: [ 1, 0 ], ArrowUp: [ 0, -1 ], ArrowDown: [ 0, 1 ] }[evt.key] ?? [ ];
            if (dx === undefined || !layout) return;
            evt.preventDefault();

            const from = layout.cells[active] ?? { x: -1e4, y: -1e4, size: 0 };
            let best = active, distance = Infinity;
            for (let i = 0; i < CELLS; i++) {
                const cell = layout.cells[i];
                if (!cell || i === active) continue;

                const x = cell.x - from.x, y = cell.y - from.y, d = Math.hypot(x, y);
                if (active >= 0 && (x * dx + y * dy < 1 || Math.abs(dx ? y : x) > 1)) continue;
                if (d < distance) [ best, distance ] = [ i, d ];
            }
            if (best < 0) return;
            choose(best);
            $status.textContent = `${getName(best)}: ${describe(best)}`;
        });

        const map = { $map, draw, reset: () => { growing.clear(); active = -1; }, release: () => { $canvas.width = $canvas.height = 0; } };

        return map;
    });
    const byElement = new Map(maps.map(map => [ map.$map, map ]));

    const measure = (function () {
        layout = arrange(view, width);
        for (const { $map } of maps) $map.style.height = `${layout.height}px`;
    });
    const drawVisible = (function () { for (const map of visible) map.draw(); });

    new ResizeObserver(([ { contentRect } ]) => {
        if (contentRect.width === 0 || Math.abs(contentRect.width - width) < 0.5) return;
        width = contentRect.width;
        prev = null;
        morph.snap(1);
        if (!theme) readTheme();
        measure();
        drawVisible();
    }).observe(maps[0].$map);

    const fill = (function () {
        if (filling) return;
        filling = true;
        filled = 0;
        let time = 0;
        loop(seconds => {
            if (!layout || visible.size === 0) return filling = maps[0].$map.isConnected;
            time = Math.min(1, time + seconds * 1000 / FILL_TIME);
            filled = 1 - (1 - time) ** 3;
            const { top, bottom } = $content.getBoundingClientRect();
            for (const map of visible) {
                const rect = map.$map.getBoundingClientRect();
                if (time === 1 || rect.bottom > top && rect.top < bottom) map.draw();
            }

            return filling = time < 1 && maps[0].$map.isConnected;
        });
    });
    for (const { $map } of maps) $map.addEventListener("fill", fill);

    const watcher = new IntersectionObserver(entries => {
        for (const { target, isIntersecting } of entries) {
            const map = byElement.get(target);
            if (isIntersecting) {
                visible.add(map);
                if (layout) map.draw();
            } else if (visible.delete(map)) map.release();
        }
    }, { root: $content, rootMargin: MARGIN });
    for (const { $map } of maps) watcher.observe($map);

    return {
        $$maps: maps.map(({ $map }) => $map),
        setView: next => {
            if (next === view || !layout) return;
            view = next;
            prev = layout;
            hideTooltip();
            for (const map of maps) map.reset();
            measure();
            if (isStill()) prev = null;
            else {
                const { top, bottom } = $content.getBoundingClientRect();
                moving = Array.from(visible).filter(({ $map }) => {
                    const rect = $map.getBoundingClientRect();

                    return rect.bottom > top && rect.top < bottom;
                });
                morph.value = 0;
                morph.velocity = 0;
                morph.target = 1;
                if (!morphing) loop(seconds => {
                    morph.step(seconds);
                    const done = Math.abs(1 - morph.value) < 0.002 && Math.abs(morph.velocity) < 0.02;
                    if (done) {
                        morph.snap(1);
                        prev = null;
                    }
                    if (done) drawVisible();
                    else for (const map of moving) map.draw();
                    morphing = !done && maps[0].$map.isConnected;

                    return morphing;
                });
                morphing = true;
            }
            for (const map of prev ? moving : visible) map.draw();
        }
    };
});
