---
type: History
title: "Step 1, GitHub App mint and vault receipt"
description: "Evidence for the blind GitHub App token exchange, vault write and receipt."
---

# Step 1, GitHub App mint and vault receipt

`bun run beep secrets mint-github` exchanges a GitHub App JWT for an installation token scoped to one repository
with metadata-read permission. It passes a Password item template through the PATH `op` shim's standard input,
verifies the item with a suppressed `op read`, and prints the reference, length, public prefix and eight hex digits
of SHA-256. If the vault write or read-back fails, the command attempts to revoke the token.

The focused tests use a fake provider and process spawner to check the template and exact command arguments,
the four receipt fields, and secret suppression in output, logs and failures. One live proof used the existing
`beep-reviewer` App on the `beep-effect` repository. The suppressed read succeeded for the clearly titled test item
and the command printed its four-field receipt. The installation token expires in one hour.
