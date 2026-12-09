---
type: Decision
title: "map stack reads framework markers in saved bundles"
date: 2026-12-08
state: answered
chose: benjamin
asked: dialog
options:
  - "Add bundle-marker reader"
  - "Accept the run as proof"
recommended: "Add bundle-marker reader"
answer: "Add bundle-marker reader"
decides: goals/app-mapping-tools#22
---

# `map stack` reads framework markers in saved bundles

I chose; the agent recommended the same.

## Question

`map stack` on a saved capture of the own app named Cloudflare and HSTS with their evidence and sent no request, but
missed React: the bundle carries `__reactFiber` and `` version=`19.3.1` ``, a form neither the fingerprint rules nor
retire.js read. Does that run prove the Acceptance box, or does `map stack` gain a reader?

## Answer

A reader of bundle markers. It stays passive: it reads only the saved bundles already in the capture (no fetch, no
source map), and each finding carries the marker text and the file it came from as its evidence. Schema first, then
the rules. It covers React with its version and any other UI framework the own app's bundle shows. Its tests are
written and not run on the workstation; `map stack` is run again on the own app's saved capture, and the box is
ticked only if that run names React with evidence and still sends no request but the DNS queries.

## How to reverse

Remove the reader; a new decision.
