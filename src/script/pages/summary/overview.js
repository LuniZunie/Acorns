import { $create } from "../../helpers/dom/dom.js";

import Text from "/vendor/text.js";
import { sum } from "../../helpers/util/math.js";
import { getState } from "../../helpers/state/history.js";
import { preloaded, warm } from "../../helpers/storage/preload.js";
import { normalizeUser } from "../../helpers/wiki/normalize-user.js";
import { normalizeSummary } from "../../helpers/report/summaries.js";
import { filterGroups, getPairs } from "../../helpers/report/overlap.js";
import { openTab } from "../../helpers/state/navigate.js";
import { hidden } from "../../helpers/report/accounts.js";
import { addHoverTooltip } from "../../helpers/dom/tooltip.js";
import { seededColor } from "../../helpers/util/color-seed.js";
import { getAddedLinks, isCommonDomain, isRevert } from "../../helpers/report/added-links.js";

import { getActiveBlocks } from "../status/cross-wiki.js";
import { renderReport, table, section, card, note, accountLabel, numberFormatter, percentFormatter, formatDate, formatTimestamp } from "../../elements/report/report.js";

export const MIN_EDITS_FOR_HOURS = 20;
const MAX_MAPPED_ACCOUNTS = 30;

const loadOverview = (async function (data) {
    const accounts = new Map(), shared = { pages: new Map(), domains: new Map(), summaries: new Map() };

    const add = (function (groups, key, name) {
        if (!groups.has(key)) groups.set(key, { label: key, counts: new Map() });
        const { counts } = groups.get(key);
        counts.set(name, (counts.get(name) ?? 0) + 1);
    });

    for (const user of data) {
        const account = { first: Infinity, last: -Infinity, hours: Array(24).fill(0), edits: 0 };
        accounts.set(user.name, account);

        for (const project of user.projects || [ ])
            for await (const edit of project.edits) {
                account.edits++;

                const date = new Date(edit.timestamp);
                if (!Number.isNaN(date.getTime())) {
                    account.first = Math.min(account.first, date.getTime());
                    account.last = Math.max(account.last, date.getTime());
                    account.hours[date.getUTCHours()]++;
                }

                if (edit.title) add(shared.pages, `${project.project}:${edit.title}`, user.name);

                const summary = normalizeSummary(edit.comment);
                if (summary) add(shared.summaries, summary, user.name);

                if (!isRevert(edit))
                    for (const { host } of getAddedLinks(edit))
                        if (!isCommonDomain(host)) add(shared.domains, host, user.name);
            }
    }

    for (const key of Object.keys(shared))
        shared[key] = Array.from(shared[key].values()).filter(({ counts }) => counts.size > 1);

    return { accounts, shared };
});

export const preloadOverview = (function (data) { return warm("overview", data, () => loadOverview(data)); });

export const compareHours = (function (a, b) {
    if (a.edits < MIN_EDITS_FOR_HOURS || b.edits < MIN_EDITS_FOR_HOURS) return null;
    const dot = sum(a.hours.map((n, hour) => n * b.hours[hour]));

    return dot / (Math.hypot(...a.hours) * Math.hypot(...b.hours));
});

export const status = (function (user) {
    const active = getActiveBlocks(user);
    if (active.length === 0) return "Not blocked";

    const labels = new Set(active.map(({ kind, code }) => kind === "Global lock" ? "Locked" : kind === "Global block" ? "Globally blocked" : `${kind === "Block" ? "Blocked" : "Partially blocked"} on ${code}`));

    return $create("span", { className: "report-statuses" }, Array.from(labels, label => $create("span", { className: "report-status blocked" }, label)));
});

