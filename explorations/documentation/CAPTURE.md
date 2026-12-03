---
type: Capture
title: "Documentation: Benjamin's words"
description: "What Benjamin asked for when he opened the documentation exploration, verbatim and append-only."
from: explorations/documentation
---

# Capture

## 2026-12-03

> In beep-effect we use an extended version of effect's docgen (`packages/tools/docgen` of Effect) for documentation
> generation & quality validation. Generally I like well structured JSDoc doc strings. However, code comments are
> another thing and there are problems with jsdoc doc strings as well. My fear of code comments & doc strings are the
> following.
>
> - they can become stale especially when paths or dates are used.
> - often times code comments indicate or are used to justify decisions or bad behavior when the correct solution
>   would be to solve the underlying problem eliminating the need for the comment.
> - comments are used in place of writing better code that should read better.
>
> Some improvements I would make to how beep-effect does its JSDoc documentation are the following:
>
> - for `dual` functions document each overload separately
> - be more thoughtful & intentional about using `@link` & `@see` tags. Look at how effect does it:
>   `packages/effect/src/Schema.ts#L9736-9738`
> - Have a more strict, thoughtful & deliberate approach to laying out & organizing JSDoc doc strings.
>   - **Details**: `packages/effect/src/Schema.ts#L9726-9734`
>   - **When to use**: `packages/effect/src/Schema.ts#L9758-9761`
>   - **Gotchas**: `packages/effect/src/Schema.ts#L10290-10292`
>   - **Example (<description>)**: `packages/effect/src/Schema.ts#L10468-10483`
>     - Have example tags use meaningful & useful examples that help the reader understand behavior & use cases.
> - Consistent use of `@returns`, `@param`, `@typeParam`, `@since`
> - Implement some sort of out of band agent loop to constantly evaluate, improve, & refine our docs to align to the
>   standard we agree upon. As well as eliminate stale documentation.
>
> I also want to re-evaluate our `@category` taxonomy to be more semantically correct & useful. We will need to align
> on this with `/grill-with-docs`
>
> A goal that I have is to use the generated docs to publish a high quality api reference by projecting our docs both
> as markdown & html into a website we can publish. First would come the refinement & migration of our code to align
> to the standard we agree upon. I think we should start an exploration packet. I'd like the documentation app to use
> the new effect ui (https://ui.effect.website/).
>
> I want you to do some initial research & exploration to ground yourself on the references I've provided. Then I want
> you to help me come up with a path forward on how we can enhance our documentation standards, leverage
> codegeneration, etc. The work will be for this repository (inventory-import) not beep-effect. One thing I forgot to
> mention was that in many cases documentation via annotations on schemas & `@alchemy.run/domain` & `alchemy`
> abstractions could be leveraged although I'm not entirely sure the best way to accomplish this.
>
> use /grill-with-docs to ask clarifying questions, align with me & lock in decisions.

The Effect paths are in his reference checkout, `~/YeeBois/references/effect/effect`; beep-effect is
`~/YeeBois/projects/beep-effect`.

Later the same day:

> Part of this I'll want to include an audit & migration to the new standard.

> For the published site I would like json-ld & llms.txt (https://llmstxt.org/llms.txt) to be folded into this
> somehow.
