---
type: History
title: map stack on a saved capture of the own app
description: map stack read a saved capture of the own app's local preview and its bundles and sent no request at all; with the bundle-marker reader Benjamin chose it names React 19.3.1, React DOM 19.3.1 and Radix UI beside Cloudflare and HSTS, each with its evidence.
---

# `map stack` on a saved capture of the own app

## Result

December 8, second run. With the [bundle-marker reader](../../../explorations/app-mapping-tools/decisions/2026-12-08-map-stack-reads-bundle-markers.md)
Benjamin chose, `map stack` on the same saved capture, again in a network namespace with no interface, named five
findings, each with its evidence, and sent no request:

| Finding | Reader | Version | Evidence |
| --- | --- | --- | --- |
| React | BundleMarker | 19.3.1 | `` Symbol.for(`react.transitional.element`) ``, `` useTransition()},e.version=`19.3.1` `` and `` !==`19.3.1`)throw Error(i(527 ``, in HAR entries 2 and 11 and the saved `index-DbsPBNfJ.js` (9 pieces) |
| React DOM | BundleMarker | 19.3.1 | `__reactFiber$` and `` useHostTransitionStatus()},e.version=`19.3.1` ``, in the same three places |
| Radix UI | BundleMarker | none | `` Symbol.for(`radix.slottable`) ``, in the same three places |
| Cloudflare | Fingerprint | none | HAR entry 0, header `cf-cache-status` |
| HSTS | Fingerprint | none | HAR entry 0, header `Strict-Transport-Security` |

The report's SHA-256 is `bcded2c32d47fbbe58105afe8f309cf120aba943fd60e23152789dfe995f8e48`
(`map/stack-2026-12-08-markers.json`). The reader's cases in `test/Stack.test.ts` were written and have not run.
The first run, before the reader, follows.

### Before the reader

December 8. `bun run beep map stack` read a saved capture of the own app and named **two findings, each with its
evidence**, and **sent no request**: on the own app there is no apex to ask DNS about, and with the rules already
cached it read nothing from the network. It did **not** name React, Vite or Effect, which the app is built with.

| Finding | Kind | Evidence |
| --- | --- | --- |
| Cloudflare (CDN) | Observed | the saved capture, entry 0, reply header `cf-cache-status`; rule `technologies/c.json#Cloudflare.headers.cf-cache-status[0]` |
| HSTS (Security) | Observed | the saved capture, entry 0, reply header `Strict-Transport-Security`; rule `technologies/h.json#HSTS.headers.Strict-Transport-Security[0]` |

Both are true of what served the capture: the preview runs the site on Cloudflare's local Worker runtime, which sets
the cache header, and the app sends HSTS. `dns` was an empty list, and no finding came from retire.js or the host
list.

## What ran

- **The capture.** `bun run beep map capture --target packages/tooling/tool/app-map/targets/inventory-preview.json
  --headless --driver-endpoint` on the local preview of a production build (trial 6's run `run-qURlWt`, made the same
  day): 23 HAR entries, refusals receipt empty, session not stopped. The bundles were the five scripts whose bodies
  the HAR holds (`index-….js`, `browserClient-….js`, `rolldown-runtime-….js`, `SessionDecode.rules-….js`,
  `theme-init.js`), written out of the HAR into the capture's raw folder with `jq`, never fetched again.
- **Run 1, cache cold.** `bun run beep map stack --target <the same target> --capture <run>/requests.har --bundles
  <run>/bundles`. Exit 0. It fetched the pinned rules once into `~/.cache/app-map/stack/` (webappanalyzer at
  `7dba7bf3e8b4f25c6a5b4b2c9f5e7a0e73e6a1bf`: `categories.json` and the 27 technology files; retire.js's
  `jsrepository-v5.json` at `6f15a3fc3c2ef225555e5d8feed6a6d846e0369e`).
- **Run 2, no network.** The same command inside `unshare -rn`: a new network namespace whose only interface, the
  loopback, was down (`ip -o link` printed `lo: <LOOPBACK> … state DOWN`). Exit 0, and its report was byte for byte
  run 1's (SHA-256 `5ac3b86087960eeabb17e6cb70cf07a108fcbb1634293a223cb80f047dd334a5` for both). A command that tried
  any request there, DNS included, would have failed or reported differently.
- **The target saw nothing.** The logging proxy in front of the preview (trial 6's) recorded no request between the
  two runs' markers and their end.

## Why there was no DNS query

`map stack` asks one TXT query per apex of the target's `hosts`, and gives no apex for an address or a one-label
host. The own app's only host is `localhost:4173`, so it asked none. The one-query-per-apex half of the rule is shown
by `test/Stack.test.ts` with a resolver fixture, not by this run; on a target with a real domain the run's `dns`
list would hold one entry per apex.

## What it did not name, and why

The saved `index-….js` carries React plainly: `__reactFiber`, `__reactContainer`, `react-dom` and
`` e.version=`19.3.1` ``. Neither rule set reads that form:

- webappanalyzer's React rule looks for a page global (`React.version`), DOM properties older React set
  (`_reactRootContainer`), `data-react` attributes in the HTML, or a script named like `react.js`. A Rolldown build of
  React 19 has none of these, and a saved capture has no globals to read.
- retire.js's React signatures look for a license banner (`/** @license React v…`) or a CommonJS `exports="…"`; the
  build drops the banner and writes the version in a template literal.

Lighthouse's library audit (js-library-detector, the brief's in-page reader) found no library on the same build in
trial 6, so reading the live page would not have named it either. Naming React here takes a reader of bundle markers
of our own, which the brief does not sketch. Benjamin chose to add it (the second run, above).

## Evidence

Under `~/data-home/app-map/own-app-preview/` and `~/data-home/app-map/trials/trial-6/`, outside every repository.

| File | SHA-256 |
| --- | --- |
| The capture's HAR (`run-qURlWt/run-N5GVWq/requests.har`) | `239d688675ed8890ed0b04272348db968d1e9ea5ad0e0ddca5158d85ea15017f` |
| Its manifest | `3e47c21d3dd56b239724869cea58d9222ff8bc12301b2025c12bebfa289d8127` |
| The report, both runs (`map/stack-2026-12-08.json`) | `5ac3b86087960eeabb17e6cb70cf07a108fcbb1634293a223cb80f047dd334a5` |

## Not checked

- A DNS query on a real apex: the own app has none.
- Signed-in screens: the capture was of the signed-out first screen, so bundles only the signed-in app loads were
  not read.
- Whether the report's evidence paths resolve inside a later store (`map validate`, step 26).
