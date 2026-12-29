const encodeTitle = (function (title) { return encodeURIComponent(title.replaceAll(" ", "_")).replaceAll("'", "%27"); });

export const getOrigin = (function (project) { return new URL(`https://${project}`).origin; });
export const getPageURL = (function (project, title) { return new URL(`/wiki/${encodeTitle(title)}`, getOrigin(project)).href; });

export const getContributionsURL = (function (project, username) {
    return new URL(`/wiki/Special:Contributions/${encodeTitle(username)}`, getOrigin(project)).href;
});
export const getGlobalContributionsURL = (function (username) {
    return new URL(`/wiki/Special:GlobalContributions/${encodeTitle(username)}`, "https://meta.wikimedia.org").href;
});

export const getDiffURL = (function (project, revid, parentid) {
    const url = new URL("/w/index.php", getOrigin(project));
    url.searchParams.set("diff", revid);
    url.searchParams.set("oldid", parentid);

    return url.href;
});

export const getLogURL = (function (project, logid) {
    const url = new URL("/w/index.php", getOrigin(project));
    url.searchParams.set("title", "Special:Log");
    url.searchParams.set("logid", logid);

    return url.href;
});
