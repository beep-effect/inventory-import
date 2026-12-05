---
type: Research
title: The old guidance
description: The live instructions and code that still required the former 1Password writer, and the identities that consume credentials.
---

# The old guidance

Four GPT-6.2 Sol readers on high effort swept the workstation harnesses, beep-effect, DankStation Ops and token
consumers, and Inventory Import and other projects on 2026-12-04. Their tables count classified passages.
Coverage varies by territory, and the harness and DankStation Ops sweeps overlap on installed files. Even within a
territory, a contextual row and a tracked passage can refer to the same line. The rows below are the inventories'
counts, with literal-name counts given separately where available.

| Territory | `op-human` | Read-only assumption | Human handoff | Desktop or sign-in | Token consumer | Still correct | Historical |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Workstation harnesses | 24 | 3 | 1 | 4 | 11 | 33 | 3 |
| beep-effect | 46 | 13 | 8 | 7 | 32 | 4,594 | 645 |
| DankStation Ops and token sweep | 34 | 2 | 2 | 2 | 7 | 63 | 244 |
| Inventory Import | 58 | 0 | 1 | 18 | 2 | 340 | 111 |
| Other projects | 48 | 4 | 7 | 101 | 32 | 1,434 | 405 |

A row tagged with the helper name can itself document a historical event. The passage count measures search
coverage. The [decision on history](../decisions/2026-12-04-history-keeps-its-words.md) sets the edit boundary.

## The projected block and second copies

The one source is beep-effect's `goals/agent-pool-doctrine/asking-benjamin.block.md`.
`packages/tooling/tool/cli/src/commands/Models/internal/AskingBenjamin.ts` lists six targets.

| Target | File |
| --- | --- |
| Repository instructions | beep-effect root `AGENTS.md`, also read through its `CLAUDE.md` symlink |
| Claude Code | `~/.claude/CLAUDE.md` |
| Junie | `~/.junie/AGENTS.md` |
| Codex | `~/.codex/AGENTS.md` |
| Gemini | `~/.gemini/GEMINI.md` |
| OpenCode | `~/.config/opencode/AGENTS.md` |

Run `bun run beep models apply --target asking-benjamin --write` from beep-effect to project the block.
Omit `--write` to preview and run `bun run beep models check --offline` to verify. Inventory Import's
`AGENTS.md` carries the same marked block as a downstream copy. Its own `CLAUDE.md` Sign-ins paragraph,
the Claude and Junie routing paragraphs outside the marked block, and Codex's separate shim and MCP prose also
need review. The renderer covers the marked blocks. The separate Claude and Junie paragraphs were nearly identical
at the sweep, with Junie adding its own tail. Claude's asking-judge hook enforces the general ask rule.

## Installed tools

| Installed file | Old dependency and ownership |
| --- | --- |
| `~/.local/bin/op-human` | Desktop CLI wrapper. Delete the executable under the [retirement decision](../decisions/2026-12-04-op-human-is-deleted-everywhere.md). |
| `~/.local/bin/op` | Refusal names the old helper. The installed file is the observed local implementation. |
| `~/.local/bin/op-agent-auth` | Names, reports and uninstalls the wrapper. Its install and uninstall paths own the local lifecycle. |
| `~/.local/bin/op-doctor`, `~/.local/bin/op-agent-auth.doctor-lib` | Print the old route and include it in executable checks. The installed files supply the behavior. |
| `~/.local/share/agent-handoffs/` | Six dated scripts call the old helper for cache, worker GitHub, translation or practice gateway work. Retire the runnable handoff pattern and preserve dated receipts. |

DankStation Ops has dated shim and doctor evidence under `ops/sources/evidence/` and `ops/changes/`. Its tracked
census found no local wrapper source or installer. Reconcile the installer and source ownership before replacing
an installed file. Dankserver's `scripts/worker/` implementations are tracked separately and use host-specific
credentials. The remote worker skill is loaded from `~/.local/share/beep/worker-skill-source/` through aliases.

## Code that uses the old writer

- **beep-effect.** 58 literal occurrences across the main checkout. Under
  `packages/tooling/tool/cli/src/commands/`, `Accounts/AccountsSecretsLayout.service.ts` rejects vault-layout
  apply unless the configured executable is the old writer. `Github/Github.service.ts` prefers it on PATH for App
  mint and names it in the capability check and failure guidance. The filtered sweep identifies one classified
  helper passage in the former and five in the latter. Under `packages/tooling/tool/cli/test/`, it also classifies
  two such passages in `accounts-secrets-layout.test.ts`, four in `github-app-mint-serve.test.ts` and eight in
  `github-app-mint-vault-writer.test.ts`. Update callers, tests and remediation together.
