const slimEdit = (function (user, project, { title, revid, parentid, timestamp, comment }) {
    return { name: user.name, project: project.project, title, revid, parentid, timestamp, comment, date: new Date(timestamp).valueOf() };
});

export const collectGroups = (async function (data, extractors) {
    const results = { }, entries = Object.entries(extractors);
    for (const [ name ] of entries)
        results[name] = { all: new Map(), distinct: new Map(data.map(user => [ user.name, 0 ])), groups: [ ] };

    const eachEdit = (async function (cb) {
        for (const user of data)
            for (const project of user.projects || [ ])
                for await (const edit of project.edits) cb(user, project, edit);
    });

    await eachEdit((user, project, edit) => {
        for (const [ name, { keys } ] of entries) {
            const { all, distinct } = results[name];
            for (const [ key, info ] of keys(edit, project)) {
                let group = all.get(key);
                if (!group) all.set(key, group = { key, ...info, counts: new Map(), edits: [ ] });
                if (!group.counts.has(user.name)) distinct.set(user.name, distinct.get(user.name) + 1);
                group.counts.set(user.name, (group.counts.get(user.name) ?? 0) + 1);
            }
        }
    });

    for (const [ name, { select } ] of entries) {
        const result = results[name];
        result.groups = select(Array.from(result.all.values()));
        result.all = new Map(result.groups.map(group => [ group.key, group ]));
    }

    await eachEdit((user, project, edit) => {
        let slim;
        for (const [ name, { keys, limit = Infinity } ] of entries)
            for (const [ key ] of keys(edit, project)) {
                const group = results[name].all.get(key);
                if (!group) continue;

                group.kept ??= new Map();
                const kept = group.kept.get(user.name) ?? 0;
                if (kept >= limit) continue;

                group.kept.set(user.name, kept + 1);
                group.edits.push(slim ??= slimEdit(user, project, edit));
            }
    });

    for (const result of Object.values(results)) {
        delete result.all;
        for (const group of result.groups) {
            delete group.kept;
            group.edits.sort((a, b) => a.date - b.date);
        }
    }

    return results;
});

export const sumCounts = (function (counts) {
    let sum = 0;
    for (const n of counts.values()) sum += n;

    return sum;
});

export const filterGroups = (function (groups, hidden, min = 2) {
    const visible = [ ];
    for (const group of groups) {
        const counts = new Map(Array.from(group.counts).filter(([ name ]) => !hidden.has(name)));
        if (counts.size < min) continue;
        visible.push({ ...group, counts, total: sumCounts(counts), edits: group.edits?.filter(edit => !hidden.has(edit.name)) });
    }

    return visible;
});

export const getPairs = (function (groups, distinct) {
    const pairs = new Map();
    for (const { counts, label } of groups) {
        const names = Array.from(counts.keys()).sort((a, b) => a.localeCompare(b));
        for (let i = 0; i < names.length; i++)
            for (let j = i + 1; j < names.length; j++) {
                const key = `${names[i]}|${names[j]}`;
                if (!pairs.has(key)) pairs.set(key, { a: names[i], b: names[j], items: [ ] });
                pairs.get(key).items.push(label);
            }
    }

    return Array.from(pairs.values(), pair => ({
        ...pair,
        similarity: pair.items.length / (distinct.get(pair.a) + distinct.get(pair.b) - pair.items.length)
    })).sort((a, b) => b.items.length - a.items.length || b.similarity - a.similarity || a.a.localeCompare(b.a) || a.b.localeCompare(b.b));
});
