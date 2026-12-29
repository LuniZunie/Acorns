import { Storage } from "../storage/storage.js";

export const KINDS = [
    [ "report", "New report" ],
    [ "comment", "Case comment" ],
    [ "lock", "Global lock" ]
];

const STATUSES = [
    { value: "", label: "No change", report: true },
    { value: "open", label: "Open", report: true },
    { value: "closed", label: "Close", hint: "Clerks and admins", report: true },
    { value: "reopen", label: "Reopen", status: "open", template: "reopen" },
    { value: "CUrequest", label: "Request CheckUser", group: "CheckUser", report: true, template: "CURequest" },
    { value: "selfendorse", label: "Request and self-endorse", hint: "Clerks", group: "CheckUser", status: "endorse", report: true, template: "Requestandendorse" },
    { value: "endorse", label: "Endorse for CheckUser attention", hint: "Clerks", group: "CheckUser", template: "Endorse" },
    { value: "decline", label: "Decline CheckUser", hint: "Clerks", group: "CheckUser", template: "Decline" },
    { value: "relist", label: "Relist for another check", hint: "Clerks", group: "CheckUser", template: "relisted" },
    { value: "cuendorse", label: "Endorse as a CheckUser", hint: "CheckUsers", group: "CheckUser", template: "cu-endorsed" },
    { value: "cudecline", label: "Decline as a CheckUser", hint: "CheckUsers", group: "CheckUser", template: "Cudecline" },
    { value: "checked", label: "Mark as checked", hint: "CheckUsers", group: "CheckUser", report: true },
    { value: "inprogress", label: "In progress", hint: "Clerks", group: "Clerking", report: true, template: "Inprogress" },
    { value: "moreinfo", label: "Request more information", hint: "Clerks", group: "Clerking", report: true, template: "moreinfo" },
    { value: "cumoreinfo", label: "Request more information for CheckUser", hint: "Clerks", group: "Clerking", template: "moreinfo" },
    { value: "hold", label: "Place case on hold", group: "Clerking", hint: "Clerks", report: true, template: "onhold" },
    { value: "cuhold", label: "Place case on CU hold", hint: "CheckUsers", group: "Clerking", report: true, template: "onhold" },
    { value: "clerk", label: "Request clerk action", group: "Deferral", report: true, template: "Clerk Request" },
    { value: "admin", label: "Request admin action", hint: "Clerks and admins", group: "Deferral", report: true, template: "awaitingadmin" }
];

export const NOTES = [
    { value: "", label: "No note template" },
    { value: "takenote", label: "Note" },
    { value: "clerknote", label: "Clerk note", hint: "Clerks" },
    { value: "adminnote", label: "Administrator note", hint: "Admins" },
    { value: "cunote", label: "CheckUser note", hint: "CheckUsers" }
];

const templates = (function (group, items) { return items.map(([ value, label ]) => ({ value, label, group })); });
export const TEMPLATES = [
    ...templates("Behavior", [ [ "{{duck}}", "Duck" ], [ "{{megaphone duck}}", "Megaphone duck" ], [ "{{subst:DiffsNeeded|moreinfo}}", "Diffs needed" ] ]),
    ...templates("Actions taken", [
        [ "{{IPblock}}", "IP blocked" ], [ "{{bnt}}", "Blocked and tagged" ], [ "{{bwt}}", "Blocked without tags" ], [ "{{sblock}}", "Blocked, awaiting tags" ],
        [ "{{btc}}", "Blocked, tagged, closed" ], [ "{{Action and close}}", "Requested actions completed, closing" ],
        [ "{{Closing without action}}", "Closing without action" ], [ "{{GlobalLocksRequested}}", "Locks requested" ], [ "{{Decline-IP}}", "IP check declined" ]
    ]),
    ...templates("CheckUser results", [
        [ "{{confirmed}}", "Confirmed" ], [ "{{confirmed-nc}}", "Confirmed, no comment for IPs" ], [ "{{tallyho}}", "Indistinguishable" ],
        [ "{{highly likely}}", "Highly likely" ], [ "{{likely}}", "Likely" ], [ "{{possilikely}}", "Possilikely" ], [ "{{possible}}", "Possible" ],
        [ "{{unlikely}}", "Unlikely" ], [ "{{unrelated}}", "Unrelated" ], [ "{{inconclusive}}", "Inconclusive" ], [ "{{IPstale}}", "Stale" ],
        [ "{{behav}}", "Needs behavioral evaluation" ], [ "{{nosleepers}}", "No sleepers" ], [ "{{ncip}}", "No comment for IPs" ], [ "{{ncta}}", "No comment for temporary accounts" ]
    ])
];

