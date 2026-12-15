# @beep/google-workspace

Use this offline driver to test how a reader discovers Google Docs, follows edits and withdraws documents that leave an approved Drive folder.

## Use

```ts
import * as O from "effect/Option"

import { Scope } from "@beep/google-workspace/Model"
import { Workspace } from "@beep/google-workspace/Workspace"

const layer = Workspace.testLayer(
  Scope.make({ connection: "test", principal: "alex", folder: "approved" })
)
```

Supply a scripted Effect HttpClient to the layer. In an Effect generator, obtain the service with
`const source = yield* Workspace` and read the first page with `yield* source.read(O.none())`.
Apply the documents and withdrawals together before saving the returned `next` value. Pass that
value to the next read. On failure, retry from the last accepted position. Use file ID and version
to recognize replay.

## Boundaries

Only direct, untrashed native Docs qualify. This layer uses synthetic credentials and requires a
test transport. It reads paragraph text across tabs. The caller owns storage and withdrawal.
When folder access is lost, withdraw the returned IDs and stop. A missing continuation means
the caller must start a fresh scan once access returns.

## Verify

Run `bun run check`, `bun run test` and `bun run lint` in this package. The tests use synthetic
HTTP responses and a test clock.

## Related docs

- [Service and test layer](./src/Workspace.service.ts)
- [Scripted transport and scenarios](./test/Workspace.test.ts)
- [Driver scope and acceptance](../../../goals/google-workspace-driver/SPEC.md)
