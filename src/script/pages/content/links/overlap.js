import { $create } from "../../../helpers/dom/dom.js";

import { isCommonDomain } from "../../../helpers/report/added-links.js";
import { filterGroups, getPairs } from "../../../helpers/report/overlap.js";
import { hidden } from "../../../helpers/report/accounts.js";

import { pairTable, section } from "../../../elements/report/report.js";
import { getAddedLinks } from "./data.js";

const createIndex = (function () { return { groups: new Map(), totals: new Map() }; });
const add = (function ({ groups, totals }, label, name) {
    let group = groups.get(label);
    if (!group) groups.set(label, group = { label, counts: new Map() });

    const n = group.counts.get(name) ?? 0;
    if (!n) totals.set(name, (totals.get(name) ?? 0) + 1);
    group.counts.set(name, n + 1);
});
const pairs = (function ({ groups, totals }) { return getPairs(filterGroups(groups.values(), hidden), totals); });

export const renderLinksOverlap = (function (data, view) {
    const domains = createIndex(), urls = createIndex();
    for (const user of data)
        for (const { host, target } of getAddedLinks(user, view)) {
            if (isCommonDomain(host)) continue;
            add(domains, host, user.name);
            add(urls, target, user.name);
        }

    return $create("div", { className: "links-main links-overview" }, [
        section("Shared domains", "Overlap is the share of all domains added by either account that both of them added. Widely cited sites are left out.", [
            pairTable(pairs(domains), "domain", "No two accounts added links to the same domain.")
        ]),
        section("Shared links", null, [
            pairTable(pairs(urls), "link", "No two accounts added the same link.")
        ])
    ]);
});
