export const getLockLabel = (function ({ params } = { }) {
    if ([ params?.added ?? params?.["0"] ].flat().some(status => String(status).split(", ").includes("locked"))) return "Lock";
    if ([ params?.removed ?? params?.["1"] ].flat().some(status => String(status).split(", ").includes("locked"))) return "Unlock";

    return "Lock status change";
});

export const getBlockLabel = (function (block) { return block.unblock ? "Unblock" : block.reblock ? "Reblock" : "Block"; });

export const formatExpiry = (function (expiry, format) {
    if (!expiry || /^(infinite|infinity|indefinite|never)$/i.test(expiry)) return "Indefinite";
    const date = new Date(expiry);

    return Number.isNaN(date.getTime()) ? String(expiry) : format(date);
});

export const plainReason = (function (text) {
    return String(text ?? "")
        .replace(/<!--[\s\S]*?-->/g, "")
        .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
        .replace(/(^|\s):(?:w:)?(?:[a-z-]{2,12}:)?(?=\S)/g, "$1")
        .replace(/\s+/g, " ")
        .trim();
});
