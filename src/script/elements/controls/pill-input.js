import { createSearch } from "../../helpers/util/search.js";

const MAX_SUGGESTIONS = 20;

class PillInput extends HTMLElement {
    #$container;
    #$pills;
    #$input;
    #$suggestions;
    #$copy;
    #$paste;
    #$clear;
    #initialized = false;
    #disabled = false;
    #search = null;
    #parse = null;

    constructor () {
        super();
        this.attachShadow({ mode: "open" });
    }

    connectedCallback () {
        if (this.#initialized) return;
        this.#initialized = true;
        this.#render();

        const initial = this.getAttribute("pill-input-default");
        if (initial) this.#consume(initial, true);

        this.#applyDisabled();
    }

    get delimiters () {
        return this.getAttribute("pill-input-delimiters") ?? "";
    }

    get disabled () {
        return this.#disabled;
    }

    get children () {
        return Array.from(this.#$pills.children);
    }

    disable () {
        this.toggle(true);
    }

    enable () {
        this.toggle(false);
    }

    toggle (force) {
        this.#disabled = force === undefined ? !this.#disabled : !!force;
        this.#applyDisabled();

        return this.#disabled;
    }

    suggest (values) {
        this.#search = createSearch(Array.from(values, String));
        this.#updateSuggestions();

        return this;
    }

    parseWith (parse) {
        this.#parse = parse;

        return this;
    }

    add (values) {
        if (this.#disabled) return;
        for (const value of values) this.#addPill(value);
    }

    paste (text) {
        if (this.#disabled) return;

        const values = this.#parse?.(text);
        if (values) this.add(values);
        else this.#consume(text, true);
    }

    values () {
        return this.children.map($pill => $pill.value);
    }

    clear () {
        this.#$pills.replaceChildren();
        this.#pillsChanged();
    }

    #render () {
        this.shadowRoot.innerHTML = `
            <link rel="stylesheet" href="/css/elements/controls/pill-input.css">
            <div class="container" part="container">
                <div class="input-content">
                    <span class="pills"></span>
                    <input type="text" class="text" autocomplete="off" spellcheck="false">
                </div>
                <div class="actions">
                    <button type="button" class="copy">Copy</button>
                    <button type="button" class="paste">Paste</button>
                    <button type="button" class="clear">Clear</button>
                </div>
                <div class="suggestions" role="listbox" hidden></div>
            </div>
        `;

        const $ = selector => this.shadowRoot.querySelector(selector);
        this.#$container = $(".container");
        this.#$pills = $(".pills");
        this.#$input = $(".text");
        this.#$suggestions = $(".suggestions");
        this.#$copy = $(".copy");
        this.#$paste = $(".paste");
        this.#$clear = $(".clear");

        this.#$container.addEventListener("click", evt => {
            if (!this.#disabled && evt.target === evt.currentTarget) this.#$input.focus();
        });

        this.#$input.addEventListener("paste", evt => this.#onPaste(evt));
        this.#$input.addEventListener("input", evt => this.#onInput(evt));
        this.#$input.addEventListener("keydown", evt => this.#onKeyDown(evt));
        this.#$input.addEventListener("blur", () => {
            this.#commit();
            this.#hideSuggestions();
        });

        this.#$copy.addEventListener("click", async () => {
            try {
                const delimiter = [ ...this.delimiters ][0] ?? "\n";
                await navigator.clipboard.writeText(this.values().join(delimiter));
            } catch (err) { console.error("Failed to copy pill input values to the clipboard.", err); }
        });
        this.#$paste.addEventListener("click", async () => {
            try {
                this.paste(await navigator.clipboard.readText());
            } catch (err) { console.error("Failed to paste pill input values from the clipboard.", err); }
        });
        this.#$clear.addEventListener("click", () => this.clear());
    }

    #onPaste (evt) {
        if (this.#disabled) return;

        const text = evt.clipboardData?.getData("text/plain") ?? "";
        const values = this.#parse?.(text);
        if (!values && !/[\r\n]/.test(text)) return;

        evt.preventDefault();
        if (values) this.add(values);
        else this.#consumeInput(text);
    }

    #onInput (evt) {
        if (this.#disabled) return;

        if (evt.inputType === "insertFromPaste")
            this.#consumeInput(this.#$input.value);
        else {
            this.#consume(this.#$input.value, false);
            this.#updateSuggestions();
        }
    }

    #onKeyDown (evt) {
        if (this.#disabled) return;
        switch (evt.key) {
            case "Enter": {
                evt.preventDefault();
                const $first = this.#$suggestions.querySelector("button");
                if ($first) $first.click();
                else this.#commit();
            } break;
            case "ArrowDown":
            case "ArrowUp": {
                if (this.#$suggestions.hidden) break;
                evt.preventDefault();
                this.#moveSuggestionFocus(evt.key === "ArrowDown" ? 1 : -1);
            } break;
            case "Backspace": {
                this.#onBackspace(evt);
            } break;
        }
    }

    #onBackspace (evt) {
        const { selectionStart, selectionEnd } = this.#$input;
        if (selectionStart !== 0 || selectionEnd !== 0) return;

        const $last = this.#$pills.lastElementChild;
        if (!$last) return;
        evt.preventDefault();

        const text = $last.value;
        $last.remove();
        this.#pillsChanged();

        if (!evt.ctrlKey && !evt.altKey) {
            this.#$input.value = text + this.#$input.value;
            this.#$input.setSelectionRange(text.length, text.length);
        }
    }

    #moveSuggestionFocus (step) {
        const $options = Array.from(this.#$suggestions.querySelectorAll("button"));
        if (!$options.length) return;

        const current = $options.indexOf(this.shadowRoot.activeElement);
        const next = current === -1 && step < 0 ? $options.length - 1 : current + step;
        $options[(next + $options.length) % $options.length].focus();
    }

    #applyDisabled () {
        this.classList.toggle("disabled", this.#disabled);

        if (!this.#$input) return;

        this.#$container.classList.toggle("disabled", this.#disabled);
        this.#$input.disabled = this.#disabled;
        for (const $remove of this.#$pills.querySelectorAll(".remove"))
            $remove.disabled = this.#disabled;

        this.#updateActions();
        if (this.#disabled) this.#hideSuggestions();
    }

    #pillsChanged () {
        this.#updateActions();
        this.dispatchEvent(new CustomEvent("pills-changed", { detail: this.values() }));
    }

    #updateActions () {
        const isEmpty = this.#$pills.children.length === 0;
        this.#$copy.disabled = this.#disabled || isEmpty;
        this.#$paste.disabled = this.#disabled;
        this.#$clear.disabled = this.#disabled || isEmpty;
    }

    #updateSuggestions () {
        if (!this.#search) return;

        const text = this.#$input.value.trim(), matches = this.#search(text, MAX_SUGGESTIONS);

        this.#$suggestions.replaceChildren(...matches.map(value => {
            const $option = document.createElement("button");
            $option.type = "button";
            $option.textContent = value;
            $option.setAttribute("role", "option");
            $option.addEventListener("mousedown", evt => evt.preventDefault());
            $option.addEventListener("click", () => {
                this.#$input.value = "";
                this.#addPill(value);
                this.#hideSuggestions();
                this.#$input.focus();
            });

            return $option;
        }));

        this.#$suggestions.hidden = !text || matches.length === 0 || this.#disabled;
    }

    #hideSuggestions () {
        if (this.#$suggestions) this.#$suggestions.hidden = true;
    }

    #consumeInput (text) {
        this.#consume(text, true);
        this.#$input.value = "";
        this.#hideSuggestions();
    }

    #consume (text, final = false) {
        const escaped = `${this.delimiters}\r\n`.replace(/[\\\]^-]/g, "\\$&"), parts = text.split(new RegExp(`[${escaped}]`));
        const rest = final ? "" : parts.pop();

        for (const part of parts) this.#addPill(part);
        if (!final) this.#$input.value = rest;
    }

    #commit () {
        if (this.#disabled) return;

        const text = this.#$input.value;
        this.#$input.value = "";
        this.#addPill(text);
    }

    #addPill (text) {
        text = text.trim();
        if (!text) return;

        const $pill = document.createElement("span");
        $pill.className = "pill";

        const $label = document.createElement("span");
        $label.className = "label";
        $label.textContent = text;

        const $remove = document.createElement("button");
        $remove.type = "button";
        $remove.className = "remove";
        $remove.textContent = "\u00d7";
        $remove.disabled = this.#disabled;
        $remove.setAttribute("aria-label", `Remove ${text}`);
        $remove.addEventListener("click", () => {
            if (this.#disabled) return;
            $pill.remove();
            this.#pillsChanged();
        });

        Object.defineProperty($pill, "value", {
            get: () => text,
            set: value => {
                text = value;
                $label.textContent = value;
                $remove.setAttribute("aria-label", `Remove ${value}`);
            }
        });

        $pill.append($label, $remove);
        this.#$pills.append($pill);
        this.#pillsChanged();
    }
}

customElements.define("pill-input", PillInput);
