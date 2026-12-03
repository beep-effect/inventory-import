---
type: Decision
title: "The bundles move to OKF 0.3, our link fields keep plain names, and the conformance check is our own"
date: 2026-12-03
state: answered
reversal: "Rename our link fields to `x-inventory-<name>` with one command, or return to the vendored 0.2 validator."
---

Question: which OKF version do the files stay valid against, and what are our own link fields called? OKF 0.3 says a producer SHOULD name its own keys `x-<producer>-<name>` and that later versions will define no key starting `x-`. No 0.3 validator exists to vendor, and today's check runs the OKF skill's Bash validator for 0.2, which never parses the YAML and never reads a link ([report 03](../research/03-the-rest-of-the-field.md), [report 01](../research/01-the-documents-as-they-are.md)).

Answer: 0.3, with plain names. Our link fields stay `from`, `supersedes`, `decides` and the like, against the SHOULD. The conformance check becomes our own TypeScript in `docs check`: the frontmatter is parsed as YAML, and every file has a `type`. The vendored Bash validator goes. The twelve frontmatter blocks that are not valid YAML ([report 05](../research/05-a-graph-over-the-real-documents.md)) are fixed. "I chose; the agent recommended the same."

Rationale: people and agents type these keys every day, and 279 files already say `from:`; a prefix buys safety from a clash that one rename command would also fix. A check of our own was needed in any case ([our own schemas are the law](2026-12-03-our-own-schemas-are-the-law-and-the-files-stay-valid-okf.md)), and it removes a Bash file from under a command. Rejected: 0.3 with `x-` prefixed fields; staying on 0.2 until someone ships a validator.

Known when taken: under 0.3 a `status` outside the format's three (`draft`, `stable`, `deprecated`) reads as not current to a generic OKF reader, so such a reader drops every `active` goal. Not settled: whether our statuses change for that, which is Benjamin's.
