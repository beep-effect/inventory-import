---
type: History
title: Firecrawl's MCP server pinned, and where steps 12, 14, 17 and 22 stand
description: Firecrawl's MCP server is pinned through bunx with its key as a 1Password reference and the explorer skill has its public-site section; whether Crawlee replaces it waits on trial 6's Firecrawl run, which needs a preview Firecrawl can reach.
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

**Left:** the brief's condition, "if trial 6 shows Firecrawl asking for a source map, Crawlee 4.0.0 replaces it
behind a `map crawl` command", cannot be read yet: [trial 6](trial-6-source-maps.md#result) could not run Firecrawl,
because every preview deploy is behind Cloudflare Access. Until it runs, Firecrawl stays, and the skill says the
question is open.

## Where the four steps stand

- **12, trial 6.** Eight tools run on the own app's local preview with source maps; none asked for a `.map` file.
  Left: Firecrawl against a preview deploy, which waits on Benjamin's choice of how a preview is opened to it.
  [Record](trial-6-source-maps.md).
- **14.** Above. Left: the Crawlee condition, after trial 6's Firecrawl run.
- **17.** A clip filmed by the Playwright CLI inside the browser `map capture` owns, cut to GIF by `map clip`; design
  tokens stay from computed styles, because dembrandt fetches `robots.txt` outside the browser.
  [Clips](trial-5-fibers.md#clips). `test/Clip.test.ts` has not run.
- **22.** With the bundle-marker reader Benjamin chose, `map stack` on a saved capture of the own app names React
  19.3.1, React DOM 19.3.1 and Radix UI beside Cloudflare and HSTS, each with its evidence, and sent no request.
  [Record](2026-12-08-own-app-stack.md#result). The SPEC box is ticked; the reader's test cases have not run.
