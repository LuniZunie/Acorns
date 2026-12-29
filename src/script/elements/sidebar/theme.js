(function () {
    const KEY = "01a10de6-79a5-70df-81b2-1a234a2038bc-theme";
    const dark = matchMedia("(prefers-color-scheme: dark)");

    const read = (function () {
        try { return localStorage.getItem(KEY); }
        catch { return null; }
    });
    const apply = (function (theme) {
        if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
        else delete document.documentElement.dataset.theme;
    });

    let theme = read();
    apply(theme);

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

    document.addEventListener("DOMContentLoaded", () => {
        update();
        document.querySelector("#theme-button")?.addEventListener("click", async () => {
            theme = isDark() ? "light" : "dark";
            if (theme === (dark.matches ? "dark" : "light")) theme = null;

            try {
                if (theme) localStorage.setItem(KEY, theme);
                else localStorage.removeItem(KEY);
            } catch (err) { console.warn("The theme could not be saved", err); }

            const change = (function () {
                apply(theme);
                update();
                document.dispatchEvent(new CustomEvent("theme-changed"));
            });
            if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return change();

            const { left, top, width, height } = document.querySelector("#theme-button").getBoundingClientRect();
            const x = left + width / 2, y = top + height / 2;
            const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
            try {
                await document.startViewTransition(change).ready;
                document.documentElement.animate(
                    { clipPath: [ `circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)` ] },
                    { duration: 620, easing: "cubic-bezier(0.4, 0, 0.2, 1)", pseudoElement: "::view-transition-new(root)" }
                );
            } catch { }
        });
    });
    dark.addEventListener("change", () => {
        update();
        document.dispatchEvent(new CustomEvent("theme-changed"));
    });
})();
