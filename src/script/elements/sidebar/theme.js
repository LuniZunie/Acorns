(function () {
    const KEY = "01a10de6-79a5-70df-81b2-1a234a2038bc-theme";
    const RING_TIME = 620, FRAME = 32, HOLD = 280, MAX_RINGS = 6;
    const dark = matchMedia("(prefers-color-scheme: dark)"), still = matchMedia("(prefers-reduced-motion: reduce)");

    const read = (function () {
        try { return localStorage.getItem(KEY); }
        catch { return null; }
    });
    const save = (function () {
        try {
            if (theme) localStorage.setItem(KEY, theme);
            else localStorage.removeItem(KEY);
        } catch (err) { console.warn("The theme could not be saved", err); }
    });
    const apply = (function () {
        if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
        else delete document.documentElement.dataset.theme;
    });

    let theme = read(), running = null, shown = null;
    apply();

    const isDark = (function () { return theme === "dark" || theme !== "light" && dark.matches; });
    const update = (function () {
        const $button = document.querySelector("#theme-button");
        if (!$button) return;

        const next = isDark() ? "light" : "dark";
        $button.querySelector("i").className = `fas fa-${next === "dark" ? "moon" : "sun"}`;
        $button.querySelector("span").textContent = next === "dark" ? "Dark" : "Light";
        $button.title = `Switch to the ${next} theme`;
        $button.setAttribute("aria-label", $button.title);
    });
    const change = (function () {
        apply();
        update();
        document.dispatchEvent(new CustomEvent("theme-changed"));
    });

    const play = (function (keyframes, duration) {
        const animation = document.documentElement.animate(keyframes, { duration, fill: "both", pseudoElement: "::view-transition-new(root)" });
        running.animation?.cancel();
        running.animation = animation;

        return animation.finished;
    });
    const getClip = (function (now) {
        const { x, y, radius, rings } = running;
        let path = "";
        for (const start of rings) {
            const t = Math.max(0, Math.min(1, (now - start) / RING_TIME)), r = Math.max(0.01, radius * t * t * (3 - 2 * t));
            path += `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
        }

        return `path(evenodd, "${path}")`;
    });
    const drawRings = (async function () {
        const transition = running, now = performance.now(), duration = transition.rings.at(-1) + RING_TIME - now;
        const n = Math.max(2, Math.ceil(duration / FRAME)), clipPath = new Array(n + 1);
        for (let i = 0; i <= n; i++) clipPath[i] = getClip(now + duration * i / n);

        try { await play({ clipPath }, duration); }
        catch { return; }
        if (running !== transition) return;

        if (transition.rings.length % 2 === 0) {
            change();
            play({ clipPath: [ clipPath[n], clipPath[n] ] }, HOLD).catch(() => { });
        }
        running = null;
    });

    const startRings = (async function ($button) {
        const { left, top, width, height } = $button.getBoundingClientRect(), x = left + width / 2, y = top + height / 2;
        const transition = running = {
            x, y,
            radius: Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)),
            rings: [ performance.now() ],
            isReady: false
        };

        const { style } = document.documentElement, view = shown = document.startViewTransition(change);
        style.cursor = "pointer";
        view.finished.finally(() => { if (shown === view) style.cursor = shown = null; }).catch(() => { });

        try {
            await view.ready;
            const wait = performance.now() - transition.rings[0];
            transition.rings = transition.rings.map(start => start + wait);
            transition.isReady = true;
            drawRings();
        } catch {
            if (running !== transition) return;
            running = null;
            change();
        }
    });
    const addRing = (function () {
        const { rings, isReady } = running, now = performance.now();
        if (isReady)
            while (rings.length > 1 && now - rings[1] >= RING_TIME) rings.splice(0, 2);

        if (rings.length < MAX_RINGS) rings.push(now);
        else rings.pop();
    });
    const toggle = (function (evt) {
        theme = isDark() ? "light" : "dark";
        if (theme === (dark.matches ? "dark" : "light")) theme = null;
        save();

        if (!document.startViewTransition || still.matches) return change();
        if (!running) return void startRings(evt.currentTarget);

        addRing();
        if (running.isReady) drawRings();
    });

    document.addEventListener("DOMContentLoaded", () => {
        update();

        const $button = document.querySelector("#theme-button");
        if (!$button) return;
        $button.addEventListener("click", toggle);

        const isCovered = (function ({ target, clientX: x, clientY: y }) {
            if (target !== document.documentElement || $button.closest("[inert]")) return false;
            const { left, right, top, bottom } = $button.getBoundingClientRect();

            return x >= left && x <= right && y >= top && y <= bottom;
        });
        document.addEventListener("click", evt => { if (isCovered(evt)) $button.click(); });
        document.addEventListener("pointermove", evt => { if (shown) document.documentElement.style.cursor = isCovered(evt) ? "pointer" : ""; });
    });
    dark.addEventListener("change", () => {
        update();
        document.dispatchEvent(new CustomEvent("theme-changed"));
    });
})();
