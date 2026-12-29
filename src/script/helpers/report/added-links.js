import { SITE_MATRIX } from "../../data/sitematrix.js";

let mediawikiSecondLevels = null, sourceMap = null;
const getMediawikiSecondLevels = (function () {
    if (sourceMap !== SITE_MATRIX.map) {
        sourceMap = SITE_MATRIX.map;
        mediawikiSecondLevels = new Set(Array.from(sourceMap.keys(), host => host.split(".").at(-2)?.toLowerCase()).filter(Boolean));
        mediawikiSecondLevels.add("toolforge").add("wmcloud").add("wmflabs");
    }

    return mediawikiSecondLevels;
});

const getURL = (function (link) { try { return typeof link === "string" ? new URL(link) : null; } catch { return null; } });
const isBlacklistedLink = (function (url) {
    if (url === null) return true;
    if (!url.protocol.startsWith("http")) return true;

    const parts = url.hostname.toLowerCase().split("."), first = parts.at(-1);

    return (first === "org" || first === "com") && getMediawikiSecondLevels().has(parts.at(-2));
});

const getArchivedURL = (function (url) {
    const match = this.archivedLink.exec(url.href);

    return match && getURL(match[1]);
}).bind({
    archivedLink: /^https?:\/\/(?:web\.archive\.org\/web|archive\.(?:today|ph|is|li|md|vn|fo)|ghostarchive\.org\/archive)\/[^/]+\/(https?:\/\/?.+)$/i
});

export const isRevert = (function (edit) { return edit.tags?.some(tag => this.revertTags.has(tag)) ?? false; }).bind({ revertTags: new Set([ "mw-undo", "mw-rollback" ]) });

export const isCommonDomain = (function (host) {
    const parts = host.split(":")[0].split(".");
    for (let i = 0; i < parts.length - 1; i++)
        if (this.commonDomains.has(parts.slice(i).join("."))) return true;

    return false;
}).bind({
    commonDomains: new Set([
        "archive.org", "archive.today", "archive.ph", "archive.is", "webcitation.org", "ghostarchive.org",
        "doi.org", "jstor.org", "pubmed.ncbi.nlm.nih.gov", "ncbi.nlm.nih.gov", "arxiv.org", "semanticscholar.org", "worldcat.org", "issn.org", "hdl.handle.net",
        "google.com", "youtube.com", "youtu.be", "twitter.com", "x.com", "facebook.com", "instagram.com", "linkedin.com",
        "nytimes.com", "washingtonpost.com", "theguardian.com", "bbc.com", "bbc.co.uk", "reuters.com", "apnews.com", "cnn.com",
        "wsj.com", "ft.com", "bloomberg.com", "forbes.com", "npr.org", "nbcnews.com", "cbsnews.com", "abcnews.go.com", "usatoday.com",
        "latimes.com", "time.com", "telegraph.co.uk", "independent.co.uk", "thetimes.co.uk", "aljazeera.com", "timesofindia.indiatimes.com", "thehindu.com",
        "britannica.com", "imdb.com"
    ])
});

export const getAddedLinks = (function* (edit) {
    const added = edit.links?.["+"];
    if (!Array.isArray(added)) return;

    for (const link of added) {
        const url = getURL(link);
        if (isBlacklistedLink(url)) continue;
        yield { link, host: (getArchivedURL(url) ?? url).host.toLowerCase().replace(/^www[0-9]*\./, ""), target: url.toString() };
    }
});
