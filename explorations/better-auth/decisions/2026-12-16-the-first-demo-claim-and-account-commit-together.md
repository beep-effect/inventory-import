---
type: Decision
title: "The first demo claim and account commit together"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "One conditional D1 insert for the first account"
  - "Reserve the claim and reconcile account creation later"
recommended: "One conditional D1 insert for the first account"
answer: "One conditional D1 insert for the first account"
governs:
  - packages/access/host/src/internal/demoAccount.ts
  - packages/access/host/src/internal/demoInvitationStatements.ts
  - packages/access/host/test/DemoInvitations.slow.test.ts
  - packages/tooling/tool/cli/src/commands/Laws/AuthTableWrites.check.ts
  - packages/tooling/tool/cli/test/AuthTableWrites.test.ts
---

# The first demo claim and account commit together

## Question

How can an issued invitation create one verified reviewer account and spend its proof as a single operation?
The Better Auth adapter on D1 cannot join account creation to a batch on the application's invitation ledger.

## Answer

Allow the first claim one conditional insert into `user` in `internal/demoAccount.ts`. The ledger supplies
the address. The site supplies a fresh random user id. The insert requires an unused, unexpired proof for this
site and an address with no account. It sets the verified flag and the ordinary account role. It creates no
password, credential, session or membership.

The D1 batch records the created id on that invitation and clears the proof. A failed batch rolls back the insert.
A completed claim lets the private access model found one workspace. Reopening uses the original account and
founding key. Replacing and revoking work on unclaimed links alone. Better Auth retains session creation and
passkey management. The public sign-up setting and the operator's founding route keep their existing rules.

The repository law counts that single write in the named file. All other access-host files keep their current
limits. Tests cover ordinary-account conflicts, replacement, expiry, concurrent redemption, rollback and recovery.
A separate reservation step would leave a second kind of unfinished account to recover.
