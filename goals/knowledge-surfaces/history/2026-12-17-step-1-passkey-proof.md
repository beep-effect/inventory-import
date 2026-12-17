---
type: History
title: Step 1 passed, a passkey signs a ruling digest
description: Hosted CI verified an assertion whose challenge is a ruling digest against a passkey the plugin stored on the Postgres auth store; the goal goes on.
---

# Step 1 passed, a passkey signs a ruling digest

Hosted CI run 49945431843 on [#2090](https://github.com/beep-effect/inventory-import/pull/2090) (head `1d7ad18daf`,
merged as `f3b02ba210`) passed `packages/access/host/test/Passkey.slow.test.ts`, 3 of 3. The new test is "a passkey
registered on the Postgres store signs a ruling digest, verified for that digest and that key only":

1. Two software P-256 passkeys (`test/support/softAuthenticator.ts`, a "none" attestation in hand-encoded CBOR) are
   registered through the passkey plugin's own `verify-registration` on the Postgres passkey store, as the decision
   to [plan for two passkeys](../../../explorations/federated-knowledge/decisions/2026-12-09-plan-for-two-passkeys-from-the-start.md) asks.
2. The second signs an assertion whose challenge is a SHA-256 ruling digest, base64url.
3. `@simplewebauthn/server`'s `verifyAuthenticationResponse`, the function the plugin calls, verifies it against the
   stored row for that digest, and refuses it for another digest and against the first key.

## What it settles for the Accept route

The plugin cannot sign a ruling by itself: `generate-authenticate-options` always issues its own random challenge,
and `verify-authentication` opens a session. The ruling routes therefore issue the digest as the challenge and verify
the assertion themselves, with the same library, against the passkey row the plugin stores.

## What it did not prove

The store under test is Better Auth's memory adapter configured as the Postgres auth store, as the other passkey tests
use; a live PostgreSQL database and a hardware key are left to the staging run of step 7.
