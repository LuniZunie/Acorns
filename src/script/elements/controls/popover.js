import { animate, SPRING } from "../../helpers/dom/motion.js";

const GAP = 6, MARGIN = 8;

let current = null;

export const closePopover = (function () {
    if (!current) return;
    const { $popover, $anchor, controller, frame, onClose } = current;
    current = null;
    cancelAnimationFrame(frame);
    controller.abort();
    $anchor.setAttribute("aria-expanded", "false");
    $popover.inert = true;
    $popover.classList.add("closing");
    const animation = animate($popover, { opacity: [ 1, 0 ], scale: [ "1", "0.95" ] }, { duration: 130, easing: "ease-in", fill: "forwards" });
    if (animation) animation.onfinish = animation.oncancel = () => $popover.remove();
    else $popover.remove();
    onClose?.();
});
export const isOpen = (function ($anchor) { return current?.$anchor === $anchor; });

export const openPopover = (function ($anchor, $popover, { onClose, matchWidth = false } = { }) {
    closePopover();

    const controller = new AbortController(), { signal } = controller;
    current = { $anchor, $popover, controller, onClose };

    $popover.classList.add("popover");
    document.body.append($popover);
    $anchor.setAttribute("aria-expanded", "true");

    const position = (function () {
        const rect = $anchor.getBoundingClientRect();
        if (matchWidth) $popover.style.minWidth = `${rect.width}px`;

        const { clientWidth, clientHeight } = document.documentElement;
        const below = clientHeight - rect.bottom - GAP - MARGIN, above = rect.top - GAP - MARGIN;
        const up = $popover.scrollHeight > below && above > below;
        $popover.style.maxHeight = `${Math.min(384, up ? above : below)}px`;

        const { offsetWidth: width, offsetHeight: height } = $popover;
        $popover.style.left = `${Math.max(MARGIN, Math.min(rect.left, clientWidth - width - MARGIN))}px`;
        $popover.style.top = `${up ? rect.top - GAP - height : rect.bottom + GAP}px`;
        $popover.style.transformOrigin = `${rect.left + rect.width / 2 - parseFloat($popover.style.left)}px ${up ? "100%" : "0"}`;
    });
    position();
    animate($popover, { scale: [ "0.92 0.8", "1 1" ] }, { duration: 440, easing: SPRING });
    animate($popover, { opacity: [ 0, 1 ] }, { duration: 120, easing: "ease-out" });

    const watch = (function () {
        if (current?.$popover !== $popover) return;
        if (!$anchor.isConnected) return closePopover();
        current.frame = requestAnimationFrame(watch);
    });
    watch();

    document.addEventListener("pointerdown", evt => {
        if (!$popover.contains(evt.target) && !$anchor.contains(evt.target)) closePopover();
    }, { capture: true, signal });
    document.addEventListener("keydown", evt => {
        if (evt.key !== "Escape") return;
        evt.stopPropagation();
        closePopover();
        $anchor.focus();
    }, { capture: true, signal });
    document.addEventListener("scroll", evt => { if (!$popover.contains(evt.target)) closePopover(); }, { capture: true, passive: true, signal });
    window.addEventListener("resize", closePopover, { signal });

    return position;
});
