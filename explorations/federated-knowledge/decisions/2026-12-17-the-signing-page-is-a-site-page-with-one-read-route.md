---
type: Decision
title: "The signing page is a site page with one read route"
date: 2026-12-17
state: answered
chose: benjamin
asked: dialog
decides: goals/knowledge-surfaces#6
options:
  - "Site page + one read route"
  - "Start apps/knowledge now"
  - "Defer the page to goal 3"
recommended: "Site page + one read route"
answer: "Site page + one read route"
governs:
  - apps/inventory/src/server/Knowledge.layer.ts
---

# The signing page is a site page with one read route

## Question

Step 6 adds the page where a person reviews a pending proposal and signs the ruling with a passkey touch
([a passkey touch signs each decision](2026-12-09-a-passkey-touch-signs-each-decision.md)). The design ships the page
"then inside `apps/knowledge`" but does not say where it lives in goal 2. No route on the site reads one pending
proposal yet: the knowledge routes are Propose, Accept, Reject, Withdraw and the work-item read.

## Answer

Site page + one read route. I chose; the agent recommended the same. The page is a screen of the site at
`/knowledge/sign/<proposalId>`. One new site route reads a pending proposal with its digest, its probe results and the
notice shown when no independent source backs it. The knowledge routes already mount on the site Worker
([routes on the site Worker](2026-12-17-knowledge-routes-mount-on-the-site-worker.md)) and the passkeys already live in
the site's sign-in. In goal 3 the page moves into `apps/knowledge`.

- **Rejected: Start apps/knowledge now.** It pulls goal 3's app setup (its Worker, deploy and sign-in) into goal 2.
- **Rejected: Defer the page to goal 3.** Nobody could rule on a proposal from a browser until goal 3 ships.

## How to reverse

Record a new decision that moves the page; the read route's contract stays the same.
