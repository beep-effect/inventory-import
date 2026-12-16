# @beep/box

Call the Box content API from Effect: typed operations generated from box-node-sdk, byte streams for uploads and
downloads, and one redacted error type.

## Use

```ts
import * as Box from "@beep/box/Box"
```

`Box.Box.layer` signs in with the developer token in `CLOUD_BOX_TOKEN`. `makeLayer` takes a token the caller holds,
`makeCcgLayer` a Client Credentials Grant (`@beep/box/BoxConfig`), and `makeLayerFromClient` a client the caller made.
The records and payloads are in `@beep/box/BoxModels`, the byte operations' payloads in `@beep/box/BoxStreaming`, and
the error in `@beep/box/BoxError`.

## Boundaries

Reaches the network through box-node-sdk only. The SDK's promises meet Effect in `Effect.tryPromise` in
`src/internal/boxRuntime.ts`, and a URL a caller passes is refused when it points into internal network space. Keep
imports out of `src/internal`.

`src/generated/` is written by the package's own command, never by hand. After a box-node-sdk upgrade, or when a
hand-written module uses a model the generated files do not hold yet, run `bun run generate` here; it rewrites both
files and formats them.

## Verify

Run `bun run check` here to type-check the source and tests. Run `bun run test` for the test suite; the live test in
`test/integration/` skips unless `CLOUD_BOX_TOKEN` holds a developer token.

## Related docs

- [Entry point](./src/Box.service.ts)
- [The generator command](./src/Generate.command.ts)
- [Package conventions](../../../docs/standards/new-packages.md)
