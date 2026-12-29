import { $, $$, $create } from "../../helpers/dom/dom.js";

import { listenWhile } from "../../helpers/dom/listen.js";
import { pickColorSeed, seededColor } from "../../helpers/util/color-seed.js";
import { hidden, accountsChanged, toggleAccount, showOnly, showAll } from "../../helpers/report/accounts.js";

export const renderAccounts = (function ($accounts, data) {
    const names = data.map(user => user.name);

    const $title = $create("h2", { className: "accounts-title" });
    const $showAll = $create("button", { className: "accounts-link", type: "button" }, "Show all", [ [ "click", () => showAll() ] ]);

    const update = (function () {
        $title.textContent = hidden.size ? `Accounts (${names.length - hidden.size} of ${names.length})` : `Accounts (${names.length})`;
        $showAll.hidden = hidden.size === 0;
        for (const $button of $$(".accounts-toggle", $accounts)) {
            const { username } = $button.dataset;
            $button.setAttribute("aria-pressed", String(!hidden.has(username)));
            $button.title = `${hidden.has(username) ? "Show" : "Hide"} ${username}`;
            $button.style.setProperty("--user-color", seededColor(username));
        }
    });

    $accounts.replaceChildren($create("div", { className: "accounts" }, [
        $create("div", { className: "accounts-header" }, [
            $title,
            $showAll,
            $create("button", { className: "accounts-link", type: "button", title: "Give the accounts new colors" }, "Recolor", [
                [ "click", () => {
                    pickColorSeed(names);
                    accountsChanged();
                } ]
            ])
        ]),
        $create("ul", { className: "accounts-list" }, names.map(name => $create("li", { className: "accounts-item" }, [
            $create("button", { className: "accounts-toggle", type: "button", dataset: { username: name } }, [
                $create("span", undefined, name)
            ], [ [ "click", () => toggleAccount(name) ] ]),
            names.length > 1
                ? $create("button", { className: "accounts-link", type: "button", title: `Show only ${name}` }, "Only", [ [ "click", () => showOnly(name, names) ] ])
                : null
        ])))
    ]));

    update();
    listenWhile($title, "accounts-changed", update);
});

$("#accounts-toggle").addEventListener("click", evt => evt.currentTarget.setAttribute("aria-expanded", String($("#accounts").classList.toggle("open"))));
