import Text from "/vendor/text.js";
import { ratio, sum } from "../../helpers/util/math.js";
import { scoreSearch } from "../../helpers/util/search.js";
import { formatDuration, getClosest } from "../../helpers/report/timing.js";
import { preloaded, warm } from "../../helpers/storage/preload.js";
import { collectGroups, filterGroups, getPairs } from "../../helpers/report/overlap.js";

import {
    renderReport, itemList, editList, pairTable, table, section, stat, accountLabel, countBar,
    numberFormatter, percentFormatter
} from "../../elements/report/report.js";

const SORT_ACCOUNTS = "accounts", SORT_CLOSEST = "closest";

const open = new Set();

const loadInteraction = (async function (data) {
    const { pages } = await collectGroups(data, {
        pages: {
            keys: (edit, project) => edit.title ? [ [ `${project.project}:${edit.title}`, { label: edit.title, title: edit.title, project: project.project } ] ] : [ ],
            select: groups => groups.filter(group => group.counts.size > 1)
        }
    });

    if (new Set(pages.groups.map(group => group.project)).size > 1)
        for (const group of pages.groups) group.label = `${group.title} (${group.project})`;

    return pages;
});

export const preloadInteraction = (function (data) { return warm("interaction", data, () => loadInteraction(data)); });

export const renderInteraction = (async function ($content, data, requested) {
    const { groups, distinct } = await preloaded("interaction", data, () => loadInteraction(data));

    return renderReport({
        $content,
        tab: "interaction",
        label: "Pages edited by more than one account",
        requested,
        modes: [
            {
                value: "pages",
                label: "Pages",
                searchable: true,
                options: [ [ SORT_ACCOUNTS, "Most accounts" ], [ SORT_CLOSEST, "Closest edits" ] ],
                render: ({ hidden, state }) => {
                    let pages = filterGroups(groups, hidden).map(page => ({ ...page, closest: getClosest(page.edits) }));
                    pages.sort((a, b) =>
                        (state.option === SORT_CLOSEST ? a.closest - b.closest : 0) ||
                        b.counts.size - a.counts.size ||
                        b.total - a.total ||
                        a.closest - b.closest ||
                        a.label.localeCompare(b.label)
                    );
                    if (state.search) pages = scoreSearch(state.search, pages, page => page.label);

                    return [ itemList(pages.map(page => ({
                        ...page,
                        stats: [
                            stat(Text.count("account", page.counts.size)),
                            stat(Text.count("edit", page.total)),
                            stat(`${formatDuration(page.closest)} apart`, "Shortest time between edits by two different accounts")
                        ],
                        body: () => [ editList(page.edits) ]
                    })), {
                        open,
                        unit: "edit",
                        emptyText: state.search ? "No shared pages match this search." : "No page was edited by two or more of these accounts."
                    }) ];
                }
            },
            {
                value: "overlap",
                label: "Overlap",
                render: ({ hidden }) => [
                    section("Overlap between accounts", "Overlap is the share of all pages edited by either account that both of them edited.", [
                        pairTable(getPairs(filterGroups(groups, hidden), distinct), "page", "No two accounts edited the same page.")
                    ])
                ]
            },
            {
                value: "accounts",
                label: "Accounts",
                render: ({ hidden }) => {
                    const shared = new Map();
                    for (const { counts } of filterGroups(groups, hidden))
                        for (const [ name, n ] of counts) {
                            const entry = shared.get(name) ?? { edits: 0, pages: 0 };
                            entry.edits += n;
                            entry.pages++;
                            shared.set(name, entry);
                        }

                    const accounts = data.filter(user => !hidden.has(user.name)).map(user => {
                        const total = sum((user.projects || [ ]).map(project => project.edits.length));
                        const { edits, pages } = shared.get(user.name) ?? { edits: 0, pages: 0 };

                        return { user, total, edits, pages, rate: ratio(edits, total) };
                    }).sort((a, b) => b.rate - a.rate || b.edits - a.edits || a.user.name.localeCompare(b.user.name));

                    return [ section("Edits on shared pages", "How much of each account's editing is on pages that another of these accounts also edited.", [
                        table(
                            [
                                { label: "Account" }, { label: "Edits", number: true }, { label: "Shared pages", number: true },
                                { label: "Edits on shared pages", number: true }, { label: "Share", number: true }, { label: "" }
                            ],
                            accounts.map(({ user, total, edits, pages, rate }) => [
                                accountLabel(user.name, user.home),
                                numberFormatter.format(total),
                                numberFormatter.format(pages),
                                numberFormatter.format(edits),
                                percentFormatter.format(rate),
                                countBar(edits ? new Map([ [ user.name, edits ] ]) : new Map(), Math.max(1, total), "edit")
                            ]),
                            "No accounts selected."
                        )
                    ]) ];
                }
            }
        ]
    });
});
