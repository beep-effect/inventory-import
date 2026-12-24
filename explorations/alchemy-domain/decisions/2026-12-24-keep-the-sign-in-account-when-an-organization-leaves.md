---
type: Decision
title: "Keep the sign-in account when an organization leaves"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
options:
  - "Keep the sign-in account"
  - "Delete current members' accounts"
  - "Delete former members' too"
recommended: "Keep the sign-in account"
answer: "Keep the sign-in account"
---

## What happens to someone whose only organization leaves?

Delete the organization's membership history, account claims and activity. Keep the person's sign-in
account, sign-in credentials, username claims and personal settings. Someone who has no other organization can
sign in and see the existing account screen for a person without an organization. Someone with another
membership keeps access there.

This completes the [December 15 departure decision](2026-12-15-an-organization-that-leaves-takes-everything-of-its-own.md).
The [lasting list](2026-12-23-keep-a-list-per-organization.md) includes an organization's claim on an
account even after its release. The account and its username belong to the person and stay outside the list.

[Personal API keys for the departing organization](2026-12-24-delete-personal-keys-for-a-departing-organization.md)
are deleted with it.
