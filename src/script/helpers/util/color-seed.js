import { setState } from "../state/history.js";

const CANDIDATES = 100;

const cache = new Map();
self.seed = 0;

const mix32 = (function (n) {
    n ^= n >>> 16;
    n = Math.imul(n, 0x85ebca6b);
    n ^= n >>> 13;
    n = Math.imul(n, 0xc2b2ae35);
    n ^= n >>> 16;

    return n >>> 0;
});

const getHash = (function (str, seed) {
    const len = str.length;
    let hash = (2_166_136_261 ^ mix32(seed ^ 0x9e3779b9)) >>> 0;
    for (let i = 0; i < len; i++) hash = Math.imul(hash ^ str.charCodeAt(i), 16_777_619);

    return mix32(hash ^ mix32(seed + len));
});

const getPaletteDistance = (function (names, seed) {
    const len = names.length, hues = new Array(len);
    let min = Infinity;
    for (let i = 0; i < len; i++) {
        const hue = hues[i] = getHash(names[i], seed) % 360;
        for (let j = 0; j < i; j++) {
            const diff = Math.abs(hue - hues[j]);
            min = Math.min(min, diff, 360 - diff);
        }
    }

    return min;
});

export const setColorSeed = (function (seed = 0) {
    if (seed === self.seed) return;
    self.seed = seed;
    cache.clear();
    setState({ seed });
});
export const pickColorSeed = (function (iterator) {
    const arr = Array.from(iterator);

    const currentSeed = self.seed, candidates = new Set();
    while (candidates.size < CANDIDATES) {
        const seed = crypto.getRandomValues(new Uint32Array(1))[0];
        if (seed !== currentSeed) candidates.add(seed);
    }

    let best, greatest = -Infinity;
    for (const candidate of candidates) {
        const distance = getPaletteDistance(arr, candidate);
        if (distance > greatest) {
            best = candidate;
            greatest = distance;
        }
    }

    setColorSeed(best);
});

export const seededColor = (function (str) {
    let ret = cache.get(str);
    if (ret) return ret;

    const hash = getHash(str, self.seed >>> 0);
    ret = `hsl(${hash % 360} ${46 + mix32(hash ^ 0x243f6a88) % 20}% ${66 + mix32(hash ^ 0xb7e15162) % 13}%)`;
    cache.set(str, ret);

    return ret;
});
