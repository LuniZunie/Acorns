import { $, $$, $create } from "../../helpers/dom/dom.js";

import Text from "/vendor/text.js";
import { normalizeUser } from "../../helpers/wiki/normalize-user.js";
import { parseSPIPage, fetchWikitext, getSPISections } from "../../helpers/wiki/parse-spi.js";

const EMPTY_LABEL = "Load a page first";

export const initImport = (function ($users) {
    const $open = $("#import-open"), $popup = $("#import-popup"), $page = $("#import-page"), $load = $("#import-load");
    const $section = $("#import-section"), $list = $("#import-sections"), $status = $("#import-status");
    const $select = $section.parentElement;

    let sections = [ ], controller = null;

    const setStatus = (function (text = "", type = "") {
        $status.textContent = text;
        $status.className = type;
    });
    const setLoading = (function (loading) {
        $popup.classList.toggle("loading", loading);
        $load.disabled = $page.disabled = loading;
    });

    const toggleList = (function (open) {
        if (open && ($section.disabled || !$list.childElementCount)) return;
        $list.hidden = !open;
        $select.classList.toggle("open", open);
        $section.setAttribute("aria-expanded", String(open));
    });
    const moveFocus = (function (step) {
        const $$options = Array.from($$("button:not(:disabled)", $list)), len = $$options.length;
        if (!len) return;

        const i = $$options.indexOf(document.activeElement);
        $$options[i === -1 ? (step > 0 ? 0 : len - 1) : (i + step + len) % len].focus();
    });

    const resetSections = (function (label) {
        sections = [ ];
        $list.replaceChildren();
        toggleList(false);
        $section.textContent = label;
        $section.disabled = true;
    });

    const open = (function () {
        $page.value = "";
        resetSections(EMPTY_LABEL);
        setStatus();
        $popup.showModal();
        $page.focus();
    });

    const importSection = (function ({ users }) {
        toggleList(false);

        const existing = new Set($users.values());
        let n = 0;
        for (const user of users) {
            const name = normalizeUser(user);
            if (!name || existing.has(name)) continue;
            $users.add([ name ]);
            n++;
        }

        if (n) $popup.close();
        else setStatus("Those accounts are already in the user list.", "error");
    });

    const showSections = (function () {
        const totals = new Map(), seen = new Map();
        for (const { title } of sections) totals.set(title, (totals.get(title) ?? 0) + 1);

        $section.textContent = "Select a date section…";
        $section.disabled = false;
        $list.replaceChildren(...sections.map(section => {
            const { title, users } = section, total = totals.get(title), i = (seen.get(title) ?? 0) + 1;
            seen.set(title, i);

            const name = total > 1 ? `${title} (${i} of ${total})` : title;
            const count = users.length ? Text.count("account", users.length) : "no accounts";

            return $create("button", { type: "button", role: "option", title: `${name} (${count})`, ...(users.length ? { } : { disabled: "" }) }, [
                $create("span", { className: "section-name" }, name),
                $create("span", { className: "section-count" }, count)
            ], [ [ "click", () => importSection(section) ] ]);
        }));
    });

    const openLinked = (function (target) {
        const wanted = target.toLowerCase();
        const section = sections.find(({ anchor }) => anchor.toLowerCase() === wanted) ?? sections.find(({ title }) => title.toLowerCase() === wanted);
        if (section?.users.length) return importSection(section);

        setStatus(section ? `"${section.title}" has no listed accounts. Choose another section.` : `Section "${target}" wasn't found. Choose one below.`, "error");
        $section.focus();
    });

    const load = (async function () {
        let target;
        try { target = parseSPIPage($page.value); }
        catch (err) { return setStatus(err.message, "error"); }

        controller?.abort();
        controller = new AbortController();
        const { signal } = controller;

        resetSections("Loading…");
        setStatus();
        setLoading(true);

        try {
            const found = getSPISections(await fetchWikitext(target, signal));
            setLoading(false);
            if (found.length === 0) {
                resetSections("No date sections found");
                return setStatus("No level 3 date sections were found on that page.", "error");
            }

            sections = found;
            showSections();
            if (target.section) return openLinked(target.section);

            $section.focus();
            setStatus(`Found ${Text.count("section", found.length)}.`, "success");
        } catch (err) {
            if (err.name === "AbortError") return;
            setLoading(false);
            resetSections(EMPTY_LABEL);
            setStatus(err.message, "error");
        }
    });

    $open.addEventListener("click", open);
    $("#import-close").addEventListener("click", () => $popup.close());
    $load.addEventListener("click", load);
    $page.addEventListener("keydown", evt => {
        if (evt.key !== "Enter") return;
        evt.preventDefault();
        load();
    });
    $page.addEventListener("input", () => {
        if (!sections.length) return;
        resetSections(EMPTY_LABEL);
        setStatus();
    });

    $section.addEventListener("click", () => toggleList($list.hidden));
    $select.addEventListener("keydown", evt => {
        switch (evt.key) {
            case "ArrowDown":
            case "ArrowUp": {
                evt.preventDefault();
                toggleList(true);
                moveFocus(evt.key === "ArrowDown" ? 1 : -1);
            } break;
            case "Escape": {
                if ($list.hidden) return;
                evt.preventDefault();
                toggleList(false);
                $section.focus();
            } break;
        }
    });

    $popup.addEventListener("click", evt => {
        if (!$select.contains(evt.target)) toggleList(false);
        if (evt.target !== $popup) return;

        const { left, right, top, bottom } = $popup.getBoundingClientRect(), { clientX: x, clientY: y } = evt;
        if (x < left || x > right || y < top || y > bottom) $popup.close();
    });
    $popup.addEventListener("close", () => {
        controller?.abort();
        controller = null;
        setLoading(false);
        $open.focus();
    });

    resetSections(EMPTY_LABEL);

    return {
        enable: () => { $open.disabled = false; },
        disable: () => { $open.disabled = true; }
    };
});
