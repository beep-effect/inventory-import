# @outside-grade/usage-contract

Use this contract for any feature that asks a model on behalf of a signed-in member.

## Use

Import `ModelCalls` from `@outside-grade/usage-contract/Allowance/ModelCalls.port`
and call `take` before sending the request to the model. When it returns false,
use the feature's rules or return `ModelCallsUsedUp` from the key check.

## Boundaries

The caller supplies the organization and member from the authenticated session.
The allowance is shared by the table assistant and the key check. An organization
can take up to 40 calls in a rolling 24-hour window.

## Verify

Run `bun run test -- test/domain/Usage.test.ts` from the repository root to check
the reservation sent to the store and how the allowance reports a refusal.

## Related docs

- [Usage policy](../domain/README.md)
- [D1 adapter](../host/README.md)
