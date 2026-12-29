import { $create, $text } from "../../helpers/dom/dom.js";

import Text from "/vendor/text.js";
import { ratio } from "../../helpers/util/math.js";
import { scoreSearch } from "../../helpers/util/search.js";
import { preloaded, warm } from "../../helpers/storage/preload.js";
import { filterGroups } from "../../helpers/report/overlap.js";

import {
    renderReport, itemList, table, section, stat, accountLabel, shareBar, note,
    numberFormatter, percentFormatter
} from "../../elements/report/report.js";

export const DEVICES = [
    { key: "desktop", label: "Desktop", color: "#4f9650" },
    { key: "mobileWeb", label: "Mobile web", color: "#7a5cc0" },
    { key: "mobileApp", label: "Mobile app", color: "#c8702e" }
];

export const EDITORS = [
    { key: "source", label: "Source editor", color: "#4f9650" },
    { key: "visual", label: "Visual editor", color: "#7a5cc0" },
    { key: "wikitext2017", label: "2017 wikitext editor", color: "#c8702e" },
    { key: "reply", label: "Discussion tools", color: "#3a8fc0" },
    { key: "tool", label: "Twinkle, AWB and other tools", color: "#b0407c" }
];

const open = new Set();

export const getDevice = (function (tags) {
    if (tags.has("mobile app edit") || tags.has("ios app edit") || tags.has("android app edit")) return "mobileApp";

    return tags.has("mobile web edit") || tags.has("mobile edit") ? "mobileWeb" : "desktop";
});

export const getEditor = (function (tags) {
    for (const tag of tags) if (this.toolTag.test(tag)) return "tool";
    if (tags.has("discussiontools")) return "reply";
    if (tags.has("visualeditor-wikitext")) return "wikitext2017";

    return tags.has("visualeditor") ? "visual" : "source";
}).bind({
    toolTag: /^(twinkle|awb|huggle|redwarn|ultraviolet|antivandal|swviewer.*|stiki|jwb|wikiloop.*|oauth cid:.*)$/i
});

const loadTags = (async function (data) {
    const tags = new Map(), accounts = new Map();
    for (const user of data) {
        const account = { total: 0, devices: { }, editors: { } };
        accounts.set(user.name, account);

        for (const project of user.projects || [ ])
            for await (const edit of project.edits) {
                const set = new Set(edit.tags), device = getDevice(set), editor = getEditor(set);

                account.total++;
                account.devices[device] = (account.devices[device] ?? 0) + 1;
                account.editors[editor] = (account.editors[editor] ?? 0) + 1;

                for (const tag of set) {
                    if (!tags.has(tag)) tags.set(tag, { key: tag, label: tag, counts: new Map() });
                    const { counts } = tags.get(tag);
                    counts.set(user.name, (counts.get(user.name) ?? 0) + 1);
                }
            }
    }

    return { tags: Array.from(tags.values()), accounts };
});

export const preloadTags = (function (data) { return warm("tags", data, () => loadTags(data)); });

export const hasShared = (function (title, description, kinds, users, accounts, field) {
    const row = (function (user) {
        const { total, [field]: counts } = accounts.get(user.name);
        const parts = kinds.map(kind => ({ ...kind, count: counts[kind.key] ?? 0 }));
        const top = parts.reduce((best, part) => part.count > best.count ? part : best);

        return $create("li", { className: "links-domain" }, [
            accountLabel(user.name, user.home),
            shareBar(parts),
            $create("span", { className: "links-domain-count" }, total ? `${percentFormatter.format(ratio(top.count, total))} ${top.label}` : "No edits"),
            $create("span", { className: "links-domain-shared" }, Text.count("edit", total))
        ]);
    });

    return section(title, description, [
        $create("ul", { className: "report-key" }, kinds.map(({ label, color }) => $create("li", undefined, [
            $create("span", { className: "report-key-swatch", style: { background: color } }),
            $text(label)
        ]))),
        users.length ? $create("ul", { className: "links-domains report-shares" }, users.map(row)) : note("No accounts selected.")
    ]);
});

export const renderTags = (async function ($content, data, requested) {
    const { tags, accounts } = await preloaded("tags", data, () => loadTags(data));

    const shown = (function (hidden) { return data.filter(user => !hidden.has(user.name)); });

    return renderReport({
        $content,
        tab: "tags",
        label: "Devices, editors and tags used by accounts",
        requested,
        modes: [
            {
                value: "device",
                label: "Device",
                render: ({ hidden }) => [ hasShared("Devices", "What device each account edits on.", DEVICES, shown(hidden), accounts, "devices") ]
            },
            {
                value: "editor",
                label: "Editor",
                render: ({ hidden }) => [ hasShared("Editors", "Edits made with a script or an external tool are counted under that tool.", EDITORS, shown(hidden), accounts, "editors") ]
            },
            {
                value: "tags",
                label: "Tags",
                searchable: true,
                options: [ [ "shared", "Shared tags" ], [ "all", "All tags" ] ],
                render: ({ hidden, state }) => {
                    let groups = filterGroups(tags, hidden, state.option === "all" ? 1 : 2);
                    groups.sort((a, b) => b.counts.size - a.counts.size || b.total - a.total || a.label.localeCompare(b.label));
                    if (state.search) groups = scoreSearch(state.search, groups, group => group.label);

                    return [ itemList(groups.map(group => ({
                        ...group,
                        stats: [
                            stat(Text.count("account", group.counts.size)),
                            stat(Text.count("use", group.total))
                        ],
                        body: () => [
                            table(
                                [ { label: "Account" }, { label: "Uses", number: true }, { label: "Share of edits", number: true } ],
                                Array.from(group.counts, ([ name, n ]) => [
                                    accountLabel(name),
                                    numberFormatter.format(n),
                                    percentFormatter.format(ratio(n, accounts.get(name).total))
                                ])
                            )
                        ]
                    })), {
                        open,
                        listAccounts: false,
                        unit: "use",
                        emptyText: state.search
                            ? "No tags match this search."
                            : state.option === "all" ? "None of these edits has a tag." : "No tag was used by two or more of these accounts."
                    }) ];
                }
            }
        ]
    });
});
