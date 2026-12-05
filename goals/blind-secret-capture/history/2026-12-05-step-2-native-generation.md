---
type: History
title: "Step 2, 1Password-native generation"
description: "Evidence for native password generation and the four-field vault receipt."
---

# Step 2, 1Password-native generation

`bun run beep secrets generate-password` asks the PATH `op` shim to generate a 32-character password in a new
Password item. The vault service builds a reference from the returned IDs and captures one read-back in memory.
It validates and redacts the value, then reports the reference, length, first four characters and first eight
hex digits of SHA-256.

The fake process layer checks the generation arguments, verifies that generation needs no input value, and
plants a canary in the create response, read-back and diagnostics. The success case expects exactly the
four receipt fields. Failed creates, malformed responses and failed or malformed read-backs produce a fixed
error. The tests check the canary is absent from command arguments, stdout, stderr, logs and rendered causes.
The tests create no live vault items.
