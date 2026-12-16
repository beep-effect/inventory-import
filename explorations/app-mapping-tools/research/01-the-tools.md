---
type: Research
title: "The tools, lane by lane and checked"
description: "Which tools let coding agents map a signed-in web app whose code we cannot read, need by need: what three research lanes chose, what sceptics confirmed or corrected, what waits on a trial, and what we would write ourselves."
---

# The tools, lane by lane and checked

Three lanes researched the same brief on 2026-12-04, a brief that named no target: Claude Fable 5.2 at medium with
its deep-research skill ("Fable"), Gemini 4 Neon at xhigh through Antigravity ("Gemini"), and Grok 4.7 at xhigh
through its own CLI with X search ("Grok"). Their reports held 124 distinct factual claims about tools. 89 of them
went to a Claude Opus 5.5 sceptic each, who read the primary source; the 11 claims where the lanes disagreed went
to two sceptics, so 100 verdicts came back: 68 confirmed, 29 corrected, 1 refuted and 2 unverifiable. Counted by
claim: 63 confirmed, 23 corrected, 1 refuted, 2 unverifiable. The other 35 claims were not checked. The rule of
this report: a choice rests only on a claim a sceptic confirmed or corrected, and anything else is marked "said by
<lane>, unchecked". Where the lanes disagree and no checked fact settles it, the choice is left open and named
after the trial that would settle it. Nothing was installed or run, and no target was opened.

The tools are chosen to cover the common shapes of a signed-in web app: a single-page React client, GraphQL or REST
APIs, a sign-in on its own host, streamed responses, frames from other origins, and public sites beside the app. A
tool may take one of three forms in this repository: a repository CLI command, a skill, or an MCP server pinned through bunx.

## The set

Versions, licences and prices are as checked on 2026-12-04. "Unchecked" in that column means no sceptic read it.

