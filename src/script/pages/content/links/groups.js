import { scoreSearch } from "../../../helpers/util/search.js";
import { isCommonDomain } from "../../../helpers/report/added-links.js";
import { hidden } from "../../../helpers/report/accounts.js";

import { getAddedLinks } from "./data.js";

export const groupLinks = (function (data, view, byURL) {
    const groups = new Map();
    for (const { name, ...user } of data) {
        if (hidden.has(name)) continue;
        for (const { link, target, host, edit, project } of getAddedLinks(user, view)) {
            if (!view.commonLinks && isCommonDomain(host)) continue;

            const label = byURL ? target : host;
            let group = groups.get(label);
            if (!group) groups.set(label, group = { label, host, additions: 0, accounts: new Map(), pages: new Set(), edits: new Map() });

            group.additions++;
            group.accounts.set(name, (group.accounts.get(name) ?? 0) + 1);
            if (edit.title) group.pages.add(`${project}:${edit.title}`);

            const key = `${project}:${edit.revid}`, known = group.edits.get(key);
            if (known) known.count++;
            else group.edits.set(key, { ...edit, name, project, host, link, date: Date.parse(edit.timestamp), count: 1 });
        }
    }

    const ret = [ ];
    for (const group of groups.values()) {
        if (view.sharedLinks && group.accounts.size < 2) continue;
        group.edits = Array.from(group.edits.values()).sort((a, b) => a.date - b.date);
        ret.push(group);
    }
    ret.sort((a, b) =>
        b.accounts.size - a.accounts.size ||
        b.additions - a.additions ||
        b.edits.length - a.edits.length ||
        b.pages.size - a.pages.size ||
        a.label.localeCompare(b.label)
    );

    return view.search ? scoreSearch(view.search, ret, group => group.label) : ret;
});
