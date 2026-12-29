import { $ } from "../helpers/dom/dom.js";
import { Storage } from "../helpers/storage/storage.js";

export class OAuth {
    static #REDIRECT_URI = `${location.origin}/callback`;
    static #WS_URL = `${location.protocol.replace("http", "ws")}//${location.host}`;
    static #API_URL = "https://meta.wikimedia.org/w/rest.php/oauth2";

    #client;
    #token;
    #refreshing;

    constructor () {
        return new Promise((res, rej) => {
            const ws = new WebSocket(OAuth.#WS_URL);
            ws.addEventListener("open", () => ws.send("#client"));
            ws.addEventListener("message", evt => {
                const { event, data } = JSON.parse(evt.data);
                if (event !== "client") return;

                this.#client = data;
                res(this);
                ws.close();
            });
            ws.addEventListener("close", () => rej(new Error("WebSocket closed before authentication")));
            ws.addEventListener("error", evt => {
                rej(evt);
                ws.close();
            });
        });
    }

    #readToken () {
        const token = JSON.parse(Storage.getItem("token"));
        if (typeof token?.access !== "string" || typeof token.refresh !== "string" || typeof token.expires !== "number")
            throw new TypeError("Invalid token format");

        return token;
    }

    async #requestToken (params) {
        const url = `${OAuth.#API_URL}/access_token`;
        const res = await fetch(url, { method: "POST", body: new URLSearchParams({ client_id: this.#client, ...params }) });
        if (!res.ok) throw new Error(`POST ${url} failed: HTTP ${res.status}`);

        const { access_token: access, refresh_token: refresh, expires_in: seconds } = await res.json();
        this.#token = { access, refresh, expires: Date.now() + seconds * 1000 };
        Storage.setItem("token", JSON.stringify(this.#token));

        return { ...this.#token };
    }

    async authenticate () {
        try {
            this.#token = this.#readToken();
            return await this.access();
        } catch { this.#token = undefined; }

        return new Promise((res, rej) => {
            const $popup = $("#auth-popup"), ws = new WebSocket(OAuth.#WS_URL);
            let tab;

            ws.addEventListener("open", () => ws.send("#auth"));
            ws.addEventListener("message", evt => {
                const { event, data } = JSON.parse(evt.data);
                switch (event) {
                    case "ready": {
                        const params = new URLSearchParams({
                            response_type: "code",
                            client_id: this.#client,
                            redirect_uri: OAuth.#REDIRECT_URI,
                            state: data.state,
                            code_challenge: data.challenge,
                            code_challenge_method: "S256"
                        });
                        const url = `${OAuth.#API_URL}/authorize?${params}`;

                        tab = open(url);
                        $("#auth-popup-link").href = url;
                        $popup.showModal();
                    } break;
                    case "success": {
                        res(this.#requestToken({
                            grant_type: "authorization_code",
                            code: data.code,
                            redirect_uri: OAuth.#REDIRECT_URI,
                            code_verifier: data.verifier
                        }));
                        ws.close();
                    } break;
                    default: {
                        rej(new Error(`Authentication ended: ${event}`));
                        ws.close();
                    }
                }
            });
            ws.addEventListener("close", () => {
                tab?.close();
                $popup.close();
                rej(new Error("WebSocket closed before authentication"));
            });
            ws.addEventListener("error", evt => {
                rej(evt);
                ws.close();
            });
        });
    }

    async access () {
        if (this.#token?.access && Date.now() < this.#token.expires) return { ...this.#token };
        if (!this.#token?.refresh) throw new Error("No valid access or refresh token available.");

        this.#refreshing ??= this.#requestToken({ grant_type: "refresh_token", refresh_token: this.#token.refresh })
            .finally(() => { this.#refreshing = undefined; });

        return this.#refreshing;
    }
}
