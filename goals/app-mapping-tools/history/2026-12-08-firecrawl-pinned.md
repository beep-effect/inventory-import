---
type: History
title: Firecrawl's MCP server pinned, and where steps 12, 14, 17 and 22 stand
description: Firecrawl's MCP server is pinned through bunx with its key as a 1Password reference and the explorer skill has its public-site section; trial 6 found Firecrawl asking for no .map file where maps were served and every path logged, so Crawlee does not replace it.
---

# Firecrawl's MCP server pinned, and where steps 12, 14, 17 and 22 stand

## Step 14

December 8. Firecrawl's MCP server is pinned as `firecrawl-mcp@3.42.0` through bunx in
[`.mcp.json`](../../../.mcp.json) and [`.codex/config.toml`](../../../.codex/config.toml), in the form the `traits`
server has: `sh -c` running `op run -- bunx …`, with `FIRECRAWL_API_KEY` given as an `op://` reference, so the key
exists only in that process. Claude Code enables it in `.claude/settings.json`; its tools are not on the allow list,
so each call is asked for. The other harnesses' files carry only the telemetry server and were left as they are.

That exact command was started once under `op run` and answered MCP initialization as `firecrawl-fastmcp` 3.42.0;
its tool list was read for the names and options the skill uses (`firecrawl_crawl` takes `excludePaths`,
`allowExternalLinks`, `allowSubdomains`, `crawlEntireDomain`, `maxConcurrency` and `delay`; `firecrawl_map` takes
`includeSubdomains` and no path filter). No Firecrawl tool was called, so no credit was spent.

The [explorer skill](../../../.agents/skills/explorer/SKILL.md) has a "Public sites" section: only hosts the target
file lists, every crawl excluding `.map` addresses and a map's `.map` links dropped, never the signed-in app, its
sign-in host, a staging host or a support system, plain reads at the target's pace, and the server's other tools
(search, agent, interact, monitors and the rest) not used. It also lists the tools trial 6 leaves to public pages.
`docs/agents.md` names the server beside the skill. `bun run beep config-sync` was run in its write form; it added
`@better-auth/api-key` to `.syncpackrc.json`'s catalog list, a gap the base already had.

**The brief's condition**, "if trial 6 shows Firecrawl asking for a source map, Crawlee 4.0.0 replaces it behind a
`map crawl` command", is not met. [Trial 6](trial-6-source-maps.md#result) ran Firecrawl's hosted API twice. On
preview `pr-1412`, reached with a service token (Benjamin's choice), its crawler queued no `.map` address, but that
deploy serves no maps and logs no static path. Then, as Benjamin chose next, on the production build with its maps
behind a static server that logged every path and a quick tunnel open 1 minute 40 seconds: its browser loaded two
scripts naming their maps and asked for neither, and the crawl read only `robots.txt` and `sitemap.xml`. Firecrawl
stays, and the skill says so.

**The preview token, without values** (UTC, December 9, from the Cloudflare API):

- 05:43, a first token minted; storing it in 1Password failed, so it was deleted through the API at once, its secret
  never stored or shown.
- 05:44:03, the token "app-mapping trial 6 Firecrawl (pr-1412 only)" minted for 24 hours and stored straight into a
  1Password item of the agent vault.
- 05:44:26, a `non_identity` policy naming only that token added to `pr-1412`'s own Access application; nothing
  account-wide, nothing on staging or production.
- 05:48:03 to 05:48:05, Firecrawl's scrape and crawl, the token sent as request headers from `op run`.
- 05:52:07, the policy and the token deleted through the API; the application keeps only its email policy, neither
  token is listed, and the old headers get 401. The 1Password item (`3ft6aljwoifsjmurq43de2oy7a`) is kept, as
  Benjamin chose, with a title that begins "REVOKED 2026-12-08".

## Where the four steps stand

- **12, trial 6.** Eight tools run on the own app's local preview with source maps; none asked for a `.map` file.
  Firecrawl asked for none either, served the production build with its maps through a short tunnel. Done.
  [Record](trial-6-source-maps.md).
- **14.** Above. Done: Firecrawl stays and no `map crawl` is built. Not seen: Firecrawl's crawl rendering a page
  (it stopped at `robots.txt`).
- **17.** A clip filmed by the Playwright CLI inside the browser `map capture` owns, cut to GIF by `map clip`; design
  tokens stay from computed styles, because dembrandt fetches `robots.txt` outside the browser.
  [Clips](trial-5-fibers.md#clips). `test/Clip.test.ts` has not run.
- **22.** With the bundle-marker reader Benjamin chose, `map stack` on a saved capture of the own app names React
  19.3.1, React DOM 19.3.1 and Radix UI beside Cloudflare and HSTS, each with its evidence, and sent no request.
  [Record](2026-12-08-own-app-stack.md#result). The SPEC box is ticked; the reader's test cases have not run.
