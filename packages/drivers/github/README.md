# @beep/github

Call GitHub's REST and GraphQL APIs with rate-limit resilience, GitHub App authentication and typed services per resource.

## Use

```ts
import * as GitHubClient from "@beep/github/GitHubClient"
```

## Boundaries

Supply a token or GitHub App credentials through the layer; tests use the test doubles, never the network.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/GitHubClient.service.ts)
- [Package conventions](../../../docs/standards/new-packages.md)
