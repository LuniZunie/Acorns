import Text from "/vendor/text.js";
import { ratio } from "../../helpers/util/math.js";
import { scoreSearch } from "../../helpers/util/search.js";
import { preloaded, warm } from "../../helpers/storage/preload.js";
import { collectGroups, filterGroups, sumCounts } from "../../helpers/report/overlap.js";
import { normalizeSummary, getSummaryWords } from "../../helpers/report/summaries.js";

import {
    renderReport, itemList, editList, table, section, stat, note, accountLabel,
    numberFormatter, percentFormatter
} from "../../elements/report/report.js";

const MAX_WORDS = 500, MAX_EDITS = 100;

const open = { summaries: new Set(), words: new Set() };

const loadSummaries = (async function (data) {
    const accounts = new Map(data.map(user => [ user.name, { total: 0, written: 0, characters: 0, counts: new Map() } ]));

    for (const user of data) {
        const account = accounts.get(user.name);
        for (const project of user.projects || [ ])
            for await (const { comment } of project.edits) {
                account.total++;
                const summary = normalizeSummary(comment);
                if (!summary) continue;
                account.written++;
                account.characters += summary.length;
                account.counts.set(summary, (account.counts.get(summary) ?? 0) + 1);
            }

        let favorite = null, uses = 1;
        for (const [ summary, n ] of account.counts)
            if (n > uses) [ favorite, uses ] = [ summary, n ];
        Object.assign(account, { favorite, uses });
        delete account.counts;
    }

    const { summaries, words } = await collectGroups(data, {
        summaries: {
            keys: edit => {
                const summary = normalizeSummary(edit.comment);

                return summary ? [ [ summary, { label: summary } ] ] : [ ];
            },
            select: groups => groups.filter(group => group.counts.size > 1),
            limit: MAX_EDITS
        },
        words: {
            keys: edit => Array.from(getSummaryWords(edit.comment), word => [ word, { label: word } ]),
            select: groups => groups
                .map(group => ({ ...group, total: sumCounts(group.counts) }))
                .filter(group => group.total > 1)
                .sort((a, b) => b.counts.size - a.counts.size || b.total - a.total)
                .slice(0, MAX_WORDS),
            limit: MAX_EDITS
        }
    });

    return { accounts, summaries: summaries.groups, words: words.groups };
});

export const preloadSummaries = (function (data) { return warm("summaries", data, () => loadSummaries(data)); });

const renderGroups = (function (groups, state, openKeys, emptyText) {
    groups.sort((a, b) => b.counts.size - a.counts.size || b.total - a.total || a.label.localeCompare(b.label));
    if (state.search) groups = scoreSearch(state.search, groups, group => group.label);

    return itemList(groups.map(group => ({
        ...group,
        stats: [
            stat(Text.count("account", group.counts.size)),
            stat(Text.count("edit", group.total))
        ],
        body: () => [
            group.edits.length < group.total ? note(`Showing up to ${MAX_EDITS} edits for each account.`) : "",
            editList(group.edits)
        ]
    })), { open: openKeys, unit: "edit", emptyText: state.search ? "Nothing matches this search." : emptyText });
});

export const renderSummaries = (async function ($content, data, requested) {
    const { accounts, summaries, words } = await preloaded("summaries", data, () => loadSummaries(data));

    return renderReport({
        $content,
        tab: "summaries",
        label: "Edit summaries used by accounts",
        requested,
        modes: [
            {
                value: "summaries",
                label: "Summaries",
                searchable: true,
                render: ({ hidden, state }) => [
                    note("Summaries used by two or more accounts, ignoring section names, letter case, extra spaces and closing punctuation."),
                    renderGroups(filterGroups(summaries, hidden), state, open.summaries, "No edit summary was used by two or more of these accounts.")
                ]
            },
            {
                value: "words",
                label: "Words",
                searchable: true,
                options: [ [ "shared", "Shared words" ], [ "all", "All words" ] ],
                render: ({ hidden, state }) => [
                    note("Words used in more than one edit summary. Common English words are left out."),
                    renderGroups(
                        filterGroups(words, hidden, state.option === "all" ? 1 : 2).filter(group => group.total > 1),
                        state,
                        open.words,
                        state.option === "all" ? "No word was used more than once." : "No word was used by two or more of these accounts."
                    )
                ]
            },
            {
                value: "accounts",
                label: "Accounts",
                render: ({ hidden }) => [
                    section("Summary habits", "Automatic section names are not counted as a summary.", [
                        table(
                            [
                                { label: "Account" }, { label: "Edits", number: true }, { label: "With a summary", number: true },
                                { label: "Average length", number: true }, { label: "Most repeated summary" }
                            ],
                            data.filter(user => !hidden.has(user.name)).map(user => {
                                const { total, written, characters, favorite, uses } = accounts.get(user.name);

                                return [
                                    accountLabel(user.name, user.home),
                                    numberFormatter.format(total),
                                    percentFormatter.format(ratio(written, total)),
                                    written ? Text.count("character", Math.round(characters / written)) : "–",
                                    favorite ? `${favorite} (${numberFormatter.format(uses)} times)` : "–"
                                ];
                            }),
                            "No accounts selected."
                        )
                    ])
                ]
            }
        ]
    });
});
