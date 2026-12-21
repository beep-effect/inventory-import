---
type: History
title: The preview address on pull request 2163
description: An existing GitHub Actions comment and two tests with missing resource declarations verify host-33.
---

# The preview address on pull request 2163

The [move 9 review](2026-12-20-move-9-merged-work.md#december-21-checks-on-main) left
the live comment open. I read both pages of conversation on #2163. GitHub Actions posted
[one preview address](https://github.com/beep-effect/inventory-import/pull/2163#issuecomment-7840329967)
on December 18 at 12:27:09 UTC. The HTTPS hostname includes `inventory-website-pr-2163`.
The sentence after the link says only email addresses listed in the preview environment
can open it. It gives no addresses from that list.

[PR #2161](https://github.com/beep-effect/inventory-import/pull/2161) had merged at
04:28:27 UTC that day. The [stack](../../../packages/infra/src/Inventory.stack.ts)
interpolates the website URL into the same sentence and sets `allowDelete` to false.
The later failed Preview check on #2163 does not establish that the website is live.
I used the existing comment and left [Preview and deployments off](../../../explorations/check-selection/decisions/2026-12-19-preview-and-deploys-are-off-while-the-app-is-local-only.md).

## Checking the declarations

On `fd11af8f56` I removed each declaration separately in a local checkout and restored
the source after each test.

- Without `GitHub.Repository`, two of the 69 tests in
  [StackDeclarations](../../../packages/infra/test/StackDeclarations.test.ts) failed.
  The type assertion received undefined and the retention check failed.
- Without the call to `previewAddress`, one of the three tests in
  [GitHubResources](../../../packages/infra/test/GitHubResources.test.ts) failed.
  It expected one comment and found none.

The source diff was empty after restoration. All 75 tests in those two files and
[Stage.property](../../../packages/infra/test/Stage.property.test.ts) then passed.
All 14 [DeployWorkflow tests](../../../packages/tooling/tool/cli/test/DeployWorkflow.test.ts)
also passed. The readback proves the address appeared on a real pull request. It does
not establish how many times the provider updated the comment.
