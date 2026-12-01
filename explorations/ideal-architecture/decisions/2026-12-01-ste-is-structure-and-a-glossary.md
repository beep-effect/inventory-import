---
type: Decision
title: "STE here is the structure rules and a glossary"
date: 2026-12-01
state: answered
---

Asked by dialog on 2026-12-01. He chose the option the agent recommended.

- Question: how strict is the STE rule?
- Answer: "Structure and a glossary (Recommended)". The writing rules a tool can point at: 20 words for an
  instruction, 25 for a description, active voice, simple tenses, one instruction for each sentence, no semicolon.
  Words are held by `docs/glossary.md` and a short list of banned words, not by the dictionary of ASD.
- Rationale: the dictionary of ASD is under copyright and cannot be committed, so CI cannot read it. Each Effect term
  and each inventory term would need an allow entry.
- Consequence: the repository does not claim that a document is STE compliant. It claims that the document passes
  `laws prose`.
- Rejected: strict with the dictionary, built on his machine from his copy of the standard. Sentence length and
  semicolons only.
- Reverse: a new decision adds the dictionary check as a local step.
