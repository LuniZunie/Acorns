const DEFAULT_CHUNK_SIZE = 1_000_000;

export class ObjectURLWriter {
    #onChunk;
    #chunkSize;
    #parts = [ ];
    #size = 0;

    constructor (onChunk, chunkSize = DEFAULT_CHUNK_SIZE) {
        this.#onChunk = onChunk;
        this.#chunkSize = chunkSize;
    }

    push (item) {
        const json = JSON.stringify(item);
        this.#parts.push(json);
        this.#size += json.length;
        if (this.#size >= this.#chunkSize) this.flush();
    }

    flush () {
        if (this.#parts.length === 0) return;
        const n = this.#parts.length;
        const blob = new Blob([ "[", this.#parts.join(","), "]" ], { type: "application/json" });
        this.#parts = [ ];
        this.#size = 0;
        this.#onChunk(blob, n);
    }
}

export class ObjectURLList {
    #urls = [ ];
    #chunks = [ ];
    #length = 0;

    get length () { return this.#length; }
    get chunks () { return this.#chunks.slice(); }

    addChunk (blob, n) {
        this.#urls.push(URL.createObjectURL(blob));
        this.#chunks.push({ blob, count: n });
        this.#length += n;
    }

    async *[Symbol.asyncIterator] () {
        for (const url of this.#urls) {
            const res = await fetch(url);
            if (!res.ok) throw new Error(`GET ${url} failed: HTTP ${res.status}`);
            yield* await res.json();
        }
    }

    revoke () {
        for (const url of this.#urls) URL.revokeObjectURL(url);
        this.#urls = [ ];
        this.#chunks = [ ];
        this.#length = 0;
    }
}

export const releaseResults = (function (results) {
    for (const user of results ?? [ ])
        for (const project of user.projects ?? [ ])
            project.edits?.revoke?.();
});
