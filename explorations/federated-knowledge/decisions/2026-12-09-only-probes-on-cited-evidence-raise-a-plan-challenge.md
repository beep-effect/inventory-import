---
type: Decision
title: "Only probes on cited evidence raise a plan challenge"
date: 2026-12-09
state: answered
chose: orchestrator
asked: delegated
options:
  - "Only probes on cited evidence (FileDigestAtHead on plan rows a version cites); on a Blocked version, a changed digest flags the row for your review without bypassing D12's witness rule for Cleared."
  - "A recheck that also parses every plan's blocker headings (44 of 96 plans, three spellings) and Waits-on columns."
recommended: "Only probes on cited evidence (FileDigestAtHead on plan rows a version cites); on a Blocked version, a changed digest flags the row for your review without bypassing D12's witness rule for Cleared."
answer: "Only probes on cited evidence (FileDigestAtHead on plan rows a version cites); on a Blocked version, a changed digest flags the row for your review without bypassing D12's witness rule for Cleared."
---

# Only probes on cited evidence raise a plan challenge

The orchestrator chose under Benjamin's overnight delegation (thread `a5ca845d-8446-4dad-8dbd-83dc689acd91`); the agent recommended the same.

## Question

What raises a plan's challenge against a published blocker ([D08](2026-12-09-publications-hold-blocked-and-plans-challenge.md))?

## Answer

Only probes on cited evidence (`FileDigestAtHead` on plan rows a version cites). When a `Blocked` version's
`FileDigestAtHead` probe fails, it flags the row for Benjamin's review without bypassing
[D12](2026-12-09-every-cleared-carries-a-witness.md)'s witness rule for `Cleared`.

## Rationale

Avoids brittle Markdown scraping across inconsistent plan headings while still surfacing plan edits that touch
cited evidence ([design spine](../design/00-spine.md#the-probes)).

## How to reverse

A new decision that adds a plan-parser probe or cron scanner over all `goals/*/PLAN.md` files.
