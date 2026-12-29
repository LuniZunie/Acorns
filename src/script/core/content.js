import { $, $$, $text } from "../helpers/dom/dom.js";

import { createWorkspace } from "./workspace/workspace.js";

import { animate, enter, jelly } from "../helpers/dom/motion.js";
import { jellyThumb } from "../elements/controls/jelly.js";

import { releaseResults } from "../helpers/storage/object-url-store.js";
import { hidden } from "../helpers/report/accounts.js";
import { clearPreloads, release } from "../helpers/storage/preload.js";
import { openDraft } from "../helpers/state/draft.js";
import { getState } from "../helpers/state/history.js";
import { getEvidence, openEvidence } from "../helpers/state/evidence.js";
import { createTabSkeleton } from "../helpers/dom/skeleton.js";

import { renderAccounts } from "../elements/report/accounts.js";
import { renderReportAge } from "../elements/report/report-age.js";
import { refreshPins } from "../elements/report/pin.js";

import { renderOverview, preloadOverview } from "../pages/summary/overview.js";
import { renderCompare } from "../pages/summary/compare.js";
import { renderEvidence } from "../pages/case/evidence.js";
import { renderDraft } from "../pages/case/draft.js";
import { renderNotepad } from "../pages/case/notepad.js";
import { renderTimecards, preloadTimecards } from "../pages/activity/timecards.js";
import { renderCalendar } from "../pages/activity/calendar/calendar.js";
import { preloadCalendar } from "../pages/activity/calendar/data.js";
import { renderTimeline } from "../pages/activity/timeline/timeline.js";
import { preloadTimeline } from "../pages/activity/timeline/data.js";
import { renderLinks } from "../pages/content/links/links.js";
import { preloadLinks } from "../pages/content/links/data.js";
import { renderInteraction, preloadInteraction } from "../pages/content/interaction.js";
import { renderCrossWiki } from "../pages/status/cross-wiki.js";
import { renderTags, preloadTags } from "../pages/content/tags.js";
import { renderSummaries, preloadSummaries } from "../pages/content/summaries.js";

const preloaders = {
    overview: preloadOverview,
    compare: preloadOverview,
    timecards: preloadTimecards,
    calendar: preloadCalendar,
    timeline: preloadTimeline,
    links: preloadLinks,
    interaction: preloadInteraction,
    tags: preloadTags,
    summaries: preloadSummaries
};

const preloadTab = (function (tab) {
    if (!self.results || workspace.panes().some(({ view }) => view.tab === tab)) return;
    preloaders[tab]?.(self.results).catch(err => console.warn(`Failed to preload tab "${tab}"`, err));
});

const HOVER_INTENT_DELAY = 100;
{
    const $tabs = $("#tabs");
    const tabOf = $el => $el instanceof Element ? $el.closest(".tab-button")?.dataset.tab : undefined;

    let intentTimer;
    const start = (function (tab, delay) {
        clearTimeout(intentTimer);
        if (!tab) return;
        if (delay) intentTimer = setTimeout(() => preloadTab(tab), delay);
        else preloadTab(tab);
    });
    const stop = (function (tab, evt) {
        if (!tab || tabOf(evt.relatedTarget) === tab) return;
        clearTimeout(intentTimer);
        release(tab);
    });

    $tabs.addEventListener("pointerover", evt => { if (evt.pointerType !== "touch") start(tabOf(evt.target), HOVER_INTENT_DELAY); });
    $tabs.addEventListener("pointerout", evt => stop(tabOf(evt.target), evt));
    $tabs.addEventListener("pointerdown", evt => start(tabOf(evt.target), 0));
    $tabs.addEventListener("focusin", evt => start(tabOf(evt.target), HOVER_INTENT_DELAY));
    $tabs.addEventListener("focusout", evt => stop(tabOf(evt.target), evt));
}

