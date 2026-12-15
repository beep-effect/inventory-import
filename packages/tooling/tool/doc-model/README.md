# @beep/doc-model

Share the documentation model between the repository CLI and the API reference site.

## Use

```ts
import * as DocModel from "@beep/doc-model/DocModel.schema"
```

## Boundaries

The CLI produces the model. The site renders it without interpreting source files.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/DocModel.schema.ts)
- [Command reference](../../../../docs/commands.md)
