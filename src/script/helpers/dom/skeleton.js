import { $create } from "./dom.js";

const MAX_ACCOUNTS = 8, DEFAULT_ACCOUNTS = 3;

const linkModes = [ "Overview", "Domains", "Full links", "Overlap" ];
const linkModeValues = [ "overview", "domain", "full", "overlap" ];
const reportModes = {
    overview: [ ],
    compare: [ ],
    interaction: [ "Pages", "Overlap", "Accounts" ],
    tags: [ "Device", "Editor", "Tags" ],
    summaries: [ "Summaries", "Words", "Accounts" ]
};

const block = (function (className = "", style, tag = "div", text) {
    return $create(tag, { className: `skeleton ${className}`.trim(), style }, text);
});
const line = (function (i = 0, className = "") {
    return block(`skeleton-line ${className}`, { width: this.widths[i % this.widths.length] }, "span");
}).bind({ widths: [ "72%", "55%", "86%", "63%", "78%" ] });
const repeat = (function (n, create) { return Array.from({ length: n }, (_, i) => create(i)); });

const timecards = (function (accounts) {
    return $create("div", { className: "timecard-page" }, repeat(Math.min(accounts, 6), () => $create("section", { className: "timecard" }, [
        block("timecard-caption", { width: "40%", margin: "0 auto" }),
        block("", { "aspect-ratio": "2.6", "border-radius": "8px" })
    ])));
});

const calendar = (function () {
    return $create("section", { className: "calendar-page" }, [
        $create("div", { className: "calendar-main" }, [
            $create("div", { className: "calendar-header" }, [
                $create("div", { className: "calendar-year-window" }, [
                    block("skeleton-year")
                ])
            ]),
            $create("div", { className: "calendar-months-window" }, [
                $create("div", { className: "calendar-year-panel" }, repeat(12, () => $create("section", { className: "calendar-month" }, [
                    block("calendar-month-title", undefined, "h2", "Month"),
                    $create("div", { className: "calendar-month-grid" }, [
                        ...repeat(7, () => $create("span", { className: "calendar-weekday" })),
                        ...repeat(30, () => $create("span", { className: "calendar-day" }))
                    ])
                ])))
            ])
        ]),
        $create("nav", { className: "calendar-nav" }, repeat(5, () => block("calendar-nav-button")))
    ]);
});

const timeline = (function () {
    const entry = i => $create("article", { className: "edit-timeline-entry" }, [
        $create("div", { className: "edit-timeline-meta" }, [
            block("skeleton-line", { width: "4.5rem" }, "span"),
            line(i)
        ]),
        $create("div", { className: "edit-timeline-page-links" }, [
            block("edit-timeline-kind", { width: "3.5rem" }, "span", "Edit"),
            line(i + 2)
        ])
    ]);

    return $create("section", { className: "edit-timeline-page" }, [
        $create("div", { className: "edit-timeline-days" }, repeat(3, day => $create("section", { className: "edit-timeline-day" }, [
            $create("h2", { className: "edit-timeline-date" }, [
                block("skeleton-line", { width: "9rem" }, "span")
            ]),
            ...repeat(6, i => entry(i + day))
        ]))),
        $create("nav", { className: "edit-timeline-navigation" }, [
            $create("div", { className: "edit-timeline-wheel" }, repeat(5, i => block("edit-timeline-date-button", { "--turn": i - 2 }, "div", "Mon, Jan 1")))
        ])
    ]);
});

const linksState = (function (state) {
    const [ mode, reverts, search ] = String(state ?? "").split(";");

    return {
        mode: linkModeValues.includes(mode) ? mode : linkModeValues[0],
        reverts: reverts?.split(",")[0] === "true",
        search: search ?? ""
    };
});

const linksOverview = (function (accounts) {
    return $create("div", { className: "links-main links-overview" }, [
        $create("div", { className: "links-cards" }, [ "Edits with links", "Links added", "Domains", "Pages" ].map((label, i) => $create("div", { className: "links-card" }, [
            block("links-card-value", { width: "45%" }, "span", "0"),
            $create("span", { className: "links-card-label" }, label),
            i === 0 ? block("links-card-detail", { width: "70%" }, "span", "0") : null
        ]))),
        $create("section", { className: "links-overview-section" }, [
            $create("h3", { className: "links-overview-title" }, "Accounts"),
            $create("div", { className: "links-accounts" }, repeat(Math.min(accounts, 4), i => $create("div", { className: "links-account" }, [
                line(i, "links-account-name"),
                $create("div", { className: "links-account-ring" }, [
                    block("skeleton-circle")
                ]),
                block("links-account-detail", { width: "60%" }, "span", "0")
            ])))
        ])
    ]);
});

const linksList = (function (state) {
    return $create("div", { className: "links-main" }, [
        $create("div", { className: "links-filter-bar" }, [
            $create("input", { className: "links-search", type: "text", placeholder: "Search", value: state.search, disabled: "", tabindex: "-1" }),
            $create("div", { className: "links-reverts-toggle" }, [ "Show reverts", "Hide reverts" ].map((label, i) => $create(
                "div",
                { className: "links-reverts-button", "aria-pressed": String(state.reverts === (i === 0)) },
                label
            )))
        ]),
        $create("div", { className: "links-list" }, repeat(8, i => $create("div", { className: "link-item" }, [
            $create("div", { className: "link-item-header" }, [
                line(i, "link-button"),
                $create("div", { className: "link-breakdown" }, [
                    block("link-stat", { width: "4rem" }, "span", "0"),
                    block("link-stat", { width: "4rem" }, "span", "0")
                ])
            ])
        ])))
    ]);
});

const createModes = (function (labels, active = 0) {
    return $create("div", { className: "links-controls" }, labels.map((label, i) => $create("div", { className: "links-mode-button", "aria-pressed": String(i === active) }, label)));
});

const links = (function (accounts, data) {
    const state = linksState(data), { mode } = state;

    return $create("section", { className: "links-page" }, [
        createModes(linkModes, linkModeValues.indexOf(mode)),
        mode === "overview" || mode === "overlap" ? linksOverview(accounts) : linksList(state)
    ]);
});

const report = (function (modes) {
    return $create("section", { className: "links-page report-page" }, [
        modes.length ? createModes(modes) : null,
        $create("div", { className: "links-main" }, [
            $create("div", { className: "links-list" }, repeat(8, i => $create("div", { className: "link-item" }, [
                $create("div", { className: "link-item-header" }, [
                    line(i, "link-button"),
                    $create("div", { className: "link-breakdown" }, repeat(2, () => block("link-stat", { width: "4rem" }, "span", "0")))
                ])
            ])))
        ])
    ]);
});

export const createTabSkeleton = (function (tab, { accounts, state } = { }) {
    const n = Math.min(Math.max(Number(accounts) || DEFAULT_ACCOUNTS, 1), MAX_ACCOUNTS);

    let $page;
    switch (tab) {
        case "timecards": $page = timecards(n); break;
        case "calendar": $page = calendar(); break;
        case "timeline": $page = timeline(); break;
        case "links": $page = links(n, state); break;
        case "overview":
        case "compare":
        case "interaction":
        case "tags":
        case "summaries": $page = report(reportModes[tab]); break;
        default: return null;
    }

    $page.classList.add("tab-skeleton");
    $page.setAttribute("role", "status");
    $page.setAttribute("aria-busy", "true");
    $page.setAttribute("aria-label", "Loading");
    for (const $child of $page.children) $child.setAttribute("aria-hidden", "true");

    return $page;
});
