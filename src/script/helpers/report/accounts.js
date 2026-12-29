export const hidden = new Set();

export const accountsChanged = (function () { document.dispatchEvent(new CustomEvent("accounts-changed")); });

export const toggleAccount = (function (name) {
    if (!hidden.delete(name)) hidden.add(name);
    accountsChanged();
});
export const showOnly = (function (name, names) {
    hidden.clear();
    for (const other of names) if (other !== name) hidden.add(other);
    accountsChanged();
});
export const showAll = (function () {
    hidden.clear();
    accountsChanged();
});
