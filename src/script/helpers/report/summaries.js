const SECTION = /\/\*[\s\S]*?\*\//g;

export const normalizeSummary = (function (comment) {
    return String(comment ?? "")
        .replace(SECTION, " ")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim()
        .replace(/[\s.,;:!?]+$/, "");
});

export const getSummaryWords = (function (comment) {
    const text = String(comment ?? "")
        .replace(SECTION, " ")
        .replace(/https?:\/\/\S+/gi, " ")
        .replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, " $1 ")
        .replaceAll("\u2019", "'")
        .toLowerCase();

    const words = new Set();
    for (const [ word ] of text.matchAll(/\p{L}[\p{L}\p{M}\p{N}]*(?:['-][\p{L}\p{M}\p{N}]+)*/gu))
        if (word.length > 1 && !this.stopWords.has(word)) words.add(word);

    return words;
}).bind({
    stopWords: new Set((
        "a about above after again all also am an and any are as at be because been before being below between both but by can could " +
        "did do does doing down during each few for from further had has have having he her here hers him his how i if in into is it its " +
        "itself just me more most my no nor not now of off on once only or other our out over own per same she should so some such than " +
        "that the their them then there these they this those through to too under until up us very via was we were what when where which " +
        "while who whom why will with would you your"
    ).split(" "))
});
