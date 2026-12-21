---
type: Decision
title: "Opt in to offline access for one browser and organization"
date: 2026-12-21
state: answered
chose: benjamin
asked: dialog
options:
  - "Let the operator enable offline access for this browser and organization after signing in. Explain what stays on the device so shared terminals can stay online-only."
  - "Enable it automatically on every signed-in browser. There’s no setup, but shared terminals also retain the inventory copy until cleanup."
  - "Require an organization administrator to approve each device. This gives tighter control but adds enrollment and device management to the first release."
recommended: "Let the operator enable offline access for this browser and organization after signing in. Explain what stays on the device so shared terminals can stay online-only."
answer: "Let the operator enable offline access for this browser and organization after signing in. Explain what stays on the device so shared terminals can stay online-only."
decides: explorations/local-first-import
---

# Opt in to offline access for one browser and organization

## Question

Offline Review will keep costs and vendors for every accessible item. Which browsers should be allowed to store and reopen that copy? Today sign-out clears the person’s saved work after warning about unsent changes. That rule would stay.

## Answer

I chose to let the signed-in operator enable offline access for this browser and organization. Show what the device keeps before they choose. The agent recommended the same.

## Rationale

The [inventory copy](2026-12-21-offline-inventory-comparisons.md) can include costs and vendors. Enabling it automatically would put that copy on a shared terminal without asking. Requiring an administrator to enroll every device adds a device management system before an operator can start. A sign-in alone does not opt anyone in.

Keep the [sign-out warning and cleanup](2026-12-03-sign-out-erases-what-the-browser-kept-and-asks-if-something-is-unsent.md). Another member, account or organization cannot inherit the choice. Offline preparation must report what is available before someone relies on it.

## Reverse

Replace this rule with a decision about enrollment and migrate existing choices explicitly. Never infer permission from a database left on the device.
