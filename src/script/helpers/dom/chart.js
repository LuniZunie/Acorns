import { $create } from "./dom.js";

import { FILL_DELAY, FILL_TIME, getSpring, loop } from "./motion.js";

export const getThemeColor = (function (name) { return getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim(); });

const MAX_OVERSHOOT = 0.04;
const fillRing = (function (getChart) {
    const { data } = getChart().data.datasets[0], total = data.reduce((sum, value) => sum + value, 0);
    const over = Math.min(total * MAX_OVERSHOOT, total - data[0]) / data[0];
    let time = -FILL_DELAY / FILL_TIME;
    const draw = (function () {
        const chart = getChart();
        if (!chart) return false;

        const value = Math.min(total, data[0] * getSpring(Math.max(0, time), over));
        chart.data.datasets[0].data = time < 1 ? [ value, total - value ] : data;
        chart.update("none");

        return time < 1;
    });
    if (total === 0 || data[0] === 0) return;
    draw();
    loop(seconds => {
        time += seconds * 1000 / FILL_TIME;

        return draw();
    });
});

export const createChart = (function (config, height = "16rem") {
    const $canvas = $create("canvas");
    let chart = null, waiting = false;
    const fill = (function () { if (config.type === "doughnut") fillRing(() => chart); });

    return $create(
        "div",
        { className: "links-chart", style: { height } },
        [ $canvas ],
        [ [ "fill", () => {
            if (chart) fill();
            else waiting = true;
        } ] ],
        () => {
            chart = new Chart($canvas, {
                ...config,
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    animation: { duration: 0 },
                    transitions: { active: { animation: { duration: 200 } } },
                    color: getThemeColor("text"),
                    font: { family: getComputedStyle(document.body).fontFamily },
                    ...config.options
                }
            });

            if (waiting) fill();

            const observer = new MutationObserver(() => {
                if ($canvas.isConnected) return;
                observer.disconnect();
                chart.destroy();
                chart = null;
            });
            observer.observe(document.body, { childList: true, subtree: true });
        }
    );
});
