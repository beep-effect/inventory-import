---
type: Research
title: What T3 Code gives an account, and what moves a running thread
description: The fork's provider instances, how each driver isolates an account, how a spent limit surfaces, what already resumes a thread and what a switcher can call, read from the source on 2026-12-09.
---

# What T3 Code gives an account, and what moves a running thread

Read from `~/YeeBois/workstation-apps/t3code` (`main`, fork build 0.1.15-fork.20261209.1412) by four readers, three of
them checked by a sceptic. Paths are in that repository.

## An instance is an account

- A provider instance is `{ driver, displayName, accentColor, environment, enabled, usageAccess, config }`
  (`packages/contracts/src/providerInstance.ts:79-87`). An `environment` entry is a name and a value or a secret
  reference (`{ provider, reference }`, an `op://` address for one). No driver has an API key field: a credential is
  an environment entry. Instances have no priority, group or order.
- `~/.t3/userdata/settings.json` holds them, one file a machine, reloaded on every edit
  (`apps/server/src/serverSettings.ts:1652-1712`). A plain secret written there is moved into the secrets folder. No
  `t3` command edits instances, and nothing copies settings between linked machines. `/etc/t3code/policy.json` can
  pin instances, but is read at start only and needs root.

## Claude

- `config.homePath` sets `CLAUDE_CONFIG_DIR`; the instance's environment is laid over the server's
  (`apps/server/src/provider/Drivers/ClaudeHome.ts:37-96`). An instance may therefore carry its own
  `CLAUDE_CODE_OAUTH_TOKEN` or `ANTHROPIC_API_KEY` and keep the shared `~/.claude`.
- "Existing threads can only switch between Claude instances sharing the same config directory"
  (`docs/user/providers-claude.md:25`). The session resumes natively when the driver and the home's real path
  match (`ProviderSessionTransitionPolicy.ts:44-51`); otherwise T3 Code hands the context over as a summary.
- T3 Code drives Claude through the Agent SDK, which the Console credits name among what they apply to.
- Usage is read for each instance from Claude's own `get_usage` (`ClaudeDriver.ts:345-404`). A `setup-token` has no
  profile scope, so that reading may be empty for such an instance: not tested.

## Codex

- CLI mode: `homePath` is `CODEX_HOME`, and a shadow home links everything shared and keeps `auth.json` private
  (`Drivers/CodexHomeLayout.ts:32-80`), so two accounts continue the same threads.
- Managed mode (`setupMode: "managed"`): one ChatGPT connection an instance, signed in through T3 Code's own page,
  tokens in `~/.t3/userdata/secrets/`, refreshed by T3 Code under a file lock (`CodexChatGptAuth.ts`,
  `CodexManagedTokenBroker.ts`). No pool of accounts.

## Grok Build

The `grok` driver is retired: `resolveProviderInstanceEnabled` returns false for it
(`packages/contracts/src/settings.ts:1995`). "Grok Build" is the `cursor` driver, which runs the bundled SDK, never
the `grok` binary, and bills the Grok plan. `grokc` can only be a Local ACP command instance (`acpRegistry`,
`source: "local"`, `commandPath`, `commandArgs`), spawned directly with the instance's environment
(`AcpRegistrySupport.ts:2269-2300`). `grok agent stdio` through the generic ACP driver is not tested, and a move
from a Claude thread to it is a summary handoff, never a resume.

## A spent limit

- Each adapter classifies it: a run ends `failed` with the failure class `usage_limit` and, where known, a reset
  time (`orchestrationV2.ts:1867`; Claude `ClaudeAdapterV2.ts:12286-12291`; Codex fills the reset time from its
  rate-limit snapshot). What a Console key with no credit left produces is not classified anywhere.
- The class and reset time are in the projection and the client wire only. The MCP thread tools show `failed` and
  the timeline's text; `orchestrator_capabilities` returns no usage.
- Usage of an idle instance is refreshed only while a client is connected (`UsageLimitSources.ts:347-350`).

## What exists already

- `fallbackModelSelection`: one fallback for new threads when the default instance is spent
  (`packages/shared/src/usageLimits.ts:80-118`).
- `autoResumeLimitedThreads` and `snoozeLimitedThreads` (both off by default): the `UsageLimitRecoveryWorker`
  resumes a limited thread on the same instance after the reset time.
- The Resume button: it sends `manualContinuationOfRunId` with the composer's model selection, so a person can
  already pick another account and resume (`client-runtime/state/resumeThread.ts:62-68`). Only the trigger is
  manual.
- `t3_thread_configure` changes an idle thread's instance; queued messages that name no model follow it. An MCP
  send cannot release a queue held behind a limited run; the continuation can.
- Scheduled tasks run on the server every 5 seconds' tick with nobody connected.
- Nothing rotates accounts: no failover, priority or pool anywhere in the server, web, contracts or shared code.

## beep accounts

It polls Claude's and ChatGPT's usage endpoints with the sign-ins the local proxy holds, plus snapshot files
(`accounts-snapshot/v1`) for Claude, Cursor and Grok. The proxy holds no Claude sign-in since 2026-12-03, so a
Claude row is fresh only for the account the machine is signed in to. It reads one `CLAUDE_CONFIG_DIR` and one
`CODEX_HOME`, no remote machine and no Console balance. No timer refreshes the headroom file. Its model manifest
has no account field and no ordered chain.

## What follows

1. Claude accounts as instances on the one `~/.claude`, each with its own token in its environment, keep every
   thread resumable across accounts and give every account the same plugins, skills and MCP servers.
2. The same holds for a Console key on a Claude instance, if the Agent SDK spends the credits.
3. The switch belongs where the failure class is: beside the `UsageLimitRecoveryWorker`, continuing the run on the
   next instance of an ordered list. Outside the server it would read text off a timeline.
4. Each machine's `settings.json` is written by a command from one manifest; nothing else carries it.
