---
type: History
title: "Step 1: the agents' Access service token"
description: "The Cloudflare Access service token for agents, minted on the previews' account, kept in 1Password and written to the preview environment; the repository's stack declares it, its apply held for Benjamin."
---

# Step 1: the agents' Access service token

## Account changes

| When (UTC) | Where | Change |
| --- | --- | --- |
| 2026-12-13 06:24 | Cloudflare, the previews' account | Access service token `inventory-preview-agents` minted through the API (`POST …/access/service_tokens`, with the previews' deploy token), duration 8760h, expires 2027-12-13. Token id `4e25cbe3-cccf-4e3f-9b67-3dbb75b7476b`. |
| 2026-12-13 06:24 | 1Password, the agent vault the previews' references live in | One item holding the token's `client_id`, `client_secret` and `token_id`, written from the API's answer on stdin; no value was printed or written to disk. Read back: 40, 55 and 37 characters. |
| 2026-12-13 06:24 | `packages/infra/env/op.env.local` (git-ignored) | Three references: `PREVIEW_AGENT_TOKEN_ID`, `PREVIEW_AGENT_CLIENT_ID`, `PREVIEW_AGENT_CLIENT_SECRET`. |
| 2026-12-13 06:24 | GitHub, the `preview` environment | Secret `PREVIEW_AGENT_TOKEN_ID` set with `gh secret set`, its value piped from 1Password. Listed back by name. |

Before the mint the account held no service token (`GET …/access/service_tokens`: none).

## In the code

`PREVIEW_AGENT_TOKEN_ID` (`previewAgentTokenVariable` in `packages/infra/src/StagePlan.rules.ts`) is read by the
repository's stack (`packages/infra/src/GitHub.stack.ts`) from 1Password with the other references, and written to the
`preview` environment as the secret `PreviewAgentToken` when 1Password holds it. Absent, previews keep the email policy
alone. `packages/infra/test/StackDeclarations.test.ts` declares the stack with it and reads the secret back.

The client id and secret are not in any GitHub environment: only an agent's journey sends them, from 1Password.

## Held for Benjamin

The repository's stack was **not applied**. Its apply ("the GitHub stack apply") is his while he is away; the secret
was set directly instead, as other settings outside production are. When the stack is next applied it declares the
same secret with the same value, so nothing should change.
