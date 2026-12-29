import { $create } from "../../../helpers/dom/dom.js";

import Text from "/vendor/text.js";
import { ratio, sum } from "../../../helpers/util/math.js";
import { seededColor } from "../../../helpers/util/color-seed.js";
import { hidden } from "../../../helpers/report/accounts.js";

import { createChart, getThemeColor } from "../../../helpers/dom/chart.js";
import { addHoverTooltip, showTooltip, hideTooltip } from "../../../helpers/dom/tooltip.js";

import { card, empty, externalLink, numberFormatter, percentFormatter, section } from "../../../elements/report/report.js";
import { getAddedLinks } from "./data.js";

const MAX_RANKED = 10;

const countLinks = (function (user, view) {
    const ret = { name: user.name, color: seededColor(user.name), total: user.totalEdits, links: 0, pages: new Set(), domains: new Map(), urls: new Map() };
    const edits = new Set();
    for (const { host, target, edit, project } of getAddedLinks(user, view)) {
        ret.links++;
        edits.add(`${project}:${edit.revid}`);
        if (edit.title) ret.pages.add(`${project}:${edit.title}`);
        ret.domains.set(host, (ret.domains.get(host) ?? 0) + 1);
        ret.urls.set(target, (ret.urls.get(target) ?? 0) + 1);
    }
    ret.linkEdits = edits.size;

    return ret;
});

const rankedRows = (function (accounts, key, isURL = false) {
    const items = new Map();
    for (const { name, [key]: counts } of accounts)
        for (const [ label, n ] of counts) {
            let item = items.get(label);
            if (!item) items.set(label, item = { label, total: 0, counts: new Map() });
            item.total += n;
            item.counts.set(name, n);
        }

    const top = Array.from(items.values()).sort((a, b) => b.total - a.total || a.label.localeCompare(b.label)).slice(0, MAX_RANKED);
    const max = Math.max(1, top[0]?.total ?? 0);

    return $create("ol", { className: `links-domains ${isURL ? "links-urls" : ""}` }, top.map(({ label, total, counts }) => $create("li", { className: "links-domain" }, [
        isURL
            ? externalLink("links-domain-name", label, label, label)
            : $create("span", { className: "links-domain-name", title: label }, label),
        $create("div", { className: "links-domain-bar" }, accounts.filter(account => counts.has(account.name)).map(account => {
            const n = counts.get(account.name);
            const $segment = $create("span", {
                className: "links-domain-segment",
                tabIndex: 0,
                dataset: { username: account.name },
                style: { "--user-color": account.color, width: `${n / max * 100}%` }
            });
            addHoverTooltip($segment, () => ({
                rows: [ { color: account.color, text: `${account.name}: ${Text.count("link", n)}` } ]
            }));

            return $segment;
        })),
        $create("span", { className: "links-domain-count" }, numberFormatter.format(total)),
        $create("span", { className: "links-domain-shared", title: "Accounts that added this" }, Text.count("account", counts.size))
    ])));
});

export const renderLinksOverview = (function (data, view) {
    const accounts = data.filter(user => !hidden.has(user.name)).map(user => countLinks(user, view));
    if (accounts.length === 0) return $create("div", { className: "links-main" }, [ empty("No accounts selected.") ]);

    const totalEdits = sum(accounts.map(account => account.total)), linkEdits = sum(accounts.map(account => account.linkEdits));
    const domains = new Set(), pages = new Set();
    for (const account of accounts) {
        for (const domain of account.domains.keys()) domains.add(domain);
        for (const page of account.pages) pages.add(page);
    }

    return $create("div", { className: "links-main links-overview" }, [
        $create("div", { className: "links-cards" }, [
            card("Edits with links", percentFormatter.format(ratio(linkEdits, totalEdits)), `${numberFormatter.format(linkEdits)} of ${Text.count("edit", totalEdits)}`),
            card("Links added", numberFormatter.format(sum(accounts.map(account => account.links)))),
            card("Domains", numberFormatter.format(domains.size)),
            card("Pages", numberFormatter.format(pages.size))
        ]),
        section("Accounts", null, [
            $create("div", { className: "links-accounts" }, accounts.map(account => {
                const rate = ratio(account.linkEdits, account.total);

                let topDomain = null, topCount = 0;
                for (const [ domain, n ] of account.domains)
                    if (n > topCount) {
                        topDomain = domain;
                        topCount = n;
                    }

                return $create("div", { className: "links-account" }, [
                    $create("span", {
                        className: "links-account-name",
                        dataset: { username: account.name },
                        style: { "--user-color": account.color }
                    }, account.name),
                    $create("div", { className: "links-account-ring" }, [
                        createChart({
                            type: "doughnut",
                            data: {
                                labels: [ "Edits with links", "Other edits" ],
                                datasets: [ {
                                    data: [ account.linkEdits, account.total - account.linkEdits || Number(account.total === 0) ],
                                    backgroundColor: [ account.color, getThemeColor("border") ],
                                    borderWidth: 0
                                } ]
                            },
                            options: {
                                cutout: "74%",
                                plugins: {
                                    legend: { display: false },
                                    tooltip: {
                                        enabled: false,
                                        external: ({ chart, tooltip }) => {
                                            if (tooltip.opacity === 0) return hideTooltip();

                                            const { dataIndex, label } = tooltip.dataPoints[0];
                                            const n = dataIndex === 0 ? account.linkEdits : account.total - account.linkEdits;
                                            const rect = chart.canvas.getBoundingClientRect();
                                            showTooltip(chart.canvas, { x: rect.left + rect.width / 2, y: rect.top }, label, [ {
                                                color: chart.data.datasets[0].backgroundColor[dataIndex],
                                                text: `${numberFormatter.format(n)} (${percentFormatter.format(ratio(n, account.total))})`
                                            } ]);
                                        }
                                    }
                                }
                            }
                        }, "100%"),
                        $create("span", { className: "links-account-percent" }, percentFormatter.format(rate))
                    ]),
                    $create("span", { className: "links-account-detail" }, `${numberFormatter.format(account.linkEdits)} of ${Text.count("edit", account.total)}`),
                    $create("span", { className: "links-account-detail" }, `${Text.count("link", account.links)} · ${Text.count("domain", account.domains.size)}`),
                    topDomain
                        ? $create("span", { className: "links-account-top", title: `${topDomain} (${numberFormatter.format(topCount)})` }, topDomain)
                        : null
                ]);
            }))
        ]),
        ...(domains.size > 0
            ? [
                section("Top domains", null, [ rankedRows(accounts, "domains") ]),
                section("Top links", null, [ rankedRows(accounts, "urls", true) ])
            ]
            : [ empty("No external links were found in the returned edits.") ]
        )
    ]);
});
