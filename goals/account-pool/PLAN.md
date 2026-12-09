---
type: Plan
title: An account pool on five machines, plan
description: The fork's switch, beep-effect's enroll command, the tokens and sign-ins that are Benjamin's, the five enrollments and the proof on DankStation.
---

# Plan

The [specification](SPEC.md) lists the acceptance checks.

| # | Step | Status |
| --- | --- | --- |
| 1 | The fork: the `usageLimitFailover` setting, the selection function, the rule beside the recovery worker, the credit and ACP classification; merged and published | doing [note](history/2026-12-09-build-night.md) |
| 2 | beep-effect: the manifest schema and `accounts pool plan`, `token`, `enroll`, `status`; merged | doing [note](history/2026-12-09-build-night.md) |
| 3 | This repository: the skill, `docs/account-pool.md`, the packet | doing [note](history/2026-12-09-build-night.md) |
| 4 | DankStation: `grokc <account> agent stdio` as a Local ACP command instance answers in a thread | done |
| 5 | Benjamin: four `accounts pool token <plan>` sign-ins | todo [note](history/2026-12-09-build-night.md) |
| 5a | Benjamin: the API credits claimed for both ChatGPT plans, an API key each into 1Password | doing [note](history/2026-12-09-build-night.md) |
| 5b | DankStation: Grok Build on the OpenAI API as a Local ACP command instance answers in a thread; the wrapper and the two instances join the manifest | doing [note](history/2026-12-09-build-night.md) |
| 6 | DankStation enrolled; ten instances, the commands and the MCP servers read back | todo |
| 7 | DankStation: a forced `usage_limit` continues on the next account; an all-spent pool arms the wait | todo |
| 8 | The four other machines enrolled and on the new fork build | todo |
| 9 | Benjamin: two ChatGPT sign-ins on each machine in T3 Code | todo [note](history/2026-12-09-build-night.md) |
| 10 | The close | todo |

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

## Account changes

- 2026-12-09, DankStation: `~/.t3/userdata/settings.json` gained the provider instance `credits_pm`; the file before
  it is `settings.json.bak-20261209-account-pool` beside it. It later gained `openai_credits_gmail_2`.
- 2026-12-09, DankStation: `~/.local/bin/grokx` and `~/.grok-openai/config.toml` created.
- 2026-12-09, 1Password `BEEP_SECRETS`: the item `openai-api-credits-gmail-2` created.
- 2026-12-09, OpenAI: Benjamin linked an API organization to the `gmail-2` plan's API credits benefit, which
  disables Codex through that organization's API keys.
