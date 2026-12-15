# @inventory/model-app

Host shared models on Durable Objects so the same organization sees the same allowance across tabs.

## Use

From the repository root, run `bun run --cwd . dev`. Open the inventory site in two tabs in the same organization to follow a change.

## Boundaries

The site calls this Worker through its binding. The usage domain defines the allowance rules.

## Verify

Run `bun run check` here to type-check the app and `bun run test` for its tests.

## Related docs

- [Repository guide](../../README.md)
- [Further reading](../../docs/architecture.md)
