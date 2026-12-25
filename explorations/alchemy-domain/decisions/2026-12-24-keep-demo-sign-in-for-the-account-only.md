---
type: Decision
title: "Keep demo sign-in for the account only"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
options:
  - "Keep it for the account only"
  - "End it with the workspace"
recommended: "Keep it for the account only"
answer: "Keep it for the account only"
---

## What happens to email sign-in when the review workspace leaves?

A reviewer may have skipped the passkey. Keep their ability to request a new sign-in link on the
same site for the same verified account and address. Apply the same recipient, role, ban and
cooldown checks. A fresh link signs them in with no organization selected.

Delete the invitation, its founding key and any unspent link with the workspace. A link requested
before the departure cannot reopen the organization or sign the reviewer in afterwards. The
account-only path never calls founding. An operator cannot issue another invitation to that account.

This adds the return path after deletion to the [account decision](2026-12-24-keep-the-sign-in-account-when-an-organization-leaves.md).
A live workspace still follows the [first claim](../../better-auth/decisions/2026-12-16-the-first-demo-claim-and-account-commit-together.md)
and [founding](2026-12-16-a-claimed-invitation-founds-its-workspace-by-a-server-authority.md) decisions.