let key = null, draft = null, saved = true;

const readLegacyNotes = (function (names) {
    try { return String(JSON.parse(Storage.getItem(`evidence-${names.toSorted().join("|")}`))?.notes ?? ""); }
    catch { return ""; }
});

export const openDraft = (function (users) {
    const names = users.map(user => user.name);
    key = `draft-${names.toSorted().join("|")}`;

    const registered = (user => new Date(user.registration?.timestamp ?? NaN).getTime() || Infinity);
    const oldest = users.reduce((a, b) => registered(b) < registered(a) ? b : a);
    const defaults = { kind: "report", master: oldest.name, excluded: [ ], status: "", note: "", hideNames: false, spihelper: false, reasoning: readLegacyNotes(names) };

    let stored;
    try { stored = JSON.parse(Storage.getItem(key)); }
    catch (err) { console.warn("The saved draft could not be read", err); }

    draft = { ...defaults, ...(stored && typeof stored === "object" ? stored : { }) };
    if (!Array.isArray(draft.excluded)) draft.excluded = [ ];
    draft.names = names;
});
export const getDraft = (function () { return draft; });
export const isDraftSaved = (function () { return saved; });
export const changeDraft = (function (changes) {
    Object.assign(draft, changes);
    try {
        const { names, ...stored } = draft;
        Storage.setItem(key, JSON.stringify(stored));
        saved = true;
    } catch (err) {
        console.warn("The draft could not be saved", err);
        saved = false;
    }
    document.dispatchEvent(new CustomEvent("draft-changed"));
});

export const getStatuses = (function (kind) { return kind === "report" ? STATUSES.filter(status => status.report) : STATUSES; });
export const getStatus = (function ({ kind, status }) { return getStatuses(kind).find(({ value }) => value === status) ?? STATUSES[0]; });

export const getCandidates = (function ({ kind, master, names }) { return kind === "report" ? names.filter(name => name !== master) : names; });
export const getListed = (function (draft) { return getCandidates(draft).filter(name => !draft.excluded.includes(name)); });

const getCaseTitle = (function (master) { return `Wikipedia:Sockpuppet investigations/${master}`; });

const isUnlockable = (function (name) { return /^\d{1,3}(\.\d{1,3}){3}$/.test(name) || /^[\da-f]{0,4}(:[\da-f]{0,4}){2,7}$/i.test(name) || /^~\d{4}-/.test(name); });

const escapePipes = (function (text) {
    let depth = 0, ret = "";
    for (let i = 0; i < text.length; i++) {
        const pair = text.slice(i, i + 2);
        if (pair === "{{" || pair === "[[") { depth++; ret += pair; i++; }
        else if (pair === "}}" || pair === "]]") { depth = Math.max(0, depth - 1); ret += pair; i++; }
        else ret += text[i] === "|" && depth === 0 ? "{{!}}" : text[i];
    }

    return ret;
});
const isBalanced = (function (text) {
    let depth = 0;
    for (const [ token ] of text.matchAll(/\{\{|\}\}/g)) if ((depth += token === "{{" ? 1 : -1) < 0) return false;

    return depth === 0;
});
const stripSignature = (function (text) { return text.replace(/\s*(?<!~)~{3,5}(?!~)\s*$/, "").trim(); });

const formatComment = (function (draft, reasoning) {
    const { template } = getStatus(draft), body = reasoning.replace(/^\s*\*\s*/, "");
    const start = [ template ? `{{${template}}}` : "", draft.note ? `{{${draft.note}}}` : "" ].filter(Boolean);

    return start.length || body ? `* ${[ start.join(" "), body ].filter(Boolean).join(template && body ? " – " : " ")}` : "";
});

