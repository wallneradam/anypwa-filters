(function(source) {
    const modern = source.includes('//#region Default settings');
    const marker = modern ? '//#region Default settings' : '//#region Default config';
    const start = source.indexOf(marker);
    const end = source.indexOf('//#endregion', start);
    if (start < 0 || end < 0 || !source.includes('function receiveConfigFromContentScript(')) {
        throw new Error('Unsupported Shorts interface');
    }
    const keys = [...source.slice(start, end).matchAll(/^  (\w+): (?:true|false|!prefersReducedMotion),$/gm)].map(match => match[1]);
    if (!['hideShorts', 'hideWatched', 'blockAds', 'disableAIGeneratedChapters'].every(key => keys.includes(key))
        || (!modern && !keys.includes('enabled'))) throw new Error('Unsupported Shorts settings');
    const bootstrap = `(() => {
        if (!['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(location.hostname)) return;
        if (window.__anyPWAShorts) { window.__anyPWAShorts.configure(true); return; }
        const modern = ${modern};
        const keys = ${JSON.stringify(keys)};
        const settings = Object.fromEntries(keys.map(key => [key, false]));
        settings.hideShorts = true;
        if (!modern) settings.enabled = true;
        const memory = new Map([['cpfyt:startup-config', JSON.stringify({...settings, enabled: true})]]);
        const localStorage = {getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value)};
        let channel;
        let enabled = true;
        const message = type => modern
            ? {type, config: {enabled, settings: {...settings, hideShorts: enabled}}}
            : {type, siteConfig: {...settings, enabled, hideShorts: enabled}};
        const api = {configure(value) {
            if (enabled === (value === true)) return;
            enabled = value === true;
            channel?.postMessage(message('change'));
        }};
        window.__anyPWAShorts = api;
        const bridge = event => {
            if (event.source !== window || event.data?.type !== 'init' || !event.data.channelName
                || !Array.isArray(event.data.configKeys)) return;
            window.removeEventListener('message', bridge);
            channel = new BroadcastChannel(event.data.channelName);
            channel.postMessage(message('initial'));
        };
        window.addEventListener('message', bridge);
        try {
            ${source}
        } catch (error) {
            window.removeEventListener('message', bridge);
            channel?.close();
            delete window.__anyPWAShorts;
            throw error;
        }
    })();`;
    return {keys, bootstrap};
})
