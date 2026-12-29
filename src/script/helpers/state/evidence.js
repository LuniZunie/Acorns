import { Storage } from "../storage/storage.js";
import { getPageURL, getDiffURL } from "../wiki/wiki-urls.js";

let key = null, evidence = { items: [ ] }, saved = true;

const read = (function () {
    try {
        const { items } = JSON.parse(Storage.getItem(key)) ?? { };
        return { items: Array.isArray(items) ? items : [ ] };
    } catch (err) {
        console.warn("The saved evidence could not be read", err);
        return { items: [ ] };
    }
});
const save = (function () {
    try {
        if (evidence.items.length) Storage.setItem(key, JSON.stringify(evidence));
        else Storage.removeItem(key);
        saved = true;
    } catch (err) {
        console.warn("The evidence could not be saved", err);
        saved = false;
    }
});
const changed = (function () {
    save();
    document.dispatchEvent(new CustomEvent("evidence-changed"));
});

export const openEvidence = (function (names) {
    key = `evidence-${names.toSorted().join("|")}`;
    evidence = read();
});
export const getEvidence = (function () { return evidence; });
export const isSaved = (function () { return saved; });

export const getEditId = (function (edit) { return `${edit.project}:${edit.revid}`; });
export const isPinned = (function (id) { return evidence.items.some(item => item.id === id); });

export const togglePin = (function ({ name, project, title, revid, parentid, timestamp, comment }) {
    const id = getEditId({ project, revid });
    if (isPinned(id)) return removeEvidence(id);
    evidence.items.push({ id, kind: "edit", name, project, title, revid, parentid, timestamp, comment, note: "" });
    changed();
});
export const addFinding = (function (id, text) {
    const existing = evidence.items.find(item => item.id === id);
    if (existing) existing.text = text;
    else evidence.items.push({ id, kind: "finding", text, note: "" });
    changed();
});
export const removeEvidence = (function (id) {
    evidence.items = evidence.items.filter(item => item.id !== id);
    changed();
});
export const clearEvidence = (function () {
    evidence = { items: [ ] };
    changed();
});

export const setNote = (function (id, note) {
    const item = evidence.items.find(item => item.id === id);
    if (item) item.note = note;
    save();
});
export const sortEvidence = (function (items) {
    return items.toSorted((a, b) =>
        (a.kind === "edit") - (b.kind === "edit") ||
        (a.kind === "edit" ? new Date(a.timestamp) - new Date(b.timestamp) || 0 : 0)
    );
});

const line = (function (text) { return String(text ?? "").replace(/\s+/g, " ").trim(); });
const escape = (function (text) { return text.replace(/[<>{}[\]|]|&(?=#?\w+;)|'(?=')|(?<=')'|~(?=~~)|_(?=_)|:(?=\/\/)/g, character => `&#${character.charCodeAt(0)};`); });
const formatItem = (function (item) {
    const note = line(item.note);
    if (item.kind === "finding") return `* ${escape(line(item.text))}${note ? ` ${note}` : ""}`;

    const date = new Date(item.timestamp);
    const time = Number.isNaN(date.getTime()) ? "Edit" : `${this.timeFormatter.format(date)}, ${this.dateFormatter.format(date)}`;

    return `* {{Plain link|url=${getDiffURL(item.project, item.revid, item.parentid)}|name=${time}}} by {{noping|1=${escape(item.name)}}}${item.title ? ` on {{Plain link|url=${getPageURL(item.project, item.title)}|name=${escape(item.title)}}}` : ""}${note ? `: ${note}` : ""}`;
}).bind({
    dateFormatter: new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }),
    timeFormatter: new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" })
});
export const formatPinned = (function () { return sortEvidence(evidence.items).map(formatItem).join("\n"); });
