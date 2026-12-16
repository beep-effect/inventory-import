# @inventory/app

Run the item import, resolve questionable rows and inspect the saved inventory.

## Use

From the repository root, run `bun run --cwd . dev` and open the printed HTTPS URL. Choose a test account and load the messy sample on Import.

## Boundaries

This site serves the browser and API. Its own `dev` command runs the models in memory, live updates included. Use the root launcher to run them in the model Worker, which keeps what they hold.

## Verify

Run `bun run check` here to type-check the app and `bun run test` for its tests.

## Related docs

- [Repository guide](../../README.md)
- [Further reading](../../docs/local-development.md)
