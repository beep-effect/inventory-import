---
type: Capture
title: "Internationalization: Benjamin's words"
description: "What Benjamin asked for when he opened the internationalization exploration, verbatim and append-only."
from: explorations/i18n
---

# Capture

## 2026-12-03

> From experience the earlier you implement internationalization i18n into an application, the better. To this end I
> want to launch a new exploration packet to do this. I'm not sure what the best libraries, services or options are so
> we will want to figure out this first. I have heard that
> [generaltranslation](https://generaltranslation.com/en-US/docs/llms.txt) is a good option & I already have an
> account & 1password references to use if we decide this is the best solution:
>
> - "op://Employee/General Translation/Saved on dash.generaltranslation.com/GT_PROJECT_ID"
> - "op://Employee/General Translation/Saved on dash.generaltranslation.com/GT_API_KEY"
>
> We will want i18n accross the following surfaces
>
> - error messages
> - our ontology similar to how the [FOLIO Ontology Explorer](https://folio.openlegalstandard.org/explore/tree) does
>   it (screenshot)
> - schema descriptions, OpenAPI annotations, schema annotations
> - UI text
> - and likely more surfaces I'm not thinking of.
>
> Conveniently I believe that effect/Schema comes with some examples for us in this area
> `~/YeeBois/references/effect/effect/packages/effect/SCHEMA.md#L6599-6927`. I want you to explore how we can best
> integrate i18n throughout the repository & applications. use /adhd & /deep-research workflows. use /grill-with-docs
> to align with me, ask clarifying questions & lock in decisions.

The screenshot shows the FOLIO Ontology Explorer on the class "Actor Attributes": a class tree on the left, and on
the right its parents, its children, and a Translations panel that lists one label per language tag (en-gb "Actor
Attributes", es-es and es-mx "Atributos del Actor", pt-br "Atributos do ator", and more below the fold).
