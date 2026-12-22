---
type: History
title: Navigation in @inventory/usage-contract
description: Two readers reviewed all 38 items and agreed on 29 edits. The model call test header also changed.
---

# Navigation in `@inventory/usage-contract`

Two independent readers used the [contract](../../../packages/usage/contract)
and the repository inventory at `fd11af8f56`. The source and targets matched the
checkout at `ed1501614b`. These readings took place in T3, outside the CLI's saved ballots.

Both readers asked for changes to 29 items, kept six and exempted the Vitest
default export. They differed on two items.

- I kept the introduction to `ModelAllowanceGatewayShape`. Its only member follows
  immediately. The gateway now links to that member for the charging rule.
- I linked both the purpose schema and the daily limit from the test header.
  The file checks both and the original header mentioned only the schema.

The first inventory found two missing directions. I moved the links from the
severity getters to the encoded refusals. The next inventory resolved all 46
links with no missing directions or diagnostics. Type checking, lint and all
25 tests passed. Removing JSDoc left identical source bytes. Independent review
of the edited commit and final reconciliation remain open.

## File scope correction

The payload cannot see the gateway or the purpose declaration. The two value
modules cannot see the gateway either. I changed these four mentions back to
code after the merge queue exposed the same difference between name lookup
and TypeScript symbol resolution in GitHub commands.