const getConnections = (function (groups, accounts) {
    const connections = new Map();
    const none = { get: () => 0 };
    for (const [ kind, items ] of Object.entries(groups))
        for (const { a, b, items: { length } } of getPairs(items, none)) {
            const key = `${a}|${b}`;
            if (!connections.has(key)) connections.set(key, { a, b, pages: 0, domains: 0, summaries: 0, hours: compareHours(accounts.get(a), accounts.get(b)) });
            connections.get(key)[kind] = length;
        }

    const kinds = connection => (connection.pages > 0) + (connection.domains > 0) + (connection.summaries > 0);
    const total = connection => connection.pages + connection.domains + connection.summaries;

    return Array.from(connections.values()).sort((x, y) => kinds(y) - kinds(x) || total(y) - total(x) || x.a.localeCompare(y.a) || x.b.localeCompare(y.b));
});

export const getStrongestPair = (async function (data) {
    const { accounts, shared } = await preloaded("overview", data, () => loadOverview(data));
    const groups = Object.fromEntries(Object.entries(shared).map(([ kind, items ]) => [ kind, filterGroups(items, hidden) ]));

    return getConnections(groups, accounts)[0] ?? null;
});

const countShared = (function ({ pages, domains, summaries }) { return pages + domains + summaries; });
const describeShared = (function ({ pages, domains, summaries }) {
    return [ [ "page", pages ], [ "domain", domains ], [ "summary", summaries ] ]
        .filter(([ , n ]) => n > 0)
        .map(([ unit, n ]) => Text.count(`shared ${unit}`, n));
});

const compareButton = (function (a, b) {
    return $create("button", { className: "report-action", type: "button", title: `Compare ${a} and ${b}` }, "Compare", [ [ "click", () => openTab("compare", `${a}|${b}`) ] ]);
});

const connectionMap = (function (connections) {
    const pairs = new Map(), totals = new Map();
    for (const connection of connections) {
        const n = countShared(connection);
        for (const [ from, to ] of [ [ connection.a, connection.b ], [ connection.b, connection.a ] ]) {
            pairs.set(`${from}|${to}`, connection);
            totals.set(from, (totals.get(from) ?? 0) + n);
        }
    }

    const names = Array.from(totals.keys()).sort((a, b) => totals.get(b) - totals.get(a) || a.localeCompare(b)).slice(0, MAX_MAPPED_ACCOUNTS);
    const max = Math.max(...connections.map(countShared));

    const cell = (function (a, b) {
        if (a === b) return $create("td", { className: "map-self" });

        const connection = pairs.get(`${a}|${b}`);
        if (!connection) return $create("td", undefined, [ $create("span", { className: "map-cell" }) ]);

        const n = countShared(connection), value = 0.2 + 0.8 * Math.sqrt(n / max);
        const $cell = $create(
            "button",
            {
                className: `map-cell ${value > 0.7 ? "strong" : ""}`,
                type: "button",
                "aria-label": `Compare ${a} and ${b}: ${describeShared(connection).join(", ")}`,
                style: { "--value": value }
            },
            numberFormatter.format(n),
            [ [ "click", () => openTab("compare", `${a}|${b}`) ] ]
        );
        addHoverTooltip($cell, () => ({ title: `${a} and ${b}`, rows: describeShared(connection).map(text => ({ text })) }));

        return $create("td", undefined, [ $cell ]);
    });

    return $create("div", { className: "map-wrap" }, [ $create("table", { className: "map" }, [
        $create("thead", undefined, [ $create("tr", undefined, [
            $create("td"),
            ...names.map((name, i) => $create("th", { scope: "col", title: name }, String(i + 1)))
        ]) ]),
        $create("tbody", undefined, names.map((a, i) => $create("tr", undefined, [
            $create("th", { scope: "row", style: { "--user-color": seededColor(a) } }, [
                $create("span", { className: "map-number" }, String(i + 1)),
                $create("span", { className: "map-name", title: a }, a)
            ]),
            ...names.map(b => cell(a, b))
        ])))
    ]) ]);
});

