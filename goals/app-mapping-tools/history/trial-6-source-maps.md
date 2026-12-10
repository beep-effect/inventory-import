---
type: History
title: Trial 6, who asks for a source map
description: On the own app's local preview built with source maps, no tool of the set asked for a .map file in the runs made; Lighthouse does when an audit that needs them runs, by a browser fetch that passes no route. Firecrawl, served the production build with its maps through a short tunnel, asked for none either.
---

# Trial 6, who asks for a source map

## Result

December 8. The own app's production build was served locally with its source maps present, and every request to
it was logged. **None of the eight tools run asked for a `.map` file**: `map capture`, the Playwright CLI and
agent-browser attached to it through `--driver-endpoint`, Playwright MCP, chrome-devtools-mcp, dembrandt, designlang
and Lighthouse's library audit. So none is blocked further or dropped on this trial's evidence.

Two findings bear on how the tools are used:

- **Lighthouse fetches source maps when an audit needs them.** Its library audit alone (`--only-audits=js-libraries`)
  asked for none; the same Lighthouse with `--only-audits=valid-source-maps` downloaded two (`index-….js.map` and
  `SessionDecode.rules-….js.map`, 200 each). Those came from the browser itself (`sec-fetch-dest: empty`,
  `sec-fetch-mode: no-cors`), the CDP fetch trial 1 found passes no route. Toward a target, Lighthouse runs only as its
  library audit, never a full report, and never attached to the guarded browser.
