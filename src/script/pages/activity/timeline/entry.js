import { $create } from "../../../helpers/dom/dom.js";

import { Time } from "../../../helpers/util/time.js";
import { seededColor } from "../../../helpers/util/color-seed.js";
import { getContributionsURL, getDiffURL, getLogURL, getOrigin, getPageURL } from "../../../helpers/wiki/wiki-urls.js";

import { pinButton } from "../../../elements/report/pin.js";
import { externalLink } from "../../../elements/report/report.js";

const getEntryURL = (function ({ kind, project, revid, parentid, logid }) {
    if (kind === "edit") return getDiffURL(project, revid, parentid);

    return logid === undefined ? null : getLogURL(project, logid);
});

export const timelineEntry = (function (entry) {
    const { name, project, title, kind, label, timestamp, dateTime } = entry, url = getEntryURL(entry), className = "edit-timeline-timestamp";
    const time = `${this.format(timestamp)} UTC`;

    return $create("article", { className: `edit-timeline-entry edit-timeline-entry--${kind}`, dataset: { username: name }, style: { "--user-color": seededColor(name) } }, [
        $create("div", { className: "edit-timeline-meta" }, [
            url ? externalLink(className, url, time, `View ${label}`) : $create("span", { className, title: dateTime }, time),
            externalLink("edit-timeline-username", getContributionsURL(project, name), name, "Open user contributions")
        ]),
        $create("div", { className: "edit-timeline-page-links" }, [
            $create("span", { className: "edit-timeline-kind" }, label),
            externalLink("edit-timeline-project", getOrigin(project), project, "Open project"),
            $create("span", { className: "edit-timeline-project-separator", "aria-hidden": "true" }),
            externalLink("edit-timeline-title", getPageURL(project, title ?? ""), title ?? "Unknown page", "Open page")
        ]),
        kind === "edit" ? pinButton(entry) : null
    ]);
}).bind(new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23", timeZone: "UTC" }));

export const timelineGap = (function (gap) {
    const total = Math.floor(gap / Time.minutes(1)), h = Math.floor(total / 60), m = total % 60;

    return $create("div", { className: "edit-timeline-gap", "aria-hidden": "true" }, [ $create("span", undefined, `${h ? `${h}h` : ""}${h && m ? " " : ""}${m || !h ? `${m}m` : ""}`) ]);
});
