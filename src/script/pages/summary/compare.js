import { $create } from "../../helpers/dom/dom.js";

import Text from "/vendor/text.js";
import { Time } from "../../helpers/util/time.js";
import { enter, swapText } from "../../helpers/dom/motion.js";
import { getMemory, saveData } from "../../helpers/state/view.js";
import { hidden } from "../../helpers/report/accounts.js";
import { addFinding } from "../../helpers/state/evidence.js";
import { seededColor } from "../../helpers/util/color-seed.js";
import { addHoverTooltip } from "../../helpers/dom/tooltip.js";
import { normalizeSummary } from "../../helpers/report/summaries.js";
import { collectGroups, filterGroups } from "../../helpers/report/overlap.js";
import { getAddedLinks, isCommonDomain, isRevert } from "../../helpers/report/added-links.js";
import { countOverlaps, formatDuration, getClosest, getSessions, getSwitches } from "../../helpers/report/timing.js";

import { select } from "../../elements/controls/select.js";
import {
    card, empty, section, table, stat, note, itemList, editList, paged, accountLabel,
    numberFormatter, percentFormatter, formatDate
} from "../../elements/report/report.js";
import { DEVICES, EDITORS, getDevice, getEditor, hasShared } from "../content/tags.js";
import { compareHours, getStrongestPair, status, MIN_EDITS_FOR_HOURS } from "./overview.js";

const QUICK_SWITCH = Time.minutes(15), CLOSEST_SHOWN = 10, LISTED_NAMES = 3;

const open = new Set();

const loadAccount = (async function (user) {
    const account = { user, edits: 0, first: Infinity, last: -Infinity, hours: Array(24).fill(0), days: new Set(), devices: new Map(), editors: new Map(), tags: new Map(), list: [ ] };
    const count = ((counts, key) => counts.set(key, (counts.get(key) ?? 0) + 1));

    for (const project of user.projects || [ ])
        for await (const { title, revid, parentid, timestamp, comment, tags } of project.edits) {
            account.edits++;

            const set = new Set(tags);
            count(account.devices, getDevice(set));
            count(account.editors, getEditor(set));
            for (const tag of set) count(account.tags, tag);

            const date = new Date(timestamp).getTime();
            if (Number.isNaN(date)) continue;
            account.first = Math.min(account.first, date);
            account.last = Math.max(account.last, date);
            account.hours[new Date(date).getUTCHours()]++;
            account.days.add(Math.floor(date / Time.days(1)));
            account.list.push({ name: user.name, project: project.project, title, revid, parentid, timestamp, comment, date });
        }

    account.list.sort((a, b) => a.date - b.date);

    return account;
});

const loadPair = (async function (a, b) {
    const shared = (groups => groups.filter(group => group.counts.size > 1));
    const [ first, second, groups ] = await Promise.all([
        loadAccount(a),
        loadAccount(b),
        collectGroups([ a, b ], {
            pages: {
                keys: (edit, project) => edit.title ? [ [ `${project.project}:${edit.title}`, { label: edit.title, project: project.project } ] ] : [ ],
                select: shared
            },
            domains: {
                keys: edit => isRevert(edit)
                    ? [ ]
                    : Array.from(new Set(getAddedLinks(edit).map(({ host }) => host)), host => [ host, { label: host } ]).filter(([ host ]) => !isCommonDomain(host)),
                select: shared
            },
            summaries: {
                keys: edit => {
                    const summary = normalizeSummary(edit.comment);

                    return summary ? [ [ summary, { label: summary } ] ] : [ ];
                },
                select: shared
            }
        })
    ]);

    const byTotal = (({ groups }) => filterGroups(groups, this.none).sort((x, y) => y.total - x.total || x.label.localeCompare(y.label)));

    return {
        a: first,
        b: second,
        pages: filterGroups(groups.pages.groups, this.none).map(page => ({ ...page, closest: getClosest(page.edits) })).sort((x, y) => x.closest - y.closest || y.total - x.total),
        domains: byTotal(groups.domains),
        summaries: byTotal(groups.summaries),
        switches: getSwitches(first.list.concat(second.list).sort((x, y) => x.date - y.date)),
        overlaps: countOverlaps(getSessions(first.list), getSessions(second.list)),
        days: Array.from(first.days).filter(day => second.days.has(day)).length,
        hours: compareHours(first, second)
    };
}).bind({ none: new Set() });

