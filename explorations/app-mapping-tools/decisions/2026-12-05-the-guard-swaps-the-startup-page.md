---
type: Decision
title: "The guard swaps the startup page"
date: 2026-12-05
state: answered
decides: goals/app-mapping-tools#24
chose: benjamin
asked: dialog
options:
  - "Guard swaps the startup page"
  - "No persistent profile"
  - "Headless only for now"
recommended: "Guard swaps the startup page"
answer: "Guard swaps the startup page"
---

# The guard swaps the startup page

I chose; the agent recommended the same.

Under [the guard comes first](2026-12-05-the-guard-comes-first.md), the owned browser closed its persistent context's
blank startup page before installing the guard. A headed Chrome quits when its last window closes, so headed
`map capture` and `map record` could not run at all.

- The exception is narrow. `openOwnedBrowser` names the one startup page it launched, by target id. The guard accepts
  only that target, only while it is still `about:blank` with one history entry, checked at install, and only with
  the context offline.
- The guard installs, opens a blank page held from its start, and closes the named page.
- Any other page, frame or worker still refuses the install, and so does the named page once it has navigated.
- Attack cases cover the named page after it navigated, a second page, and a wrong id.
- This change was made after the fourth independent review started on `435ac199`; the next review covers it.
