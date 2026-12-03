---
type: Decision
title: "A term's parts are frontmatter fields: title, description, aliases, mistake, broader and section"
date: 2026-12-03
state: answered
reversal: "Move the definition and the mistake into the body, and have the check read the body's first paragraphs."
---

Question: where do a term's parts live in `docs/terms/<slug>.md`? The 48 entries of `docs/glossary.md` are each one sentence and a "Mistake:" sentence, under six headings. [A term is a file](2026-12-03-a-term-is-a-file-and-the-glossary-is-generated.md) left the fields open.

Answer: all in frontmatter. `title` is the label ("Item (SKU)") and `description` is the definition, which are OKF's own two keys; `aliases` holds the other spellings, `mistake` the mistake an import makes, `broader` a broader term, and `section` the heading the term prints under on the generated page. The schema refuses a term with no title or no description. The body is free for longer notes, and the page is generated from the fields. "I chose; the agent recommended the same."

Rationale: the check then decodes a term with a schema like any other document and never parses a body to find a missing definition; a generic OKF reader gets the label and the definition from the keys it already knows. Rejected: the definition as the body's first paragraph with a "Mistake:" paragraph after it.

Comes with it: a term that names an entry of the ERP vocabulary carries no definition of its own ([decision](2026-12-03-a-term-names-its-vocabulary-entry-by-name.md)), so `description` is required of every other term and absent from that kind; how the schema says so is the step's to write.
