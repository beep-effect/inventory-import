---
type: Decision
title: "In a link field a decision is named by its path without `.md`"
date: 2026-12-03
state: answered
reversal: "Name a decision by its packet and file name, leaving the `decisions/` folder out, with a rule per kind in the check."
---

Question: how is a decision written in a link field such as `supersedes:`, `confirms:` or `superseded_by:`? [An identifier is a kind and a slug](2026-12-03-a-documents-identifier-is-its-kind-and-slug.md) said "a decision as its packet and file name" and left the exact spelling open.

Answer: its path without `.md`: `explorations/merge-conflicts/decisions/2026-11-29-no-law-registry`, `decisions/2026-11-29-a-name-of-spaces-only-at-sign-up`, `goals/schema-and-unions/decisions/2026-12-01-part-9f-keeps-the-config-sync-flags`. That is the one rule for every document that is not a packet's main file; the check resolves it by adding `.md`. `goals/forms` and `explorations/knowledge-format` stay the short names of a packet, and a part takes `#`, as `goals/forms#7` does. A link in the body stays an ordinary path. "I chose; the agent recommended the same."

Rationale: it is what the folder shows and what `grep` finds, and it needs no rule per kind. Nothing moves ([decision](2026-12-03-the-folders-are-joined-where-they-are.md)), so the cost the identifier decision saw in a path, a rewrite on a move, is not paid. Rejected: the packet and the file name with the `decisions/` folder left out, which is shorter and is not a path anyone can paste.

Not settled by this: the spelling for a rule of a standard and for a ruling inside a frozen log, which are later.