const getTop = (function (counts) { return Array.from(counts).reduce((best, entry) => entry[1] > best[1] ? entry : best, [ null, 0 ]); });
const topLabel = (function (kinds, counts, total) {
    if (total === 0) return "–";
    const [ key, n ] = getTop(counts);

    return `${kinds.find(kind => kind.key === key).label} (${percentFormatter.format(n / total)})`;
});
const compareTop = (function (a, b) { return a.size && b.size ? getTop(a)[0] === getTop(b)[0] ? "Same" : "Different" : ""; });

const tagTable = (function (a, b) {
    const uses = (function (n, { edits }) { return n ? `${numberFormatter.format(n)} (${percentFormatter.format(n / edits)})` : "–"; });
    const tags = Array.from(new Set([ ...a.tags.keys(), ...b.tags.keys() ]), tag => ({ tag, first: a.tags.get(tag) ?? 0, second: b.tags.get(tag) ?? 0 }));
    const isShared = (({ first, second }) => first > 0 && second > 0);
    tags.sort((x, y) => isShared(y) - isShared(x) || y.first + y.second - x.first - x.second || x.tag.localeCompare(y.tag));

    return table(
        [ { label: "Tag" }, { label: a.user.name, number: true }, { label: b.user.name, number: true }, { label: "Compared" } ],
        tags.map(entry => [ entry.tag, uses(entry.first, a), uses(entry.second, b), isShared(entry) ? "Both" : `Only ${(entry.first ? a : b).user.name}` ]),
        "None of these edits has a tag."
    );
});

const describePair = (function ({ a, b, pages, domains, summaries, switches }) {
    const list = (function (unit, items) {
        if (items.length === 0) return null;
        const rest = items.length - LISTED_NAMES;

        return `${Text.count(unit, items.length)} (${items.slice(0, LISTED_NAMES).map(item => item.label).join(", ")}${rest > 0 ? ` and ${rest} more` : ""})`;
    });
    const shared = [ list("page", pages), list("domain", domains), list("edit summary", summaries) ].filter(Boolean);
    const names = `${a.user.name} and ${b.user.name}`;

    return [
        shared.length ? `${names} share ${new Intl.ListFormat("en").format(shared)}.` : `${names} share no pages, domains or edit summaries.`,
        switches.length ? `Their closest edits are ${formatDuration(switches[0].gap)} apart.` : null
    ].filter(Boolean).join(" ");
});

const hoursChart = (function (accounts) {
    const shares = accounts.map(({ hours, edits }) => hours.map(n => edits ? n / edits : 0));
    const max = Math.max(...shares.flat(), Number.EPSILON);

    return $create("div", { className: "hours-chart" }, Array.from({ length: 24 }, (_, hour) => {
        const label = String(hour).padStart(2, "0");
        const bar = (i => $create("span", { className: "hours-bar" }, [
            $create("span", { style: { height: `${shares[i][hour] / max * 100}%`, background: seededColor(accounts[i].user.name) } })
        ]));
        const describe = (() => accounts.map(({ user, hours }, i) => ({
            color: seededColor(user.name),
            text: `${user.name}: ${Text.count("edit", hours[hour])} (${percentFormatter.format(shares[i][hour])})`
        })));

        const $hour = $create("div", { className: "hours-column", tabIndex: 0, role: "img", "aria-label": `${label}:00, ${describe().map(({ text }) => text).join(", ")}` }, [
            bar(0),
            $create("span", { className: "hours-label" }, label),
            bar(1)
        ]);
        addHoverTooltip($hour, () => ({ title: `${label}:00–${label}:59 UTC`, rows: describe() }));

        return $hour;
    }));
});

