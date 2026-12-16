---
type: Decision
title: auth-integration and DOCS_PUBLIC_HOSTNAME stay outside GitHub.stack.ts for now
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/consoles-as-code#3
options:
  - "Record both as intentionally outside GitHub.stack.ts for now"
  - "Add DOCS_PUBLIC_HOSTNAME to GitHub.stack.ts and leave auth-integration outside"
  - "Bring both auth-integration and DOCS_PUBLIC_HOSTNAME into GitHub.stack.ts"
recommended: "Record both as intentionally outside GitHub.stack.ts for now"
answer: "Record both as intentionally outside GitHub.stack.ts for now"
---

# auth-integration and DOCS_PUBLIC_HOSTNAME stay outside GitHub.stack.ts for now

## Question

The live GitHub readback in [step 3 history](../../../goals/consoles-as-code/history/2026-12-05-step-3-github-settings.md)
found two settings not declared in `packages/infra/src/GitHub.stack.ts`: the `auth-integration` environment
(`CLOUDFLARE_API_TOKEN`, `NEON_API_KEY`) and the `staging` environment variable `DOCS_PUBLIC_HOSTNAME`. Applying
`GitHub.stack.ts` neither modifies nor deletes them. Should they be brought into `GitHub.stack.ts` or recorded as
intentionally outside it for now?

- **Record both as intentionally outside `GitHub.stack.ts` for now.** Keeps `GitHub.stack.ts` scoped to the core app
  deploy, cache and ruleset surface without pulling Neon or docs-site secrets into the main workstation deploy flow.
- **Add `DOCS_PUBLIC_HOSTNAME` to `GitHub.stack.ts` and leave `auth-integration` outside.** Codifies all `staging`
  variables while keeping the separate Neon/auth-integration environment independent.
- **Bring both `auth-integration` and `DOCS_PUBLIC_HOSTNAME` into `GitHub.stack.ts`.** Manages every live environment
  and variable from one stack, requiring `NEON_API_KEY` (and its `op://` reference) in the workstation stack inputs.

## Answer

I chose to record both `auth-integration` and `DOCS_PUBLIC_HOSTNAME` as intentionally outside `GitHub.stack.ts` for
now; the agent recommended the same. This closes Step 3's scope note without adding extra credentials to the stack.

## How to reverse

Add either or both settings to `packages/infra/src/GitHub.stack.ts` (with their 1Password references where secret) and
re-plan with `--adopt` in a future PR.
