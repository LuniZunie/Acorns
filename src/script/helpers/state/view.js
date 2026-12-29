const views = new WeakMap();

export const createView = (function ($content, save) {
    const view = { tab: null, data: undefined, memory: new Map(), save };
    views.set($content, view);

    return view;
});

export const getMemory = (function ($content, tab) {
    const { memory } = views.get($content);
    if (!memory.has(tab)) memory.set(tab, { });

    return memory.get(tab);
});
export const saveData = (function ($content, tab, data) {
    const view = views.get($content);
    if (view.tab !== tab || view.data === data) return;
    view.data = data;
    view.save();
});