const tabs = {
    overview: { render: renderOverview, group: "Summary", label: "Overview", title: "Overview" },
    compare: { render: renderCompare, group: "Summary", label: "Compare", title: "Compare" },
    timeline: { render: renderTimeline, group: "Activity", label: "Timeline", title: "Timeline" },
    calendar: { render: renderCalendar, group: "Activity", label: "Calendar", title: "Calendar" },
    timecards: { render: renderTimecards, hasCanvas: true, group: "Activity", label: "Timecards", title: "Timecards" },
    interaction: { render: renderInteraction, group: "Content", label: "Shared pages", title: "Shared pages" },
    links: { render: renderLinks, hasCanvas: true, group: "Content", label: "Links", title: "Links" },
    summaries: { render: renderSummaries, group: "Content", label: "Summaries", title: "Edit summaries" },
    tags: { render: renderTags, group: "Content", label: "Tags", title: "Tags" },
    crosswiki: { render: renderCrossWiki, group: "Status", label: "Projects and blocks", title: "Projects and blocks" },
    evidence: { render: renderEvidence, group: "Case", label: "Evidence", title: "Evidence" },
    draft: { render: renderDraft, group: "Case", label: "Draft", title: "Draft" },
    notepad: { render: renderNotepad, group: "Case", label: "Notepad", title: "Notepad" }
};

const SKELETON_DELAY = 120;

const renderPane = (async function (pane, refresh) {
    const { $content, view } = pane, { tab } = view, id = pane.loadId = (pane.loadId ?? 0) + 1;
    const isCurrent = (() => id === pane.loadId && !pane.closed);
    const top = refresh ? $content.scrollTop : 0;

    let skeletonTimer;
    const show = (function ($page) {
        clearTimeout(skeletonTimer);
        if (!refresh) $content.scrollTop = 0;
        $content.replaceChildren($page ?? $text(""));
        if (refresh) animate($page, { opacity: [ 0.45, 1 ] }, { duration: 260, easing: "ease-out" });
        else enter($page, $content);
        if (!refresh || tab === "timeline") return;
        $content.scrollTop = top;
        requestAnimationFrame(() => { if (isCurrent()) $content.scrollTop = top; });
    });

    const content = tabs[tab].render($content, self.results, view.data, refresh);

    if (content instanceof Promise) {
        if (!refresh) skeletonTimer = setTimeout(() => {
            const $skeleton = isCurrent() && createTabSkeleton(tab, { accounts: self.results?.length - hidden.size, state: view.data });
            if (!$skeleton) return;
            $content.scrollTop = 0;
            $content.replaceChildren($skeleton);
        }, SKELETON_DELAY);
        try {
            const $page = await content;
            if (isCurrent()) show($page);
        } catch (err) {
            clearTimeout(skeletonTimer);
            if (!isCurrent()) return;
            console.error(`Failed to render tab "${tab}"`, err);
            $content.replaceChildren($text("Internal error"));
        }
    } else show(content);
});

const workspace = createWorkspace($("#workspace"), {
    tabs,
    render: renderPane,
    onChange: tab => {
        for (const $button of $$("#tabs > .tab-button")) {
            const active = $button.dataset.tab === tab;
            $button.classList.toggle("active", active);
            if (active) {
                $button.setAttribute("aria-current", "page");
                $button.scrollIntoView({ block: "nearest", inline: "nearest" });
            } else $button.removeAttribute("aria-current");
        }
    }
});

document.addEventListener("accounts-changed", () => { if (self.results) workspace.refresh(); });
document.addEventListener("theme-changed", () => { if (self.results) workspace.refresh(tab => tabs[tab].hasCanvas); });
document.addEventListener("open-tab", evt => workspace.open(evt.detail.tab, evt.detail.data, true));

for (const $button of $$("#tabs > .tab-button")) {
    const { tab } = $button.dataset;
    $button.addEventListener("click", () => workspace.open(tab, undefined, matchMedia("(max-width: 860px)").matches));
    $button.addEventListener("pointerdown", evt => workspace.dragTab(evt, tab));
}
jellyThumb($("#tabs"), ":scope > .tab-button.active");
$("#layout-button").addEventListener("click", evt => workspace.openLayoutMenu(evt.currentTarget));

const updateEvidenceCount = (function () {
    const { length } = getEvidence().items, $count = $("#evidence-count");
    if ($count.textContent === String(length)) return;
    $count.textContent = String(length);
    $count.hidden = length === 0;
    jelly($count, 0.25);
});
document.addEventListener("evidence-changed", () => {
    updateEvidenceCount();
    refreshPins();
});

export const loadResults = (function (results, savedAt, options) {
    clearPreloads();
    releaseResults(self.results);

    const names = results.map(user => user.name), old = self.results?.map(user => user.name) ?? [ ];
    if (names.length !== old.length || names.some(name => !old.includes(name))) hidden.clear();
    self.results = results;

    openEvidence(names);
    openDraft(results);
    updateEvidenceCount();
    renderAccounts($("#accounts"), results);
    renderReportAge(savedAt, options);
    workspace.start(getState());
});
export const restoreTabs = workspace.restore;
