import { $ } from "../helpers/dom/dom.js";

import { getState, setState } from "../helpers/state/history.js";
import { normalizeUser } from "../helpers/wiki/normalize-user.js";
import { parseSocklist } from "../helpers/wiki/parse-spi.js";

import { initImport } from "../elements/start/import.js";

import { SITE_MATRIX } from "../data/sitematrix.js";

const $users = $("#user-pill-input"), $projects = $("#project-pill-input"), importer = initImport($users);
let filling = false;

const isSame = (function (a, b) { return a.length === b.length && a.every((value, i) => value === b[i]); });

const checkUsers = (function () {
    const seen = new Set();
    for (const $pill of $users.children) {
        const name = normalizeUser($pill.value);
        if (!name || seen.has(name)) {
            $pill.remove();
            continue;
        }

        seen.add(name);
        $pill.value = name;
    }
});
const checkProjects = (function () {
    if (!SITE_MATRIX.set?.size) return;
    for (const $pill of $projects.children) {
        const value = $pill.value.toLowerCase(), exclude = value.startsWith("!");
        if (value === "*") {
            $pill.value = value;
            continue;
        }

        const name = exclude ? value.slice(1) : value;
        const code = SITE_MATRIX.set.has(name) ? name : SITE_MATRIX.map.get(name);
        if (code) $pill.value = exclude ? `!${code}` : code;
        else $pill.remove();
    }
});

export const readForm = (function () { return { users: $users.values(), projects: $projects.values() }; });
export const fillForm = (function ({ users, projects }) {
    filling = true;
    for (const [ $input, values ] of [ [ $users, users ], [ $projects, projects ] ]) {
        if (!Array.isArray(values) || isSame(values, $input.values())) continue;
        $input.clear();
        $input.add(values);
    }
    filling = false;
});
export const setFormDisabled = (function (disabled) {
    for (const input of [ $users, $projects, importer ])
        if (disabled) input.disable();
        else input.enable();
});

$users.parseWith(parseSocklist);

export const setSitematrix = (function (sitematrix) {
    const set = new Set(), map = new Map(), suggestions = [ "*" ];
    for (const [ host, code ] of Object.entries(sitematrix)) {
        set.add(code);
        map.set(host, code);
        suggestions.push(host, code, `!${host}`, `!${code}`);
    }

    Object.assign(SITE_MATRIX, { set, map });
    $projects.suggest(suggestions);
});

for (const [ $input, check ] of [ [ $users, checkUsers ], [ $projects, checkProjects ] ])
    $input.addEventListener("pills-changed", () => {
        check();
        if (!filling && !getState().submit) setState(readForm());
    });