- **Inventory Import.** 82 literal occurrences in 14 main files, 34 in `InfraSetup.test.ts`. Under
  `packages/tooling/tool/cli/src/commands/Infra/`, `InfraSetup.task.ts` creates or finds the preview test password
  item. `InfraSetupProfile.task.ts` and `InfraSetupSteps.rules.ts` construct or run the former calls.
  `InfraSetup.rules.ts` describes Desktop remediation.
- **DankStation Ops.** `ops/scripts/gitlab-agent-token.sh` requires the old executable for item writes and
  readback. `ops/scripts/setup_corpus_credentials.py`, its test and `ops/scripts/README.md` prescribe a user-run
  setup. Rewrite the current operational instructions and the tests with the calls.

## Memories and generated stores

| Harness | Where the old route appears |
| --- | --- |
| Claude Code | `~/.claude/memory/beep-effect/` names the shim and vault-write route in `onepassword-agent-shim.md`, `onepassword-beep-secrets-vault-write-path.md` and `workstation-and-fleet-index.md`. App mint, Cloudflare setup and outstanding migration notes repeat it. Project memory under `~/.claude/projects/` carries it in Inventory Import's sign-in and throttled queue notes, the DankStation host baseline and scratch credentials notes. The main `~/.claude-mem/claude-mem.db` snapshot contained zero observations and zero session summaries. |
| Codex | Inspected `~/.codex/memories/MEMORY.md` hits concern valid diagnostics or historical Connect work. The main snapshots of `memories_1.sqlite` and `memories_v2_1.sqlite` have 301 and 224 stage-one records, with one old-helper row in each. The former's live WAL was outside the count. `~/.codex/memories/raw_memories.md` is generated consolidation input. |
| Grok | `~/.grok/memory-v2/workspaces/` records valid downstream key references, agent handoffs and the Connect fallback. The reported matches did not prescribe the retired route. |
| Cursor and Junie | Cursor's generated MCP instructions and bundled vendor guidance cover Developer Environments. Junie carries the live global instruction copy. Bundled signing instructions are independent. |
| Gemini and OpenCode | The active global instruction files carry the projected block. The sweep found no 1Password hits in the older projection backups and established no separate generated-memory dependency. |
| T3 Code | The sweep found old route guidance in Claude memory for T3 scratch workspaces. T3 runtime records in [report 02](02-where-work-waited.md) are evidence of prompts. |

Use each memory owner's supported lifecycle for generated stores. A file-only search can leave a stage-one record
that later reintroduces obsolete guidance.

## Runbooks, plans and other projects

- In beep-effect, the App mint and Alchemy runbooks, Entra setup, the Turbo R2 pilot and
  `docs/runbooks/onepassword-beep-secrets-layout.md` carry old writer or one-vault assumptions.
- In Inventory Import, `docs/releasing.md`, `goals/infra/PLAN.md` and live remediation in the redacted-audit
  ledger route work to Benjamin. The repository-acceptance plan also records a completed Desktop write.
  The frozen decision and dated receipts document the authorization that applied at the time.
- In DankStation Ops, the corpus and GitLab provisioning docs, scripts and tests carry the live dependency.
  The dated corpus backend, deduplication and private backup records document the procedure then in use.
- The AI hub's `docs/howto/runtime/agent-sandbox.md`, `.claude/skills/runpod-hub-ops/SKILL.md` and
  `docs/howto/runpod/private-comfy-agent-guide.md` route secrets to the operator. Sutton's `HANDOFF.md` asks
  Benjamin to store a gateway key. Check scope at the source before changing each instruction. Bare token-name
  matches in the Alchemy and distilled forks include adapters, examples and tests.

## Credential holders

These are identities and delivery paths established by metadata and code. A shared variable name is insufficient
to establish a shared token. Live process environments and remote grants were outside the sweep. The two actions
for the replaced credential are deleting its backup file and restarting sessions that inherited the old value.
No other holder receives the new workstation token.

