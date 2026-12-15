# @beep/github-references

Recognize GitHub issue references and closing keywords in prose.

## Use

```ts
import * as IssueReferences from "@beep/github-references/IssueReferences"
```

## Boundaries

Parsing a reference cannot establish whether the issue exists or is open.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/IssueReferences.ts)
- [Package conventions](../../../../docs/standards/new-packages.md)