const formatLock = (function ({ master, hideNames }, targets, reasoning) {
    const account = `[[Special:CentralAuth/${master}|${master}]]`;
    const socks = targets.filter(name => name !== master).length;
    let heading;
    if (hideNames) heading = targets.length > 1 ? `${targets.length} sockpuppets` : "a sockpuppet";
    else if (socks === 0) heading = account;
    else if (socks < targets.length) heading = socks > 1 ? `${account} and ${socks} socks` : `${account} and their sock`;
    else heading = socks > 1 ? `${socks} ${account} socks` : `${account} sock`;

    const list = targets.length === 1
        ? `* {{LockHide|1=${targets[0]}${hideNames ? "|hidename=1" : ""}}}`
        : `{{MultiLock|${targets.map((name, i) => `${i + 1}=${name}`).join("|")}${hideNames ? "|hidename=1" : ""}}}`;
    const comment = reasoning.replace(/\.+$/, "");

    return [
        `=== Global lock for ${heading} ===`,
        "{{status}}",
        list,
        `${targets.length > 1 ? "Sockpuppets" : "Sockpuppet"} found in enwiki sockpuppet investigation, see [[:w:en:${getCaseTitle(master)}]].${comment ? ` ${comment}.` : ""} ~~~~`
    ].join("\n");
});

export const formatDraft = (function (draft) {
    const { kind, master, spihelper } = draft;
    const reasoning = stripSignature(draft.reasoning), status = getStatus(draft), listed = getListed(draft);
    const problems = [ ];
    if (!isBalanced(reasoning)) problems.push("The reasoning has a “{{” or “}}” without its other half.");
    if (!master.trim()) problems.push("Choose the account the case is named after.");

    const page = kind === "lock" && !spihelper
        ? { title: "Steward requests/Global", url: "https://meta.wikimedia.org/wiki/Steward_requests/Global" }
        : { title: getCaseTitle(master), url: `https://en.wikipedia.org/wiki/${encodeURIComponent(getCaseTitle(master).replaceAll(" ", "_")).replaceAll("%3A", ":").replaceAll("%2F", "/")}` };

    if (kind === "report") {
        if (listed.length === 0) problems.push("Choose at least one suspected account.");
        if (!reasoning) problems.push("Add your evidence.");
        const evidence = escapePipes(reasoning);

        if (!spihelper) return { problems, page, blocks: [ {
            label: "Report",
            help: "Add this at the bottom of the case page. The template signs it for you.",
            text: `{{subst:SPI report|${listed.map((name, i) => `${i + 1}=${name}`).join("|")}|evidence=${evidence}${status.value ? `|status=${status.status ?? status.value}` : ""}}}`
        } ] };
        return { problems, page, blocks: [
            { label: "Accounts", help: "In spihelper, choose “File new report” and list these accounts.", text: listed.join("\n") },
            { label: "Evidence", help: "Paste this into the Evidence field. The report is signed for you.", text: evidence },
            ...(status.value ? [ { label: "Status", help: `Set the status to “${status.label}”.` } ] : [ ])
        ] };
    }

    if (kind === "comment") {
        const comment = formatComment(draft, reasoning);
        if (!comment) problems.push("Write a comment, or choose a status.");
        return { problems, page, blocks: spihelper
            ? [
                ...(status.value ? [ { label: "Case status", help: `Turn on Case Status and choose “${status.label}”. Do this before you paste the comment.` } ] : [ ]),
                { label: "Comment", help: "Turn on Comment and replace what is in the box with this. spihelper signs it.", text: comment }
            ]
            : [
                ...(status.value ? [ { label: "Case status", help: "Replace the case status template at the top of the section with this.", text: `{{SPI case status|${status.status ?? status.value}}}` } ] : [ ]),
                { label: "Comment", help: "Add this at the end of the section, above the line that says comments go above it.", text: comment && `${comment} ~~~~` }
            ] };
    }

    const targets = listed.filter(name => !isUnlockable(name)), skipped = listed.filter(isUnlockable);
    if (targets.length === 0) problems.push("Choose at least one account that can be locked.");
    if (skipped.length) problems.push(`IP addresses and temporary accounts can't be locked, so these are left out: ${skipped.join(", ")}.`);

    return { problems, page, blocks: spihelper
        ? [
            { label: "Accounts", help: `In spihelper, open Block/Tag Socks and tick Lock for these accounts.${draft.hideNames ? " Also turn on the option to hide their names." : ""}`, text: targets.join("\n") },
            { label: "Lock comment", help: "Paste this when spihelper asks for a comment for the lock request.", text: reasoning }
        ]
        : [ {
            label: "Lock request",
            help: "Add this at the end of the section for global lock requests, above “See also”.",
            text: targets.length ? formatLock(draft, targets, reasoning) : ""
        } ] };
});
