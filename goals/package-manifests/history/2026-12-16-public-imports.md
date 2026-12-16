---
type: History
title: Public module creation and adoption
description: The exact and patterned export fixtures, the consumer checks and how to reuse the policy.
---

# Public module creation and adoption

The [creation guide](../../../docs/standards/new-packages.md#create-or-adopt-a-public-module-in-an-existing-package)
describes the flags. Revision `40821c6ccf772e16fbebfde012a6420c37b4f5df` is the implementation tested below.
The separate `--public-module` flag keeps `module` available as a package name and preserves the first-folder
`--module` flag.

## Consumer transcripts

I ran the checkout's CLI from a temporary root with a copy of the root manifest, the config-file sources and
manifest, the access-domain manifest, a CRLF-terminated rules file and an unrelated edit. The examples show the
equivalent root commands. Each preview matched the write report apart from the preview and verification lines.
The first transcript omits the unchanged parts of the printed manifest.

```text
$ bun run beep create-package @beep/config-file --public-module ConfigSnapshot.ts --dry-run
Preview only
Create packages/foundation/capability/config-file/src/ConfigSnapshot.ts
@beep/config-file/ConfigSnapshot → src/ConfigSnapshot.ts
Update packages/foundation/capability/config-file/package.json
    "./ConfigSnapshot": "./src/ConfigSnapshot.ts"

$ bun run beep create-package @beep/config-file --public-module ConfigSnapshot.ts
Verified @beep/config-file/ConfigSnapshot → packages/foundation/capability/config-file/src/ConfigSnapshot.ts
```

The preview left all file hashes unchanged. The write added one file and one exact key. Adopting that file
again kept the tree unchanged.

```text
$ bun run beep create-package @inventory/access-domain --public-module People/Invite.rules.ts --adopt
Adopt packages/access/domain/src/People/Invite.rules.ts
@inventory/access-domain/People/Invite.rules → src/People/Invite.rules.ts
Keep package.json unchanged. The existing export covers this path.
Verified @inventory/access-domain/People/Invite.rules → packages/access/domain/src/People/Invite.rules.ts
```

The existing `"./*.rules": "./src/*.rules.ts"` covered the nested path. The preview, adoption and repeat
adoption preserved the file hashes, including the rules file and unrelated edit. Both adoption reports matched.

## Reuse and limits

- [Manifest enforcement](../../manifest-enforcement/SPEC.md) can call
  [planPublicModule](../../../packages/tooling/tool/cli/src/commands/CreatePackage/PublicModule.rules.ts)
  with raw manifest text, workspace-relative source paths including the proposed file, and permitted imports.
  The [task](../../../packages/tooling/tool/cli/src/commands/CreatePackage/PublicModule.task.ts) checks the
  pre-create inventory separately. A missing file named by an exact key is stale. Additional exposure requires
  a fresh digest of the plan, extra paths and contents. A digest cannot override kind or consumer checks.
- [Package lookup](../../package-lookup/SPEC.md) can reuse
  [the winning export key](../../../packages/tooling/tool/cli/src/commands/Laws/internal/internalsCode.ts)
  and [consumer verification](../../../packages/tooling/tool/cli/src/commands/CreatePackage/PublicModuleVerification.task.ts).
  Verification checks a virtual server app with a declared dependency, TypeScript NodeNext resolution to the
  requested file, a namespace import used as a value and a type, and denial of a synthetic private sibling.
  Other caller layers, published artifacts and runtime execution remain untested by that probe.
- [Integration tests](../../../packages/tooling/tool/cli/test/CreatePublicModule.test.ts) compare directory
  listings and contents after injected failure. They also change an extra file after preview, reject the
  previous digest and accept the refreshed one. [Policy tests](../../../packages/tooling/tool/cli/test/PublicModulePolicy.test.ts)
  cover conditional order, aliases, collisions, nested denials, UI consumers and module folders.
  [Verification tests](../../../packages/tooling/tool/cli/test/PublicModuleVerification.test.ts) include
  wrong-target, private wildcard, forbidden boundary and source type errors.

No live fixture modules, workspace migration, release changes or lookup command were added.

## Checks on the implementation

| Command | Result |
| --- | --- |
| `bun run beep create-package --help` | Preview, create and adopt examples and the exposure flag printed. |
| `bun run --cwd packages/tooling/tool/cli test` | 1,945 tests in 125 files passed. |
| `bun run --cwd packages/tooling/tool/cli test:second` | 2,705 tests in 165 files passed. |
| `bun run --cwd packages/tooling/tool/cli check` | The CLI type check passed. |
| `bun run beep laws internals` | Passed across 108 workspaces. All listed findings were vendored. |
| `bun run beep laws boundaries` | Passed across 108 workspaces. |
| `bun run beep laws pattern-keys` | Passed for seven UI packages with an empty exception ledger. |
| `bun run check:changed` | Passed both groups, 4 of 4 and 296 of 296 tasks. Local receipt `mxq186cg-4dpzbr` used base `95abf4e8`. |
