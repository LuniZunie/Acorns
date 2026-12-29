import { parseWikitext } from "../helpers/wiki/parse-wikitext.js";

export const EDIT_BATCH = 50;
const MAX_CONTRIBUTIONS = 500;

export const getExpectedEditRequests = (function (editCount) {
    if (!Number.isFinite(editCount) || editCount <= 0) return 0;

    return Math.ceil(editCount / MAX_CONTRIBUTIONS) + Math.ceil(editCount / EDIT_BATCH) * 2;
});

const revisionHidden = (function (rev) { return rev.slots?.main?.texthidden ?? rev.texthidden; });
const revisionContent = (function (rev) { return rev.slots?.main?.content ?? rev.content; });
const revisionModel = (function (rev) { return rev.slots?.main?.contentmodel ?? rev.contentmodel; });

export const revisionsParams = (function (revids) {
    return {
        action: "query",
        prop: "revisions",
        revids: revids.join("|"),
        rvprop: "ids|content|contentmodel",
        rvslots: "main"
    };
});

export const createEdit = (function (contrib) {
    return {
        title: contrib.title,
        revid: contrib.revid,
        parentid: contrib.parentid,

        timestamp: contrib.timestamp,
        comment: contrib.comment || "",
        tags: contrib.tags || [ ],
        sizediff: contrib.sizediff,

        categories: [ ],
        images: { "+": [ ], "-": [ ] },
        links: { "+": [ ], "-": [ ] },

        A: { c: [ ], i: [ ], l: [ ], d: false, _: false },
        B: { c: [ ], i: [ ], l: [ ], d: false, _: false }
    };
});

const diff = (function (a, b) {
    const has = new Set(b);

    return a.filter(x => !has.has(x));
});
const diffLinks = (function (a, b) {
    const has = new Set(b.map(link => link.toLowerCase()));

    return a.filter(link => !has.has(link.toLowerCase()));
});

export const finishEdit = (function (edit) {
    const { A, B } = edit;
    delete edit.A;
    delete edit.B;

    edit.categories = A.c;
    if (A._ || B._) return;

    edit.images = { "+": diff(A.i, B.i), "-": diff(B.i, A.i) };
    edit.links = { "+": diffLinks(A.l, B.l), "-": diffLinks(B.l, A.l) };
});

export const applyRevisions = (function (res, side, other, lookup, finish) {
    const store = (function (revid, content) {
        for (const edit of lookup(revid)) {
            edit[side] = content;
            if (edit[other].d) finish(edit);
        }
    });

    for (const bad of Object.values(res.query.badrevids || { }))
        for (const edit of lookup(bad.revid)) {
            edit[side].d = true;
            if (edit[other].d) finish(edit);
        }

    for (const page of res.query.pages || [ ])
        for (const rev of page.revisions || [ ])
            store(rev.revid, parseWikitext(revisionContent(rev), revisionModel(rev) !== "wikitext" || revisionHidden(rev)));
});
