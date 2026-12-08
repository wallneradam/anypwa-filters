import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script, runInNewContext} from 'node:vm';
import test from 'node:test';

const adapter = runInNewContext(readFileSync(new URL('shorts-adapter.js', import.meta.url), 'utf8'));
for (const modern of [false, true]) {
    test(`Shorts ${modern ? 'settings' : 'legacy'} contract and revocation`, () => {
        const source = `void function() {
//#region Default ${modern ? 'settings' : 'config'}
const defaults = {
  enabled: true,
  hideShorts: true,
  hideWatched: true,
  blockAds: true,
  disableAIGeneratedChapters: true,
  futureFeature: true,
}
//#endregion
function receiveConfigFromContentScript() {}
window.cached = JSON.parse(localStorage.getItem('cpfyt:startup-config'));
}();`;
        const {bootstrap} = adapter(source);
        let listener;
        const messages = [];
        const window = {
            addEventListener(type, fn) { listener = fn; },
            removeEventListener() {}
        };
        runInNewContext(bootstrap, {window, location: {hostname: 'm.youtube.com'}, BroadcastChannel: class {
            postMessage(message) { messages.push(JSON.parse(JSON.stringify(message))); }
        }});
        assert.equal(window.cached.blockAds, false);
        assert.equal(window.cached.hideShorts, true);
        listener({source: window, data: {type: 'init', channelName: 'fixture', configKeys: modern ? ['enabled', 'settings'] : ['enabled', 'hideShorts']}});
        const first = modern ? messages[0].config.settings : messages[0].siteConfig;
        assert.equal(first.hideShorts, true);
        assert.equal(first.futureFeature, false);
        assert.equal(first.hideWatched, false);
        window.__anyPWAShorts.configure(false);
        const second = modern ? messages[1].config : messages[1].siteConfig;
        assert.equal(second.enabled, false);
        assert.equal(modern ? second.settings.hideShorts : second.hideShorts, false);
    });
}
test('unsupported interface is rejected', () => {
    assert.throws(() => adapter('<html>error</html>'));
});

if (process.env.SHORTS_UPSTREAM_FILE) {
    test('downloaded upstream parses and generated bootstrap compiles', () => {
        const {bootstrap, keys} = adapter(readFileSync(process.env.SHORTS_UPSTREAM_FILE, 'utf8'));
        assert.ok(keys.includes('hideShorts'));
        new Script(bootstrap);
    });
}
