---
type: Decision
title: "An app's history is kept in Cloudflare Artifacts"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Cloudflare Artifacts, GitHub for export"
  - "GitHub, one repository per app"
  - "Alchemy's own git server"
  - "Leave open until a trial"
recommended: "Cloudflare Artifacts, GitHub for export"
answer: "Cloudflare Artifacts, GitHub for export"
---

# An app's history is kept in Cloudflare Artifacts

I chose; the agent recommended the same.

## Question

For an app builder: where is the history of an app a customer builds kept (commits, branches, previews,
roll-back)?

Checked against Cloudflare's own pages on 2026-12-09: Artifacts has been in open beta since 2026-10-01, for Workers
Paid. Each repository is a Durable Object. A repository created on or after 2026-09-29 holds at most 1 GB. With a
repository connected through Workers Builds, a push to a branch other than production creates or updates a Workers
Preview. It has been billed since 2026-11-19: the first 10,000 operations a month are included, then $0.15 for each
1,000. The three research lanes agree on one repository for each app, and that reverting code never rewinds
records.

## Answer

One Artifacts repository for each app. Branch previews come from the same platform as the Workers that run the
app. GitHub is a mirror a customer may export to.

## Rationale

Two of three lanes chose it. GitHub as the store brings mature review and CI, with a second vendor, an installation
before an app can exist, and rate limits on agents' writes (said by one lane, not checked). Alchemy's own git server
gives full control and no beta service, and leaves sign-in, previews, review and checks to build; its claims were
said by one lane and not checked. The cost accepted here is a beta, the 1 GB cap and dependence on one vendor.

Nothing is built on this until the packet has a brief.

## How to reverse

A new decision that names another store. A repository is plain git, so an app's history can be pushed elsewhere.
