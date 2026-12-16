---
type: Decision
title: "what a malformed email says in Add person"
date: 2026-11-29
state: answered
governs:
  - packages/access/web/src/Access/AuthWords.data.ts#emailRefused
---

A product decision of `goals/forms`, step 3 (Add person). Asked by dialog, the recommended option first.

- Question: a malformed email typed in the box (one example: "dana") reads "Email was not accepted. Check it and try
  again.", the sentence the app already says when the server refuses the same email. Keep it?
- Options: keep it; a more specific sentence, changed on the server's side too.
- Answer: "Keep it". I chose; the agent recommended the same.

The box reads the same whichever side refuses. No stored data changes.