- **dembrandt sends one request outside the browser.** Connected to the guarded browser over CDP, its page went
  through the guard (every page request is in the capture's HAR, no refusal), but it fetched `/robots.txt` from Node
  with the user agent `Dembrandt`, which the HAR does not hold. The fetch is unconditional in dembrandt 0.44.0
  (`dist/index.js`, `fetchRobotsRules` before the browser opens). It also opens a browser context of its own
  (`browser.newContext()`), which stayed under the guard's route, as trial 1 found for any client's context.

**Firecrawl asked for no `.map` file either**, in a second run where the maps were served and every path logged
(below, "Firecrawl through a tunnel"). Its first run, against a preview deploy, could not settle it. Its hosted crawler cannot reach
this machine, and a preview deploy answers every path with a 302 to the Cloudflare Access login of the previews'
account. Benjamin chose a preview service token
([decision](../../../explorations/app-mapping-tools/decisions/2026-12-08-firecrawl-reaches-a-preview-by-a-service-token.md)),
and the run went as follows (all times UTC, December 9, by the Cloudflare API; no value of the token was printed or
written anywhere but 1Password):

- **05:43**, a first token was minted, but storing it in 1Password failed (`op` refuses a template and stdin
  together); that token was deleted through the API at once, its secret never stored or shown.
- **05:44:03**, the service token "app-mapping trial 6 Firecrawl (pr-1412 only)" was minted, 24 hours, and stored
  straight from the API's answer into a 1Password item of the agent vault (client id and secret fields).
- **05:44:26**, a `non_identity` policy naming only that token was added to `pr-1412`'s own Access application, the
  only application it touched; no account-wide, staging or production policy was changed. A curl with the token
  then got 200 on `/`.
- **05:48:03 to 05:48:05**, Firecrawl's hosted `/v2/scrape` of `/` (markdown, links and raw HTML, `maxAge: 0`) with
  the token as request headers, then a `/v2/crawl` with `limit: 5`, no `excludePaths`, same host only. Both returned
  the app's sign-in screen with status 200; the scrape's link list holds `/#main` only, and the crawl
  finished with one page, `/`, one credit. Its browser ran the app: the Worker's tail shows the app's five API calls
  from `Chrome/158` twice.
- **05:52:07**, the policy and then the token were deleted through the API. The application's policies are back to
  its one email `allow` policy, neither token is in the account's list, and a curl with the old headers gets 401.
  The 1Password item is kept, as Benjamin chose, and its title now begins "REVOKED 2026-12-08" (his date; the
  times here are UTC, already December 9): item `3ft6aljwoifsjmurq43de2oy7a` in the agent vault, no value printed.

What the preview run shows, and what it does not:

- **Firecrawl's crawler queued no `.map` address** (scrape links and crawl pages above).
- **The deploy has no source maps.** `/assets/index-3k9jv8m8.js` carries no `sourceMappingURL`, and
  `/assets/index-3k9jv8m8.js.map` answers 200 with the app's HTML (the single-page fallback). So nothing pointed
  Firecrawl's browser at a map, unlike the local build the other tools met.
- **Asset requests are not logged by path.** Static files and the fallback are served without running the Worker,
  so `wrangler tail` saw only the API calls (a probe of `/nonexistent/x.js.map` did not appear in it), and the
  account's `workersAssetsRequestsAdaptiveGroups` has no path and counted one request in the minute Firecrawl
  loaded the page and its bundle.

So that run left open whether Firecrawl asks for a source map where one is served. The goal's orchestrator chose a
short tunnel to a static server of the production build's output with its `.map` files, logging every path, with no
API, Worker, sign-in or database behind it and open at most 10 minutes: a deploy outside production, which the agents'
autonomy decisions of December 4 leave to an agent.

### Firecrawl through a tunnel

The production build (`vite build --sourcemap` in `apps/inventory`, copied out of the worktree and the build removed)
was served by a throwaway Bun server on `127.0.0.1:4190` that served only those static files, answered 404 for
`/api/*` and for any missing file, fell back to `index.html` for paths with no extension, and logged every request.
No API, Worker, sign-in or database stood behind it. A cloudflared quick tunnel with a random address exposed it.
Times UTC, December 9:

- **05:56:05**, the first tunnel request was refused by trycloudflare (429); nothing was exposed, Firecrawl's two
  calls went to an empty address and failed with 400, and the server was stopped.
- **06:03:17**, the second tunnel opened. **06:04:18**, Firecrawl's `/v2/scrape` of `/` (`maxAge: 0`), then a
  `/v2/crawl` with `limit: 5`, no `excludePaths`. **06:04:37**, both finished.
- **06:04:57**, the tunnel closed and the server stopped: open 1 minute 40 seconds.

Every path the server logged (13 requests, none before Firecrawl's):

| Time | Path | Status | Who |
| --- | --- | --- | --- |
| 06:04:19.436 | `/` | 200 | Firecrawl's browser (`Chrome/158`), document |
| 06:04:19.636 | `/api/v1/identity/session` | 404 | browser, fetch |
| 06:04:19.640 | `/assets/rolldown-runtime-BLXQ4ufn.js` | 200 | browser, script |
| 06:04:19.643 | `/assets/index-DbsPBNfJ.js` | 200 | browser, script |
| 06:04:19.644 | `/assets/index-B6UyX4TR.css` | 200 | browser, style |
| 06:04:19.645 | `/theme-init.js` | 200 | browser, script |
| 06:04:20.149 | `/api/auth/browser-accounts/remaining` | 404 | browser, fetch |
| 06:04:20.154 | `/assets/SessionDecode.rules-diZQwcMY.js` | 200 | browser, script |
| 06:04:20.154 | `/api/otlp/status` | 404 | browser, fetch |
| 06:04:20.228 | `/assets/ibm-plex-sans-latin-wght-normal-IvpUvPa2.woff2` | 200 | browser, font |
| 06:04:20.304 | `/api/v1/identity/session` | 404 | browser, fetch |
| 06:04:21.882 | `/robots.txt` | 200 | crawler (`undici`) |
| 06:04:22.644 | `/sitemap.xml` | 404 | crawler (`undici`) |

**No `.map` path was asked**, although `index-DbsPBNfJ.js` and `SessionDecode.rules-diZQwcMY.js`, both loaded, end
in a `sourceMappingURL` comment and both maps were there to serve. The scrape returned status 200 with the app's
"Could not open the app" screen (its API answered 404) and the link `/#main` only. The crawl read `robots.txt` and
`sitemap.xml`, then finished with no page and no credit, with Firecrawl's warning that `robots.txt` disallowed pages,
though the file allows everything (`Disallow:` empty); so the crawl's own page fetch did not run, and its discovery
asked for no map.

So Firecrawl stays and Crawlee does not replace it (the brief's condition for `map crawl` is not met).

## What ran

- **The build.** `vite build --sourcemap` in `apps/inventory`: 64 `.map` files, and 57 scripts that name theirs in a
  `sourceMappingURL` comment. Built in the worktree and removed after.
- **The preview.** `PORT=4175 bun run beep app build preview` (the built site and its model Worker on local Alchemy
  providers), with a throwaway logging proxy on `127.0.0.1:4173` in front of it that wrote one JSON line per request
  (time, method, path, status, user agent, `sec-fetch-dest`, `sec-fetch-mode`, referer) and a marker line before each
  tool. The proxy lived in the session's scratch folder and was never committed; a copy of it is with the evidence.
  `curl` on a `.map` path answered 200 with 12,547,013 bytes before the first tool, so a request for one would have
  been served and logged.
- **The target.** [`targets/inventory-preview.json`](../../../packages/tooling/tool/app-map/targets/inventory-preview.json),
  the preview's first screen signed out. Nothing was typed into the app and nothing was written; the local database
  the preview made was removed with it.
- **The display.** Every browser ran headless or on a hidden X display (`Xvfb :97`, `WAYLAND_DISPLAY` unset). The
  preview, the proxy, the display and every browser were stopped after; ports 4173 to 4175 were free.

## Table

Requests are the logged lines between one tool's marker and the next.

| Tool | How it ran | Requests | `.map` asked | Notes |
| --- | --- | ---: | ---: | --- |
| `map capture` | `--headless --driver-endpoint`, run `run-55kwku` | 43 with the Playwright CLI | 0 | Session check signed in (the signed-out landing); refusals receipt empty, not stopped; HAR of 29 entries, none `.map` |
| Playwright CLI 0.1.25 | `attach --cdp=<cdpUrl>`, then `resize`, `goto`, `snapshot`, `console`, `tracing-start`, `video-start`, `click`, `hover`, `video-stop`, `tracing-stop`, `requests`, `detach` | (in the row above) | 0 | Console: 0 messages. Its trace and video stayed outside the repository |
| agent-browser 0.45.0 | `connect <cdpUrl>`, `open`, `snapshot -i`, `console`, `click`, `hover`, `close` | 11 | 0 | Printed "launched browser"; `ps` showed only the capture's Chromium before and after. `close` left the capture running |
| Playwright MCP 0.0.86 | `bunx @playwright/mcp@0.0.86 --headless --isolated`, its own browser: `browser_navigate`, `browser_snapshot`, `browser_console_messages`, `browser_network_requests`, `browser_take_screenshot` | 11 | 0 | Not guarded: its own browser |
| chrome-devtools-mcp 1.15.0 | `bunx chrome-devtools-mcp@1.15.0 --headless --isolated --no-usage-statistics --no-performance-crux`, its own browser: `navigate_page`, `take_snapshot`, `list_console_messages`, `list_network_requests`, `performance_start_trace` (reload, insights), `evaluate_script` throwing an error, `get_console_message` | 16 | 0 | The trace's insights and the error's stack were read; neither fetched a map. Not guarded |
| dembrandt 0.44.0 | `BROWSER_CDP_ENDPOINT=<cdpUrl> bunx dembrandt@0.44.0 http://localhost:4173/ --json-only` into a second `map capture`, run `run-qURlWt` | 16 | 0 | Exit 0: 7 colours, 35 colour variables, 4 text styles. 15 requests through the guard, `/robots.txt` from Node outside it |
| designlang 13.4.1 | `bunx designlang@13.4.1 http://localhost:4173/ --system-chrome --interactions --no-history`, its own browser | 22 | 0 | Its CLI cannot connect to a browser; only its library takes a `wsEndpoint`. Not guarded |
| Lighthouse 13.6.0, library audit | `bunx lighthouse@13.6.0 --only-audits=js-libraries`, system Chrome headless | 11 | 0 | `js-libraries` was "notApplicable": js-library-detector found no library in this build |
| Lighthouse 13.6.0, `valid-source-maps` (contrast) | the same with `--only-audits=valid-source-maps` | 13 | **2** | The browser fetched both maps; see the Result |
| Firecrawl (hosted API, the MCP server's backend) | `/v2/scrape` and `/v2/crawl` (`limit: 5`) of preview `pr-1412`, Access service-token headers | not logged by path | 0 queued | The deploy has no maps and serves assets without the Worker; see the Result |
| Firecrawl, through a tunnel | the same calls on the production build with its maps, behind a static server and a quick tunnel | 13 | 0 | The browser loaded two scripts naming their maps; the crawl read only `robots.txt` and `sitemap.xml` |

## What it means for each tool

- **`map capture`, the Playwright CLI and agent-browser** stay as they are. The guard also refuses any `.map` address
  a page asks for, which this trial did not need, since none was asked.
- **Playwright MCP and chrome-devtools-mcp** keep their bunx pins from trial 2. Each opens a browser of its own, so
  toward a target either is used only on public pages or attached to nothing: the explorer skill already forbids
  raw CDP and DevTools in the guarded browser.
- **dembrandt** asks for no map but does not work wholly inside the guarded browser: its `robots.txt` fetch reaches
  the target from Node, unpaced and unrecorded. By the brief (pull request 3, item 4: "through the guarded browser,
  or not at all") tokens come from computed styles in `map components`, and dembrandt is left for public pages.
- **designlang** cannot work inside the guarded browser from its CLI; public pages only.
- **Lighthouse**: the library audit only.
- **Firecrawl**: stays, on public pages with `.map` excluded all the same, as the explorer skill says; Crawlee does
  not replace it.

## Evidence

Under `~/data-home/app-map/trials/trial-6/` and `~/data-home/app-map/own-app-preview/raw/`, outside every
repository. SHA-256:

| File | SHA-256 |
| --- | --- |
| `requests.jsonl`, the proxy's log (190 lines with the markers) | `0d900fed1047c81f0d75d5ce00e2e69a162ac27746737d1604b999c91adb8397` |
| `log-proxy.ts.txt`, the throwaway proxy | `39b227c38032490e95a7006a563b94b0f5c798670d2257cd5c883a377e8a14cd` |
| `mcp-client.ts.txt`, the throwaway MCP client | `0c2f2030ccce0a8879aed6340d6507e784f72c6e4af478f29bc27447a0eda31b` |
| `chrome-devtools-mcp.txt` | `a449233b3a98342e09193b024b790d0c8cde671f12a082510255b91413c293cb` |
| `dembrandt.json` | `5ee6e4820b42698c61dac7307c35e0bdc61e9a7b775238cef7926f7b5e3a6d1e` |
| `lighthouse-js-libraries.json` | `b4fd54813117f7e5f3855642fb3d0882cdb977202f811df79efc12c332aef30a` |
| `lighthouse-valid-source-maps.json` | `6049a6c834fbe862a518c2985bf576f622b269cf44b4e6773dfaff0eaac9dce2` |
| `run-55kwku` HAR (capture with both drivers) | `7bef1c5b0f0b3d794321f4cc2412323aa549ae0dc0053bc6d79c262091efa99c` |
| `run-55kwku` manifest | `3d173c1e59c545bf07565935dcad167944ad8a836db05832bfbb976f90eae909` |
| `run-qURlWt` HAR (capture with dembrandt) | `239d688675ed8890ed0b04272348db968d1e9ea5ad0e0ddca5158d85ea15017f` |
| `run-qURlWt` manifest | `3e47c21d3dd56b239724869cea58d9222ff8bc12301b2025c12bebfa289d8127` |
| Both runs' refusals receipt (identical, empty) | `39d8c97dae16774d263f5bc1e0ec153efdab2328de052e473021fa21a24488a6` |
| `firecrawl-scrape.json` | `14a41062c12ddf0cff5892780c672a33b40ab93fea40b8a1a792b4367b2f46df` |
| `firecrawl-crawl.json` | `4b49204728fdb1db4a72d0f64310d3f92d26d10a47e1a7fbf3c06c9df4b77edf` |
| `firecrawl-tail.jsonl`, `wrangler tail` of the preview's Worker | `bb212f6827e9ac789605d85c877179ea6f593fef274be749748b7eb70698ec2d` |
| `assets-requests-0540-0600.json`, the account's asset-request counts | `dd84290a83204d5705a4feef85e1def9d1189029a064871d37595a94a2f91a41` |
| `deploy-map-probe.txt` | `92021b63f97dcf373623e8aaea912823b921cd2abec12c1445404ec6ef949031` |
| `tunnel-requests.jsonl`, the static server's log | `02d377c0b2445cc7135928a9f8ccacd8beee89db468f68a4dcf42ca5abd56440` |
| `static-log.ts.txt`, the throwaway static server | `15a84879a7dc1f2e8cffe90599fe04331db9d71f7858f7f5403a3f686d8466a2` |
| `tunnel-firecrawl-scrape.json` | `63afc83368ef0985907c99388b72858841f5688624a5b11b231f58023d5e5152` |
| `tunnel-firecrawl-crawl.json` | `1865fe78bdc44ef92ec4dd9dc9dd9587d0b7c763a33b32c06e4cf78836c7b212` |
| `tunnel-attempt-1/`, the refused tunnel's output | |

## Not checked

- Firecrawl's crawl fetching a page: it stopped at `robots.txt`, so only the scrape rendered the page. The crawl
  scrapes each page with the same engine, which was not seen doing so here.
- Firecrawl on a signed-in page, or with a stack trace for a map to resolve.
- Firecrawl through its MCP server: the hosted API it calls was used directly, since the server's tools take no
  request headers.
- A console error thrown from the app's own bundle: the only error raised was from `evaluate_script`, whose stack has
  no bundle frame for DevTools to map. Whether chrome-devtools-mcp maps a bundle's stack trace is open.
- Lighthouse or chrome-devtools-mcp attached to the guarded browser.
- Hosts other than the preview: the proxy saw only requests to it, so a tool's calls elsewhere (telemetry, fonts) are
  not in this record.
- Signed-in screens: every run was on the signed-out first screen.
- Repeat runs: each row is one run.
