---
type: Decision
title: "A trait is added or changed only on Benjamin's approval by dialog, with a decision file"
date: 2026-12-03
state: answered
reversal: "Let derive_trait's own approval form be the decision, with git history as the record."
---

Question: who may add or change a trait, when Traits' `derive_trait` proposes one on hearing a preference and asks for approval in its own form, and here a standing rule is Benjamin's decision, asked through the ask tool and recorded.

Answer: an agent that hears a reusable preference drafts the trait and asks him with the ask tool; on yes it writes the file and a decision file that names it. `derive_trait` may be called to test a draft for overlap with stored traits, never to save. A sub-agent or headless run hands the draft up under **Needs Benjamin**. "I chose; the agent recommended the same."

Rationale: one approval path, and every trait has a recorded decision. Rejected: `derive_trait`'s form as the approval (a second path, unusable headless), and traits written only by him by hand (corrections given in passing would be lost).
