export const openTab = (function (tab, data) { document.dispatchEvent(new CustomEvent("open-tab", { detail: { tab, data } })); });
