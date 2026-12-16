---
type: Decision
title: "The spike's test passkey goes in the existing beep-p0-spike3 vault"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/agent-sign-in#3
options:
  - "Use beep-p0-spike3"
  - "I'll recheck, then tell you"
  - "Use beep-beginners-test"
recommended: "Use beep-p0-spike3"
answer: "Use beep-p0-spike3"
supersedes:
  - "explorations/agent-autonomy/decisions/2026-12-05-test-passkeys-go-in-a-vault-of-their-own"
---

# The spike's test passkey goes in the existing beep-p0-spike3 vault

## Question

Benjamin made the vault `agent-spikes` for the test passkey, but it never appeared in the 1Password extension's vault
menu in the spike profile, after reopening the menu and reloading the page. The menu did list his existing spike
vaults. Which vault takes the test passkey?

## Answer

I chose `beep-p0-spike3`; the agent recommended the same. It is an existing vault for throwaway spike items, so the
test passkey stays apart from real credentials without waiting on the new vault.

## How to reverse

Move the item to `agent-spikes` once the extension lists it, or delete it from `beep-p0-spike3`. Deleting the item is
Benjamin's.
