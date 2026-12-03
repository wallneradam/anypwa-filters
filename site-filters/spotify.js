(() => {
    if (window !== window.top || !/(?:^|\.)spotify\.com$/.test(homeHost) || location.hostname !== 'open.spotify.com') return;

    const tabSelector = '[data-testid="bottom-tab-navigation"] > div:first-child';
    const buttonSelector = '[data-anypwa-library-tab]';
    const frame = () => document.getElementById('anypwa-spotify-player');
    const authenticated = () => window.__anyPWASpotifyAuthenticated === true && !!frame();
    const language = () => (document.documentElement.lang || navigator.language || 'en').toLowerCase();
    const copy = () => language().startsWith('hu') ? {
        all: 'Mind', playlist: 'Műsorlisták', artist: 'Előadók', album: 'Albumok', show: 'Podcastok',
        search: 'Keresés a gyűjteményben', back: 'Vissza', loading: 'Betöltés…',
        empty: 'Nincs találat.', failed: 'A gyűjtemény nem tölthető be teljesen.', retry: 'Újra',
    } : {
        all: 'All', playlist: 'Playlists', artist: 'Artists', album: 'Albums', show: 'Podcasts',
        search: 'Search your library', back: 'Back', loading: 'Loading…',
        empty: 'No results.', failed: 'The complete library could not be loaded.', retry: 'Retry',
    };
    const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
    const route = uri => {
        const match = /^spotify:(playlist|artist|album|show):([A-Za-z0-9]{22})$/.exec(uri);
        if (match) return {type: match[1], path: '/' + match[1] + '/' + match[2]};
        if (uri === 'spotify:collection:tracks') return {type: 'playlist', path: '/collection/tracks'};
        if (uri === 'spotify:collection:your-episodes') return {type: 'show', path: '/collection/your-episodes', episodes: true};
        return null;
    };
    const rows = grid => [...grid.querySelectorAll('[role="row"][aria-setsize][aria-rowindex]')];
    const readRow = row => {
        const title = row.querySelector('[id^="listrow-title-spotify:"]');
        if (!title) return null;
        const uri = title.id.slice('listrow-title-'.length);
        const target = route(uri);
        const name = title.textContent.trim();
        if (!target || !name) return null;
        const subtitle = row.querySelector('[id^="listrow-subtitle-spotify:"]')?.textContent.trim() || '';
        const image = row.querySelector('img');
        const cover = image?.currentSrc || image?.src || '';
        return {uri, name, subtitle, cover: /^https:\/\//.test(cover) ? cover : '', ...target};
    };

    let view = null;
    let loading = null;
    let loadingTask = Promise.resolve();
    let positionObserver = null;
    const returnStateKey = 'anyPWASpotifyLibraryReturn';
    const returnViews = new Map();
    let returnSequence = 0;
    let activeTabbar = null;
    const nativeTabSelection = new Map();
    const restoreTabSelection = () => {
        for (const [tab, previous] of nativeTabSelection) {
            if (tab.getAttribute('aria-current') === 'false') tab.setAttribute('aria-current', previous);
        }
        nativeTabSelection.clear();
        activeTabbar?.removeAttribute('data-anypwa-library-active');
        activeTabbar = null;
        document.querySelector(buttonSelector)?.removeAttribute('aria-current');
    };
    const selectLibraryTab = () => {
        const tabbar = document.querySelector(tabSelector);
        const button = tabbar?.querySelector(buttonSelector);
        if (!view || !button) return;
        if (activeTabbar !== tabbar) {
            restoreTabSelection();
            activeTabbar = tabbar;
        }
        if (!tabbar.hasAttribute('data-anypwa-library-active')) tabbar.dataset.anypwaLibraryActive = '';
        if (button.getAttribute('aria-current') !== 'page') button.setAttribute('aria-current', 'page');
        for (const tab of tabbar.querySelectorAll(':scope > a:not([data-anypwa-library-tab])[aria-current]')) {
            const previous = tab.getAttribute('aria-current');
            if (previous === 'false') continue;
            if (!nativeTabSelection.has(tab)) nativeTabSelection.set(tab, previous);
            tab.setAttribute('aria-current', 'false');
        }
    };
    const close = () => {
        loading?.abort();
        positionObserver?.disconnect();
        positionObserver = null;
        view?.panel.remove();
        view = null;
        restoreTabSelection();
    };
    const dismissLibrary = () => {
        const state = history.state;
        if (state && returnViews.has(state[returnStateKey])) {
            returnViews.delete(state[returnStateKey]);
            const {[returnStateKey]: _, ...rest} = state;
            history.replaceState(rest, '');
        }
        close();
    };
    const updatePosition = () => {
        if (!view) return;
        const tabbar = document.querySelector(tabSelector)?.parentElement;
        const bottom = tabbar?.parentElement;
        const rect = bottom?.getBoundingClientRect();
        view.panel.style.bottom = (rect && rect.top > 0 && rect.top < innerHeight ? innerHeight - rect.top : 64) + 'px';
    };
    const navigateFromLibrary = path => {
        if (!view) return;
        const current = history.state && typeof history.state === 'object' ? history.state : {};
        const index = Number.isInteger(current.idx) ? current.idx : 0;
        const token = String(++returnSequence);
        returnViews.delete(current[returnStateKey]);
        returnViews.set(token, {
            label: view.libraryLabel, episodeCollection: view.episodeCollection, type: view.type,
            query: view.search.value, scrollTop: view.list.scrollTop, entries: new Map(view.entries),
            completed: view.completed, emptyMessage: view.emptyMessage,
            path: location.pathname + location.search + location.hash
        });
        if (returnViews.size > 8) returnViews.delete(returnViews.keys().next().value);
        history.replaceState({...current, idx: index, [returnStateKey]: token}, '');
        close();
        // Keep the mobile router's history index and entry key consistent with a normal link navigation.
        const next = {usr: null, key: Math.random().toString(36).slice(2, 10), idx: index + 1};
        history.pushState(next, '', path);
        dispatchEvent(new PopStateEvent('popstate', {state: next}));
    };
    const render = () => {
        if (!view) return;
        const {categories, search, list, entries, type, status, completed, error} = view;
        for (const button of categories.children) {
            button.setAttribute('aria-pressed', String(button.dataset.anypwaCategory === type));
        }
        const query = search.value.trim().toLocaleLowerCase();
        const result = [...entries.values()].filter(entry =>
            (type === 'all' || entry.type === type) && (!query ||
                `${entry.name} ${entry.subtitle}`.toLocaleLowerCase().includes(query)));
        status.textContent = error ? copy().failed : completed ? (result.length ? String(result.length) :
            (!query && view.emptyMessage) || copy().empty) : copy().loading;
        status.dataset.error = error ? 'true' : 'false';
        const key = type + '\n' + query;
        if (view.renderKey !== key) {
            view.renderKey = key;
            view.rendered.clear();
            list.replaceChildren();
        }
        const additions = result.filter(entry => !view.rendered.has(entry.uri));
        list.append(...additions.map(entry => {
            view.rendered.add(entry.uri);
            const link = document.createElement('a');
            link.href = entry.path;
            link.dataset.anypwaLibraryItem = entry.uri;
            const artwork = document.createElement('span');
            artwork.className = 'artwork';
            if (entry.cover) {
                const image = document.createElement('img');
                image.src = entry.cover;
                image.alt = '';
                image.loading = 'lazy';
                artwork.append(image);
            } else artwork.textContent = entry.type === 'artist' ? '♫' : '♪';
            const text = document.createElement('span');
            const title = document.createElement('strong');
            title.textContent = entry.name;
            const subtitle = document.createElement('small');
            subtitle.textContent = entry.subtitle;
            text.append(title, subtitle);
            link.append(artwork, text);
            link.addEventListener('click', event => {
                if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                if (entry.episodes) {
                    open(view.libraryLabel, entry);
                    return;
                }
                navigateFromLibrary(entry.path);
            });
            return link;
        }));
    };

    const collectEpisodes = async (signal, entry) => {
        const active = view;
        const player = frame()?.contentWindow;
        let previous, previousState, navigated = false;
        let scroller, initialScroll;
        try {
            if (!player || !authenticated()) throw new Error('Library unavailable');
            previous = player.location.pathname + player.location.search + player.location.hash;
            previousState = player.history.state;
            if (player.location.pathname !== entry.path) {
                player.history.pushState({}, '', entry.path);
                player.dispatchEvent(new player.PopStateEvent('popstate'));
                navigated = true;
            }
            const deadline = Date.now() + 15000;
            let main;
            while (Date.now() < deadline && !signal.aborted && authenticated()) {
                const candidates = [...player.document.querySelectorAll('main, [role="main"]')];
                main = candidates.find(element => [...element.querySelectorAll('h1')].some(h => h.textContent.trim() === entry.name));
                if (main) break;
                await pause(150);
            }
            if (signal.aborted) return;
            if (!main) throw new Error('Episode page unavailable');
            const page = main.querySelector('[data-testid="your-episodes-page"]') || main;
            // Read ordinary, same-origin links rendered by the desktop collection page.
            // No API calls are made from the mobile client.
            const read = () => {
                for (const row of page.querySelectorAll('[role="row"]')) {
                    const title = row.querySelector('[data-encore-id="listRowTitle"][id^="listrow-title-book-spotify:episode:"]');
                    const match = /^listrow-title-book-spotify:episode:([A-Za-z0-9]{22})$/.exec(title?.id || '');
                    const name = title?.textContent.trim();
                    if (!match || !name) continue;
                    const uri = 'spotify:episode:' + match[1];
                    const image = row.querySelector('img[data-testid="entity-image"]');
                    const cover = image?.currentSrc || image?.src || '';
                    active.entries.set(uri, {uri, name, type: 'show', path: '/episode/' + match[1],
                        subtitle: row.querySelector('[data-encore-id="listRowSubtitle"]')?.textContent.trim() || '',
                        cover: /^https:\/\//.test(cover) ? cover : ''});
                }
                for (const link of page.querySelectorAll('a[href]')) {
                    const url = new URL(link.href, player.location.origin);
                    if (url.origin !== player.location.origin) continue;
                    const path = url.pathname.replace(/^\/intl-[^/]+/, '');
                    const match = /^\/episode\/([A-Za-z0-9]{22})\/?$/.exec(path);
                    const name = link.textContent.trim() || link.getAttribute('aria-label')?.trim();
                    if (!match || !name) continue;
                    const uri = 'spotify:episode:' + match[1];
                    if (active.entries.has(uri)) continue;
                    const row = link.closest('[role="row"], [role="listitem"]');
                    const image = row?.querySelector('img');
                    const cover = image?.currentSrc || image?.src || '';
                    active.entries.set(uri, {uri, name, type: 'show', path: url.pathname,
                        subtitle: '', cover: /^https:\/\//.test(cover) ? cover : ''});
                }
            };
            // Allow the desktop page's asynchronous body to arrive after its heading.
            await pause(800);
            if (signal.aborted || !main.isConnected) return;
            scroller = main;
            while (scroller && !(scroller.scrollHeight > scroller.clientHeight &&
                ['auto', 'scroll'].includes(player.getComputedStyle(scroller).overflowY))) scroller = scroller.parentElement;
            initialScroll = scroller?.scrollTop;
            let offset = 0;
            while (!signal.aborted && main.isConnected && Date.now() < deadline) {
                if (scroller) scroller.scrollTop = offset;
                await pause(120);
                if (signal.aborted || view !== active) return;
                read();
                render();
                if (!scroller || scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2) {
                    if (!active.entries.size) {
                        const message = [...main.querySelectorAll('h2, p')]
                            .map(element => element.textContent.trim()).find(text => text && text !== entry.name);
                        if (page.querySelector('[role="row"], [role="listitem"]')) break;
                        if (message) active.emptyMessage = message;
                    }
                    active.completed = true;
                    break;
                }
                offset = scroller.scrollTop + Math.max(1, scroller.clientHeight - 100);
            }
            if (!active.completed && !signal.aborted) active.error = true;
        } catch {
            if (!signal.aborted) active.error = true;
        } finally {
            if (scroller && initialScroll !== undefined && scroller.isConnected) scroller.scrollTop = initialScroll;
            try {
                if (navigated && player?.location.pathname === entry.path) {
                    player.history.replaceState(previousState, '', previous);
                    player.dispatchEvent(new player.PopStateEvent('popstate', {state: previousState}));
                }
            } catch {}
            if (view === active && !signal.aborted) {
                active.retry.hidden = !active.error;
                render();
            }
        }
    };

    const collect = async signal => {
        const active = view;
        let grid, scroller, initial;
        const deadline = Date.now() + 45000;
        try {
            while (!grid && Date.now() < deadline && !signal.aborted && authenticated()) {
                const doc = frame()?.contentDocument;
                grid = [...(doc?.querySelectorAll('nav [role="grid"]') || [])].find(grid => rows(grid).some(row => row.querySelector('[id^="listrow-title-spotify:"]')));
                if (!grid) await pause(150);
            }
            if (!grid || signal.aborted) throw new Error('Library unavailable');
            scroller = grid;
            while (scroller && !(scroller.scrollHeight > scroller.clientHeight &&
                ['auto', 'scroll'].includes(scroller.ownerDocument.defaultView.getComputedStyle(scroller).overflowY))) {
                scroller = scroller.parentElement;
            }
            initial = scroller?.scrollTop;
            const seen = new Set();
            let expected = 0;
            let offset = 0;
            while (!signal.aborted && authenticated() && grid.isConnected && Date.now() < deadline) {
                if (scroller) scroller.scrollTop = offset;
                await pause(120);
                if (signal.aborted || view !== active) return;
                for (const row of rows(grid)) {
                    expected = Math.max(expected, Number(row.getAttribute('aria-setsize')) || 0);
                    seen.add(row.getAttribute('aria-rowindex'));
                    const entry = readRow(row);
                    if (entry) active.entries.set(entry.uri, entry);
                }
                render();
                if (expected && seen.size >= expected) {
                    active.completed = true;
                    break;
                }
                if (!scroller || scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2) break;
                offset = scroller.scrollTop + Math.max(1, scroller.clientHeight - 100);
            }
            if (!active.completed && !signal.aborted) active.error = true;
        } catch {
            if (!signal.aborted) active.error = true;
        } finally {
            if (scroller && initial !== undefined && scroller.isConnected) scroller.scrollTop = initial;
            if (view === active && !signal.aborted) {
                active.retry.hidden = !active.error;
                render();
            }
        }
    };

    const open = (label, episodeCollection = null, saved = null) => {
        close();
        const panel = document.createElement('section');
        panel.dataset.anypwaLibraryPanel = '';
        panel.setAttribute('aria-label', episodeCollection?.name || label);
        panel.style.cssText = 'position:fixed;inset:0 0 64px;z-index:2147483646;background:#171717;color:#fff;display:flex;flex-direction:column;font:16px system-ui,sans-serif;box-sizing:border-box';
        const style = document.createElement('style');
        style.textContent = `
            [data-anypwa-library-panel] header{padding:12px 16px 8px;display:flex;align-items:center;justify-content:space-between;gap:10px}
            [data-anypwa-library-panel] h1{font-size:24px;margin:0;color:inherit}
            [data-anypwa-library-panel] button{border:1px solid #666;background:#242424;color:inherit;border-radius:8px;padding:9px 12px;font:inherit;cursor:pointer;white-space:nowrap}
            [data-anypwa-library-panel] button[aria-pressed="true"]{background:#eee;color:#171717;border-color:#eee}
            [data-anypwa-library-panel] input{margin:0 16px 10px;padding:12px;background:#292929;color:inherit;border:1px solid #555;border-radius:8px;font:inherit;min-width:0}
            [data-anypwa-library-categories]{display:flex;gap:8px;overflow:auto;padding:0 16px 10px;flex-shrink:0}
            [data-anypwa-library-status]{padding:0 16px 8px;font-size:13px;color:#bdbdbd}
            [data-anypwa-library-list]{overflow:auto;flex:1;min-height:0;padding:0 16px 12px;overscroll-behavior:contain}
            [data-anypwa-library-item]{display:flex;align-items:center;gap:12px;padding:9px 0;color:inherit;text-decoration:none;border-bottom:1px solid #303030;min-height:48px}
            [data-anypwa-library-item] .artwork{display:grid;place-items:center;flex:0 0 48px;width:48px;height:48px;background:#333;border-radius:4px;overflow:hidden}
            [data-anypwa-library-item] img{width:100%;height:100%;object-fit:contain}
            [data-anypwa-library-item] strong,[data-anypwa-library-item] small{display:block;overflow-wrap:anywhere}
            [data-anypwa-library-item] strong{font-weight:600;font-size:15px}
            [data-anypwa-library-item] small{color:#bdbdbd;font-size:13px;margin-top:3px}
            [data-anypwa-library-panel] [hidden]{display:none!important}
            [data-anypwa-library-active] > a,
            [data-anypwa-library-active] > a *{color:#b3b3b3!important}
            [data-anypwa-library-active] > a[data-anypwa-library-tab],
            [data-anypwa-library-active] > a[data-anypwa-library-tab] *{color:#fff!important}
            [data-anypwa-library-active] > a[data-anypwa-library-tab]{opacity:1!important}
            [data-anypwa-library-active] > a svg{fill:currentColor}
        `;
        const header = document.createElement('header');
        const heading = document.createElement('h1');
        heading.textContent = episodeCollection?.name || label;
        header.append(heading);
        if (episodeCollection) {
            const back = document.createElement('button');
            back.type = 'button';
            back.textContent = copy().back;
            back.onclick = () => open(label);
            header.append(back);
        }
        const search = document.createElement('input');
        search.type = 'search';
        search.placeholder = copy().search;
        search.setAttribute('aria-label', copy().search);
        search.value = saved?.query || '';
        search.addEventListener('input', render);
        const categories = document.createElement('div');
        categories.dataset.anypwaLibraryCategories = '';
        categories.hidden = !!episodeCollection;
        for (const type of ['all', 'playlist', 'artist', 'album', 'show']) {
            const button = document.createElement('button');
            button.type = 'button';
            button.dataset.anypwaCategory = type;
            button.textContent = copy()[type];
            button.onclick = () => { if (view) { view.type = type; view.list.scrollTop = 0; render(); } };
            categories.append(button);
        }
        const status = document.createElement('div');
        status.dataset.anypwaLibraryStatus = '';
        status.setAttribute('role', 'status');
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.hidden = true;
        retry.textContent = copy().retry;
        retry.onclick = () => open(label, episodeCollection);
        const list = document.createElement('div');
        list.dataset.anypwaLibraryList = '';
        panel.append(style, header, search, categories, status, retry, list);
        document.body.append(panel);
        view = {panel, categories, search, status, retry, list, entries: new Map(saved?.entries), rendered: new Set(),
            libraryLabel: label, episodeCollection, type: saved?.type || 'all', completed: saved?.completed === true,
            emptyMessage: saved?.emptyMessage, error: false};
        selectLibraryTab();
        updatePosition();
        const bottom = document.querySelector(tabSelector)?.parentElement?.parentElement;
        if (bottom) {
            positionObserver = new ResizeObserver(updatePosition);
            positionObserver.observe(bottom);
        }
        render();
        if (saved) list.scrollTop = saved.scrollTop;
        if (view.completed) return;
        loading = new AbortController();
        const signal = loading.signal;
        loadingTask = loadingTask.catch(() => {}).then(() => {
            if (!signal.aborted) return episodeCollection ? collectEpisodes(signal, episodeCollection) : collect(signal);
        });
    };

    const install = () => {
        const tabbar = document.querySelector(tabSelector);
        const owned = document.querySelector(buttonSelector);
        if (!authenticated() || !tabbar) {
            owned?.remove();
            if (view) close();
            if (!authenticated()) returnViews.clear();
            return;
        }
        if (owned && owned.parentElement === tabbar) {
            if (view) selectLibraryTab();
            return;
        }
        // The shipped mobile layout rule hides the penultimate tab (the home-linked library)
        // and the download link. Keep both positions intact and insert the working tab before them.
        const children = [...tabbar.children];
        const library = children.at(-2);
        const home = children[0];
        const download = children.at(-1);
        const path = element => {
            try {
                const url = new URL(element?.getAttribute('href'), location.origin);
                return url.origin === location.origin ? url.pathname.replace(/^\/intl-[^/]+/, '') : '';
            } catch { return ''; }
        };
        if (children.length !== 4 || !library || library.tagName !== 'A' || path(library) !== path(home) ||
            !['/', ''].includes(path(home)) || path(children[1]) !== '/search' ||
            path(download) !== '/download' || !library.textContent.trim()) return;
        const button = library.cloneNode(true);
        button.dataset.anypwaLibraryTab = '';
        button.removeAttribute('id');
        button.href = '/collection';
        button.removeAttribute('aria-current');
        button.addEventListener('click', event => {
            if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            event.stopImmediatePropagation();
            if (!view || view.episodeCollection) open(library.textContent.trim());
        });
        tabbar.insertBefore(button, library);
        if (view) selectLibraryTab();
    };
    document.addEventListener('click', event => {
        if (view && event.target.closest?.(tabSelector) && !event.target.closest?.(buttonSelector)) dismissLibrary();
    }, true);
    addEventListener('popstate', event => {
        const saved = returnViews.get(event.state?.[returnStateKey]);
        if (saved && authenticated() && saved.path === location.pathname + location.search + location.hash) {
            open(saved.label, saved.episodeCollection, saved);
        } else close();
    });
    addEventListener('resize', updatePosition);
    new MutationObserver(install).observe(document, {childList: true, subtree: true});
    document.addEventListener('DOMContentLoaded', install, {once: true});
    install();
})();
