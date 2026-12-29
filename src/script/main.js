import { $ } from "./helpers/dom/dom.js";

import { getState, onNavigate, pushState, setState } from "./helpers/state/history.js";
import { releaseResults } from "./helpers/storage/object-url-store.js";
import { findReport, getReportKey, loadReport } from "./helpers/storage/report-store.js";
import { setColorSeed } from "./helpers/util/color-seed.js";

import { closePopover } from "./elements/controls/popover.js";
import { initSavedReports } from "./elements/start/saved-reports.js";

import { loadResults, restoreTabs } from "./core/content.js";
import { initEasterEgg } from "./core/easter-egg.js";
import { fillForm, readForm, setFormDisabled, setSitematrix } from "./core/form.js";
import { createLookup, showProgress } from "./core/lookup.js";
import { OAuth } from "./core/oauth.js";

const $screen = $("#input-screen-wrap"), $content = $("#content"), $credits = $("#credits");
const $submit = $("#input-screen-submit"), $actions = $("#input-screen-actions"), $import = $("#import-popup");

let navigation = 0, openKey = null, pushed = false;

const getKey = (function ({ users, projects }) {
    return Array.isArray(users) && Array.isArray(projects) ? getReportKey(users, projects) : null;
});

const showScreen = (function (isReport, instant = false) {
    closePopover();
    $import.close();
    $screen.inert = isReport;
    $content.inert = !isReport;
    $screen.classList.toggle("hidden", isReport);
    $content.classList.toggle("hidden", !isReport);

    if (!instant) return;
    $screen.style.transition = $content.style.transition = "none";
    $content.getBoundingClientRect();
    $screen.style.transition = $content.style.transition = "";
});
const setBusy = (function (busy) {
    setFormDisabled(busy);
    $submit.classList.toggle("hidden", busy);
    $actions.classList.toggle("hidden", !busy);
    $credits.classList.toggle("hidden", busy);
    showProgress(busy);
    saved.setShown(!busy);
});
const showForm = (function () {
    setBusy(false);
    showScreen(false);

    return saved.refresh();
});
const showResults = (function (results, savedAt, saving, instant) {
    openKey = getKey(getState());
    loadResults(results, savedAt, { saving, onRefresh: refresh });
    showScreen(true, instant);
    setBusy(false);
});

const lookup = createLookup(() => oauth.access(), showResults);
const lookUp = (function (isNewEntry) {
    navigation++;
    pushed = isNewEntry;
    if (isNewEntry) {
        const input = readForm();
        setState(input);
        pushState({ submit: true });
    }
    setBusy(true);
    showScreen(false);
    lookup.start(readForm());
});
const refresh = (function () {
    fillForm(getState());
    lookUp(false);
});
const cancel = (function () {
    if (pushed) return history.back();
    lookup.stop();
    if (openKey !== null && openKey === getKey(getState())) return showResultsAgain();
    setState({ submit: undefined });
    showForm();
});

const showResultsAgain = (function () {
    navigation++;
    setBusy(false);
    restoreTabs(getState());
    showScreen(true);
});
const openSaved = (async function (report, isNewEntry) {
    const id = ++navigation;
    let results;
    try { results = await loadReport(report.key); }
    catch (err) { console.warn("The saved report could not be opened", err); }

    if (id !== navigation) return releaseResults(results);
    if (!results) return isNewEntry ? saved.refresh() : lookUp(false);

    if (isNewEntry) {
        const { users, projects } = report;
        setState(readForm());
        pushState({ users, projects, submit: true });
        fillForm(report);
    }
    showResults(results, report.savedAt);
});
const findSaved = (async function (key) {
    if (key === null) return;
    try { return await findReport(key); }
    catch (err) { console.warn("The saved reports could not be read", err); }
});

const navigate = (async function (state) {
    const id = ++navigation, key = getKey(state);
    pushed = false;
    lookup.stop();
    setFormDisabled(false);
    fillForm(state);

    if (!state.submit) return showForm();
    if (key !== null && key === openKey) return showResultsAgain();

    const report = await findSaved(key);
    if (id !== navigation) return;
    if (report) return openSaved(report, false);
    lookUp(false);
});

const saved = initSavedReports(report => openSaved(report, true));

const splitList = (function (text) { return text.split(text.includes("|") ? "|" : ",").filter(Boolean); });
const readLink = (function () {
    const params = new URL(location.href).searchParams;
    if (params.size === 0) return;

    const state = getState(), changes = { submit: undefined };
    if (params.has("seed")) changes.seed = Number.parseInt(params.get("seed"), 10) || 0;
    if (params.has("tab")) changes.tab = params.get("tab");
    if (params.has("data")) changes.data = params.get("data");
    if (params.has("tab") || params.has("layout")) changes.layout = params.get("layout") ?? undefined;

    fillForm({
        users: params.has("users") ? params.getAll("users").flatMap(splitList) : state.users,
        projects: params.has("projects") ? params.getAll("projects").flatMap(splitList) : state.projects
    });
    setState({ ...changes, ...readForm() });
    if (params.has("submit") ? params.get("submit") === "1" : state.submit) pushState({ submit: true });
});

const getOAuth = (async function () {
    const oauth = await new OAuth();
    await oauth.authenticate();

    return oauth;
});
const loadSitematrix = (async function () {
    const url = `${location.origin}/sitematrix`, res = await fetch(url);
    if (!res.ok) throw new Error(`GET ${url} failed: HTTP ${res.status}`);

    return res.json();
});

$("#app-loading-reload").addEventListener("click", () => location.reload());

readLink();
setColorSeed(getState().seed);
fillForm(getState());

let oauth;
try {
    let sitematrix;
    [ oauth, sitematrix ] = await Promise.all([ getOAuth(), loadSitematrix() ]);
    initEasterEgg(oauth);
    setSitematrix(sitematrix);

    $submit.addEventListener("click", () => lookUp(true));
    $("#input-screen-cancel").addEventListener("click", cancel);
    $("#input-screen-retry").addEventListener("click", refresh);
    $("#new-search-button").addEventListener("click", () => {
        pushState({ submit: undefined, data: undefined, layout: undefined });
        navigate(getState());
    });
    onNavigate(navigate);
    $submit.classList.remove("disabled");

    await navigate(getState());
    $("#app-loading-screen").classList.add("hidden");
} catch (err) {
    console.error("Failed to initialize Acorns.", err);
    $(".loading-skeleton").hidden = $("#app-loading-message").hidden = true;
    $("#app-loading-error").hidden = false;
}
