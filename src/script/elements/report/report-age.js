import { $, $create } from "../../helpers/dom/dom.js";

import { formatAge, formatDate } from "../../helpers/util/age.js";
import { Time } from "../../helpers/util/time.js";

const OLD = Time.days(1);

let timer;

export const renderReportAge = (function (savedAt, { saving, onRefresh }) {
    const $age = $("#report-age");
    const $text = $create("span", { title: `Looked up on ${formatDate(savedAt)}` });
    const $unsaved = $create("span", { className: "report-unsaved", hidden: "" }, "Not saved");

    const update = (function () {
        $text.textContent = `Looked up ${formatAge(savedAt)}`;
        $age.classList.toggle("old", Date.now() - savedAt > OLD);
    });
    update();
    clearInterval(timer);
    timer = setInterval(update, Time.seconds(30));

    $age.replaceChildren($text, $unsaved, $create("button", { className: "accounts-link", type: "button", title: "Look the accounts up again" }, "Refresh", [ [ "click", () => onRefresh() ] ]));

    saving?.catch(err => {
        console.warn("The report could not be saved", err);
        $unsaved.title = err?.name === "QuotaExceededError" ? "The browser is out of storage space" : "The browser could not store this report";
        $unsaved.hidden = false;
    });
});
