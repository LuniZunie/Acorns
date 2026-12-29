import { $, $$, $create } from "../../helpers/dom/dom.js";

import { glide } from "../../helpers/dom/motion.js";
import { listenWhile } from "../../helpers/dom/listen.js";
import { seededColor } from "../../helpers/util/color-seed.js";
import { formatPinned, getEvidence } from "../../helpers/state/evidence.js";
import {
    KINDS, NOTES, TEMPLATES, changeDraft, formatDraft, getCandidates, getDraft, getListed, getStatus, getStatuses, isDraftSaved
} from "../../helpers/state/draft.js";

import { createSwitch } from "../../elements/controls/jelly.js";
import { select } from "../../elements/controls/select.js";
import { copyButton } from "../../elements/controls/copy.js";
import { externalLink, note, toggle } from "../../elements/report/report.js";

const REASONING = {
    report: [ "Evidence", "Explain why these accounts are the same person, with diffs" ],
    comment: [ "Comment", "Write your comment" ],
    lock: [ "Reason", "Why these accounts should be locked everywhere" ]
};

const field = (function (key, label, $$children, $aside) {
    return $create("div", { className: "draft-field", dataset: { key } }, [
        $create("div", { className: "draft-field-header" }, [ $create("h3", undefined, label), $aside ]),
        ...$$children
    ]);
});

const accountsTitle = (function (kind, listed, total) { return `${kind === "report" ? "Suspected accounts" : "Accounts to lock"} (${listed} of ${total})`; });

