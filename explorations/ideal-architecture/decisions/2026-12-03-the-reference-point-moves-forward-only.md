---
type: Decision
title: "The reference point moves forward only, with no bypass"
date: 2026-12-03
state: answered
governs:
  - packages/infra/src/GitHub.stack.ts#github
---

This supersedes the ruleset sentence of [the reference point is the branch
`reference`](2026-12-01-the-reference-point-is-the-branch-reference.md). The rest of that decision stands: the branch,
moved forward by `reference.yml` after CI passed on a push to `main` (`bun run beep ci reference <commit>`). Asked by
dialog with the orchestrator on 2026-12-03. I chose; the agent recommended the same.

- Why it came up: my deploy of `packages/infra/src/GitHub.stack.ts` on 2026-12-03 failed on the ruleset "reference
  point", which GitHub refused with `UnprocessableEntity: Validation Failed`. Its one bypass was GitHub Actions (app
  15368), as an `Integration` bypass actor. The other three rulesets, the same shape with an admin bypass, were
  accepted. The provider keeps only GitHub's message, not its list of fields, so the exact reason was not read. On a
  repository a person owns, GitHub offers as bypass actors repository roles, deploy keys and the apps installed on it,
  and GitHub Actions is not installed. The guides found also say a workflow's `GITHUB_TOKEN` does not bypass a
  ruleset, so the workflow's push would most likely have been refused even if the ruleset had been accepted.
- Question: what guards the branch `reference` when GitHub Actions can't be its one bypass?
- Answer: "Forward-only, no bypass (Recommended)". The ruleset refuses the branch's deletion and every rewrite
  (`deletion`, `non_fast_forward`) to everyone, an admin too, and has no bypass. It drops the `creation` and `update`
  rules, so `reference.yml`'s `GITHUB_TOKEN` pushes the branch forward as it did before.
- What is lost: someone with write access, me or an agent on my token, could move the branch forward to a commit of
  `main` that CI did not pass. `ci reference` still moves it forward only, and only the workflow is meant to move it.
- Rejected: a GitHub App of mine as the `Integration` bypass, its token minted in `reference.yml` (an app made by hand
  and its private key as a repository secret); a write deploy key as the bypass (a provider change, since its type has
  no `DeployKey`, and the key as a secret); a disabled probe ruleset on the live repository first, to read GitHub's
  list of fields.
- Where: `packages/infra/src/GitHub.stack.ts` (the ruleset; its deploy is mine), `packages/infra/test/StackDeclarations.test.ts`,
  `.github/workflows/reference.yml` and `docs/reference.md`.
- Reverse: give the ruleset back its `creation` and `update` rules and a bypass GitHub accepts (an app of mine, or a
  deploy key), and deploy the stack.
