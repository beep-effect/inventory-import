---
type: Plan
title: An account pool on five machines, plan
description: The fork's switch, beep-effect's enroll command, the tokens and sign-ins that are Benjamin's, the five enrollments and the proof on DankStation.
---

# Plan

The [specification](SPEC.md) lists the acceptance checks.

| # | Step | Status |
| --- | --- | --- |
| 1 | The fork: the `usageLimitFailover` setting, the selection function, the rule beside the recovery worker, the credit and ACP classification; merged and published | building |
| 2 | beep-effect: the manifest schema and `accounts pool plan`, `token`, `enroll`, `status`; merged | building |
| 3 | This repository: the skill, `docs/account-pool.md`, the packet | building |
| 4 | DankStation: `grokc <account> agent stdio` as a Local ACP command instance answers in a thread | done |
| 5 | Benjamin: four `accounts pool token <plan>` sign-ins | his |
| 5a | Benjamin: the API credits claimed for both ChatGPT plans, an API key each into 1Password | his |
| 5b | DankStation: Grok Build on the OpenAI API as a Local ACP command instance answers in a thread; the wrapper and the two instances join the manifest | open |
| 6 | DankStation enrolled; ten instances, the commands and the MCP servers read back | open |
| 7 | DankStation: a forced `usage_limit` continues on the next account; an all-spent pool arms the wait | open |
| 8 | The four other machines enrolled and on the new fork build | open |
| 9 | Benjamin: two ChatGPT sign-ins on each machine in T3 Code | his |
| 10 | The close | open |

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

## Account changes

- 2026-12-09, DankStation: `~/.t3/userdata/settings.json` gained the provider instance `credits_pm`; the file before
  it is `settings.json.bak-20261209-account-pool` beside it.
