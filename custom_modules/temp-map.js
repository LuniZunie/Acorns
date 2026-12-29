class TempMap {
    #timeout;

    #store;
    #timeouts;
    #timeoutCallbacks;

    constructor (timeout) {
        if (timeout !== undefined && (!Number.isFinite(timeout) || timeout < 0))
            throw new RangeError("(TempMap) Argument[0] must be a non-negative finite number");

        this.#timeout = timeout;

        this.#store = new Map();
        this.#timeouts = new Map();
        this.#timeoutCallbacks = new Map();
    }

    #clearTimeout (key) {
        const timer = this.#timeouts.get(key);

        if (timer !== undefined) {
            clearTimeout(timer);
            this.#timeouts.delete(key);
        }
    }

    #startTimeout (key) {
        if (this.#timeout === undefined) return;
        this.#timeouts.set(key, setTimeout(() => {
            const callbacks = this.#timeoutCallbacks.get(key) ?? [ ];
            this.delete(key);
            for (const cb of callbacks) cb();
        }, this.#timeout));
    }

    clear () {
        for (const timeout of this.#timeouts.values())
            clearTimeout(timeout);

        this.#store.clear();
        this.#timeouts.clear();
        this.#timeoutCallbacks.clear();
    }

    has (key) {
        return this.#store.has(key);
    }

    get (key) {
        return this.#store.get(key);
    }

    set (key, value) {
        const exists = this.#store.has(key);
        if (exists) {
            this.#store.delete(key);
            this.#clearTimeout(key);
        }

        this.#store.set(key, value);

        this.#startTimeout(key);

        return this;
    }

    renew (key, setter = () => { }) {
        if (typeof setter !== "function")
            throw new TypeError("(TempMap.renew) Argument[1] must be a function");

        if (this.#store.has(key)) {
            this.#clearTimeout(key);
            this.#startTimeout(key);

            return this.#store.get(key);
        }

        const value = setter();
        this.#store.set(key, value);
        this.#startTimeout(key);

        return value;
    }

    delete (key) {
        if (!this.#store.has(key)) return false;

        this.#store.delete(key);
        this.#clearTimeout(key);
        this.#timeoutCallbacks.delete(key);

        return true;
    }

    addTimeoutListener (key, cb) {
        if (!this.#timeoutCallbacks.has(key)) this.#timeoutCallbacks.set(key, [ ]);
        this.#timeoutCallbacks.get(key).push(cb);
    }

    get timeout () {
        return this.#timeout;
    }

    get size () {
        return this.#store.size;
    }

    keys () {
        return this.#store.keys();
    }

    values () {
        return this.#store.values();
    }

    entries () {
        return this.#store.entries();
    }

    [Symbol.iterator] () {
        return this.#store[Symbol.iterator]();
    }
}

export { TempMap };
