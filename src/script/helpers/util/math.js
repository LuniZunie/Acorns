export const ratio = (function (a, b) { return b === 0 ? 0 : a / b; });

export const sum = (function (values) {
    const len = values.length;
    let ret = 0;
    for (let i = 0; i < len; i++) ret += values[i];

    return ret;
});

export const weight = (function (values) {
    const total = sum(values), len = values.length, ret = new Array(len);
    for (let i = 0; i < len; i++) ret[i] = values[i] / total;

    return ret;
});
