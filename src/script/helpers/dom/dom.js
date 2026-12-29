export const $ = (function (selector, $context = document) { return $context.querySelector(selector); });
export const $$ = (function (selector, $context = document) { return $context.querySelectorAll(selector); });

export const $text = (function (text) { return document.createTextNode(text); });
export const $create = (function (tag, attributes = { }, $$children = "", listeners = [ ], onConnect) {
    const $el = document.createElement(tag);
    for (const [ key, value ] of Object.entries(attributes))
        switch (key) {
            case "className": $el.className = value; break;
            case "dataset": Object.assign($el.dataset, value); break;
            case "style": {
                if (typeof value === "string") $el.style.cssText = value;
                else for (const [ property, x ] of Object.entries(value ?? { }))
                    if (property.includes("-")) $el.style.setProperty(property, x);
                    else $el.style[property] = x;
            } break;
            default: $el.setAttribute(key, value);
        }

    if (Array.isArray($$children))
        for (const $child of $$children) $child && $el.append($child);
    else if ($$children) $el.textContent = $$children;

    for (const [ type, cb, options ] of listeners) $el.addEventListener(type, evt => cb($el, evt), options);

    if (onConnect) {
        const observer = new MutationObserver(() => {
            if (!$el.isConnected) return;
            observer.disconnect();
            onConnect($el);
        });
        observer.observe(document.body, { childList: true, subtree: true });
    }

    return $el;
});
