---
type: Decision
title: "The knowledge-substrate goal ports the whole brief, the media and enterprise connectors included"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Six + closure + core C"
  - "Everything in the brief"
  - "Six drivers + closure only"
recommended: "Six + closure + core C"
answer: "Everything in the brief"
decides: goals/knowledge-substrate-ports
---

# The knowledge-substrate goal takes the whole brief

## Question

The brief named three groups:

- Benjamin's six drivers and their closure.
- A core list: wink, doc-text, tika, firecrawl, git, oxigraph, shacl, rdf-canonize, anthropic and openai.
- Media and enterprise connectors marked optional or later-wave: tesseract, poppler, pdf-tools, ffmpeg, m365,
  m365-mcp, hubspot, box and phoenix.

Measured at beep-effect `4ea81404b8e`, the packages that are neither here already nor ported by
`goals/modeling-ports` come to thirty-six, with about 180,000 lines of source and 109,000 lines of tests. Does one
goal hold all of it, or do the connectors become a follow-on goal?

## Answer

"Everything in the brief", against the recommendation, which was to move the nine connectors to a later goal. The
goal ports all thirty-six. The connectors still come last, in their own wave, so the six drivers and the core list
can land without waiting on them.

- Rejected: "Six + closure + core C", the smaller goal with the connectors in a follow-on.
- Rejected: "Six drivers + closure only".
- Lands with: [goals/knowledge-substrate-ports](../../../goals/knowledge-substrate-ports/SPEC.md).
