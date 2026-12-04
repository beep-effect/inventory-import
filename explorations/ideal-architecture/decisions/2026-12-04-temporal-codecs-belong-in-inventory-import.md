---
type: Decision
title: "Ownership of the DateTime enhancement"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Repository guidance and codecs"
  - "Enhance the shared kit"
  - "Enhance Effect itself"
recommended: "Repository guidance and codecs"
answer: "Repository guidance and codecs"
decides: goals/canonical-effect-time
---

Benjamin chose repository guidance and codecs. Teach the shipped DateTime API through the idiom hook and add an owned codec where a boundary has distinct semantics. The shared kit has a vendored DateTime facade. Expanding either that facade upstream or Effect itself would put this goal in a second repository. Revisit if an independently reusable API gap emerges.
