---
type: History
title: Glossary terms can use the ERP vocabulary’s definitions
description: The names a term can cite, how the glossary reads their definitions and the fixtures that check them.
from: goals/terms
---

A term carries exactly one of `description` and `vocabulary`.
The latter takes an entry’s exact key. The [decision](../../../explorations/knowledge-format/decisions/2026-12-03-a-term-names-its-vocabulary-entry-by-name.md)
reserves the first real vocabulary-backed term for Benjamin to request.

`bun run beep ontology definitions` reads the kernel vocabulary and prints the definitions of its 17 classes,
34 object properties, 28 datatype properties and 9 schemes. A concept within a scheme has a scheme-local name.
The glossary reader requests the definitions once when the corpus contains a term naming an entry. The local
terms in this repository need no lookup.

The public-command fixture writes a glossary with a vocabulary-backed term, checks its rendered definition,
then checks a name with the wrong case and a term carrying both fields. The ontology command fixture compares
an entry of each kind with the kernel’s own text. Separate lookup fixtures exercise malformed process output
and a nonzero exit.
