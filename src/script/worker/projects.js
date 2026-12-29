export const loadSitematrix = (async function () {
    const url = `${self.location.origin}/sitematrix`, res = await fetch(url);
    if (!res.ok) throw new Error(`GET ${url} failed: HTTP ${res.status}`);

    const codeByHost = new Map(), hostByCode = new Map();
    for (const [ host, code ] of Object.entries(await res.json())) {
        codeByHost.set(host, code);
        hostByCode.set(code, host);
    }

    return { codeByHost, hostByCode };
});

export const resolveProjects = (function (projectRules, { codeByHost, hostByCode }) {
    const resolveCode = name => hostByCode.has(name) ? name : codeByHost.get(name);

    let all = false;
    const include = new Set(), exclude = new Set();

    for (const rule of projectRules) {
        const normalized = rule.toLowerCase();

        if (normalized === "*") {
            all = true;
            include.clear();
            exclude.clear();
            continue;
        }

        const negate = normalized.startsWith("!");
        const code = resolveCode(negate ? normalized.slice(1) : normalized);
        if (!code) continue;

        const target = all ? exclude : include;
        if (negate === all) target.add(code);
        else target.delete(code);
    }

    const toHosts = codes => new Set(Array.from(codes, code => hostByCode.get(code)));

    return {
        history: [
            ...(all ? [ "*" ] : [ ]),
            ...include,
            ...Array.from(exclude, code => `!${code}`)
        ],
        all,
        include: toHosts(include),
        exclude: toHosts(exclude)
    };
});
