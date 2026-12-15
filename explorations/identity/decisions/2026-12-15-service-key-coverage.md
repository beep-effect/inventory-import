---
type: Decision
title: Match schema coverage for service keys and audit exclusions
date: 2026-12-15
state: answered
decides: goals/identity-keys
chose: benjamin
asked: dialog
options:
  - Match schema enforcement across all owned src and audit exclusions
  - Also enforce repo-owned service declarations in tests, stories and fixtures
recommended: Match schema enforcement across all owned src and audit exclusions
answer: Match schema enforcement across all owned src and audit exclusions
---

I chose the recommended scope. Include tooling and every owned source workspace, retaining the
[existing test boundary](2026-12-03-the-law-reads-src-only.md). Inventory tests, stories, fixtures and
other excluded files separately so a misplaced production declaration is visible. Preserve external
keys used to look up a provider, such as `Cloudflare.Worker.Type` in
[the infrastructure test](../../../packages/infra/test/StackDeclarations.test.ts). Replacing a vendor key
would ask for a different provider.
