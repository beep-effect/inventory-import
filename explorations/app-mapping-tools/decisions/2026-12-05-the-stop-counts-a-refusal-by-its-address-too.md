---
type: Decision
title: "The stop counts a refusal by its address too"
date: 2026-12-05
state: answered
decides: goals/app-mapping-tools#24
chose: benjamin
asked: dialog
options:
  - "Count by address too"
  - "Keep key and reason"
recommended: "Count by address too"
answer: "Count by address too"
---

# The stop counts a refusal by its address too

I chose; the agent recommended the same.

Capture ends a session on the third identical refusal, and counted a refusal by its label and reason only. On the own
app's dev server, the Google Fonts stylesheet (twice) and a dev tool's version check were each refused as "Origin is
outside the target", and those three different requests together ended the session.

- The stop's signature adds the refused URL's origin and path; its query is never part of it.
- The same address refused three times still ends the session. Every refusal stays logged in the receipt.
