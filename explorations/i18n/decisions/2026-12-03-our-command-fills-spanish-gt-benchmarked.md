---
type: Decision
title: "Spanish is produced by a command of ours over the model service, with General Translation run once on the same rows to compare"
date: 2026-12-03
state: answered
reversal: "Swap the engine behind the command; the files and the checks stay."
---

Question: what produces the Spanish text of the catalogs.

Answer: `bun run beep i18n fill` asks the model service already in the repository, checks each answer before writing (it parses, its variables match the English, each ontology term came out as its approved label) and records the model and the date. General Translation is run once on the same rows through my account to compare; that needs a small export to a format it keeps the syntax of. The General Translation key is read through the `op` shim and never printed. "I chose; the agent recommended the same."

Rationale: tokens only, the check after translation is ours either way, and the engine is then chosen on evidence. Rejected: our command with no comparison, General Translation as the engine (a round-trip converter for MessageFormat 2; on the free plan every translation is approved automatically, so the pull request is the only review; text goes to its US API and on to AI vendors it does not name), and DeepL with a glossary (weaker with placeholders and plural branches).
