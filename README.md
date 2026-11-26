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
