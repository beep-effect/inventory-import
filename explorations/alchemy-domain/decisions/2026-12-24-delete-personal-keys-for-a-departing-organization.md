---
type: Decision
title: "Delete personal keys for a departing organization"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
options:
  - "Delete those keys"
  - "Keep them, switched off"
recommended: "Delete those keys"
answer: "Delete those keys"
---

**Question.** A person can make a personal API key, and each key works in exactly one organization,
chosen when it is made. When that organization is deleted, what should happen to the personal keys made for it?

**Answer.** Delete those keys. A key for a deleted organization can never be used again, and its record
still holds that organization's ID. Deleting it finishes the clean-up. The person's
[sign-in](2026-12-24-keep-the-sign-in-account-when-an-organization-leaves.md) and their keys for other
organizations are untouched.

Match a personal key by its configuration and the organization in its metadata. Keep and count personal
keys with unreadable or missing organization metadata so the operator can see how many could not be
assigned. Match an organization-owned key by its configuration and owner reference.
