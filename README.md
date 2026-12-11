# anypwa-filters

Daily rebuild of the [uBlock Origin](https://github.com/gorhill/uBlock) scriptlet
resources as a single JSON file, in the resource format the
[adblock-rust](https://github.com/brave/adblock-rust) engine consumes.

`dist/scriptlets.json` is produced by `scripts/assemble-scriptlets.mjs`, which
imports `src/js/resources/scriptlets.js` from an upstream checkout and serializes
every registered scriptlet — name, aliases, dependencies, trust requirement and
base64-encoded function source. `dist/scriptlets.manifest.json` records the
upstream revision, the scriptlet count and the build time.

The [anyPWA](https://github.com/wallneradam/anyPWA) app downloads
`dist/scriptlets.json` at runtime. It is deliberately not bundled into the app:
the scriptlets are GPL-3.0 and are therefore fetched by the device rather than
redistributed through the App Store.

## anyPWA Filters

The app bundles `dist/anypwa-filters.json` for offline use and checks this
repository for updates. The package contains filter rules and JavaScript that
runs at document start.

Edit `site-filters/filters.txt` for declarative rules or the JavaScript file for
the affected site. Raise `site-filters/version.txt` and run
`node site-filters/assemble.mjs` to regenerate the JSON published from
`main`. To update the offline copy for an app release, copy the same JSON into
the app checkout at `anyPWA/FilteringAssets/anypwa-filters.json`.

Older releases still get the Reddit fix through `dist/scriptlets.json`.
Keep that delivery path available during the app rollout.

### Source catalog and Shorts adapter

`site-filters/sources.json` defines the filter lists and scriptlet resources for
apps that support the remote catalog. The assembler embeds it as `catalog` in
the versioned package, alongside `shortsAdapter` from `shorts-adapter.js`.
Older apps ignore these fields and continue using their bundled source catalog.

Each source has a stable `filename` identifier, title, HTTPS URL, licence and
expected byte count. Lists also specify `permissions` and `isRoot`; include-only
files must remain in the catalog while another list references them. Optional
`mirrors` are tried in order after the primary URL, including when a server sends
invalid content. HTTP validators are scoped to the URL that supplied the copy.
To retire a source, remove its entry and any includes that reference it. Keep
the identifier when changing a URL so an existing downloaded copy stays usable.
Use a new identifier for an intentional replacement with substantially different
content, such as the URLhaus migration from URL rules to host rules. The size
check also uses the previous downloaded byte count, so changing the expected
byte count alone cannot migrate an existing large copy.

`maximumDownloadBytes` sets each list's download ceiling (16 MB by default,
64 MB maximum enforced by the app, also the combined raw list limit). Resource documents keep
their 4 MB ceiling. The `bundled` flag cannot introduce a new offline asset:
fallbacks must exist in the app's own manifest with the same licence.

The app fetches the package before the sources it describes. Invalid catalogs
are rejected; missing sources or compilation failures retain the active filter
generation. Successfully applied catalogs remove retired downloaded list files.
Existing browser sessions retain their filter generation.

On launch and foreground activation, apps with startup package checks inspect
anyPWA Filters after the startup delay (10 seconds), provided downloads are
authorized. A newer package triggers a full source refresh without waiting for
the daily deadline. An unchanged package keeps the 24-hour schedule; failed
checks retain the usable copy and follow the source retry policy. The pending
full refresh is persisted so a restart after the package check does not lose it.

The Shorts adapter converts the original upstream script into a bootstrap and
supplies its configuration over BroadcastChannel. It supports both the legacy
`siteConfig` and the `config.settings` interface, enables only Shorts hiding,
and keeps its startup settings in memory. The upstream script is downloaded
directly from its original repository; it is not included in this package.
The prepared bootstrap is cached with the source, so it remains usable offline.

For either kind of change, raise `site-filters/version.txt`, run the assembler
and `node --test site-filters/shorts-adapter.test.mjs`, then copy the generated
package into the app's offline assets for its next release. New native source
types or unsupported catalog schemas require an app update.

The files under `site-filters/` and the generated anyPWA Filters package are
Copyright (C) 2026 Adam Wallner, distributed under GPL-3.0-or-later or a
commercial licence from the copyright holder.

## License

The assembled output is a derivative of uBlock Origin and is distributed under
the **GNU General Public License version 3 or later**, the same terms as its
upstream source. See `LICENSE`.

Copyright (C) 2019-present Raymond Hill and the uBlock Origin contributors.
Upstream source: https://github.com/gorhill/uBlock

`scripts/assemble-scriptlets.mjs` and the workflow that runs it are also
GPL-3.0-or-later.