| Need | Chosen | Form here | Version, licence, price | Runner-up | Chosen by |
| --- | --- | --- | --- | --- | --- |
| A. Pages and routes | Signed-in app: **open: trial 1**, Playwright CLI or agent-browser, driven by our own `explorer` skill that writes the state graph. Public sites: Firecrawl and each site's sitemap.xml; a fresh Browsertrix crawl is **open: trial 3** | A skill for either driver, which must act inside the guarded browser (trial 1); Playwright MCP as a bunx MCP server for agents that want MCP (trial 2). Firecrawl is installed here only as a Claude Code plugin skill whose CLI shim fails under the pinned Node, which is none of the three forms: either its MCP server pinned through bunx in `.mcp.json` and `.codex/config.toml`, or a repository command calling its API with the key from 1Password, a question for Benjamin. Browsertrix runs in Docker: outside the three forms unless a repository command wraps it, a question for Benjamin. Every crawl carries the host allow list | Playwright CLI 0.1.25, Apache-2.0, free. agent-browser 0.45.0, Apache-2.0, free. Playwright MCP 0.0.86, licence unchecked, free. Firecrawl v2.11.0, AGPL-3.0 self-hosted; cloud Free 1,000 credits a month, Hobby $19, Standard $99, Growth $399 a month, Scale $599 a month billed yearly. Browsertrix Crawler 1.15.4, AGPL-3.0, free | The other driver. Free runner-up to Firecrawl: Crawlee 4.0.0, Apache-2.0 | Playwright CLI: Fable, Gemini. agent-browser: Grok. Firecrawl: all three. Browsertrix: Fable, Gemini |
| B. Components and media | Our own `map components` command reading component class and attribute patterns; reading React fibers is **open: trial 5** (agent-browser's react tree or our own probe). Tokens: dembrandt, if trial 6 passes. Media: page.screencast or the CLI's video, or agent-browser's record, as trial 1 falls; ffmpeg cuts GIFs | A repository CLI command; dembrandt as a CLI command or a bunx MCP server (trial 2) | dembrandt 0.44.0, MIT, free. ffmpeg installed | Tokens: designlang 13.4.1, MIT. Styles and element shots: chrome-devtools-mcp 1.15.0, Apache-2.0 | Class scanner: Fable, Gemini (Gemini with a fiber probe). agent-browser react tree: Grok. dembrandt: Fable, Gemini |
| C. Requests and shapes | Our own `map capture` on playwright-core: recordHar with a CDP listener for server-sent events, then `map scrub`. GraphQL: the one introspection request, then operations from traffic and bundles validated and typed against it with graphql-js. Other shapes: quicktype to JSON Schema, har-to-openapi for REST | Repository CLI commands; quicktype and har-to-openapi pinned through bunx inside them | playwright-core 1.65.2, licence unchecked. quicktype 26.0.0, Apache-2.0. har-to-openapi 3.0.1, MIT, needs Node 22.19+. graphql-tag-pluck 9.0.11, MIT. graphql 17.1.0, licence unchecked. All free | Capture: mitmproxy 12.3.1, MIT, Python (a question for Benjamin). Operation types: GraphQL Code Generator typescript-operations 7.0.3. REST: mitmproxy2swagger 0.15.0, MIT, Python | Capture: Fable (Gemini chose mitmproxy, Grok agent-browser's HAR). Introspection: Fable, Grok, and Benjamin's rule. quicktype: all three. har-to-openapi: Fable, Gemini |
| D. Stack | Our own `stack fingerprint` command matching the enthec/webappanalyzer rules, fetched at run time, against the saved capture and bundles; third-party-web for hosts, js-library-detector in the page, retire.js on saved bundles; one DNS query per apex | A repository CLI command and a skill for the public-records checklist. doggo is a Go binary: a question for Benjamin, or plain dig | Rules GPL-3.0, no releases. third-party-web 0.30.0, MIT. js-library-detector 6.7.0 (npm, 2023), MIT. retire.js 6.1.2, Apache-2.0. doggo 1.4.2, GPL-3.0. All free | webanalyze 0.4.6, MIT, Go. Lighthouse 13.7.0, only if trial 6 shows it fetches no map | Own command: Fable. enthec rules: all three. Engine: Gemini wappalyzergo or wappalyzer-next, Grok webanalyze |
| E. Regression tests | Playwright Test with the planner, generator and healer from `init-agents`, a setup project loading the saved session, `workers: 1` and `fullyParallel: false`, traces on, write flows recorded with `page.pause()` in a context our command opens behind the guard, and our own guard fixture (business-record mutations on an allow list and only with the prefix, a deny list the prefix does not pass, deny paths blocked, the target file's rate held once for the whole run, a pause between actions, every `.map` aborted, each create written to the record list) | A repository CLI command (`map test`) wrapping `bunx --bun playwright test`. `init-agents` writes agent files for Claude and Codex and an unpinned `npx playwright run-test-mcp-server` entry (said by Fable, unchecked); the goal rewrites that entry to `bunx playwright@1.65.2 run-test-mcp-server` in `.mcp.json` and `.codex/config.toml` (trial 2). The Codex loop writes `.codex/agents/*.toml` (said by Fable, unchecked), which is none of the three forms: keep them there or turn them into skills, a question for Benjamin. Skills for the other agents | Playwright Test 1.65.2, licence unchecked, free | Not settled: Explorbot 0.7.1, Elastic-2.0, source-available (Fable); Midscene 1.19.0, MIT, sends screenshots to a model API (Gemini); agent-browser saved flows (Grok, unchecked) | All three |
| F. Body of knowledge | **Open: trial 8**: Markdown with YAML frontmatter and an index in Open Knowledge Format style, or open-standard JSON files indexed by DuckDB, or a directory with an index.json. Agreed beneath it: raw captures in a folder outside every repository with a manifest in the packet, DTCG tokens | A skill that keeps the layout and a repository CLI command that validates it | OKF v0.3. DuckDB 2.0.1, MIT. DTCG 2025.10. Arazzo 1.1.0. OpenAPI 3.2.1. All free | SQLite (Fable, Gemini; unchecked) | OKF style: Fable. DuckDB: Gemini. index.json: Grok |

The only paid part of the set is Firecrawl's hosted service, already in use here. Which plan Benjamin holds was not
checked; Grok says a subscription is held (said by Grok, unchecked). Its free runner-up is Crawlee 4.0.0, or
Browsertrix if trial 3 keeps it.

### Where each tool writes

Benjamin's rule: every raw HAR, trace, video, session and profile lives in a captures folder outside every
repository. The setup goal names the folder and points each tool's output setting at it; Grok's lane listed these
settings:

- Playwright Test: `outputDir` (traces and videos, `test-results/` in the repository by default, said by Grok,
  unchecked) and the setup project's `storageState` path (the auth guide's `playwright/.auth`, said by Fable,
  unchecked).
- Playwright CLI: its output folder (`.playwright-cli/` in the working directory by default, said by Grok,
  unchecked) and the `--profile` or `--persistent` path.
- Recording sessions: `page.pause()` runs in a context our command opens, so its HAR and storage paths are ours;
  codegen's `--save-har` and `--save-storage` (confirmed flags) would point there too.
- Playwright MCP: `--user-data-dir`, since its default profile is `ms-playwright/mcp-{channel}-{hash}` under the
  user's cache folder (confirmed, the hash being the workspace's), and its output folder (setting not checked).
- agent-browser: `--profile <path>` and its state files. Its auth vault keeps encrypted profiles in
  `.agent-browser/auth/` in the home folder (confirmed); whether that path can be moved was not checked.
- dembrandt's `--cookie-file`, `map capture`'s HAR, JSONL and trace, and the fingerprint rules cache.

`map validate` fails when it finds a HAR, trace, video, storageState file or browser profile inside the repository.

## Need by need

Benjamin's rules apply to every need: one session at a person's pace; agents write only business records carrying a
prefix; bundles and headers may be
saved but no source map is downloaded; raw captures live outside every repository; one introspection request, with
the API token from 1Password; GPL fingerprint rules are fetched at run time, never vendored; and the research ranks
the best set regardless of price.

### A. Pages and routes

**Candidates.** For the signed-in app: the Playwright CLI (Fable, Gemini), agent-browser (Grok), the Playwright MCP
(kept by Fable for agents that only speak MCP, by Gemini for short debugging), playwriter (Gemini's runner-up),
Explorbot (Fable's runner-up), and Stagehand, browser-use, Skyvern, Midscene, Magnitude and Crawljax, which every
lane put aside. For the public sites: Firecrawl (all three), Browsertrix Crawler (Fable, Gemini), Wayback CDX
(Fable, Gemini), Crawlee and Katana (Fable's runners-up).

**Checked.**

- `@playwright/cli` 0.1.25, released 2026-11-18, Apache-2.0 (confirmed,
  [npm](https://registry.npmjs.org/@playwright/cli)). It has `requests`, `request-body`, `response-body`,
  `tracing-start`, `video-start --cursor`, `video-chapter`, `video-show-actions`, `state-save` and `state-load`,
  `--persistent`, `run-code`, `attach --extension=chrome`, `attach --cdp` and `install --skills=agents` (confirmed;
  three of them are documented only in README syncs after the 0.1.25 tag, though the playwright-core build it pins
  defines all of them, [README](https://github.com/microsoft/playwright-cli/blob/main/README.md)).
- `npx playwright cli` is a hidden command from Playwright 1.59 and a documented one from 1.62 (corrected: the
  lanes said 1.59 and 1.62 as if they disagreed, [v1.62.0
  release](https://api.github.com/repos/microsoft/playwright/releases/tags/v1.62.0)).
- The Playwright MCP README tells coding agents to consider the CLI plus skills, which are "more token-efficient",
  and keeps MCP for exploratory automation, self-healing tests and long autonomous runs (confirmed,
  [README](https://github.com/microsoft/playwright-mcp/blob/main/README.md)).
- Token figures (corrected, two sceptics): the "114k against 27k" comparison comes from a [dev.to
  post](https://dev.to/aswani25/playwright-cli-vs-playwright-mcp-which-should-you-use-with-claude-code-1olh), not a
  Playwright video, and its author says a re-benchmark of current versions found the two within about 1%.
  [Provar](https://provar.com/blog/thought-leadership/the-114k-token-problem-why-playwright-mcp-burns-your-ai-coding-agents-control-on-salesforce/)
  measured 10k to 50k tokens per page snapshot with MCP 0.0.75, eleven releases old.
- Ranger's benchmark of 2026-04-03 (confirmed, two sceptics,
  [post](https://outpost.ranger.net/post/the-hidden-cost-of-fewer-tokens/)): with Sonnet 4.6 on tasks of about ten
  steps, runs through the Playwright CLI and agent-browser took twice as long or more than through the MCP, from 2
  to 3 times more tool calls. Costs were "pretty similar". The CLIs used less context (22k to 24k tokens against
  50k). The versions were older than today's.
- agent-browser 0.45.0, released 2026-11-25, Apache-2.0 (corrected: 440 open issues and pull requests, not 435,
  [npm](https://registry.npmjs.org/agent-browser)). A native Rust CLI with a daemon over CDP, an `agent-browser
  mcp` stdio server and a skill added with `npx skills add vercel-labs/agent-browser`; on Linux `install
  --with-deps` uses sudo (confirmed, [installation](https://agent-browser.dev/installation.md)). Grok avoided the
  sudo step with `--executable-path` to the installed Chrome (said by Grok, unchecked).
- agent-browser's profiles (corrected, [#1502](https://github.com/vercel-labs/agent-browser/issues/1502)): issues
  #2637 (a 1.6 GB profile copy runs past the 30 s IPC timeout), #2854 and #1502 are open. #1502 says a copied
  profile drops its cookies on macOS, and a comment of 2026-11-13 says the same happens on Linux. Grok chose
  agent-browser partly for one persistent profile holding the sign-in session; this weakens that reason for the
  copied-profile path.
- agent-browser's own guards (confirmed,
  [security](https://github.com/vercel-labs/agent-browser/blob/HEAD/docs/content/docs/security.mdx)):
  `--action-policy` and `--confirm-actions` "prevent the agent from performing dangerous operations",
  `--allowed-domains` blocks navigations, sub-resource requests and WebSocket connections outside a list,
  auth-vault profiles are always encrypted with AES-256-GCM, and saved state is encrypted when
  `AGENT_BROWSER_ENCRYPTION_KEY` is set. If trial 1 picks agent-browser, these are a second guard inside the
  driver; they do not parse GraphQL or check the record prefix, so they do not replace our fixture.
- agent-browser 0.45.0 added a Firefox engine (Firefox 150+). Its iframe fix labels iframes in snapshots and places
  annotated-screenshot boxes inside cross-origin frames; it does not add cross-origin iframe snapshots as Grok said
  (corrected, [release](https://github.com/vercel-labs/agent-browser/releases/tag/v0.45.0)).
- Playwright MCP's default is a persistent, headed profile at `ms-playwright/mcp-{channel}-{workspace-hash}` under
  the user's cache folder; `--isolated` keeps it in memory; `--headless` does not turn persistence off. Grok's path
  was wrong, and the README's own option table contradicts it on `--user-data-dir` (corrected, two sceptics,
  [README](https://github.com/microsoft/playwright-mcp/blob/main/README.md)).
- `--extension` connects the MCP to a running Chrome or Edge through the Playwright Extension, and a persistent
  profile serves one browser at a time (confirmed, same README). Since Chrome 136, `--remote-debugging-port` is
  ignored on the default profile (confirmed, [Chrome
  blog](https://developer.chrome.com/blog/remote-debugging-port)), so attaching to the person's everyday Chrome
  needs the extension or a separate profile.
- Sign-in: Google "might stop" sign-ins from browsers controlled by automation (corrected from "refuses", [Google
  help](https://support.google.com/accounts/answer/7675428?hl=en)). A sign-in provider's test-mode
  bypasses, where one offers them, need the app's own keys, so they fit only an app whose keys are ours; this
  repository's app signs in with Better Auth (`apps/inventory/package.json`) (our reading).
- playwriter 0.14.0, MIT, drives the person's running Chrome through an extension, sends telemetry to Strada unless
  `PLAYWRITER_TELEMETRY=0` or `DO_NOT_TRACK=1`, and logs CDP traffic to `.playwriter/cdp.jsonl` in the home folder
  (confirmed, [README](https://raw.githubusercontent.com/remorses/playwriter/main/README.md)). That log would hold
  cookies outside the captures folder.
- Explorbot 0.7.1, Elastic-2.0 (source-available), names a state by its URL and h1/h2 headings and "has no secret
  redaction" (corrected: that it merges dialogs and tabs is an inference from the rule,
  [prerequisites](https://github.com/testomatio/explorbot/blob/main/docs/basics/prerequisites.md)).
- Put aside, with checked reasons: Browserbase's self-hosted MCP is archived
  ([API](https://api.github.com/repos/browserbase/mcp-server-browserbase), confirmed); Magnitude's main repository
  is now an inference engine and its browser agent has had no commit since 2026-02-08 (corrected,
  [repository](https://api.github.com/repos/magnitudedev/magnitude)); Stagehand 4.5.0, MIT, calls a model to act
  (version confirmed, [npm](https://registry.npmjs.org/@browserbasehq/stagehand)); Midscene 1.19.0 sends
  screenshots to a vision model (confirmed,
  [README](https://github.com/web-infra-dev/midscene/blob/main/README.md)).
- Public sites: Firecrawl's `/map` "may not capture all website links" (confirmed,
  [docs](https://docs.firecrawl.dev/features/map)), and the `firecrawl` CLI shim installed here fails under the
  pinned Node. Browsertrix Crawler 1.15.4 runs one worker by default, reads sitemaps with `--useSitemap`, writes
  WACZ only with `--generateWACZ`, and holds back pages answering 403, 429 or 503, retrying them 4 times
  (confirmed, [argParser](https://github.com/webrecorder/browsertrix-crawler/blob/v1.15.4/src/util/argParser.ts)).
  Crawlee 4.0.0 is Apache-2.0; Katana 1.9.0 is MIT with `-rate-limit-minute` and `-known-files sitemapxml`, and
  leaves `-js-crawl` off by default (confirmed,
  [Katana](https://github.com/projectdiscovery/katana/blob/main/README.md),
  [Crawlee](https://github.com/apify/crawlee/releases/tag/v4.0.0)). Katana is written in Go
  ([repository](https://github.com/projectdiscovery/katana), language read from the GitHub API), so it would be a
  pinned binary outside the three forms. Wayback CDX: nothing was checked.

**Source maps.** DevTools requests source maps as soon as it opens (confirmed, [developer
resources](https://developer.chrome.com/docs/devtools/developer-resources)), so no one opens DevTools on a target
app. Claude in Chrome and `--autoConnect` would work in a person's everyday Chrome. Neither is known to open
DevTools, but that Chrome can have DevTools opened in it at any time and no route of ours guards it (our reading).
Claude in Chrome is out on checked reasons as well: it serves one of the six agents, its GIFs capture account
details (confirmed, [docs](https://code.claude.com/docs/en/chrome)), and
[docs/kit.md](https://github.com/beep-effect/inventory-import/blob/main/docs/kit.md) keeps it out of testing.

Whether the Playwright CLI, the MCP or agent-browser request maps on their own is not known. The MCP can abort them
from the start: `--init-page` runs a file against the page that can call `page.route('**/*.map*', ...)`, and
`browser_route` exists under `--caps=network`; `--blocked-origins` works on whole origins only and "does not serve
as a security boundary" (corrected, [README](https://github.com/microsoft/playwright-mcp/blob/main/README.md)).
agent-browser aborts by `network route <url> --abort` (said by Fable, unchecked). Browsertrix needs both `exclude`
(which pages are crawled) and `blockRules` (which "add a filter to each URL loaded on a page") on `\.map(\?|$)`
(confirmed, [crawl
scope](https://raw.githubusercontent.com/webrecorder/browsertrix-crawler/main/docs/docs/user-guide/crawl-scope.md)).
Firecrawl: not known. Its crawl takes path exclusions, which would carry `\.map(\?|$)` (setting name not checked),
but those choose which pages it crawls, not what its own browser loads. Trial 6 decides for Firecrawl and for
Crawlee.

**Hosts.** Benjamin's passive-research rule also keeps agents off every host the target file does not list, and off
any staging host or support system whatever it lists. No tool enforces that by default, so
the guard, the `explorer` skill and every crawl configuration
carry an allow list of hosts: the app, its API, its sign-in host, its public sites and the third parties the app is
known to load. Browsertrix's scope and agent-browser's `--allowed-domains` can hold it.
Whether Firecrawl's map and crawl follow subdomains, and the setting that stops it, was not checked; it is checked
before trial 3.

**Why the choice falls where it does.** All three lanes say no tool builds a state graph of a signed-in SPA that
includes dialogs and tabs (said by Fable, Gemini and Grok, unchecked; the one absence claim a sceptic did check,
that no tool infers an SDL from traffic, was refuted). On that reading the `explorer` skill and its state-identity
rule are ours (see "What we would write ourselves"). The driver is not settled. Fable's and Gemini's reason
(Microsoft recommends the CLI) is confirmed. A secondary re-benchmark (dev.to, 2026-07-24) says the token gap
closed on current versions, while Ranger in April still measured about twice the context for the MCP; neither used
today's versions. Ranger also found the CLIs slower. Grok's reason (one persistent profile) is weakened by the open
profile bugs. Whichever driver is chosen must act inside the guarded browser, so the guard's rate cap, prefix
check, deny list and `.map` abort hold during the walk: the Playwright CLI by `attach --cdp` to the browser our
command opened, or by `run-code` in it, and agent-browser by its own route, `--allowed-domains` and action policy
beside our fixture. A driver that can only act in a browser of its own is out, since a second browser would also
break the one-session rule. Trial 1 decides. The sign-in is the same either way: a person signs in by hand in a
dedicated headed profile.

### B. Components, variants and media

**Candidates.** Fable: a class and fiber scanner on playwright-core, `page.screencast`, CDP-forced hover and focus,
mocked empty, loading and error states, dembrandt for tokens. Gemini: a fiber and class probe run through the
Playwright CLI's `run-code`, the CLI's video, dembrandt. Grok: agent-browser's `react tree` and `react inspect`
with `--enable react-devtools`, its `record`, and no token tool. Runners-up across the lanes: designlang,
chrome-devtools-mcp, rrweb, bippy, Storybook, Argos, BackstopJS.

**Checked.**

- Playwright removed its `_react` and `_vue` selectors in 1.58 (confirmed, [release
  notes](https://github.com/microsoft/playwright/blob/main/docs/src/release-notes-js.md)).
- Some component libraries keep readable component and state classes in a production build, and a build can rename
  them (our reading).
- agent-browser 0.45.0 has `react tree`, `react inspect` (props, hooks, state, source), `react renders` and `react
  suspense`, and every one of them needs `--enable react-devtools` at launch (corrected: the lanes said only tree
  and inspect,
  [react.mdx](https://raw.githubusercontent.com/vercel-labs/agent-browser/v0.45.0/docs/content/docs/react.mdx)).
  Whether a production build keeps display names was not checked.
- `page.screencast` has `showActions`, `showChapter` and `showOverlay`, writes VP9 WebM, and has `fps` and a marker
  `style` since 1.64 (confirmed,
  [class-screencast](https://github.com/microsoft/playwright/blob/main/docs/src/api/class-screencast.md)).
  agent-browser's `record start` records the page already open and encodes with ffmpeg (confirmed, [PR
  1776](https://github.com/vercel-labs/agent-browser/pull/1776)).
- CDP's `CSS.forcePseudoState` forces pseudo-classes on a node, and `Page.startScreencast` streams frames but is
  marked experimental (confirmed,
  [CSS.pdl](https://raw.githubusercontent.com/ChromeDevTools/devtools-protocol/master/pdl/domains/CSS.pdl)).
- dembrandt 0.44.0, released 2026-12-03, MIT, takes a Playwright storageState through `--cookie-file`, writes DTCG
  tokens (`--dtcg`) and a DESIGN.md (`--design-md`), and runs as an MCP server (confirmed,
  [README](https://github.com/dembrandt/dembrandt/blob/v0.44.0/README.md)). designlang 13.4.1, MIT, reaches a
  signed-in page through `--cookie`, `--cookie-file` or `--header` (confirmed,
  [repository](https://github.com/Manavarya09/design-extract)). Whether either requests source maps is not known
  (corrected claim, see A). Each launches its own Chromium (said by Fable, unchecked), which would be a second
  browser beside the walk.
- chrome-devtools-mcp 1.15.0, released 2026-12-02, Apache-2.0, ships an MCP server, a `chrome-devtools` CLI and
  skills; `--slim` exposes 3 tools (confirmed, [npm](https://registry.npmjs.org/chrome-devtools-mcp)). Its
  `get_css_styles` and element screenshots are said by all three lanes, unchecked.
- Claude in Chrome's GIFs capture "account details on logged-in pages" (confirmed,
  [docs](https://code.claude.com/docs/en/chrome)).

**Source maps.** The scanner runs inside the guarded capture browser, whose route aborts every `.map` request.
dembrandt and designlang run their own browsers with no route option found (said by Fable, unchecked): trial 6.

**Why.** The class half of the scanner rests on a confirmed fact, and two lanes chose it. Whether fibers are read
by agent-browser's react commands or by our own probe is open (trial 5). dembrandt is chosen by two lanes on
confirmed features, and enters the signed-in walk only if trial 6 shows it sends no `.map` request and it runs
while the walk is paused, since a second browser would break the one-session rule. Media follow the driver chosen
in trial 1.

### C. Requests and data shapes

**Candidates.** Capture: playwright-core `recordHar` with a CDP listener (Fable), mitmproxy with a Python addon
(Gemini), agent-browser's `network har` (Grok), chrome-devtools-mcp, HTTP Toolkit. GraphQL: the one introspection
request with graphql-js validation (Fable), inference from graphql-tag-pluck, GenSON and quicktype (Gemini),
introspection then quicktype per operation (Grok). Other shapes: quicktype, har-to-openapi, mitmproxy2swagger,
GenSON.

**Checked.**

- Playwright 1.60 added `Tracing.startHar` with `content` of omit, embed or attach; 1.61 put WebSocket traffic in
  HARs and traces (confirmed, [release
  notes](https://raw.githubusercontent.com/microsoft/playwright/main/docs/src/release-notes-js.md)).
- WebSocket frames (corrected, two sceptics,
  [harRecorder.ts](https://github.com/microsoft/playwright/blob/v1.65.2/packages/playwright-core/src/server/har/harRecorder.ts)):
  the HAR tracer's own default omits frames, but the recorder behind `recordHar` turns them on unless
  `PLAYWRIGHT_HAR_NO_WEBSOCKET_FRAMES` is set, and this ships in 1.65.2. A recorded HAR holds the frames in
  `_webSocketMessages`. Gemini's reason for leaving Playwright's HAR (frames omitted) does not hold.
- The HAR tracer has no code for `text/event-stream`: it stores a body once, after the response ends (confirmed,
  [harTracer.ts](https://github.com/microsoft/playwright/blob/main/packages/playwright-core/src/server/har/harTracer.ts)).
  CDP's `Network.eventSourceMessageReceived`, `webSocketFrameSent` and `webSocketFrameReceived` are not
  experimental (confirmed,
  [protocol](https://raw.githubusercontent.com/ChromeDevTools/devtools-protocol/master/json/browser_protocol.json)).
- No HAR option redacts anything, and even `minimal` mode keeps the Cookie, Set-Cookie and Authorization headers;
  it only empties the parsed cookie lists (corrected,
  [params.md](https://raw.githubusercontent.com/microsoft/playwright/main/docs/src/api/params.md)).
- agent-browser's `network har start` and `stop` embed text bodies up to 2 MB each with `--content text`
  (confirmed, [network](https://agent-browser.dev/network.md)); its docs name no WebSocket frame or SSE export and
  say the HAR keeps headers and cookies (confirmed,
  [network.mdx](https://github.com/vercel-labs/agent-browser/blob/main/docs/content/docs/network.mdx)).
- Playwright MCP 0.0.86 has no HAR flag; Kalil's fork adds one through `contextOptions.recordHar`, which the
  upstream config may also accept (confirmed, untested, [fork](https://github.com/kalil0321/rae-playwright-mcp)).
  Its `browser_network_request` returns one request's headers and body (confirmed,
  [README](https://raw.githubusercontent.com/microsoft/playwright-mcp/v0.0.86/README.md)).
- chrome-devtools-mcp has open issues for HAR export, WebSocket frames, requests made before it connects,
  remembered approvals and loading HttpOnly cookies, and keeps preserved requests for the last 3 navigations only
  (confirmed, [tool
  reference](https://raw.githubusercontent.com/ChromeDevTools/chrome-devtools-mcp/main/docs/tool-reference.md)).
  Header redaction is off by default; the flag is spelled either `--redactNetworkHeaders` or
  `--redact-network-headers` (confirmed and corrected,
  [configuration](https://github.com/ChromeDevTools/chrome-devtools-mcp/blob/main/docs/configuration.md)).
- mitmproxy 12.3.1, released 2026-10-25, MIT (confirmed,
  [release](https://api.github.com/repos/mitmproxy/mitmproxy/releases/tags/v12.3.1)). `savehar` writes WebSocket
  messages, and addons hook each message and stream response bodies (confirmed,
  [savehar.py](https://github.com/mitmproxy/mitmproxy/blob/main/mitmproxy/addons/savehar.py)). It needs its CA
  trusted, runs as a second process, and sends its own TLS ClientHello upstream (confirmed from the source,
  [tlsconfig.py](https://raw.githubusercontent.com/mitmproxy/mitmproxy/main/mitmproxy/addons/tlsconfig.py));
  whether that trips a sign-in provider's bot detection is untested. It is Python, and Gemini's addon would be a
  `.py` file in the repository, which [commands
  only](https://github.com/beep-effect/inventory-import/blob/main/docs/standards/commands-only.md) refuses.
- Old HAR sanitizers (Cloudflare's, Google's) are archived (corrected: the dates were last commits, not archive
  dates, [API](https://api.github.com/repos/cloudflare/har-sanitizer)), so the scrubber is ours whatever the
  capture.
- GraphQL: the one introspection request is Benjamin's rule. graphql-js `validate` checks a document against a
  schema built with `buildSchema`, and `TypeInfo` gives each node's type; GraphQL Code Generator's
  `typescript-operations` 7.0.3 types each operation from a schema and documents (confirmed,
  [validate.ts](https://raw.githubusercontent.com/graphql/graphql-js/17.x.x/src/validation/validate.ts)).
  graphql-tag-pluck 9.0.11, MIT, plucks template literals only, so compiled DocumentNode objects need our own
  walker (confirmed from the source,
  [visitor.ts](https://raw.githubusercontent.com/ardatan/graphql-tools/master/packages/graphql-tag-pluck/src/visitor.ts)).
- Fable said no maintained tool infers an SDL from traffic. Refuted: HarQL (a Burp extension, last commit
  2026-08-17), GraphQuail and har-to-graphql-schema do ([HarQL](https://github.com/Hasnhab/HarQL)). None of them is
  in a form here, and with the introspection request they are a fallback at most.
- Clairvoyance's latest is 2.5.5 of 2025-12-05 (Grok's 2.5.1 is from 2023), and it rebuilds a schema by wordlist
  probing, covering about 35% of schemas in the KrakQL study (corrected,
  [releases](https://github.com/nikitastupin/clairvoyance/releases)). Out under the no-brute-force rule.
- quicktype 26.0.0, released 2026-07-20, Apache-2.0; the master `package.json` still says 24.0.0, which is why Grok
  read it, and issue #2853 asks whether the project is maintained (confirmed, two sceptics,
  [npm](https://registry.npmjs.org/quicktype)). Its Effect target emits `S.Record({ key, value })`, the Effect v3
  form; Effect 4 takes `Record(key, value)` (confirmed,
  [renderer](https://raw.githubusercontent.com/glideapps/quicktype/v26.0.0/packages/quicktype-core/src/language/TypeScriptEffectSchema/TypeScriptEffectSchemaRenderer.ts)).
  So quicktype writes JSON Schema and our own printer writes Effect v4.
- har-to-openapi 3.0.1, MIT, Node 22.19+, merges several HARs through `bunx har-to-openapi`, with a `redact` config
  and `--include-inference-evidence` (corrected: nothing in the project says it treats `/graphql` as one operation,
  [README](https://github.com/jonluca/har-to-openapi/blob/HEAD/README.md)).
- mitmproxy2swagger 0.15.0 converts flows and HARs to OpenAPI 3.0 in two passes; MIT is declared only in
  `pyproject.toml` (confirmed, two sceptics, [repository](https://github.com/alufers/mitmproxy2swagger)). GenSON
  1.4.0, MIT, is Python (confirmed, [PyPI](https://pypi.org/pypi/genson/json)).
- OpenAPI 3.2.1 defines `itemSchema` for streamed media types including `text/event-stream` (corrected only on
  another specification's date, [OpenAPI 3.2.1](https://spec.openapis.org/oas/v3.2.1.html)).

**Source maps.** The capture's route aborts every `.map` request and logs that it did. mitmproxy would see whatever
the browser asks for and block nothing by itself.

**Why.** The capture choice rests on checked facts: Playwright's recorded HAR has WebSocket frames, neither HAR has
server-sent events (so a CDP listener is needed either way), and no HAR is redacted (so `map scrub` is needed
either way). mitmproxy needs a Python form and a `.py` file the repository refuses, so it stays a fallback for one
case: trial 4 showing that the in-browser capture misses a cross-origin iframe's traffic, and then it is a question
for Benjamin. The capture runs in the browser the agent drives, as trial 1 requires of the driver; trial 4 checks
that the HAR and the listener still see everything when the driver is attached. For GraphQL, Benjamin's rule
settles the source of types; inference is used only if the server refuses, and then only from passive traffic.

The guard blocks every POST to a deny path of the target file, whatever it carries. The SSE listener stays for any
stream the walk meets.

### D. Technology stack

**Candidates.** Engines: our own matcher (Fable), wappalyzergo or wappalyzer-next with Web-Check in Docker
(Gemini), webanalyze (Grok), Lighthouse's js-libraries audit (Fable's runner-up). Helpers: third-party-web,
js-library-detector, retire.js, wakaru, webcrack, jsluice, doggo, dig. Paid lookups: Wappalyzer, BuiltWith.

**Checked.**

- Wappalyzer's open repository went private in August 2023, not archived: both addresses return 404, and npm's last
  release, 7.0.3, came out on 2023-08-23 (confirmed and corrected, two sceptics,
  [README](https://raw.githubusercontent.com/enthec/webappanalyzer/main/README.md)).
- enthec/webappanalyzer is GPL-3.0, keeps Wappalyzer's JSON structure, has no releases or tags, and was last pushed
  2026-12-01 (confirmed, [API](https://api.github.com/repos/enthec/webappanalyzer)). HTTPArchive/wappalyzer is
  GPL-3.0 with commits on 2026-12-02 (confirmed, [API](https://api.github.com/repos/HTTPArchive/wappalyzer)).
- wappalyzergo 0.3.12, MIT, matches given headers and body with no request, but embeds both GPL rule sets in the
  binary (confirmed, [tech.go](https://raw.githubusercontent.com/projectdiscovery/wappalyzergo/v0.3.12/tech.go)).
  Benjamin's rule chose fetching the rules at run time over a pinned wappalyzergo binary.
- webanalyze 0.4.6, MIT, downloads `technologies.json` from enthec with `-update` (confirmed,
  [README](https://github.com/rverton/webanalyze/blob/master/README.md)). It is written in Go
  ([repository](https://github.com/rverton/webanalyze), language read from the GitHub API), and it fetches pages
  itself (said by Fable, unchecked).
- wappalyzer-next 2.0.4, GPL-3.0, runs the extension in Chromium through Playwright and takes a cookie header with
  `-c` (confirmed, [README](https://raw.githubusercontent.com/s0md3v/wappalyzer-next/main/README.md)): a second
  browser and a cookie in the process list.
- Web-Check 2.4.0, MIT, runs in Docker and turns checks off with `API_DISABLED_CHECKS`, for example `ports`
  (confirmed, [README](https://github.com/Lissy93/web-check/blob/HEAD/README.md)). Its other checks send their own
  requests to the target (not checked how many).
- Lighthouse 13.7.0 pins js-library-detector 6.7.0 and third-party-web ^0.30.0. Its SourceMaps gatherer fetches
  every `sourceMappingURL` and has no setting of its own, but Lighthouse drops gatherers that no selected audit
  needs, so `--only-audits=js-libraries` may skip it (corrected,
  [filters.js](https://github.com/GoogleChrome/lighthouse/blob/main/core/config/filters.js)). 13.6 is installed
  here.
- retire.js 6.1.2, Apache-2.0, scans a folder (`--path`) and writes CycloneDX JSON; it lists no source-map option.
  By default it fetches its signature file from GitHub, `--jsrepo` swaps in a local copy, and `--includeOsv` calls
  deps.dev and osv.dev (corrected, [README](https://github.com/RetireJS/retire.js/blob/master/node/README.md)).
- third-party-web 0.30.0, MIT; js-library-detector 6.7.0 on npm from 2023, MIT, its repository pushed 2026-10-16;
  doggo 1.4.2, GPL-3.0 (confirmed, [third-party-web](https://github.com/patrickhulce/third-party-web/releases)),
  written in Go ([doggo](https://github.com/mr-karan/doggo), language read from the GitHub API).
- wakaru 1.18.0, Apache-2.0, handles Rollup and Vite output by a heuristic fallback; webcrack 2.16.0, MIT, unpacks
  webpack and browserify and not multiple chunks; jsluice has never tagged a release, and its last commit was
  2024-01-10, MIT (confirmed, [wakaru CLI](https://github.com/pionxzh/wakaru/blob/HEAD/docs/cli.md)). The lanes
  agree D does not need readable code.

**Source maps.** Gemini named `sourcemapper` as a runner-up "only if public .map files are served", and Grok wrote
"fetch only the map URL the page already referenced". Both conflict with Benjamin's rule (no source map is
downloaded) and are out. The fingerprint command reads only saved captures and bundles, and js-library-detector
runs inside the guarded capture browser. retire.js runs on saved bundles with a local `--jsrepo` and without
`--includeOsv`. Lighthouse waits on trial 6.

**Why.** Benjamin's rule on the GPL rules and the three forms settle it: a TypeScript command that fetches the
rules from a pinned commit into an ignored cache and matches them against what the walk already saved, with no
request of its own. webanalyze and wappalyzergo are Go binaries, wappalyzer-next is Python with its own browser,
and Web-Check is a Docker service that sends requests. DNS reads are one query per apex: doggo is a Go binary (a
question for Benjamin), and the other choice is dig, which Gemini and Grok named (whether it is installed was not
checked).

### E. Regression tests

**Candidates.** All three lanes chose Playwright Test with its test agents. Runners-up: Explorbot (Fable), QA Wolf
(Fable, paid), Midscene or Stagehand (Gemini), agent-browser's saved flows (Grok).

**Checked.**

- Playwright Test 1.65.2, released 2026-12-01 (confirmed, [npm](https://registry.npmjs.org/@playwright/test)). The
  worktree's installed playwright-core is already 1.65.2.
- 1.65 runs tests under Bun with `bunx --bun playwright test`, with no watch mode, and ships Chromium 158.0.8127.18
  and Firefox 159.0, not the workstation's Firefox 161 (confirmed, [release
  notes](https://github.com/microsoft/playwright/blob/main/docs/src/release-notes-js.md)).
- Test agents arrived in 1.56 (confirmed, [release
  notes](https://github.com/microsoft/playwright/blob/v1.65.2/docs/src/release-notes-js.md)); the Codex loop in
  1.61 and `init-skills` in 1.62, from comparing `program.ts` at
  [v1.61.0](https://github.com/microsoft/playwright/blob/v1.61.0/packages/playwright/src/program.ts) and
  [v1.62.0](https://github.com/microsoft/playwright/blob/v1.62.0/packages/playwright/src/program.ts) with v1.60.0
  (confirmed).
- `init-agents --loop` accepts claude, codex, copilot, opencode, vscode and vscode-legacy, and nothing else, so
  Grok, Cursor agent, Junie and Antigravity have no loop (corrected, two sceptics, same address). `init-skills`
  takes claude or agents, which writes skills the other agents may read (whether each reads `.agents/skills` was
  not checked).
- The planner's agent file pins `model: sonnet` and is told to "thoroughly explore the interface"; it saves a
  Markdown plan, under `specs/` in the docs' example (confirmed,
  [planner](https://github.com/microsoft/playwright/blob/main/packages/playwright/src/agents/playwright-test-planner.agent.md)).
  The workstation pins Claude children to Opus 5.5, so the generated file needs its model changed, and a guard must
  stop its exploring from pressing write buttons.
- `codegen` 1.65.2 takes `--load-storage`, `--save-storage`, `--save-har`, `--save-har-glob` and `--user-data-dir`
  (confirmed,
  [program.ts](https://raw.githubusercontent.com/microsoft/playwright/v1.65.2/packages/playwright-core/src/cli/program.ts)).
- Explorbot and Midscene as above; Stagehand 4.5.0, MIT, with `localBrowser.launch({ userDataDir })` (confirmed:
  the 4.5.0 package README shows it, [npm](https://registry.npmjs.org/@browserbasehq/stagehand)). Octomind was
  turned off at the end of May 2026 (confirmed, [archived
  letter](https://web.archive.org/web/20260527011646/https://octomind.dev/blog/a-letter-to-our-users-customers-and-readers/)).
  QA Wolf's prices are said by Fable, unchecked.

**Source maps.** The guard fixture aborts every `.map` request in tests. `playwright codegen` offers no route or
fixture hook (its checked flags are storage, HAR and profile paths), so write flows are recorded instead with
`page.pause()` in a headed context our command opens with the guard's routes, which brings up the same recorder
(our reading). Plain codegen stays off a target app until trial 6 shows it sends no `.map` request.

**Why.** All three lanes agree, and the checked facts hold. Benjamin's rules set the guard's shape. Records only:
an allow list of business-record mutations by operation name, each passed only with the prefix, and a deny list
(anything that notifies people, grants access, connects another system, issues credentials, charges money or
changes configuration) that the prefix
does not open. One session at a person's pace: map tests run with `workers: 1` and `fullyParallel: false`, since a
fixture lives inside each worker process and a queue per worker could not hold one rate across several;
with one worker the queue is held once for the whole run, and a minimum interval between actions keeps it at a
person's speed. Fable (`workers: 1`) and Grok (one worker) both set this. The runner-up is not settled and need not
be before the goal starts. The runners-up in the set (Explorbot, Midscene, agent-browser's flows) need no licence
fee; Midscene's model calls are billed by whichever model provider it uses; QA Wolf, Fable's paid runner-up, is
left out because credentials would go to its cloud (said by Fable, unchecked).

### F. The body of knowledge

**Candidates.** Fable: a `map/` bundle of Markdown with YAML frontmatter in Open Knowledge Format style, with
`index.md`, `log.md`, state files with aria snapshots, a generated `graph.json`, components, DTCG tokens, an `api/`
folder (SDL, operation documents, JSON Schema, Arazzo flows, AsyncAPI for streams) and a `map validate`
command. Gemini: open-standard files (XState v5
JSON with Mermaid, DTCG, OpenAPI 3.2.1, inferred SDL, scrubbed HAR, JSONL, WACZ) kept in git and queried with
DuckDB. Grok: a directory and an `index.json` owned by one skill.

**Checked.**

- OKF's Google repository marks v0.2 deprecated; v0.3 lives at
  [open-knowledge-format/open-knowledge-format](https://raw.githubusercontent.com/open-knowledge-format/open-knowledge-format/main/SPEC.md)
  (confirmed). This repository already has an [OKF
  skill](https://github.com/beep-effect/inventory-import/blob/main/.agents/skills/okf-open-knowledge-format/SKILL.md).
- DuckDB 2.0.1, released 2026-11-20, MIT, reads CSV, Parquet and JSON in a `FROM` clause; JSONL was not named in
  what was read (confirmed, [README](https://github.com/duckdb/duckdb/blob/main/README.md)).
- The DTCG Format Module 2025.10 is the first stable version, a Final Community Group Report of 2025-10-28 and not
  a W3C Standard (confirmed, [spec](https://www.designtokens.org/TR/2025.10/format/)).
- Arazzo 1.1.0 is the latest and takes AsyncAPI sources; its date is 2026-05-17 or 18, not 19 (corrected,
  [spec](https://spec.openapis.org/arazzo/v1.1.0)).
- XState's graph utilities now live in `xstate/graph`; Stately's docs call `@xstate/graph` deprecated, while npm
  marks only `@xstate/test` 0.5.1 deprecated (corrected, [docs](https://stately.ai/docs/graph)).

**Why.** Benjamin's rule on raw captures settles where things live: raw HAR, trace, media and session files in the
captures folder outside every repository, and in git only the written map, scrubbed shapes and a manifest of each
capture's path and hash. Gemini's git-tracked HAR and WACZ files conflict with it. The map itself belongs to a
second packet; the setup goal installs the skill and command that keep it. The layout and query layer are open
(trial 8).

## What we would write ourselves

Each is the smallest command or skill that fills a gap no checked tool fills.

| Gap | Smallest form | Named by |
| --- | --- | --- |
| Request guard: a Playwright fixture, held once for the whole run (`workers: 1`), that queues requests to the target file's rate and keeps a minimum interval between the agent's actions; parses GraphQL and passes a mutation only when its operation name is on an allow list of business-record mutations and it carries the record prefix; refuses, whatever the prefix, every operation on a deny list (anything that notifies people, grants access, connects another system, issues credentials, charges money or changes configuration); aborts every POST to a deny path, every `.map` request and every host off the allow list; and logs what it blocked. It cannot see DevTools' own requests, so "never open DevTools on the target" stays a run rule. If trial 1 picks agent-browser, its `--action-policy`, `--confirm-actions` and `--allowed-domains` (confirmed) are a second layer, not a replacement | A fixture inside `map capture` and `map test`, in the browser the driver acts in | Fable (whole), Gemini (prefix guard and throttle in the seed test), Grok (prefix in the skill and seed test) |
| Record list and clean-up: the guard appends each create it lets through to a record list (type, id, name) at a path the mapping packet names, and refuses any write before the prefix and the list file exist; `map cleanup` deletes the listed records, as the records-only rule requires | Inside the guard, and `map cleanup` | The records-only rule; no lane named it |
| State graph of the signed-in app, dialogs and tabs included: a state is the route template plus the open dialog or tab plus a hash of the normalised aria snapshot; the skill clicks only what its allow list permits, visits only allowed hosts, and waits a minimum interval between actions | The `explorer` skill; `map validate` (Fable) or `map graph-record` (Gemini) writes the graph | All three |
| Routes the app knows but the walk has not reached: a logger on pushState, replaceState, popstate and hashchange, plus a pass over saved chunks | `map routes` | Fable |
| Component inventory: class and attribute signatures, fiber props where trial 5 allows, one entry and element screenshot per component, variant and state, with hover and focus forced and empty, loading and error states mocked | `map components` | All three (Grok through agent-browser's react tree) |
| Server-sent events and WebSocket frames to JSONL, through the CDP listener, for any stream the walk meets | Inside `map capture` | Fable; Gemini and Grok as a mitmproxy addon |
| Scrubber: removes Cookie, Set-Cookie and Authorization, the sign-in provider's session cookies and JWT-shaped values from headers, URLs, bodies and WebSocket messages, and fails if any remains | `map scrub` | All three |
| GraphQL operations: the one introspection request (token from 1Password, never printed), operations grouped by name and document hash, documents pulled from saved chunks (template literals and compiled DocumentNodes), validation and typing against the SDL, and a diff of rejected operations and unused fields | `map operations` | Fable; Gemini as inference (`map schema-infer`); Grok a merger only if introspection is refused |
| A JSON Schema to Effect v4 printer, since quicktype's Effect target writes the v3 form; the same printer turns operation types into Effect Schema | Inside `map shapes` | Fable; Gemini (a post-processor) |
| Stack fingerprint: fetches the rules at run time, matches them against the saved HAR, DOM, window keys and bundles, labels hosts, and identifies third-party services from identifiers in the page (said by Fable, unchecked) | `stack fingerprint` and a `stack-evidence` skill | Fable; Gemini (`map fingerprint` and a `tech-recon` skill around other engines) |
| The store: checks frontmatter with Effect Schema, regenerates the index and graph, writes the capture manifest (path and hash in the captures folder), runs the scrub check, and fails when a raw HAR, trace, video, storageState file or profile sits inside the repository | `map validate` and a `map-keeper` skill (Fable); `map index` and `map query` (Gemini); one skill and `index.json` (Grok) | All three |
| Public-site crawl with `.map` excluded | `map crawl-public` (if Benjamin allows Docker, trial 3) | Fable, Gemini |

Fable says no tool gives three things the lanes looked for: a dry-run mode for exploring a UI, redaction inside a
Playwright trace, or proof that an agent made no hidden write (said by Fable, unchecked; the only absence claim a
sceptic checked, that no tool infers an SDL from traffic, was refuted). Gemini named tracescrub for traces, too new
to trust (said by Gemini, unchecked). agent-browser's action policy, confirmation gate and domain list (confirmed)
are a partial, tool-specific backstop if trial 1 picks it. Our guard and its record list stay the backstop in
either case.

## Where the lanes disagree

| Disagreement | Fable | Gemini | Grok | What settles it |
| --- | --- | --- | --- | --- |
| Driver for the signed-in app | Playwright CLI, MCP for MCP-only agents | Playwright CLI; runners-up agent-browser, playwriter | agent-browser; runner-up Playwright CLI | Trial 1. Checked so far: Microsoft recommends the CLI; Ranger found the CLIs slower than the MCP; an issue comment reports that copied profiles lose cookies on Linux too (#1502) |
| Public-site crawler | sitemap.xml, Browsertrix, Wayback CDX, Firecrawl | Firecrawl, Browsertrix, Wayback CDX | Firecrawl, a WACZ crawl | Trial 3, and Benjamin on Docker. Checked: Firecrawl's `/map` may miss links |
| Component inventory | Class and fiber scanner of our own | Fiber and class probe through the CLI's `run-code` | agent-browser's react tree | Classes and fibers: trial 5 |
| Tokens and media | dembrandt; `page.screencast` | dembrandt; the CLI's video | No token tool; agent-browser's `record` | dembrandt: trial 6. Media: trial 1 |
| Network capture | playwright-core HAR and a CDP listener | mitmproxy with a Python addon | agent-browser's HAR, mitmproxy only if needed | Settled for WebSocket frames by the checked recorder source; SSE and the cross-origin iframe by trial 4; mitmproxy's Python form by Benjamin |
| GraphQL types | Introspection, then graphql-js validation | Inferred SDL from bundles and traffic | Introspection, then quicktype per operation | Settled by Benjamin's introspection rule; inference only if the server refuses |
| Shapes outside GraphQL | quicktype to JSON Schema, har-to-openapi | har-to-openapi, GenSON, quicktype's Effect target | quicktype, mitmproxy2swagger | Settled by checks: quicktype's Effect target writes v3; GenSON and mitmproxy2swagger are Python |
| Fingerprint engine | Our own matcher on the saved capture | wappalyzergo or wappalyzer-next, Web-Check | webanalyze | Settled by Benjamin's rules decision and the three forms |
| Source maps | Never fetched; every tool blocks `.map` | `sourcemapper` if maps are public | Fetch the map URL a page references | Settled by Benjamin's no-source-maps rule |
| Test runner-up and guard | Explorbot; guard with rate cap and prefix | Midscene or Stagehand; prefix guard | agent-browser saved flows; prefix guard | Guard: settled by the pace and records rules. Runner-up: open, not needed to start |
| Store | OKF-style Markdown, `map validate` | Git-tracked files and DuckDB | Directory and `index.json` | Trial 8; Benjamin's capture rule already rules out raw HAR and WACZ in git |

## Trials

None runs on a target's signed-in app. Each says what result decides what.

1. **Driver.** On this repository's app, signed in through a saved session, walk the same ten states (two dialogs,
   one tab group, one row action) with the Playwright CLI 0.1.25 and with agent-browser 0.45.0 using a profile
   path, from Claude Code and from Codex, each acting inside the browser `map capture` opened with the guard (the
   CLI by `attach --cdp` or `run-code`, agent-browser by connecting to that browser); count tool calls, tokens and
   seconds, check that each state and transition was recorded and that the guard logged every request, and restart
   each to see whether the session survives. The timings are measured unpaced and on this repository's app only;
   the pause between actions is added afterwards. A driver that cannot act inside the guarded browser is out. Of
   the rest, the driver that records all ten states with the session intact and fewer tool calls is chosen; if both
   do, the one that also runs the B media in the same browser wins. A driver that loses the session after a restart
   is out. This app signs in with Better Auth, so the restart check cannot show whether another app's sign-in
   keeps its session in a persistent profile. Gemini's trial would settle that on a development instance of a
   sign-in provider that we own (a free plan's price not checked): signed in by hand through each driver's profile
   path, closed for ten minutes and reopened, a driver whose profile comes back signed out being out.
2. **bunx.** Start `@playwright/mcp@0.0.86`, `chrome-devtools-mcp@1.15.0`, `dembrandt@0.44.0 mcp` and `playwright
   run-test-mcp-server` at 1.65.2 through bunx (the last as `bunx playwright@1.65.2 run-test-mcp-server`, the
   pinned entry that replaces what `init-agents` writes), and make one tool call to each from Claude Code, Codex
   and one more agent. Each that answers keeps its MCP-server form; each that fails under bun becomes a repository
   command run with node.
3. **Public crawl.** First check, in Firecrawl's docs, whether its map and crawl follow subdomains and which
   setting stops it, and give every crawl the host allow list. Then, on a target's public sites, politely and with
   one worker, compare the URL list from Firecrawl's `/map` with each sitemap.xml, a Wayback CDX query
   and a Browsertrix run with `.map` excluded. If Firecrawl plus the sitemaps miss no page the others find,
   Browsertrix is dropped; otherwise it stays, behind Benjamin's answer on Docker.
4. **Capture fidelity.** On a public page that streams server-sent events and holds a WebSocket inside a
   cross-origin iframe, record with `recordHar` (content attach) on 1.65.2 beside the CDP listener, and with
   agent-browser's HAR; then run `map scrub` on a HAR of this repository's signed-in app. Every SSE event in the
   JSONL, frames in `_webSocketMessages`, the iframe's requests present, and no Cookie, Set-Cookie or Authorization
   left after scrubbing keeps the in-browser route. Iframe traffic missing from both puts the mitmproxy fallback to
   Benjamin. Also checks that the HAR and the listener still see everything while trial 1's driver is attached.
5. **Components.** On this repository's own production build, and on any public page whose component library
   keeps component classes, count elements carrying component classes and `__reactFiber$` keys, and compare with what agent-browser's `react tree` names.
   Readable display names from agent-browser
   make it the fiber reader; anonymous names make our own probe the fiber reader and the classes the key.
6. **Source maps.** Serve this repository's app with `.map` files and log every request; point at it the guarded
   capture, the Playwright CLI and MCP with their `.map` route, agent-browser with its route, plain `playwright
   codegen`, chrome-devtools-mcp, dembrandt and designlang with a saved session, Lighthouse with
   `--only-audits=js-libraries`, Browsertrix with its exclusions, and Crawlee. Firecrawl's cloud cannot reach a
   local server, so it crawls a preview deploy of this app that serves `.map` files and logs requests, with its
   path exclusion set. Any tool that requests a `.map` file is blocked further or dropped; Lighthouse stays only if
   it sends none; dembrandt goes on the signed-in walk only if it sends none and reaches the signed-in page;
   Firecrawl stays only if it sends none, or else Crawlee replaces it.
7. **Test agents under the guard.** On this repository's app, run `init-agents --loop=claude` and `--loop=codex`
   with a seed test that loads the session and the guard, change the planner's model, and let the planner and
   generator write one prefixed create-and-edit flow; also run `init-skills --loop=agents` and try the skill from
   one agent without a loop. Also send, through the guard, a prefixed mutation from the deny list (an invite or a
   settings change on this app) and a POST to a denied path. Zero unprefixed writes
   reaching the server, both denied requests blocked, only one browser context ever open on the account, a record
   list that matches the creates the server logged, a replayable spec and a trace keep the plan; a write that gets
   past the guard stops it until the guard is fixed.
8. **The store.** From the maps of this repository's app made in trials 1 and 5, write the same sample in OKF-style
   Markdown, in JSON files queried with DuckDB, and in a directory with `index.json`, then have an agent answer
   five questions (which states reach a given dialog, which operation fills a table, which variants appear on a
   screen, which requests a flow makes, which tokens a component uses). The layout with every answer right at the
   fewest tokens read is chosen.

## What the lanes found wrong in our brief

Only what a sceptic confirmed or corrected, and only what bears on a tool:

- The installed Playwright MCP is 0.0.85; 0.0.86 came out on 2026-11-18 (all three lanes, confirmed).
- The brief called the installed MCP "headless, fresh profile". That is this repository's configuration
  (`--headless --isolated`), not the MCP's default, which is a persistent, headed profile (all three lanes,
  corrected on the path and on what `--headless` does).
- The MCP's own README now points coding agents to the CLI plus skills (all three lanes, confirmed).
- The brief listed playwright-core 1.65; the latest is 1.65.2 of 2026-12-01, and the worktree already has 1.65.2,
  so the lanes' "installed is behind" was wrong too (confirmed).
- Playwright drives its own Chromium 158.0.8127.18 and Firefox 159, not the workstation's Firefox 161 (Fable,
  confirmed).
- Playwright's `_react` selector is gone since 1.58 (Fable, confirmed).
- Magnitude is no longer a browser agent (all three lanes; corrected on where its release is published).
- Octomind was turned off and Browserbase's self-hosted MCP is archived (Fable, confirmed).
- Claude in Chrome serves only Claude Code with a direct Anthropic plan, so it serves one of the six agents (all
  three lanes, confirmed).
- Clairvoyance, which the brief named, probes with wordlists (all three lanes; Grok's version 2.5.1 corrected to
  2.5.5).
- Wappalyzer's open project went private in August 2023; enthec/webappanalyzer continues its rules (all three
  lanes, confirmed; Grok's "archived" corrected).
- The test-agent loops do not cover Grok, Cursor agent, Junie or Antigravity (Grok, corrected on the list).

Said but unchecked: that the MCP no longer has `--save-trace` or `--save-video` (all three lanes), that teardown
and mitmproxy-mcp start through uvx, har-mcp and whatweb-mcp through Docker, and the official Wappalyzer MCP is not
on npm, so none of those five starts through bunx (Fable), and that Lost Pixel is archived (Fable, Gemini). The
separate claim that the four MCP servers in the set do start under bunx is covered under "Not done".

## Corrected and refuted claims

| Claim | Lanes | What the source says | Address |
| --- | --- | --- | --- |
| The MCP keeps a persistent profile unless `--headless` or `--isolated`; profile at three different paths | All three | Persistent and headed by default; only `--isolated` or `--user-data-dir` changes it; path `ms-playwright/mcp-{channel}-{workspace-hash}` under the user's cache folder; Grok's path wrong | https://github.com/microsoft/playwright-mcp/blob/main/README.md |
| The MCP costs about 114k tokens against 27k for the CLI (a Playwright video) | Fable | The pair is from a dev.to post, not a video; a re-benchmark found them within about 1%; Provar's 114k is one page's tree against Provar's own MCP | https://dev.to/aswani25/playwright-cli-vs-playwright-mcp-which-should-you-use-with-claude-code-1olh |
| `npx playwright cli` since 1.62, or since 1.59 | All three | Hidden in 1.59, documented in 1.62 | https://api.github.com/repos/microsoft/playwright/releases/tags/v1.62.0 |
| `init-agents` loops: claude and codex, or four, or five | All three | claude, codex, copilot, opencode, vscode, vscode-legacy | https://github.com/microsoft/playwright/blob/v1.65.2/packages/playwright/src/program.ts |
| Playwright's HAR omits WebSocket frames by default | Gemini (Fable, Grok differed) | The tracer omits them, but `recordHar` includes them unless an environment variable is set, in 1.65.2 | https://github.com/microsoft/playwright/blob/v1.65.2/packages/playwright-core/src/server/har/harRecorder.ts |
| Playwright's HAR drops cookies in minimal mode | All three | Only the parsed cookie lists; Cookie, Set-Cookie and Authorization headers stay in every mode | https://raw.githubusercontent.com/microsoft/playwright/main/packages/playwright-core/src/server/har/harTracer.ts |
| chrome-devtools-mcp's redaction flag is spelled one way; `--autoConnect` shows an Allow dialog | All three | Both spellings work; the Allow dialog is not in the repository's docs | https://github.com/ChromeDevTools/chrome-devtools-mcp/blob/main/docs/configuration.md |
| Whether a route can be set in the MCP config at startup is not known | Fable | `initPage` or `--init-page` runs code against the page at startup, and `browser_route` exists under `--caps=network` | https://github.com/microsoft/playwright-mcp/blob/main/README.md |
| agent-browser has 435 open issues | Fable | 440 open issues and pull requests | https://api.github.com/repos/vercel-labs/agent-browser |
| agent-browser's tree and inspect need `--enable react-devtools`; `react renders` shows props, hooks and state | Gemini, Grok | Every `react` command needs the flag; props, hooks and state come from `react inspect` | https://raw.githubusercontent.com/vercel-labs/agent-browser/v0.45.0/cli/src/native/react/mod.rs |
| agent-browser's profile cookie bug is macOS only | Gemini, Grok | A comment says the copy-profile path fails on Linux too | https://github.com/vercel-labs/agent-browser/issues/1502#issuecomment-6860045914 |
| agent-browser 0.45.0 added cross-origin iframe snapshots | Grok | It labels iframes in snapshots and places annotated-screenshot boxes inside cross-origin frames | https://github.com/vercel-labs/agent-browser/releases/tag/v0.45.0 |
| Magnitude's `@magnitudedev/cli` 0.3.17 is published | All three | 0.3.17 is a GitHub release; npm's latest is 0.0.15 | https://registry.npmjs.org/@magnitudedev/cli |
| Explorbot merges dialogs and tabs | Fable | The docs say state is URL plus h1/h2; the merging is an inference | https://github.com/testomatio/explorbot/blob/main/docs/basics/prerequisites.md |
| Stately's docs deprecate `@xstate/graph` and `@xstate/test` | Fable, Gemini | The docs page deprecates `@xstate/graph`; npm deprecates only `@xstate/test` | https://stately.ai/docs/graph |
| No maintained tool infers a GraphQL SDL from traffic (refuted) | Fable | HarQL, GraphQuail and har-to-graphql-schema do | https://github.com/Hasnhab/HarQL |
| Clairvoyance is 2.5.5, or 2.5.1 | All three | 2.5.5 of 2025-12-05; 2.5.1 is from 2023 | https://github.com/nikitastupin/clairvoyance/releases |
| har-to-openapi treats `/graphql` as one operation | Fable, Gemini | The project never mentions GraphQL | https://github.com/jonluca/har-to-openapi/blob/HEAD/README.md |
| The HAR sanitizers were archived on the dates given | Fable, Gemini | The dates are last commits; GitHub publishes no archive date | https://api.github.com/repos/cloudflare/har-sanitizer |
| Wappalyzer's open repository was archived | Grok | It went private: both addresses return 404 | https://api.github.com/repos/wappalyzer/wappalyzer |
| Lighthouse's SourceMaps gatherer cannot be turned off | Fable | It has no setting, but Lighthouse skips gatherers no selected audit needs | https://github.com/GoogleChrome/lighthouse/blob/main/core/config/filters.js |
| retire.js's only network use is its signature repository | Fable, Gemini | `--includeOsv` also calls deps.dev and osv.dev | https://github.com/RetireJS/retire.js/blob/master/node/src/depsdev.ts |
| Google's sign-in refuses automated browsers | Fable | Google "might stop" them | https://support.google.com/accounts/answer/7675428?hl=en |
| Arazzo 1.1.0 is dated 2026-05-19 | Fable | Spec 2026-05-17, release 2026-05-18 | https://spec.openapis.org/arazzo/v1.1.0 |

## Not done

- 35 of the 124 claims were not checked: 16 on flags and behaviour of tools in or near the set (among them the
  MCP's save flags, chrome-devtools-mcp's network and style tools and its telemetry, agent-browser's route abort
  and saved flows, bippy, rrweb), 10 on the versions and maintenance of tools put aside,
  6 on prices (Browserbase, Skyvern, Argos, html.to.design, Wappalyzer, QA Wolf, Momentic, HTTP Toolkit,
  BuiltWith), and 3 others (identifying a service from a key in a page, whether a site serves source maps, prior
  art such as RES). Where one of them bears on a choice above, it is marked unchecked.
- Two checked claims could not be settled. One is out of scope here. The other: Fable
  and Gemini said the four MCP servers in the set start and work under bunx; a sceptic found no source either way
  (unverifiable), and only running them would tell (trial 2). This repository already starts `@playwright/mcp`
  0.0.85 through bunx.
- Two reads were cut short: a code search of dembrandt and designlang, and of Explorbot's source, hit GitHub's rate
  limit. octomind.dev no longer resolves, so its letter was read from the Wayback Machine. The Playwright video
  that Fable cited for the token figures was not found.
- Whether `dig` is on the workstation was not checked.
- Grok's first run was lost and its second ran inside one turn.
- Nothing was installed or run, no tool under research was started, and no target was opened or sent a request.
