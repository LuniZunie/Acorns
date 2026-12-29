import { $create } from "../../helpers/dom/dom.js";

import Text from "/vendor/text.js";
import { scoreSearch } from "../../helpers/util/search.js";
import { filterGroups } from "../../helpers/report/overlap.js";
import { getLogURL } from "../../helpers/wiki/wiki-urls.js";
import { getBlockLabel, getLockLabel, formatExpiry, plainReason } from "../../helpers/report/log-labels.js";

import {
    renderReport, itemList, table, section, stat, accountLabel, externalLink,
    numberFormatter, dateFormatter, formatDate, formatTimestamp
} from "../../elements/report/report.js";

const META = "meta.wikimedia.org";

const open = new Set();

const expiryLabel = (function (expiry) { return formatExpiry(expiry, date => dateFormatter.format(date)); });
const reasonLabel = (function (reason) { return $create("span", { className: "report-items" }, plainReason(reason) || "No reason given"); });

const getProjects = (function (data) {
    const projects = new Map();
    for (const user of data)
        for (const project of user.projects || [ ]) {
            if (!(project.edit_count > 0)) continue;
            if (!projects.has(project.project))
                projects.set(project.project, { key: project.project, label: project.project, project: project.project, code: project.code, counts: new Map(), users: new Map() });
            projects.get(project.project).counts.set(user.name, project.edit_count);
            projects.get(project.project).users.set(user.name, project);
        }

    return Array.from(projects.values());
});

export const getActiveBlocks = (function (user) {
    const active = [ ];
    if (user.locked) {
        const lock = (user.locks || [ ]).filter(lock => getLockLabel(lock) === "Lock")
            .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))[0];
        active.push({ user, kind: "Global lock", where: "All projects", since: lock?.timestamp, expiry: "infinity", by: lock?.user, reason: lock?.comment });
    }
    for (const block of user.block || [ ])
        active.push({ user, kind: "Global block", where: "All projects", since: block.timestamp, expiry: block.expiry, by: block.by, reason: block.reason });
    for (const project of user.projects || [ ])
        for (const block of project.block || [ ])
            active.push({
                user,
                kind: block.partial ? "Partial block" : "Block",
                where: project.project,
                code: project.code,
                since: block.timestamp,
                expiry: block.expiry,
                by: block.by,
                reason: block.reason
            });

    return active;
});

const getLogEntries = (function (user) {
    const entries = [ ];
    for (const lock of user.locks || [ ])
        entries.push({ user, entry: lock, project: META, where: "All projects", action: getLockLabel(lock) });
    for (const block of user.blocks || [ ])
        entries.push({ user, entry: block, project: META, where: "All projects", action: `Global ${getBlockLabel(block).toLowerCase()}` });
    for (const project of user.projects || [ ])
        for (const block of project.blocks || [ ])
            entries.push({ user, entry: block, project: project.project, where: project.project, action: getBlockLabel(block) });

    return entries;
});

export const renderCrossWiki = (function ($content, data, requested) {
    const projects = getProjects(data);

    return renderReport({
        $content,
        tab: "crosswiki",
        label: "Activity and blocks across projects",
        requested,
        modes: [
            {
                value: "projects",
                label: "Projects",
                searchable: true,
                options: [ [ "shared", "Shared projects" ], [ "all", "All projects" ] ],
                render: ({ hidden, state }) => {
                    let groups = filterGroups(projects, hidden, state.option === "all" ? 1 : 2);
                    groups.sort((a, b) => b.counts.size - a.counts.size || b.total - a.total || a.label.localeCompare(b.label));
                    if (state.search) groups = scoreSearch(state.search, groups, group => `${group.label} ${group.code}`);

                    return [ itemList(groups.map(group => ({
                        ...group,
                        stats: [
                            stat(Text.count("account", group.counts.size)),
                            stat(Text.count("edit", group.total))
                        ],
                        body: () => [
                            table(
                                [ { label: "Account" }, { label: "Edits", number: true }, { label: "Joined" }, { label: "How" }, { label: "Status" } ],
                                Array.from(group.counts, ([ name, n ]) => {
                                    const { registration, block } = group.users.get(name);

                                    return [
                                        accountLabel(name, group.project),
                                        numberFormatter.format(n),
                                        formatDate(registration?.timestamp),
                                        this.registrationMethods[registration?.method] ?? registration?.method ?? "Unknown",
                                        block?.length
                                            ? $create("span", { className: "report-status blocked" }, block.every(({ partial }) => partial) ? "Partially blocked" : "Blocked")
                                            : "Not blocked"
                                    ];
                                })
                            )
                        ]
                    })), {
                        open,
                        listAccounts: false,
                        unit: "edit",
                        emptyText: state.search
                            ? "No projects match this search."
                            : state.option === "all" ? "These accounts have no edits on the selected projects." : "No project was edited by two or more of these accounts."
                    }) ];
                }
            },
            {
                value: "blocks",
                label: "Blocks",
                render: ({ hidden }) => {
                    const users = data.filter(user => !hidden.has(user.name));
                    const log = users.flatMap(getLogEntries).sort((a, b) => new Date(b.entry.timestamp) - new Date(a.entry.timestamp));

                    return [
                        section("Current blocks and locks", null, [
                            table(
                                [ { label: "Account" }, { label: "Type" }, { label: "Where" }, { label: "Since" }, { label: "Expires" }, { label: "By" }, { label: "Reason" } ],
                                users.flatMap(getActiveBlocks).map(({ user, kind, where, since, expiry, by, reason }) => [
                                    accountLabel(user.name, user.home),
                                    $create("span", { className: "report-status blocked" }, kind),
                                    where,
                                    formatDate(since),
                                    expiryLabel(expiry),
                                    by || "Unknown",
                                    reasonLabel(reason)
                                ]),
                                "None of these accounts is currently blocked or locked on the selected projects."
                            )
                        ]),
                        section("Block and lock log", "Newest first. Local entries come from projects where the account has edits.", [
                            table(
                                [ { label: "Date" }, { label: "Account" }, { label: "Action" }, { label: "Where" }, { label: "Duration" }, { label: "By" }, { label: "Reason" } ],
                                log.map(({ user, entry, project, where, action }) => [
                                    externalLink("report-link", getLogURL(project, entry.logid), formatTimestamp(entry.timestamp), "View log entry"),
                                    accountLabel(user.name, user.home),
                                    action,
                                    where,
                                    entry.unblock || !entry.params?.duration ? "–" : expiryLabel(entry.params.duration),
                                    entry.user || "Unknown",
                                    reasonLabel(entry.comment)
                                ]),
                                "No blocks or locks have been logged for these accounts."
                            )
                        ])
                    ];
                }
            }
        ]
    });
}).bind({
    registrationMethods: { login: "Visited while logged in", new: "Registered here", primary: "Registered here", password: "Merged", mail: "Merged", admin: "Merged" }
});