export const renderDraft = (function () {
    const $form = $create("div", { className: "draft-form" });
    const $format = $create("div", { className: "draft-output-header" });
    const $blocks = $create("div", { className: "draft-blocks" });
    const $output = $create("div", { className: "draft-output" }, [ $format, $blocks ]);

    let own = false;
    const change = (function (changes, redraw = false) {
        own = true;
        changeDraft(changes);
        own = false;
        if (redraw) glide($form, drawForm, { ghosts: false });
        if ("reasoning" in changes) drawOutput();
        else glide($blocks, drawOutput, { ghosts: false });
    });

    const $reasoning = $create("textarea", { className: "draft-reasoning", rows: 12 }, "", [ [ "input", $self => change({ reasoning: $self.value }) ] ]);
    const insert = (function (text, ownLine = false) {
        const { selectionStart: start, selectionEnd: end, value } = $reasoning;
        const before = value.slice(0, start), after = value.slice(end);
        const lead = ownLine && before && !before.endsWith("\n") ? "\n" : !ownLine && /\S$/.test(before) ? " " : "";
        const trail = ownLine && after && !after.startsWith("\n") ? "\n" : "";
        $reasoning.value = `${before}${lead}${text}${trail}${after}`;
        $reasoning.focus();
        $reasoning.selectionStart = $reasoning.selectionEnd = start + lead.length + text.length;
        change({ reasoning: $reasoning.value });
    });

    let $kinds, drawnFormat;
    const drawForm = (function () {
        $kinds ??= toggle(KINDS, getDraft().kind, kind => change({ kind }, true));
        const $$kinds = $$("button", $kinds), len = $$kinds.length;
        for (let i = 0; i < len; i++) $$kinds[i].setAttribute("aria-pressed", String(KINDS[i][0] === getDraft().kind));
        const $focused = $kinds.contains(document.activeElement) ? document.activeElement : null;
        if (drawnFormat !== getDraft().spihelper) $format.replaceChildren(
            toggle(
                [ [ false, "Without spihelper", "Wikitext to paste into the page yourself" ], [ true, "With spihelper", "Text to paste into the fields of the script" ] ],
                getDraft().spihelper,
                spihelper => {
                    drawnFormat = spihelper;
                    change({ spihelper });
                }
            ),
            $create("span")
        );
        drawnFormat = getDraft().spihelper;

        const draft = getDraft(), { kind, master, names } = draft;
        const candidates = getCandidates(draft), listed = new Set(getListed(draft));
        const [ reasoningLabel, placeholder ] = REASONING[kind];
        $reasoning.placeholder = placeholder;
        $reasoning.setAttribute("aria-label", reasoningLabel);
        if ($reasoning.value !== draft.reasoning) $reasoning.value = draft.reasoning;

        const $pinned = $create("button", { className: "report-action", type: "button" }, "", [ [ "click", () => {
            const pinned = formatPinned();
            if (pinned) insert(pinned, true);
        } ] ]);
        const updatePinned = (function () {
            const { length } = getEvidence().items;
            $pinned.textContent = length ? `Insert evidence (${length})` : "No evidence pinned";
            $pinned.disabled = length === 0;
        });
        updatePinned();
        listenWhile($pinned, "evidence-changed", updatePinned);

        $form.replaceChildren(...[
            field("kind", "What are you writing?", [ $kinds ]),
            field("case", "Case", [ select({
                label: "Case",
                value: master,
                custom: true,
                options: names.map(name => ({ value: name, label: name, color: seededColor(name) })),
                onChange: master => change({ master }, true)
            }) ]),
            kind === "comment" ? null : field(
                "accounts",
                accountsTitle(kind, listed.size, candidates.length),
                [
                    candidates.length
                        ? $create("div", { className: "draft-accounts" }, candidates.map(name => $create(
                            "button",
                            { className: "draft-account", type: "button", "aria-pressed": String(listed.has(name)), style: { "--user-color": seededColor(name) } },
                            name,
                            [ [ "click", () => {
                                const { excluded } = getDraft();
                                change({ excluded: excluded.includes(name) ? excluded.filter(other => other !== name) : [ ...excluded, name ] });
                                updateAccounts();
                            } ] ]
                        )))
                        : note("Look up another account to list it here."),
                    kind === "lock" ? createSwitch("Hide the account names", draft.hideNames, hideNames => change({ hideNames })) : null
                ],
                candidates.length > 1 ? $create("button", { className: "accounts-link", type: "button" }, listed.size === candidates.length ? "Select none" : "Select all", [
                    [ "click", () => {
                        const draft = getDraft();
                        change({ excluded: getListed(draft).length === candidates.length ? candidates : [ ] });
                        updateAccounts();
                    } ]
                ]) : null
            ),
            kind === "lock" ? null : field("action", "Action", [ $create("div", { className: "draft-row" }, [
                select({
                    label: "Action",
                    value: getStatus(draft).value,
                    options: getStatuses(kind).map(({ value, label, group, hint }) => ({ value, label: value || kind === "comment" ? label : "Report only", group, hint })),
                    onChange: status => change({ status })
                }),
                kind === "comment" ? select({ label: "Note", value: draft.note, options: NOTES, onChange: note => change({ note }) }) : null
            ]) ]),
            field("reasoning", reasoningLabel, [
                $reasoning,
                $create("div", { className: "draft-row" }, [
                    $pinned,
                    kind === "comment" ? select({ label: "Insert template", resetLabel: "Insert template", options: TEMPLATES, onChange: template => insert(template) }) : null
                ])
            ])
        ].filter(Boolean));
        $focused?.focus({ preventScroll: true });
    });

    const updateAccounts = (function () {
        const draft = getDraft(), candidates = getCandidates(draft), listed = getListed(draft);
        const $field = $('[data-key="accounts"]', $form);
        if (!$field) return;
        $("h3", $field).textContent = accountsTitle(draft.kind, listed.length, candidates.length);
        const $$accounts = $$(".draft-account", $field), len = $$accounts.length;
        for (let i = 0; i < len; i++) $$accounts[i].setAttribute("aria-pressed", String(listed.includes(candidates[i])));
        const $all = $(".accounts-link", $field);
        if ($all) $all.textContent = listed.length === candidates.length ? "Select none" : "Select all";
    });

    const drawOutput = (function () {
        const draft = getDraft(), { problems, page, blocks } = formatDraft(draft);
        $format.lastElementChild.replaceWith(externalLink("report-link", page.url, page.title, "Open page"));
        $blocks.replaceChildren(
            ...problems.map(problem => $create("p", { className: "draft-problem" }, problem)),
            ...blocks.map(({ label, help, text }, i) => $create("section", { className: "draft-block", dataset: { key: label } }, [
                $create("div", { className: "draft-field-header" }, [
                    $create("h3", undefined, blocks.length > 1 ? `${i + 1}. ${label}` : label),
                    text ? copyButton("Copy", () => text, "primary") : null
                ]),
                $create("p", { className: "report-note" }, help),
                text ? $create("pre", { className: "draft-text", tabIndex: 0 }, text) : null
            ])),
            note(isDraftSaved() ? "Saved in this browser only." : "This browser is not saving your draft. Copy it before you close the page.")
        );
    });

    drawForm();
    drawOutput();
    const $page = $create("section", { className: "draft-page", "aria-label": "Draft" }, [ $form, $output ]);
    listenWhile($page, "draft-changed", () => {
        if (own) return;
        drawForm();
        drawOutput();
    });

    return $page;
});
