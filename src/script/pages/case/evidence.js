import { $create } from "../../helpers/dom/dom.js";

import Text from "/vendor/text.js";
import { openTab } from "../../helpers/state/navigate.js";
import { glide, swapText } from "../../helpers/dom/motion.js";
import { listenWhile } from "../../helpers/dom/listen.js";
import { seededColor } from "../../helpers/util/color-seed.js";
import { getDiffURL, getPageURL } from "../../helpers/wiki/wiki-urls.js";
import { clearEvidence, formatPinned, getEvidence, isSaved, removeEvidence, setNote, sortEvidence } from "../../helpers/state/evidence.js";

import { copyButton } from "../../elements/controls/copy.js";
import { accountLabel, externalLink, formatTimestamp } from "../../elements/report/report.js";

const CONFIRM_TIMEOUT = 4000;

export const renderEvidence = (function () {
    const $items = $create("div", { className: "evidence-items" });
    const $saved = $create("span", { className: "report-note", role: "status" });

    const updateStatus = (function () {
        const { length } = getEvidence().items;
        $saved.textContent = `${Text.count("item", length)}. ${isSaved()
            ? "Saved in this browser only."
            : "This browser is not saving your evidence. Copy it before you close the page."}`;
    });

    const item = (function (item) {
        const isEdit = item.kind === "edit";

        return $create("article", { className: `evidence-item ${item.kind}`, dataset: { key: item.id }, style: isEdit ? { "--user-color": seededColor(item.name) } : { } }, [
            $create("div", { className: "evidence-item-header" }, [
                isEdit
                    ? $create("div", { className: "evidence-item-meta" }, [
                        accountLabel(item.name),
                        externalLink("report-link", getDiffURL(item.project, item.revid, item.parentid), formatTimestamp(item.timestamp), "View edit")
                    ])
                    : $create("div", { className: "evidence-item-text" }, item.text),
                $create("button", { className: "report-action quiet", type: "button", "aria-label": "Remove from the evidence" }, "Remove", [ [ "click", () => removeEvidence(item.id) ] ])
            ]),
            isEdit
                ? $create("div", { className: "evidence-item-page" }, [
                    externalLink("evidence-item-title", getPageURL(item.project, item.title ?? ""), item.title ?? "Unknown page", "Open page"),
                    $create("span", { className: "report-note" }, item.project)
                ])
                : null,
            isEdit && item.comment ? $create("p", { className: "evidence-item-comment" }, item.comment) : null,
            $create("input", {
                className: "evidence-note",
                type: "text",
                value: item.note ?? "",
                placeholder: "Add a note",
                "aria-label": "Note"
            }, undefined, [ [ "input", $self => {
                setNote(item.id, $self.value);
                updateStatus();
            } ] ])
        ]);
    });

    const update = (function () {
        const { items } = getEvidence();
        glide($items, () => $items.replaceChildren(...(items.length
            ? sortEvidence(items).map(item)
            : [ $create("div", { className: "evidence-empty" }, [
                $create("strong", undefined, "Nothing pinned yet"),
                $create("p", undefined, "Choose Pin next to an edit in Timeline, Shared pages, Links, Summaries or Compare, and it will be collected here.")
            ]) ]
        )));
        updateStatus();
    });
    update();

    let confirming;
    const $clear = $create("button", { className: "report-action quiet", type: "button" }, "Clear all", [ [ "click", $self => {
        clearTimeout(confirming);
        if ($self.dataset.confirming !== "true") {
            $self.dataset.confirming = "true";
            swapText($self, "Remove everything?");
            confirming = setTimeout(() => {
                delete $self.dataset.confirming;
                swapText($self, "Clear all");
            }, CONFIRM_TIMEOUT);
            return;
        }
        delete $self.dataset.confirming;
        swapText($self, "Clear all");
        clearEvidence();
    } ] ]);

    const $page = $create("section", { className: "evidence-page", "aria-label": "Evidence" }, [
        $create("div", { className: "evidence-bar" }, [
            $saved,
            $clear,
            copyButton("Copy as wikitext", formatPinned),
            $create("button", { className: "report-action primary", type: "button" }, "Write a draft", [ [ "click", () => openTab("draft") ] ])
        ]),
        $items
    ]);
    listenWhile($page, "evidence-changed", update);

    return $page;
});
