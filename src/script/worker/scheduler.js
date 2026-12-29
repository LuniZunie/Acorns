import { Time } from "../helpers/util/time.js";

import sleep from "/vendor/sleep.js";

import { addArrayToArray } from "../helpers/util/array.js";

export const RATE_LIMIT_NORMAL = Time.minutes(1) / (2000 * 0.95), RATE_LIMIT_EXEMPT = 1;

export const waitUntil = (async function (time) {
    let wait = time - performance.now();
    while (wait > 0) {
        await sleep(wait);
        wait = time - performance.now();
    }
});

export const scheduler = {
    rateLimit: RATE_LIMIT_NORMAL,
    last: -Infinity,
    rateLimitedUntil: 0,
    queue: [ ],
    running: false,
    ongoing: new Set(),

    deferUntil (time) {
        this.rateLimitedUntil = Math.max(this.rateLimitedUntil, time);
    },

    enqueue (items) {
        addArrayToArray(this.queue, items);
        if (!this.running) this.run();
    },

    takeNext () {
        let best = 0;
        for (let i = 1; i < this.queue.length; i++)
            if (this.queue[i].priority > this.queue[best].priority) best = i;

        return this.queue.splice(best, 1)[0];
    },

    async waitForSlot () {
        do await waitUntil(Math.max(this.last + this.rateLimit, this.rateLimitedUntil));
        while (performance.now() < this.rateLimitedUntil);
    },

    async run () {
        this.running = true;
        try {
            do {
                while (this.queue.length > 0) {
                    const item = this.takeNext();
                    if (item.cancelled()) {
                        item.settle();
                        continue;
                    }

                    await this.waitForSlot();
                    this.last = performance.now();

                    const promise = item.run().finally(() => { this.ongoing.delete(promise); });
                    this.ongoing.add(promise);
                }

                await Promise.all(this.ongoing);
            } while (this.queue.length > 0);
        } finally {
            this.running = false;
        }
    }
};
