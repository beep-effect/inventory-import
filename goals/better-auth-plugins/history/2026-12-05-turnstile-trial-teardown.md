---
type: History
title: "Turnstile trial teardown readback"
description: "The retained provider identifiers and readback command for verifying removal after a hosted inbox trial."
---

# Turnstile trial teardown readback

Keep the first successful readback's site hostname, account, Neon organization and resource IDs for the proof receipt.
Set `AUTH_INTEGRATION_MODEL_WORKER` from the `authModelWorker` stack output. After destroying the same Alchemy stage,
run `bun run beep app auth trial-removed` with those retained values, including the public
`AUTH_INTEGRATION_TURNSTILE_SITE_KEY`. It reads both provider accounts, both Workers, the D1 roster, Hyperdrive,
the widget, both Neon branches and their project. Record each provider result beside the deploy commit. Check the
trial's Resend sending credential separately and record its usage before removing it.
