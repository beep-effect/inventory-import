---
type: Decision
title: "Our own schemas are the law for the documents, and the files stay valid OKF"
date: 2026-12-03
state: answered
reversal: "Stop claiming OKF: remove the vendored validator and the conformance check, and name the frontmatter keys as we like."
---

Question: which standard is the law for the documents of `docs/`, `goals/`, `explorations/` and `decisions/`? The research found no installable format that gives the four must-haves ([report 02](../research/02-okf-vault-ld-and-dot-ld.md), [report 03](../research/03-the-rest-of-the-field.md)): OKF 0.3 tells a reader to accept an unknown type and a broken link and defers typed links; Vault-LD types a frontmatter link and has no shape check, Python tools only, no reported user, and names a document by its file name.

Answer: our own. Each document type is an Effect Schema held by `bun run docs:check`, and that check is the law. The files stay valid Open Knowledge Format, so a tool that reads OKF still reads them. Vault-LD's arrangement is borrowed, not adopted: a link is a frontmatter field, and a term may be a file. No existing file breaks. "I chose; the agent recommended the same."

Rationale: the strictness has to come from us whichever format is named, since no format's own rules hold a reader to anything; OKF costs one `type` key a file and is where the adoption is ([report 04](../research/04-what-practitioners-say.md)). Rejected: our own schemas with OKF dropped (frees the key names, loses every OKF reader for nothing gained yet); Vault-LD as the law (its 118 colliding file names here, and every tool rewritten); OKF alone with a link check (none of the four held).

Not settled by this: whether the bundles move from OKF 0.2 to 0.3, and whether our own link fields take 0.3's `x-` prefix.
