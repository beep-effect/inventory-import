# @beep/github-actions

Use it in a GitHub Actions step written with Effect: env, inputs, outputs, state, logging, cache, artifacts, blob storage, OIDC and the token bridge.

## Use

```ts
import { Action } from "@beep/github-actions/Action"
```

Each module is its own entry (`@beep/github-actions/ActionEnvironment`, `@beep/github-actions/GitHubToken`, ...);
there is no root barrel, so a step that imports only light modules never links the Azure blob client.

## Boundaries

The runner supplies the environment, inputs and files; read them through `ActionEnvironment` and `ActionInput`, never
`process.env`. Only `ActionCache`, `Artifact` and `BlobStoreGithubCache` reach `@azure/storage-blob`. GitHub App
credentials come from the caller through `@beep/github`; tests use the test doubles, never the network. Keep imports
out of `src/internal`.

## Verify

Run `bun run check` here to type-check the source and tests. Run `bun run test` for the local suite, including the
bundle reachability and ambient-read scans.

## Related docs

- [Entry point](./src/Action.rules.ts)
- [Package conventions](../../../docs/standards/new-packages.md)
