---
type: Decision
title: "Redaction replaces each secret with a typed placeholder and counts it; the session still uploads"
date: 2026-12-03
state: answered
reversal: "Hold a session with any hit until a person has looked, or add a model pass for personal data."
---

Question: what does the redaction do to a session before it leaves the machine, and what happens to a file where it finds something? A count over file names alone already found secret-shaped strings in the harness folders, so hits are real from the first upload.

Answer: replace and count. Three passes on the machine: known secret formats (API keys, tokens, private keys), high-entropy strings, and the actual values of secrets present in the machine's environment. Each hit is replaced by a typed placeholder and counted in the upload's manifest; the session still uploads. It is proven by planted canary secrets in a test session on every run. People's names and prose are not touched. "I chose; the agent recommended the same."

Rationale: it settles "what the redaction removes and how it is proven", left open by [whole sessions are shared](2026-12-03-redacted-transcripts-are-shared.md). A queue of held files is the kind beep-effect never emptied; a model pass costs a call a session, can mask what an eval needs, and its misses are harder to prove. With [enrolled repositories only](2026-12-03-enrolled-repositories-only.md), the sessions in scope are work on a public repository, which is why names and prose stay.

Not settled by this: how a miss found after upload is erased.
