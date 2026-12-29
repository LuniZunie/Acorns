export const formatAge = (function (time) {
    const seconds = (Date.now() - time) / 1000;
    for (const [ unit, length ] of this.units)
        if (seconds >= length) return this.relativeFormatter.format(-Math.floor(seconds / length), unit);

    return "just now";
}).bind({
    relativeFormatter: new Intl.RelativeTimeFormat("en", { numeric: "auto" }),
    units: [ [ "year", 31_536_000 ], [ "month", 2_592_000 ], [ "week", 604_800 ], [ "day", 86_400 ], [ "hour", 3600 ], [ "minute", 60 ] ]
});
export const formatDate = (function (time) { return this.dateFormatter.format(time); }).bind({ dateFormatter: new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeStyle: "short" }) });
