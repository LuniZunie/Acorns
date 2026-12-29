import { $, $create, $text } from "../../helpers/dom/dom.js";

import { deleteReports, listReports } from "../../helpers/storage/report-store.js";
import { formatAge, formatDate } from "../../helpers/util/age.js";
import { glide } from "../../helpers/dom/motion.js";

const numberFormatter = new Intl.NumberFormat("en-US");
const count = (function (n, noun) { return `${numberFormatter.format(n)} ${noun}${n === 1 ? "" : "s"}`; });
const formatSize = (function (bytes) {
    const megabytes = bytes / 1e6;

    return megabytes < 0.1 ? "under 0.1 MB" : `${numberFormatter.format(Number(megabytes.toFixed(megabytes < 10 ? 1 : 0)))} MB`;
});

const NAMES = 3, CONFIRM = 3000;

const confirmButton = (function (attributes, $$content, question, action) {
    let timer;
    const reset = (function ($self) {
        clearTimeout(timer);
        timer = undefined;
        $self.classList.remove("asking");
        $self.replaceChildren(...$$content);
    });

    return $create("button", { type: "button", ...attributes }, $$content, [
        [ "click", $self => {
            if (timer !== undefined) {
                reset($self);
                return action();
            }
            $self.classList.add("asking");
            $self.textContent = question;
            timer = setTimeout(reset, CONFIRM, $self);
        } ],
        [ "blur", $self => { if (timer !== undefined) reset($self); } ]
    ]);
});

export const initSavedReports = (function (onOpen) {
    const $section = $("#saved-reports"), $list = $(".saved-list", $section), $header = $(".saved-header", $section);
    let reports = [ ];

    const deleteSaved = (async function (keys) {
        try { await deleteReports(keys); }
        catch (err) { console.error("The saved report could not be deleted", err); }
        await refresh();
    });
    const row = (function (report) {
        const { key, users, projects, accounts, edits, size, savedAt } = report;
        const names = users.slice(0, NAMES).join(", "), more = users.length - NAMES;

        return $create("li", { className: "saved-item", dataset: { key } }, [
            $create("button", { className: "saved-open", type: "button", title: `${users.join(", ")}\nSaved ${formatDate(savedAt)}, ${formatSize(size)}` }, [
                $create("span", { className: "saved-names" }, [
                    $create("span", undefined, names),
                    more > 0 ? $create("span", { className: "saved-more" }, `+${more}`) : null
                ]),
                $create("span", { className: "saved-details" }, [
                    count(accounts, "account"), count(edits, "edit"),
                    projects.join() === "*" ? null : projects.join(", "),
                    formatAge(savedAt)
                ].filter(Boolean).join(" · "))
            ], [ [ "click", () => onOpen(report) ] ]),
            confirmButton(
                { className: "saved-delete", "aria-label": `Delete the saved report of ${names}`, title: "Delete" },
                [ $create("i", { className: "fas fa-trash-can", "aria-hidden": "true" }) ], "Delete?", () => deleteSaved([ key ])
            )
        ]);
    });

    const $deleteAll = confirmButton({ className: "saved-delete-all" }, [ $text("Delete all") ], "Delete all?", () => deleteSaved(reports.map(({ key }) => key)));
    $header.append($deleteAll);

    const refresh = (async function () {
        try { reports = await listReports(); }
        catch (err) {
            console.warn("The saved reports could not be read", err);
            reports = [ ];
        }
        glide($list, () => $list.replaceChildren(...reports.map(row)));
        $section.hidden = reports.length === 0;
        $deleteAll.hidden = reports.length < 2;
    });

    return {
        refresh,
        setShown: shown => {
            $section.inert = !shown;
            $section.classList.toggle("away", !shown);
        }
    };
});
