export const listenWhile = (function ($el, type, cb) {
    let shown = false;
    const listener = (function (evt) {
        shown ||= $el.isConnected;
        if ($el.isConnected) cb(evt);
        else if (shown) document.removeEventListener(type, listener);
    });
    document.addEventListener(type, listener);
});
