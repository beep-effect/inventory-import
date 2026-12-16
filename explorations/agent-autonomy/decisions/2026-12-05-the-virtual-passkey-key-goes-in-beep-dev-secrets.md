---
type: Decision
title: "The virtual authenticator spike keeps its test key in beep-dev-secrets"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/agent-sign-in#4
options:
  - "beep-dev-secrets"
  - "beep-automation-admin"
  - "tbk-worker-development"
recommended: "beep-dev-secrets"
answer: "beep-dev-secrets"
---

# The virtual authenticator spike keeps its test key in beep-dev-secrets

## Question

Step 4 makes a test passkey with Chrome's virtual authenticator on the webauthn.io demo, and the agent sends its
private key from Chrome into 1Password over stdin, never printed. The write goes through the service account, which
cannot see `beep-p0-spike3` or `agent-spikes`, and a service account's vault access is fixed when it is made. Which of
its vaults holds the test key?

## Answer

I chose `beep-dev-secrets`; the agent recommended the same. It keeps the test item apart from the real agent sign-ins
in `beep-automation-admin`. The item is titled `spike-webauthn-io-passkey` so it is easy to find.

## How to reverse

Move the item to another agent vault. Deleting it is Benjamin's.
