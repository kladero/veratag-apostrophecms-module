import { templateRefs } from './issues.js';
export function collectDetached(before, after) {
    const configs = { ...after.configurations }, placements = { ...after.placements }, templates = { ...after.textTemplates };
    const referenced = (s) => new Set(s.pages.flatMap((page) => page.content.flatMap((content) => content.configurationRef ? [content.configurationRef] : [])));
    const old = referenced(before), current = referenced(after);
    for (const ref of old)
        if (!current.has(ref))
            delete configs[ref];
    const oldPlacements = new Set(Object.values(before.configurations).flatMap((c) => c.placementRefs)), newPlacements = new Set(Object.values(configs).flatMap((c) => c.placementRefs));
    const oldTemplates = new Set(Object.values(before.configurations).flatMap(templateRefs)), newTemplates = new Set(Object.values(configs).flatMap(templateRefs));
    for (const ref of oldPlacements)
        if (!newPlacements.has(ref))
            delete placements[ref];
    for (const ref of oldTemplates)
        if (!newTemplates.has(ref))
            delete templates[ref];
    return { ...after, configurations: configs, placements, textTemplates: templates };
}
