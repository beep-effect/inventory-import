---
type: Decision
title: "The Worker moves to cloudflare.config.ts with the Cloudflare Vite plugin 2"
date: 2026-12-08
state: answered
chose: benjamin
asked: dialog
options:
  - Hold at 1.72.1
  - Migrate in this PR
  - Hold, and open a goal
recommended: Hold at 1.72.1
answer: Migrate in this PR
---

I chose against the recommendation.

The dependency update of pull request #1412 moved `@cloudflare/vite-plugin` from 1.72.1 to 2.0.1, and its build failed:
the plugin no longer reads Wrangler configuration files, and it refuses a `wrangler.jsonc` without a
`cloudflare.config.ts` (`cf migrate --bundler vite` writes one). Thirteen code files read `apps/inventory/wrangler.jsonc`
at the time, the Alchemy stack, version-sync, the server's settings and their tests among them, and 32 documents name it.

The Worker's configuration moves to `cloudflare.config.ts` in #1412 itself. Holding the plugin at 1.72.1 in the held
list, with or without a goal for the move, was not chosen.
