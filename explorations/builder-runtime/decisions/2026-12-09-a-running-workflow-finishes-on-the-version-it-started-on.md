---
type: Decision
title: "A running workflow finishes on the version it started on"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Finish on started version"
  - "Move at next step"
  - "Ask on save"
recommended: "Finish on started version"
answer: "Finish on started version"
---

# A running workflow finishes on the version it started on

I chose; the agent recommended the same.

## Question

A customer's workflow is a [schema transition table](2026-12-09-a-customers-workflow-is-a-schema-transition-table.md)
run by one fixed reducer. When someone saves a new version of a workflow while copies of it are still running, what
happens to the running copies?

## Answer

Each running copy keeps the version it started on and finishes on it. An instance records the version of its
table. A save never changes a workflow in the middle of a run, and nothing is migrated.

## Rationale

The table is data with a version, so keeping a copy on its version costs one field and no rule. Moving a copy at
its next step makes an edit take effect at once, and strands any copy that sits in a state the new version
removed; that needs a migration rule from the first day. Asking on save gives the most control and adds a screen
and the same migration rule.

The price: a copy that runs for a long time stays on an old version for as long, so old versions of a table are
kept while any copy runs on them.

## How to reverse

A new decision that adds a migration between two versions of a table. The version an instance records is what such
a migration would read, so nothing built on this answer is lost.
