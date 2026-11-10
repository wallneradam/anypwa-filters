import { Script } from 'node:vm';

export function applyRedditCompatibility(resources, mediaControls) {
    const start = '        // BEGIN Reddit compatibility installer\n';
    const end = '        // END Reddit compatibility installer';
    const startIndex = mediaControls.indexOf(start);
    const endIndex = mediaControls.indexOf(end);
    if (startIndex < 0 || endIndex <= startIndex) {
        throw new Error('Could not isolate the Reddit compatibility patch from media-controls.js');
    }

    const removeClass = resources.find(resource => resource.name === 'remove-class.js');
    if (!removeClass) throw new Error('Missing remove-class scriptlet');
    const original = Buffer.from(removeClass.content, 'base64').toString('utf8');
    const redditPatch = mediaControls.slice(startIndex + start.length, endIndex)
        .trimEnd().split('\n').map(line => '    ' + line).join('\n');
    const source = `function removeClass(...args) {
        const [classes, selector, behavior] = args;
        // This rule is already shipped by Fanboy's Mobile Notifications.
        if (classes === 'scroll-is-blocked' && selector === 'body' && behavior === 'stay'
            && window === window.top && /^(?:www\\.|m\\.|sh\\.)?reddit\\.com$/.test(location.hostname)) {
            // anyPWA Media Controls, Copyright (C) 2026 Adam Wallner, GPL-3.0-or-later.
${redditPatch}
            window.__anyPWAFixRedditAppPromo?.();
        }
        (${original})(...args);
    }`;
    new Script(`(${source})`);
    removeClass.content = Buffer.from(source).toString('base64');
}
