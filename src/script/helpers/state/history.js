const PATH = `${location.origin}${location.pathname}`;

let state = { ...history.state };

const merge = (function (changes) {
    state = { ...state, ...changes };
    for (const key in state) if (state[key] === undefined) delete state[key];

    return state;
});

export const getState = (function () { return state; });
export const setState = (function (changes) { history.replaceState(merge(changes), "", PATH); });
export const pushState = (function (changes) { history.pushState(merge(changes), "", PATH); });

export const onNavigate = (function (cb) {
    const listener = (function (evt) {
        if (!evt.state) return setState();
        const { seed } = state;
        state = evt.state;
        setState({ seed });
        cb(state);
    });
    window.addEventListener("popstate", listener);

    return () => window.removeEventListener("popstate", listener);
});
