---
type: History
title: Infra setup uses the 1Password shim
description: Current setup, vault writes, and token rotation after the switch to the workstation op shim.
date: 2026-12-04
---

# Infra setup uses the 1Password shim

Run `bun run beep infra setup` from a workstation terminal outside CI.
`--dry-run` prints the steps without starting tools or writing files. Agents can run test-stage and staging setup.
Read the plan before confirming a deploy. Benjamin approves production releases and handles sign-ins that require
his device approval. Use the Cloudflare account named by setup and the `gh-cli` connection for Alchemy's GitHub profile.
[Standing deploy decision](../../../explorations/agent-autonomy/decisions/2026-12-04-agents-deploy-and-configure-all-but-production.md)

Setup uses the PATH `op` shim to find or generate the preview password. It writes only the `op://` reference. Send
new values, including a replacement token or model key, directly to 1Password through the shim on stdin and keep
their references in `packages/infra/env/op.env.local`. Without the model key reference, production-facing setup
passes `DEPLOY_WITHOUT_MODEL_KEY=true`. Alchemy resolves stack secrets through its own 1Password provider. Configure
its service-account connection in the profile independently of the PATH shim.
[1Password write route decision](../../../explorations/agent-autonomy/decisions/2026-12-04-op-human-is-deleted-everywhere.md)

To rotate the previews' token, mint the replacement in the previews' account and update the existing vault item.
Run `bun run beep infra setup --staging` and verify that the plan changes the preview and staging token secrets.
Revoke the old token after the update. Setup verifies the token and reads its permissions through `op run`.
If 1Password fails, read the reported error and run `op-doctor` before retrying. For a refused reference, check
the vault, item, field, and service account access. Alchemy profile errors appear in the terminal.
[Releasing and deploying](../../../docs/releasing.md)