const switchList = (function (switches) {
    const $list = $create("div", { className: "switch-list" });
    const $more = paged($list, switches, ({ gap, edits }) => $create("div", { className: "switch" }, [
        $create("div", { className: "switch-gap" }, [
            $create("strong", undefined, `${formatDuration(gap)} apart`),
            edits[0].title === edits[1].title && edits[0].project === edits[1].project ? stat("Same page") : null
        ]),
        editList(edits)
    ]), CLOSEST_SHOWN);

    return $create("div", { className: "report-results" }, [ $list, $more ]);
});

const renderPair = (function (pair) {
    const { a, b, pages, domains, summaries, switches, overlaps, days, hours } = pair;
    const users = [ a.user, b.user ];
    const id = users.map(user => user.name).sort().join("|");

    const registered = users.map(user => new Date(user.registration?.timestamp ?? NaN).getTime());
    const apart = Math.abs(registered[0] - registered[1]);
    const quick = switches.filter(({ gap }) => gap <= QUICK_SWITCH).length;
    const rows = [
        [ "Registered", ...users.map(user => formatDate(user.registration?.timestamp)), Number.isNaN(apart) ? "" : apart < Time.minutes(1) ? "At the same time" : `${formatDuration(apart)} apart` ],
        [ "Home project", ...users.map(user => user.home ?? "Unknown"), users[0].home && users[0].home === users[1].home ? "Same" : "Different" ],
        [ "Edits", numberFormatter.format(a.edits), numberFormatter.format(b.edits), "" ],
        [ "First edit", ...[ a, b ].map(({ first }) => Number.isFinite(first) ? formatDate(first) : "–"), a.list.length && b.list.length ? `${formatDuration(Math.abs(a.first - b.first))} apart` : "" ],
        [ "Last edit", ...[ a, b ].map(({ last }) => Number.isFinite(last) ? formatDate(last) : "–"), a.list.length && b.list.length ? `${formatDuration(Math.abs(a.last - b.last))} apart` : "" ],
        [ "Active days", numberFormatter.format(a.days.size), numberFormatter.format(b.days.size), `${numberFormatter.format(days)} in common` ],
        [ "Mostly edits on", ...[ a, b ].map(({ devices, edits }) => topLabel(DEVICES, devices, edits)), compareTop(a.devices, b.devices) ],
        [ "Mostly edits with", ...[ a, b ].map(({ editors, edits }) => topLabel(EDITORS, editors, edits)), compareTop(a.editors, b.editors) ],
        [ "Blocks", ...users.map(status), "" ]
    ];

    const shares = new Map([ a, b ].map(({ user, edits, devices, editors }) => [ user.name, { total: edits, devices: Object.fromEntries(devices), editors: Object.fromEntries(editors) } ]));

    const shared = (function (title, description, kind, items, emptyText) {
        return section(title, description, [
            items.length
                ? itemList(items.map(item => ({
                    ...item,
                    key: `${id};${kind};${item.key}`,
                    stats: [
                        ...(item.closest === undefined ? [ ] : [ stat(`${formatDuration(item.closest)} apart`, "Shortest time between edits by the two accounts") ]),
                        stat(Text.count("edit", item.total))
                    ],
                    body: () => [ editList(item.edits) ]
                })), { open, unit: "edit" })
                : note(emptyText)
        ]);
    });

    return [
        $create("div", { className: "links-cards" }, [
            card("Shared pages", numberFormatter.format(pages.length)),
            card("Shared domains", numberFormatter.format(domains.length)),
            card("Shared summaries", numberFormatter.format(summaries.length)),
            card("Closest edits", switches.length ? formatDuration(switches[0].gap) : "–", switches.length ? `${numberFormatter.format(quick)} within 15 minutes` : null),
            card("Sessions at the same time", numberFormatter.format(overlaps)),
            card("Similar hours", hours === null ? "–" : percentFormatter.format(hours), hours === null ? `Needs ${MIN_EDITS_FOR_HOURS} edits each` : null)
        ]),
        section("Side by side", null, [
            table([ { label: "" }, { label: a.user.name }, { label: b.user.name }, { label: "Compared" } ], rows)
        ]),
        section("Hours of the day", "The share of each account's edits in every hour, in UTC.", [
            $create("div", undefined, [ accountLabel(a.user.name, a.user.home), hoursChart([ a, b ]), accountLabel(b.user.name, b.user.home) ])
        ]),
        hasShared("Devices", null, DEVICES, users, shares, "devices"),
        hasShared("Editors", null, EDITORS, users, shares, "editors"),
        section("Tags", null, [ tagTable(a, b) ]),
        section(
            "Closest edits",
            "Moments when one account edited right after the other. People who switch accounts often leave short gaps, but so do people who are working on the same topic.",
            [ switches.length ? switchList(switches) : note("There are no edits by both accounts to compare.") ]
        ),
        shared("Shared pages", "Closest edits first.", "pages", pages, "These accounts did not edit the same page."),
        shared("Shared domains", "Widely cited sites are left out.", "domains", domains, "These accounts did not add links to the same domain."),
        shared("Shared summaries", "Letter case, spacing and closing punctuation are ignored.", "summaries", summaries, "These accounts did not use the same summary.")
    ];
});

