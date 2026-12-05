---
type: Decision
title: "Use the installed kit for controls and presentation"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Controls and presentation"
  - "Interactive controls only"
  - "Revise the wording"
recommended: "Controls and presentation"
answer: "Controls and presentation"
---

Should the trait cover display components such as status badges as well as interactions such as tabs?

I chose controls and presentation. The agent recommended the same. Register
[compose-installed-ui-primitives](../../../.agents/traits/compose-installed-ui-primitives.md).
A hand-built tab strip can pass the element and styling checks while duplicating the keyboard behavior of
the installed tabs. A status badge can likewise duplicate a house component using only ordinary markup.
Limiting review to interactions would miss that second case. I approved the wording as proposed.

To change the scope, record a superseding decision.
