const allowedErrors = (function (len) { return len <= 2 ? 0 : len <= 4 ? 1 : len <= 8 ? 2 : 3; });
const isSeparator = (function (c) { return this.test(c); }).bind(/[\s\-_.,;:/\\|()[\]{}]/);
const tokenize = (function (text) { return text.split(this).filter(Boolean); }).bind(/[\s\-_.,;:/\\|()[\]{}]+/);
const normalize = (function (text) {
    return String(text ?? "").normalize("NFKD").replace(/\p{M}+/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
});

const prefixDistance = (function (query, word, max) {
    const m = query.length, n = word.length;
    let prev2 = null, prev = Array.from({ length: n + 1 }, (_, i) => i);
    for (let i = 1; i <= m; i++) {
        const cur = new Array(n + 1), c = query.charCodeAt(i - 1), c2 = query.charCodeAt(i - 2);
        let min = cur[0] = i;
        for (let j = 1; j <= n; j++) {
            const d = word.charCodeAt(j - 1);
            let x = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (c !== d));
            if (i > 1 && j > 1 && c === word.charCodeAt(j - 2) && c2 === d) x = Math.min(x, prev2[j - 2] + 1);

            cur[j] = x;
            if (x < min) min = x;
        }

        if (min > max) return Infinity;
        prev2 = prev;
        prev = cur;
    }

    return Math.min(...prev);
});

const scoreToken = (function (token, word) {
    const len = token.length;
    if (word === token) return 0;
    if (word.startsWith(token)) return 0.1 + 0.4 * (1 - len / word.length);
    if (len >= 2 && word.includes(token)) return 1;
    if (len < 3) return Infinity;

    const max = allowedErrors(len), d = prefixDistance(token, word, max);

    return d <= max ? 1.5 + d : Infinity;
});

const scoreItem = (function ({ text, compact, words }, query, tokens, compactQuery) {
    const len = text.length, n = words.length;
    if (text === query) return 0;
    if (text.startsWith(query)) return 1 + (len - query.length) / (len + 1);

    let i = text.indexOf(query);
    if (i !== -1) return (isSeparator(text[i - 1]) ? 2 : 3) + i / (len + 1);

    if (compactQuery.length >= 3 && (i = compact.indexOf(compactQuery)) !== -1) return 3.5 + i / (compact.length + 1);
    if (!tokens.length) return Infinity;

    const used = new Set();
    let total = 0;
    for (const token of tokens) {
        let best = Infinity, i2 = -1;
        for (i = 0; i < n; i++) {
            if (used.has(i)) continue;
            const x = scoreToken(token, words[i]);
            if (x < best) {
                best = x;
                i2 = i;
            }
        }

        if (best === Infinity) return Infinity;
        used.add(i2);
        total += best;
    }

    return 4 + total / tokens.length;
});

export const createSearch = (function (values, getText = (x => x)) {
    const items = [ ];
    for (const value of new Set(values)) {
        const text = normalize(getText(value));
        if (!text) continue;

        const words = tokenize(text);
        items.push({ value, text, words, compact: words.join(""), i: items.length });
    }

    return (function (search, limit = Infinity) {
        const query = normalize(search);
        if (!query) return items.slice(0, limit).map(item => item.value);

        const tokens = tokenize(query), compactQuery = tokens.join(""), ret = [ ];
        for (const item of items) {
            const score = scoreItem(item, query, tokens, compactQuery);
            if (score !== Infinity) ret.push({ item, score });
        }
        ret.sort((a, b) => a.score - b.score || a.item.text.length - b.item.text.length || a.item.i - b.item.i);

        return ret.slice(0, limit).map(({ item }) => item.value);
    });
});

export const scoreSearch = (function (search, values, getText) { return createSearch(values, getText)(search); });
