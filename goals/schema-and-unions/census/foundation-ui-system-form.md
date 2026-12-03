---
type: Reference
title: "Schema and unions, census of packages/foundation/ui-system/form"
description: The 3 places the census of 2026-11-30 found in packages/foundation/ui-system/form, each with its family, its cluster, what it does and the form proposed, and the state a lane gives it.
about: explorations/ideal-architecture
---

# Census of `packages/foundation/ui-system/form`

Read at `739d05b0`. Paths are from `packages/foundation/ui-system/form/`. The families, the clusters and the states are in
[SPEC.md](../SPEC.md). A lane changes only the last two columns of a line.

| # | Family | Cluster | Place | In | What it does today | Form proposed | Effort | Person sees it | State | Why kept |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | T4 | C17 | `src/Form.ts:545` | putProblems | Problems is hand-converted into TanStack's Written error-map shape by spreading O.match(shown.form, { onNone: () => ({}), onSome: sentence => ({ form: sentence }) }) beside fields, i.e. an Option field turned into an optional key by hand. | A Written schema with form: S.OptionFromOptionalKey(FormSentence) so Problems encodes to it (S.encodeSync), or a Problems static toErrorMap (SF-8) | S |  | moved |  |
| 2 | T2 |  | `src/FormHook.component.tsx:241` | ChoiceField | The select's event.target.value string is narrowed to a Choice member by hand with A.findFirst(props.choices, choice => choice === event.target.value), dropping a value outside the list without a word. | S.decodeUnknownOption(S.Literals(props.choices)) (or take the field's own literal schema as a prop and decode with it) | S |  | kept | The select offers only `props.choices`, so its value is always one of them. A decode with `S.Literals(props.choices)` inside the generic component types the choice as `unknown` and would need a cast; the find narrows it to `Choice` without one. |
| 3 | T4 | C16 | `src/internal/errorMessage.ts:50` | errorMessage.formSentence | An unknown TanStack form error is read by the ladder FormSentence.is(error) ? O.some(error) : O.map(sentence(error), plainSentence) instead of one schema that decodes either a FormSentence or an ErrorMessage into a FormSentence. | S.decodeUnknownOption(S.Union([FormSentence, ErrorMessage.pipe(S.decodeTo(FormSentence, SchemaTransformation.transform({ decode: (sentence) => FormSentence.make({ sentence }), encode: (s) => s.senten… | S |  | moved |  |
