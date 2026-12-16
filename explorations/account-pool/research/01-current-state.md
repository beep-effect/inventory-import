---
type: Research
title: What each account and machine has today
description: The accounts, the wrappers, the sign-in each machine holds and the T3 Code provider instances, as read on DankStation on 2026-12-09.
---

# What each account and machine has today

Read on DankStation on 2026-12-09. Account names are the short ones the wrappers use.

## Accounts

| Pool | Accounts | How it is reached today |
| --- | --- | --- |
| Claude Max 20x | `gmail`, `pm`, `oip`, `krieg` | One sign-in a machine, in `~/.claude`. Changing account is a new browser sign-in on every machine (`/auth-environments` in beep-effect). |
| Anthropic Console credits ($200 a month an account, "API credit (Ultra)") | the same four organizations | An API key each in 1Password. `grokc <account>` runs Grok Build on it, `claude-credits <account>` runs Claude Code on it, `opencode-credits <account>` runs OpenCode on it. DankStation only. |
| ChatGPT Pro | `gmail`, `gmail-2` | One sign-in a machine, in `~/.codex`. Changing account is a device-code sign-in on every machine. |

`bun run beep accounts` (beep-effect) writes `~/.local/state/beep/palantiri/account-headroom.json`: four Claude rows,
four Codex rows, three SuperGrok rows and one each for Muse, Junie and Kimi. Each row has `availability`,
`weeklyRemainingPercent`, `hoursUntilWeeklyReset`, `dataAgeHours` and `signedIn`. Only the account a machine is
signed in to gives a fresh reading: at the time of reading two Claude rows were 109 and 148 hours old. The report
does not read Console credit balances.

## The wrappers

- `~/.local/bin/grokc`: maps the account name to a 1Password item, checks the key reads, then runs
  `op run -- env GROK_HOME=~/.grok-console grok`. `~/.grok-console/config.toml` declares a model provider
  `anthropic-console` (Messages API, key from the environment) and the models Fable 5.2, Opus 5.5, Sonnet 5.5 and
  Haiku 5.5.
- `~/.local/bin/claude-credits`: the same map, then `claude --settings '{"apiKeyHelper":"op read <reference>"}'`.
- Both need the `op` shim's service account, which reads without asking. Neither exists on another machine.

## The sign-ins

- `claude auth status` on DankStation: signed in with claude.ai, plan `max_20x`, sign-in expires 2027-01-06. One
  account at a time for the whole machine.
- `claude setup-token` exists in the installed CLI (2.1.341): "Set up a long-lived authentication token (requires
  Claude subscription)".
- No `~/.claude-<account>` or `~/.codex-<account>` folder exists. No machine holds more than one sign-in for a pool.

## T3 Code

`~/.t3/userdata/settings.json` on DankStation has one provider instance a driver: `claudeAgent` (launch argument
`--chrome`), `codex`, `grok` (binary `grok`), `cursor`, `opencode` (off), `muse`, `antigravity` and three ACP
registry agents. No instance names an account. The mobile app's settings already edit a Claude instance as a name
plus a config folder (`apps/mobile/src/features/settings/claude-accounts.ts` in the fork: `config.homePath`).

The fleet is hub and spoke: DankStation links to beep-worker, tbk-worker, dankserver, tom-pc-1-wsl and grok-bot;
each machine has its own T3 Code server and its own settings file.
