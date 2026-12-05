---
type: Decision
title: "Firecrawl is set up in the goal for public sites"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Firecrawl, set up in the goal"
  - "Crawlee from the start"
  - "Leave it to the map packet"
recommended: "Firecrawl, set up in the goal"
answer: "Firecrawl, set up in the goal"
---

# Firecrawl is set up in the goal for public sites

## Question

A target usually has public sites beside its signed-in app (marketing pages, a help centre). Should the
mapping-tools goal set up a crawler for them, and which? "The map packet" in the third label is later work that uses the tools.

## Answer

Benjamin chose; the agent recommended the same. The goal pins Firecrawl's MCP server through bunx with its key as a
1Password reference, gives the `explorer` skill a public-site section that carries the host list and excludes
`.map`, and tests against a preview deploy of this repository's own app that Firecrawl never requests a source
map. If it does, Crawlee 4.0.0 replaces it behind a `map crawl` command. The hosted plan already held is used;
nothing is bought. Firecrawl's hosted service is the one paid part of the set in
[report 01](../research/01-the-tools.md), and this is its approval.

## Rationale

- Crawlee from the start: free, and no hosted service sees a crawl, but a command of our own to write and keep
  where all three research lanes chose Firecrawl.
- Leave it to the map packet: the goal would cover one of the two kinds of site a target has.

## How to reverse

Strike the MCP entry and the skill's section, and build `map crawl` on Crawlee. A new decision.