| Holder or consumer | Identity | Disposition |
| --- | --- | --- |
| `~/.config/op/agent-service-account.env`, PATH `op`, `op-agent-auth` | Canonical replacement workstation agent token with the reported ten-vault grant | Keep in place. |
| `~/.config/op/agent-service-account.env.bak-20261204-pre-write-scope` | Prior workstation generation by filename and metadata | Delete the backup file. |
| Existing agents, shells and tmux, including `away-tmux-up.sh` | May hold the old workstation token in inherited `OP_SERVICE_ACCOUNT_TOKEN`. The shim prefers inherited state. Optional `away-token.env` was absent. | Identify and restart sessions that inherited the old token. |
| Practice services, AI deadline and watchdog units, user Docker MCP gateway and CLI proxy renderer | Shim callers. The gateway's installed drop-in clears inherited auth first. The proxy resolves downstream provider keys. | Keep configured delivery. |
| `op-clip`, `op-askpass`, backup and corpus tooling, local infra and Traits | Downstream consumers of secret references via the shim. Local infra protects the chosen profile from ambient override. | Keep configured delivery. |
| `~/.config/credstore.encrypted/op-connect-token`, Docker gateway base config and private-vault backup, drill, prune and health units | Agent Connect credential, distinct from the workstation service account | Keep. |
| `~/.config/1password/danklocal-token.cred`, `danklocal-op`, Cognee and local GitLab lookup | Separately named local Connect credential or Connect-first lookup | Keep. |
| `/etc/1password-connect/compose.yaml` and Connect systemd services | Server provisioning credential for Connect API and sync | Keep. |
| `~/.config/op/dankserver-service-account.env` and dankserver `/etc/1password/op.env` | Historical wide bootstrap store and host-specific runtime route | Keep. |
| Dankserver development worker, tbk-worker and beep-worker | Host-scoped service accounts. The latter was documented with BEEP_SECRETS access. | Keep. |
| Dankserver security observer, remediator/gate and heartbeat | Scoped security identities and downstream item credentials | Keep. |
| OpenClaw runtime, OpenClaw spike and reviewer box | Runtime systemd credential, disposable spike credential and dedicated read-only reviewer account | Keep. |
| CI runner launcher and runner design | Scoped BEEP_CI runner identity in dated design. Live token unverified. | Keep. |
| Cloud environment setup, vault-layout field rename and luckytay CI bootstrap | Setup-only injection and project/account references. Exact issuers or current grants unverified by the sweep. | Keep. |
| GitHub Actions and hosted deployment | Downstream Cloudflare, Turbo cache, GitHub App, fleet-watch and runner secrets. No tracked bootstrap token input was found in the checked workflow sets. | Keep. |
| GitLab fleet deployment, Firecrawl and AI application references | Purpose-specific GitLab and provider credentials resolved from their configured backend | Keep. |
| 1Password Desktop MCP and SSH integration | Desktop Environments and human SSH routes. MCP registration supplied no service-account token assignment. | Keep. |
| Alchemy, distilled, trial fixtures and archived examples | Caller-supplied or test credentials, or references with issuer unverified | Keep. |

## Editing constraints

- **Inventory Import.** `frozen.json` pins frozen decision logs and the docs check protects answered decisions.
  Use a new decision with `supersedes:` and `bun run beep decisions supersede` to change an outcome. Use a
  Markdown-only branch to reshape a plan already on main. Code branches may update plan status cells or add rows.
  Run `bun run beep docs commands --write` from CLI help and `CommandsPage.data.ts` for the commands page,
  and `bun run beep docs map --write` for the map. The review ledger and lockfile have their own generators.
  Run `bun run check:changed` and `bun run beep docs check`.
- **beep-effect.** Preserve frozen decision prefixes, dated receipts and immutable reflections. Project the
  block from its owner and verify it offline. Use the goal decision, doctor, index and knowledge-reference
  checks. Generated environment maps and OpenClaw units follow their renderers and equality/isolation tests.
  Gitleaks checks added text against the base configuration.
- **DankStation Ops.** Preserve original evidence and link superseding evidence from current guidance. Update
  shared skill targets under `skills/` once. Keep record IDs, statuses and evidence links valid, run the record
  validator named by `ops/standards/publication.md` and review the diff for sensitive data.
- **Other projects and harnesses.** Edit tracked owners rather than cached copies or symlink targets of unknown
  provenance. Use the owning project's publication checks. Edit untracked home instructions in place with dated
  backups under the [placement decision](../decisions/2026-12-04-the-goals-live-here.md). The obsolete
  credential backup itself is slated for deletion, with no replacement copy.
