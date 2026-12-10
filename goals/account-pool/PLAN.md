---
type: Plan
title: An account pool on five machines, plan
description: The fork's switch, beep-effect's enroll command, the tokens and sign-ins that are Benjamin's, the five enrollments and the proof on DankStation.
---

# Plan

The [specification](SPEC.md) lists the acceptance checks.

| # | Step | Status |
| --- | --- | --- |
| 1 | The fork: the `usageLimitFailover` setting, the selection function, the rule beside the recovery worker, the credit and ACP classification; merged and published | done [note](history/2026-12-09-build-night.md) |
| 2 | beep-effect: the manifest schema and `accounts pool plan`, `token`, `enroll`, `status`; merged | done [note](history/2026-12-10-the-close.md) |
| 3 | This repository: the skill, `docs/account-pool.md`, the packet | done [note](history/2026-12-09-build-night.md) |
| 4 | DankStation: `grokc <account> agent stdio` as a Local ACP command instance answers in a thread | done |
| 5 | Benjamin: four `accounts pool token <plan>` sign-ins | done [note](history/2026-12-09-build-night.md) |
| 5a | Benjamin: the API credits claimed for both ChatGPT plans, an API key each into 1Password | done [note](history/2026-12-09-build-night.md) |
| 5b | DankStation: Grok Build on the OpenAI API as a Local ACP command instance answers in a thread; the wrapper and the two instances join the manifest | done [note](history/2026-12-10-the-close.md) |
| 6 | DankStation enrolled; ten instances, the commands and the MCP servers read back | done [note](history/2026-12-09-build-night.md) |
| 7 | DankStation: a forced `usage_limit` continues on the next account; an all-spent pool arms the wait | done [note](history/2026-12-09-build-night.md) |
| 8 | The four other machines enrolled and on the new fork build | done [note](history/2026-12-09-build-night.md) |
| 9 | Benjamin: two ChatGPT sign-ins on each machine in T3 Code | done [note](history/2026-12-09-build-night.md) |
| 10 | The close | done [note](history/2026-12-10-the-close.md) |

## Choices along the way

- 2026-12-09. The build lanes run on Codex (GPT-6.2 Sol): the signed-in Claude plan had 11% of its week left. Both
  lanes first declined, reading the work as getting past a usage limit; Benjamin corrected that (he pays for every
  account, and each is used inside its own allowance) and they were started again with his words.
- 2026-12-09. Benjamin asked for infrastructure as code where possible (Alchemy or an Ansible playbook). The
  beep-effect lane looks for an existing inventory to build on; without one the command itself is the declaration:
  the manifest is the desired state, `plan` prints the difference, `enroll` applies it and changes nothing twice.

- 2026-12-09. Codex declined a second time. Benjamin named Gemini 4 Neon; both lanes run on it through the
  Antigravity CLI.
- 2026-12-09. Step 4, seen on DankStation: the instance `credits_pm` (driver `acpRegistry`, `source: local`, command
  `grokc`, arguments `pm agent stdio`) was added to `settings.json`, and `t3 thread start --provider credits_pm
  --model claude-haiku-5-5 --wait` on the message "Reply with the single word ok" completed with the reply "ok".
- 2026-12-09. Benjamin chose to be called when each batch of sign-ins is ready: the four Claude plan tokens once
  the token command is merged, the ten ChatGPT connections once the machines are enrolled.
- 2026-12-09. Benjamin added the OpenAI API credits as a fourth pool, tonight, the way the Console credits are set
  up.
- 2026-12-09. The fork lane handed back five commits on `account-pool/usage-limit-failover`: its type check of the
  touched packages and 183 targeted tests passed; nothing was run against a live server. Four reviewers read it
  before it is pushed.
- 2026-12-09. The beep-effect lane handed back `accounts pool plan | token | enroll | status`; `plan --host local`
  printed the ten instances, two MCP servers, the failover setting, the wrappers and the key files, secrets
  redacted. It found no Ansible inventory or Alchemy stack for the fleet's hosts, so the command is the
  declaration: `plan` prints the difference, `enroll` applies it. Its hand-back says what adopting either would take.
- 2026-12-09. The OpenAI credits: the `gmail` plan's billing page shows no offer (its Pro 500 charge is dated today;
  OpenAI asks for seven days). Benjamin claimed the `gmail-2` plan's and gave its API key through a private card; it
  is in 1Password. Seen on DankStation: `grokx gmail-2 -p` on `gpt-6.2-sol` answered "ok", and a T3 Code thread on
  the instance `openai_credits_gmail_2` completed with "ok". The pool starts with one account.
- 2026-12-09. Step 7, seen on DankStation: a local mock HTTP server returned `429` (`x-should-retry: false`,
  `Rate limit reached (reset after 2h 0m 0s)` on `/a` and `1h 0m 0s` on `/b`) to temporary `claudeAgent` instances
  `failover_proof_a` and `failover_proof_b` in a temporary pool. In the first proof, `failover_proof_a` failed with
  `usage_limit`, `UsageLimitFailoverWorker` posted the `Switched account` notice (`Failover Proof A hit its usage
  limit. Continuing on Console Credits (pm).`) and dispatched run 2 on `credits_pm`, which replied `ok`. In the second
  proof, with only `failover_proof_a` (+2h) and `failover_proof_b` (+1h) in the pool, both failed with `usage_limit`;
  the worker posted `Account pool spent` and armed `limitRecovery` on the earlier reset (`failover_proof_b`, +1h).
  `settings.json` was restored byte-for-byte afterward and both proof threads were archived.
- 2026-12-09. Benjamin also woke `grok-bot` and asked to set it up while available. Its T3 Code runtime moved from
  `0.1.12-fork.20261125.1910` to `0.1.15-fork.20261210.2` over an SSH tunnel (its direct mirror fetch hit the VM's
  egress proxy), and it was enrolled through a separate private manifest so sleeping `grok-bot` does not fail default
  `accounts pool status` on the five always-on machines.

## Account changes

- 2026-12-09, DankStation: `~/.t3/userdata/settings.json` gained the provider instance `credits_pm`; the file before
  it is `settings.json.bak-20261209-account-pool` beside it. It later gained `openai_credits_gmail_2`.
- 2026-12-09, DankStation: `~/.local/bin/grokx` and `~/.grok-openai/config.toml` created.
- 2026-12-09, 1Password `BEEP_SECRETS`: the item `openai-api-credits-gmail-2` created, followed by the four
  one-year Claude plan setup tokens (`gmail`, `pm`, `oip`, `krieg`).
- 2026-12-09, OpenAI: Benjamin linked an API organization to the `gmail-2` plan's API credits benefit, which
  disables Codex through that organization's API keys.
- 2026-12-09, DankStation, beep-worker, dankserver, tbk-worker, tom-pc-1-wsl and grok-bot: enrolled all 11 claimed
  instances (`claude_*`, `credits_*`, `codex_*`, `openai_credits_gmail_2`), the `alphaxiv` and `firecrawl` MCP
  servers, `usageLimitFailover`, and the `claude-*`, `grokc*` and `grokx*` commands; `codex_gmail` and
  `codex_gmail_2` connected in T3 Code on all six machines.
