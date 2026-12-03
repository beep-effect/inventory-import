---
type: Decision
title: "No deploy script at the root: deploys stay the workflow's"
date: 2026-12-03
state: answered
---

My first list for the root's scripts had `deploy:dev`, `deploy:staging` and `deploy:prod`. The census found that the
releases-and-deploys decision already gives staging and production to the deploy workflow (production after my
approval on a `release/*` branch), that no deployed dev stage exists (`dev_<user>` is local), and that no hook stops
an `alchemy deploy` run from a workstation. Asked by dialog on 2026-12-03. I chose; the agent recommended the same.

- Question: what are `deploy:dev`, `deploy:staging` and `deploy:prod` at the root?
- Answer: "No deploy scripts (Recommended)". The three names are not added. The workflow deploys; the stack I set up
  by hand stays `bun run beep infra setup`.
- Rejected: scripts that start the deploy workflow for a stage and follow it; scripts that run `alchemy deploy --stage
  <name>` locally (`deploy:prod` would pass the release guard and my approval).
- Reverse: a script that starts the workflow is the way back; it keeps the guard.
