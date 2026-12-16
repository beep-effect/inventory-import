# @beep/kit-description

Describe kit components and their states for renderers without importing a view framework.

## Use

Decode a description at the boundary where a renderer receives kit data.

```ts
import { ComponentDescription } from "@beep/kit-description/ComponentDescription"

const indicator = ComponentDescription.decodeUnknownOption({
  name: "Indicator",
  tokens: ["foreground"],
  words: [],
  states: [["Idle", []], ["Busy", ["accent"]]],
  accessibility: { _tag: "Decorative" }
})
```

The first state is the default. State tokens follow the common tokens. A named control looks up
its label by slot in the active language's word pairs. Unknown states have no treatment.

## Boundaries

The schema checks the shape of theme keys. The consuming kit checks that its theme defines them.
The host supplies localized phrases, markup, focus and interaction. Only mark a part decorative
when the person can get the same information elsewhere.

## Verify

Run `bun run test` here to check round trips, state selection and refusal of inconsistent descriptions.

## Related docs

- [Package conventions](../../../../docs/standards/new-packages.md)
