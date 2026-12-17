---
type: Decision
title: "People shows only the newest held directory change for each person"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
options:
  - "Only the newest"
  - "Every request until dismissed"
recommended: "Only the newest"
answer: "Only the newest"
---

# People shows only the newest held directory change for each person

## Question

When the directory sends a newer change for a person while an earlier one is still held (a deactivation, then a
reactivation), what does the People page show the organization's admins?

## Answer

I chose; the agent recommended the same. The earlier request is marked superseded and leaves the list; admins see one
request per person, the newest, and can confirm or dismiss it. The earlier one stays stored. Nobody's access changes
until an admin confirms.

I did not choose to list every request until an admin dismisses it: admins would clear out-of-date requests by hand,
and confirming an older one would be refused anyway.
