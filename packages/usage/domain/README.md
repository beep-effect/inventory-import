# @outside-grade/usage-domain

Use this package to apply the model-call allowance before a feature asks a model.

## Use

Provide a `ModelCallStore` layer to `ModelCallsLive` to make a `ModelCalls` service.

## Boundaries

The domain reads the clock once and sends the store the reservation, including
the organization, member, cutoff and cap. The store must count the reservations
and insert the new one in a single operation.

## Verify

Run `bun run test -- test/domain/Usage.test.ts` from the repository root. The test
sets the clock to a known instant and checks the cutoff is 24 hours before it.

## Related docs

- [Service contract](../contract/README.md)
- [D1 adapter](../host/README.md)
