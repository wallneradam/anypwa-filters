(() => {
    const allowedHosts = youtubeTestHosts ?? ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'];
    if (!allowedHosts.includes(location.hostname)
        || (!allowedHosts.includes(homeHost) && homeHost !== 'youtu.be')
        || window.__anyPWAYoutubeMusicFilteringInstalled) return;
    window.__anyPWAYoutubeMusicFilteringInstalled = true;

    const NativeURL = window.URL;
    const NativeRequest = window.Request;
    const NativeXHR = window.XMLHttpRequest;
    const NativeResponse = window.Response;
    const nativeFetch = window.fetch;
    const parse = JSON.parse;
    const stringify = JSON.stringify;
    const adKeys = new Set(['adPlacements', 'playerAds', 'adSlots']);
    const recentAds = new Map();
    const duplicateWindowMilliseconds = 30000;

    const reportAd = fragments => {
        const now = Date.now();
        for (const [signature, timestamp] of recentAds) {
            if (now - timestamp > duplicateWindowMilliseconds) recentAds.delete(signature);
        }
        const signature = stringify(fragments);
        if (recentAds.has(signature)) return;
        recentAds.set(signature, now);
        window.webkit?.messageHandlers?.anyPWAMediaPlayback?.postMessage({
            event: 'youtubeMusicAdBlocked', delta: 1
        });
    };

    const playerRequest = input => {
        try {
            const value = input instanceof NativeRequest ? input.url : String(input);
            return new NativeURL(value, location.href).pathname === '/youtubei/v1/player';
        } catch {
            return false;
        }
    };

    const prune = value => {
        const seen = new WeakSet();
        const adFragments = [];
        const visit = item => {
            if (item === null || typeof item !== 'object' || seen.has(item)) return;
            seen.add(item);
            if (Array.isArray(item)) {
                item.forEach(visit);
                return;
            }
            for (const key of Object.keys(item)) {
                if (adKeys.has(key)) {
                    const adValue = item[key];
                    if (adValue !== null && adValue !== undefined
                        && (!Array.isArray(adValue) || adValue.length > 0)
                        && (typeof adValue !== 'object' || Array.isArray(adValue) || Object.keys(adValue).length > 0)) {
                        adFragments.push([key, adValue]);
                    }
                    delete item[key];
                }
                else visit(item[key]);
            }
        };
        visit(value);
        if (adFragments.length > 0) reportAd(adFragments);
        return value;
    };

    const filterText = (text, filter = prune) => {
        if (typeof text !== 'string' || (!text.includes('adPlacements') && !text.includes('playerAds') && !text.includes('adSlots'))) return text;
        try { return stringify(filter(parse(text))); }
        catch { return text; }
    };

    // Initial watch pages and mobile navigation also deliver player data outside /player.
    const filterPlayerData = value => {
        const seen = new WeakSet();
        const visit = item => {
            if (item === null || typeof item !== 'object' || seen.has(item)) return;
            seen.add(item);
            if (!Array.isArray(item) && (item.videoDetails || item.streamingData)) {
                prune(item);
                return;
            }
            for (const key of Object.keys(item)) {
                if (key === 'playerResponse' && item[key] && typeof item[key] === 'object') prune(item[key]);
                else visit(item[key]);
            }
        };
        visit(value);
        return value;
    };

    JSON.parse = new Proxy(parse, {
        apply(target, thisArg, args) {
            const value = Reflect.apply(target, thisArg, args);
            const text = args[0];
            return typeof text === 'string' && [...adKeys].some(key => text.includes(key))
                ? filterPlayerData(value) : value;
        }
    });

    for (const name of ['ytInitialPlayerResponse', 'playerResponse', 'ytInitialData']) {
        const filter = name === 'ytInitialData' ? filterPlayerData : prune;
        const descriptor = Object.getOwnPropertyDescriptor(window, name);
        if (descriptor && (!descriptor.configurable || descriptor.get || descriptor.set)) continue;
        let value = window[name];
        if (value && typeof value === 'object') filter(value);
        Object.defineProperty(window, name, {
            configurable: true,
            enumerable: descriptor?.enumerable ?? true,
            get: () => value,
            set: next => { value = next && typeof next === 'object' ? filter(next) : next; }
        });
    }

    const wrapResponse = (response, filter) => new Proxy(response, {
        get(target, property) {
            if (property === 'json') return () => target.json().then(filter);
            if (property === 'text') return () => target.text().then(text => filterText(text, filter));
            if (property === 'clone') return () => wrapResponse(target.clone(), filter);
            const value = Reflect.get(target, property, target);
            return typeof value === 'function' ? value.bind(target) : value;
        }
    });

    const filterResponseBody = async (response, input, filter) => {
        const url = new NativeURL(input instanceof NativeRequest ? input.url : String(input), location.href);
        if (!['/youtubei/v1/player', '/youtubei/v1/get_watch', '/youtubei/v1/next'].includes(url.pathname)) {
            return wrapResponse(response, filter);
        }
        try {
            // Filter before page code can consume a stream or prune fields in a JSON reviver.
            const original = await response.clone().text();
            const filtered = filterText(original, filter);
            if (filtered === original) return wrapResponse(response, filter);
            const headers = new Headers(response.headers);
            headers.delete('content-length');
            headers.delete('content-encoding');
            const replacement = new NativeResponse(filtered, {
                status: response.status, statusText: response.statusText, headers
            });
            const preserveMetadata = body => new Proxy(body, {
                get(target, property) {
                    if (['url', 'redirected', 'type'].includes(property)) return response[property];
                    if (property === 'clone') return () => preserveMetadata(target.clone());
                    const value = Reflect.get(target, property, target);
                    return typeof value === 'function' ? value.bind(target) : value;
                }
            });
            return preserveMetadata(replacement);
        } catch {
            return wrapResponse(response, filter);
        }
    };

    window.fetch = new Proxy(nativeFetch, {
        apply(target, thisArg, args) {
            const result = Reflect.apply(target, thisArg, args);
            const filter = playerRequest(args[0]) ? prune : filterPlayerData;
            return Promise.resolve(result).then(response => filterResponseBody(response, args[0], filter));
        }
    });

    const playerXHRs = new WeakSet();
    window.XMLHttpRequest = class extends NativeXHR {
        open(method, url, ...rest) {
            playerXHRs.delete(this);
            if (playerRequest(url)) playerXHRs.add(this);
            return super.open(method, url, ...rest);
        }

        get responseText() {
            const value = super.responseText;
            return filterText(value, playerXHRs.has(this) ? prune : filterPlayerData);
        }

        get response() {
            const value = super.response;
            const filter = playerXHRs.has(this) ? prune : filterPlayerData;
            if (typeof value === 'string') return filterText(value, filter);
            if (value !== null && typeof value === 'object' && !(value instanceof ArrayBuffer) && !(value instanceof Blob)) return filter(value);
            return value;
        }
    };
})();
