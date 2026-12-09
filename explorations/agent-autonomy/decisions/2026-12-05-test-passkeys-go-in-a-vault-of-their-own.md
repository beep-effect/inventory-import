---
type: Decision
title: "Test passkeys go in a vault of their own that Benjamin makes"
date: 2026-12-05
state: superseded
chose: benjamin
asked: dialog
decides: goals/agent-sign-in#3
options:
  - "A new vault I'll make"
  - "beep-automation-admin"
  - "My personal vault"
recommended: "A new vault I'll make"
answer: "A new vault I'll make"
superseded_by:
  - "explorations/agent-autonomy/decisions/2026-12-05-the-spike-passkey-goes-in-beep-p0-spike3"
---

# Test passkeys go in a vault of their own that Benjamin makes

## Question

When the 1Password extension saves the spike's test passkey, it goes into one of Benjamin's vaults, and only he can
delete it afterwards. Which vault?

## Answer

I chose a new vault I'll make; the agent recommended the same. I create a vault such as `agent-spikes` once and give
the extension access. Test items stay apart from real agent credentials and are easy to remove later.

## How to reverse

Save test passkeys in `beep-automation-admin` or the personal vault instead.
