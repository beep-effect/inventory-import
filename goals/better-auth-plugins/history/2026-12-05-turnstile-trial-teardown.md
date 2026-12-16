---
type: History
title: "Turnstile trial teardown readback"
description: "The retained provider identifiers and readback command for verifying removal after a hosted inbox trial."
---

# Turnstile trial teardown readback

Before teardown, run `bun run beep app auth trial --record-removal` on the deployed inbox stage with both Turnstile settings. Preserve the successful command's `removalRecord` as an output of the protected deployment job. It includes the readback time, GitHub repository, run, attempt, revision, stage and public resource identifiers. The readback follows the website's model binding, checks both Workers' stores, compares Hyperdrive's origin with the Neon branch, and verifies the widget and hostname. Keep the provider receipt with the hosted journey.

After Alchemy destroys the stage, run `bun run beep app auth trial-removed` in the same workflow attempt. Set `AUTH_INTEGRATION_REMOVAL_RECORD` from the pre-teardown job output and the resource variables from that deployment's Alchemy outputs. A mismatch stops the check. Cloudflare must return each service's named missing-resource error. Neon must list the exact project as deleted in its owning organization at or after the live readback. The command then checks both recorded branches and the project. Limited visibility, an expired recovery window, or a provider failure leaves teardown unverified. A recoverable deletion proves the project is offline during the provider's recovery window. Record Resend usage and removal of its scoped sending credential separately.