export const renderCompare = (async function ($content, data, requested) {
    const memory = getMemory($content, "compare");
    if (data.length < 2) return empty("Comparing needs at least two accounts. Exit to add another.");

    const names = data.map(user => user.name);
    const valid = (pair => pair?.length === 2 && pair[0] !== pair[1] && pair.every(name => names.includes(name)));

    let pair = [ String(requested ?? "").split("|"), memory.pair ].find(valid);
    if (!pair) {
        const strongest = await getStrongestPair(data);
        const visible = names.filter(name => !hidden.has(name));
        pair = strongest ? [ strongest.a, strongest.b ] : visible.concat(names.filter(name => hidden.has(name))).slice(0, 2);
    }

    const $results = $create("div", { className: "report-results" });
    let loaded, loadId = 0;
    const load = (async function () {
        const id = ++loadId;
        memory.pair = pair;
        saveData($content, "compare", pair.join("|"));

        for (let i = 0; i < 2; i++) $$selects[i].setValue(pair[i]);
        $add.textContent = "Add to evidence";
        $add.disabled = true;

        try {
            const result = await loadPair(...pair.map(name => data.find(user => user.name === name)));
            if (id !== loadId) return;
            loaded = result;
            $add.disabled = false;
            $results.replaceChildren(...renderPair(loaded));
            enter($results, $content);
        } catch (err) {
            console.error("Failed to compare accounts", err);
            if (id === loadId) $results.replaceChildren(empty("These accounts could not be compared. Try again."));
        }
    });

    const options = names.map(name => ({ value: name, label: name, color: seededColor(name) }));
    const $$selects = [ "First account", "Second account" ].map((label, i) => select({
        label,
        options,
        value: pair[i],
        onChange: value => {
            pair = value === pair[1 - i] ? pair.toReversed() : pair.with(i, value);
            load();
        }
    }));
    const $add = $create("button", { className: "report-action", type: "button", title: "Add a summary of this comparison to the evidence" }, "Add to evidence", [
        [ "click", $self => {
            addFinding(`compare:${pair.toSorted().join("|")}`, describePair(loaded));
            swapText($self, "Added to evidence");
        } ]
    ]);

    const $page = $create("section", { className: "links-page report-page compare-page", tabIndex: 0, "aria-label": "Comparison of two accounts" }, [
        $create("div", { className: "compare-picker" }, [
            $$selects[0],
            $create("button", { className: "report-action", type: "button", title: "Swap the two accounts" }, "Swap", [ [ "click", () => {
                pair = pair.toReversed();
                load();
            } ] ]),
            $$selects[1],
            $add
        ]),
        $results
    ]);
    await load();

    return $page;
});
