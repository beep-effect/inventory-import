---
type: History
title: Documents can list the glossary terms they use
description: The incoming-link command and the question for terms with no incoming typed references.
---

A document of any of the fifteen non-Term types can [list glossary terms](../../../explorations/knowledge-format/decisions/2026-12-03-documents-list-the-terms-they-use.md).
The document check resolves every entry and reports a missing term or a target of the wrong kind at its own line.

`bun run beep docs links terms/goal` lists source paths once, including Carried goal, whose broader term is Goal.
`bun run beep docs graph` prints the terms with no incoming typed relation. Both count only
[typed references](../../../explorations/knowledge-format/decisions/2026-12-03-typed-relations-count-as-term-uses.md).
An ordinary body link, including a link in the generated glossary, does not put a term in use.

On the working-word corpus the command printed `docs/terms/carried-goal.md` for Goal. The graph reported
25 unused terms out of 26. A fixture with a repeated reference prints its source once. Links on the generated fixture glossary and the ordinary note both
leave the otherwise unused target unused, and the document check passes with unused terms. An unreadable document or unparsed YAML
makes the incoming-link lookup report the incomplete input.
