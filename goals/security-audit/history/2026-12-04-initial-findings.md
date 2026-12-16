---
type: History
title: Initial security findings and dependency repairs
description: The audit findings that opened the review, the lockfile repairs and the local checks run against them.
---

# Initial findings

The source audit covered the request origin guard, session identity, tenant isolation, model forwarding and deployment credentials at `1ac8f3083`. The same dependency resolutions were present at the branch base `c72e1e9aa`.

| Finding | Evidence | Repair and verification |
| --- | --- | --- |
| A development dependency selected ws 8.21.0, which can exhaust memory. | [Upstream advisory](https://github.com/advisories/GHSA-37g9-w4hg-h9qr). The agent-record package pinned Miniflare 5.20261129.0-beta. | Match the Miniflare version used by Wrangler, 5.20261201.0-beta. It selects ws 8.23.1. Seven tests in the six agent-record files that use Miniflare passed. |
| The matcher used by ts-morph could reuse the wrong cached options. | [Upstream advisory](https://github.com/advisories/GHSA-3924-r96c-gp9w). The lockfile selected minimatch 11.0.9 for ts-morph's common package. | Update the matching lockfile resolution to 11.0.10. A frozen install succeeded and Bun reported zero known vulnerabilities across 745 packages. |
| Preview deployments have credentials for staging. | The repository stack wrote the same provider credential into both environments. A management-plane read confirmed the environments used the same account ID. | Benjamin [chose isolation](../../../explorations/ideal-architecture/decisions/2026-12-04-isolate-staging-from-pull-request-previews.md). Live isolation remains open until verified. |

The application's fast security suite passed sixteen tests. The slow tenancy suite passed three. Both used the app package's Vitest projects. The dependency audit checked the lockfile. Production reachability of either earlier advisory was never established.