export const renderOverview = (async function ($content, data, requested) {
    const { accounts, shared } = await preloaded("overview", data, () => loadOverview(data));

    const found = new Set(data.map(user => user.name));
    const missing = (getState().users ?? [ ]).map(normalizeUser).filter(name => name && !found.has(name));

    return renderReport({
        $content,
        tab: "overview",
        label: "Summary of all accounts",
        requested,
        modes: [ {
            value: "overview",
            label: "Overview",
            render: ({ hidden }) => {
                const users = data.filter(user => !hidden.has(user.name));
                const blocked = users.filter(user => getActiveBlocks(user).length > 0).length;
                const groups = Object.fromEntries(Object.entries(shared).map(([ kind, items ]) => [ kind, filterGroups(items, hidden) ]));

                const projects = new Map();
                for (const user of users)
                    for (const project of user.projects || [ ])
                        if (project.edit_count > 0) projects.set(project.project, (projects.get(project.project) ?? 0) + 1);
                const sharedProjects = Array.from(projects.values()).filter(n => n > 1).length;

                const connections = getConnections(groups, accounts);

                return [
                    missing.length ? note(`${Text.count("account", missing.length)} not found: ${missing.join(", ")}`) : null,
                    $create("div", { className: "links-cards" }, [
                        card("Accounts", numberFormatter.format(users.length), `${numberFormatter.format(blocked)} blocked or locked`),
                        card("Edits", numberFormatter.format(sum(users.map(user => accounts.get(user.name).edits)))),
                        card("Projects edited", numberFormatter.format(projects.size), `${numberFormatter.format(sharedProjects)} shared`),
                        card("Shared pages", numberFormatter.format(groups.pages.length)),
                        card("Shared domains", numberFormatter.format(groups.domains.length)),
                        card("Shared summaries", numberFormatter.format(groups.summaries.length))
                    ]),
                    section(
                        "Connections",
                        `The number of pages, domains and edit summaries that two accounts share. Widely cited sites are left out, and editing hours are only compared when both accounts have at least ${MIN_EDITS_FOR_HOURS} edits.`,
                        connections.length ? [ $create("div", { className: "connections" }, [
                            connectionMap(connections),
                            table(
                                [
                                    { label: "Strongest pairs" }, { label: "Pages", number: true }, { label: "Domains", number: true },
                                    { label: "Summaries", number: true }, { label: "Similar hours", number: true }, { label: "" }
                                ],
                                connections.map(({ a, b, pages, domains, summaries, hours }) => [
                                    $create("span", { className: "connection-pair" }, [ accountLabel(a), accountLabel(b) ]),
                                    numberFormatter.format(pages),
                                    numberFormatter.format(domains),
                                    numberFormatter.format(summaries),
                                    hours === null ? "–" : percentFormatter.format(hours),
                                    compareButton(a, b)
                                ])
                            )
                        ]) ] : [ note("These accounts have no pages, domains or summaries in common.") ]
                    ),
                    section("Accounts", "Oldest account first.", [
                        table(
                            [
                                { label: "Account" }, { label: "Registered" }, { label: "Home project" }, { label: "Global edits", number: true },
                                { label: "First edit" }, { label: "Last edit" }, { label: "Status" }
                            ],
                            users.slice().sort((a, b) => new Date(a.registration?.timestamp ?? Infinity) - new Date(b.registration?.timestamp ?? Infinity) || 0).map(user => {
                                const { first, last } = accounts.get(user.name);

                                return [
                                    accountLabel(user.name, user.home),
                                    $create("span", { title: formatTimestamp(user.registration?.timestamp) }, formatDate(user.registration?.timestamp)),
                                    user.home ?? "Unknown",
                                    numberFormatter.format(user.edit_count ?? 0),
                                    Number.isFinite(first) ? formatDate(first) : "–",
                                    Number.isFinite(last) ? formatDate(last) : "–",
                                    status(user)
                                ];
                            }),
                            "No accounts selected."
                        )
                    ])
                ];
            }
        } ]
    });
});
