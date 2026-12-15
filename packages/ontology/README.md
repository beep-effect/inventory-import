# @inventory/ontology

Check the inventory vocabulary for inconsistencies before publishing terms.

## Use

There is no public API for other packages to import. Run `bun run test` here to exercise the vocabulary gates. Run `bun run reason` for the ontology reasoner.

## Boundaries

Run the ontology gates locally. Application code consumes the vocabulary through its own models.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Manifest](package.json)
- [Architecture](../../docs/architecture.md)
