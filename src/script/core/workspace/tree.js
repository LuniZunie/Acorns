const _ = null;
const row = (function (...children) { return { dir: "row", children }; });
const column = (function (...children) { return { dir: "column", children }; });
export const PRESETS = [
    [ "One tab", _ ],
    [ "Two columns", row(_, _) ],
    [ "Two rows", column(_, _) ],
    [ "Three columns", row(_, _, _) ],
    [ "One left, two right", row(_, column(_, _)) ],
    [ "Two left, one right", row(column(_, _), _) ],
    [ "One above, two below", column(_, row(_, _)) ],
    [ "Four tabs", column(row(_, _), row(_, _)) ]
];

export const isSplit = (function (node) { return Boolean(node?.dir); });
export const even = (function (length) { return Array(length).fill(1 / length); });

export const walk = (function (node, rect, onLeaf, onDivider) {
    if (!isSplit(node)) return onLeaf(node, rect);

    const row = node.dir === "row", sizes = node.sizes ?? even(node.children.length);
    const last = node.children.length - 1;
    let start = row ? rect.x : rect.y;
    for (let i = 0; i <= last; i++) {
        const size = sizes[i] * (row ? rect.width : rect.height);
        walk(node.children[i], row ? { ...rect, x: start, width: size } : { ...rect, y: start, height: size }, onLeaf, onDivider);
        start += size;
        if (i < last) onDivider?.(node, i, row ? { ...rect, x: start } : { ...rect, y: start }, rect);
    }
});
export const FULL = { x: 0, y: 0, width: 1, height: 1 };
export const place = (function ($el, { x, y, width, height }) {
    Object.assign($el.style, { left: `${x * 100}%`, top: `${y * 100}%`, width: `${width * 100}%`, height: `${height * 100}%` });
});
