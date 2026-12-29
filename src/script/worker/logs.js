export const eventBase = (function (le) {
    return {
        logid: le.logid,
        title: le.title,
        timestamp: le.timestamp,
        comment: le.comment,
        params: le.params,
        user: le.user
    };
});

export const blockEvent = (function (unblockAction, reblockAction) {
    return le => ({
        ...eventBase(le),
        unblock: le.action === unblockAction,
        reblock: le.action === reblockAction
    });
});

export const uploadEvent = (function (le) {
    return {
        logid: le.logid,
        action: le.action,
        title: le.title,
        timestamp: le.timestamp,
        comment: le.comment || "",
        tags: le.tags || [ ]
    };
});

const withReason = (function (block) { return { ...block, reason: block.reason || "" }; });
export const localBlock = (function ({ user: _, ...block }) { return withReason(block); });
export const globalBlock = (function ({ target: _, ...block }) { return withReason(block); });
