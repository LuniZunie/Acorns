import { preloaded, warm } from "../../../helpers/storage/preload.js";
import { getAddedLinks as getEditLinks, isRevert } from "../../../helpers/report/added-links.js";

export const getAddedLinks = (function* (user, view) {
    for (const { project, edits } of user.projects)
        for (const edit of edits) {
            if (!view.reverts && isRevert(edit)) continue;
            for (const added of getEditLinks(edit)) yield { ...added, edit, project };
        }
});

const loadUser = (async function ({ name, home, projects }) {
    const ret = { name, home, totalEdits: 0, projects: [ ] };
    for (const project of projects || [ ]) {
        const edits = [ ];
        for await (const edit of project.edits)
            if (edit.links?.["+"]?.length) edits.push(edit);

        ret.totalEdits += project.edits.length;
        ret.projects.push({ project: project.project, edits });
    }

    return ret;
});
const load = (function (data) { return Promise.all(data.map(loadUser)); });

export const getLinkEdits = (function (data) { return preloaded("links", data, () => load(data)); });
export const preloadLinks = (function (data) { return warm("links", data, () => load(data)); });
