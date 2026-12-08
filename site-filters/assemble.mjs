import { readFileSync, writeFileSync } from 'node:fs';
import { Script } from 'node:vm';

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');
const version = Number(read('version.txt').trim());
if (!Number.isSafeInteger(version) || version < 1) throw new Error('Expected a positive filter version');

const page = [
    `(() => {
    const isReddit = host => /^(?:www\\.|m\\.|sh\\.)?reddit\\.com$/.test(host);
    if (window === window.top && isReddit(homeHost) && isReddit(location.hostname)) {
${read('reddit.js').trimEnd().split('\n').map(line => '        ' + line).join('\n')}
        installRedditAppPromoFilter();
    }
})();`,
    read('youtube.js').trimEnd(),
    read('youtube-music.js').trimEnd(),
    read('spotify.js').trimEnd()
].join('\n\n');
const isolated = read('soundcloud.js').trimEnd();
const catalog = JSON.parse(read('sources.json'));
const shortsAdapter = read('shorts-adapter.js').trimEnd();
new Script(shortsAdapter);
for (const source of [page, isolated]) new Script(`(function(homeHost, youtubeTestHosts) {\n${source}\n})`);

const output = process.argv[2] ?? new URL('../dist/anypwa-filters.json', import.meta.url);
writeFileSync(output, JSON.stringify({ schema: 1, version, rules: read('filters.txt'), page, isolated, catalog, shortsAdapter }, null, 2) + '\n');
