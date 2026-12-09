---
type: Decision
title: "The agent-record Worker and its bucket live on the production Cloudflare account"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/agent-loop#3
options:
  - "Production account"
  - "Preview account"
  - "New dedicated account"
recommended: "Production account"
answer: "Production account"
---

I chose the production Cloudflare account for the ingest Worker of
[the agent-record stack](../../../packages/infra/src/AgentRecord.stack.ts) and its private bucket. The agent
recommended the same. This deploys no release of the app.

The [quiet notice is an email](2026-12-03-the-quiet-notice-is-an-email.md) the Worker sends, and its sender needs a
domain with Cloudflare Email Routing. beep-effect.com and its email sending are on the production account; the
preview account has no zone. The production credential sits behind the approval-gated production environment, so
no pull request's preview job holds a credential that reaches the record.

Rejected:

- The preview account. Agents deploy there already, but its token is in the preview environment every pull request's
  preview job uses, the exposure [the loop's run location](2026-12-04-the-loop-runs-on-the-rebuild-machine.md)
  rejected, and the quiet notice could not send.
- A new, dedicated account. The cleanest isolation, at the cost of an account to create and run.
