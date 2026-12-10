---
type: Research
title: What the vendors document, and how others run several accounts
description: Claude Code, Codex and Grok Build profile folders, sign-in lifetimes, the Console credits' terms, the vendors' account terms and the open-source tools that switch accounts, read on 2026-12-09.
---

# What the vendors document, and how others run several accounts

Read on 2026-12-09 by a research lane from the pages linked. A claim marked "not verified" has no official source.

## Claude Code

- **A folder an account.** `CLAUDE_CONFIG_DIR` moves everything: `.credentials.json` (mode 0600 on Linux),
  `.claude.json` (the account, user-scope MCP servers, project trust), settings, plugins, skills, `CLAUDE.md` and
  `projects/` (transcripts and memory). The docs name "running multiple accounts side by side" as a use
  ([environment variables](https://code.claude.com/docs/en/env-vars),
  [the folder](https://code.claude.com/docs/en/claude-directory)). A session's transcript therefore lives in the
  folder of the account that ran it.
- **A browser sign-in ends.** `claude auth status` shows when; using Claude Code does not extend it. Community
  reports put it near four weeks. Its refresh tokens are single-use: two processes refreshing at once, or a copy of
  `.credentials.json` on a second machine, can sign every process out (anthropics/claude-code issues 103325, 102985,
  80585).
- **`claude setup-token` gives a one-year token** billed to the subscription, printed once, read from
  `CLAUDE_CODE_OAUTH_TOKEN` ([authentication](https://code.claude.com/docs/en/authentication)). It has no refresh
  chain. It cannot start Remote Control or load claude.ai connectors; local MCP servers work. `ANTHROPIC_API_KEY`,
  when set, wins over it. It carries the inference scope only, so `/usage` does not answer with it; each response
  still carries the `anthropic-ratelimit-unified-5h` and `-7d` headers. One token on several machines at once: not
  verified, though nothing rotates.
- **Managed files.** `/etc/claude-code/managed-mcp.json` and `managed-settings.json` apply to every config folder
  on the machine ([managed settings](https://code.claude.com/docs/en/managed-settings)). Writing them needs root.

## Codex

- **A folder an account.** `CODEX_HOME` holds `auth.json` (with `cli_auth_credentials_store = "file"`),
  `config.toml` and the sessions ([auth](https://learn.chatgpt.com/docs/auth)). No official multi-account support;
  `--profile` picks a config, not an account.
- **One sign-in a machine.** The CI guide: "Do not share the same file across concurrent jobs or multiple
  machines"; the token refreshes after about eight days, and a second machine refreshing first causes 401s
  ([CI auth](https://learn.chatgpt.com/docs/auth/ci-cd-auth)). `codex login --device-auth` is the headless route.
- **System layer.** `/etc/codex/config.toml` sits under every user config, MCP servers included.

## Grok Build

`GROK_HOME` holds config, sign-in, sessions, skills and plugins. A model with `api_backend = "messages"` and an
`env_key` reaches Anthropic's API, as `~/.grok-console` does today. MCP servers are `[mcp_servers.<name>]` in
`config.toml`; Grok also reads `~/.claude.json` and `.mcp.json` unless `[compat.claude] mcps = false`. A managed
file exists at `/etc/grok/managed_config.toml`
([settings](https://docs.grok.com/build/settings/reference), [MCP](https://docs.grok.com/build/features/mcp-servers)).

## Console credits

[API credits for subscribers](https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers): $200 a
month on the $200 plan, for the API, Managed Agents, the Agent SDK and the Playground. Claude Code is not covered.
They end with the billing cycle and do not roll over. Included credits are spent first; with no purchased balance
and auto-reload off, requests stop at zero and nothing is charged. An organization spend limit can be set as well.
Whether `claude -p` with an API key spends them: not verified.

## The terms

- Anthropic, [legal and compliance](https://code.claude.com/docs/en/legal-and-compliance): subscription sign-in "is
  designed to support ordinary use of Claude Code and other native Anthropic applications", and "advertised usage
  limits ... assume ordinary, individual usage". A third party may not route requests through subscription
  credentials. No sentence found forbids one person holding several subscriptions, and none allows rotating between
  them.
- OpenAI, [terms of use](https://openai.com/policies/terms-of-use/): no sharing of credentials, and no
  circumventing "any rate limits or restrictions". Nothing explicit on several accounts.

## Added 2026-12-09: OpenAI's device limit and API credits

Benjamin pasted another model's reading of OpenAI's terms; its two facts were checked against OpenAI's pages.

- **A limit on paid accounts a device.** "ChatGPT also limits how many paid accounts you can use on one device. If
  you see Device limit reached, you can't use that paid account on this device"
  ([card and device limits](https://help.openai.com/en/articles/20001559-understanding-card-and-device-limits-in-chatgpt)).
  Go, Plus and every Pro tier count; Business, Enterprise and Edu do not. OpenAI publishes no number, the block can
  come after a later check, and signing out does not free a slot. Two paid accounts is what OpenAI's own account
  switcher holds. Whether a T3 Code managed connection counts as a device is not known.
- **API credits with a Pro plan.** Up to $500 a month for the $500 tier, for one linked API organization, not for
  Codex through an API key and not an increase of ChatGPT or signed-in Codex limits
  ([API credits for ChatGPT subscribers](https://developers.openai.com/api/docs/guides/chatgpt-api-credits)). A
  third pool of the same kind as the Console credits, reachable through a harness that is not Codex. Not claimed
  or linked yet, as far as this packet knows.
- **The terms.** The clause is the one quoted above: no circumventing "any rate limits or restrictions". OpenAI has
  not said whether a second paid plan used when the first is spent counts. Each account here stays inside its own
  allowance; the reading that moving between two paid plans circumvents a limit is an interpretation, and so is the
  reading that it does not.

## How others do it

| Tool | Mechanism | Knows an account is spent by |
| --- | --- | --- |
| claude-swap | swaps the credentials inside one `~/.claude` | polling 5-hour and 7-day usage, switching at 90% |
| aisw | one `CLAUDE_CONFIG_DIR` or `CODEX_HOME` a profile | nothing automatic |
| CCS (kaitranntt/ccs) | a context an account, with a proxy behind | not confirmed |
| codex-auth | swaps `~/.codex/auth.json`; the client restarts | the usage API or session files |
| CLIProxyAPI, TeamClaude | a local proxy holding many sign-ins | a spent bucket; forbidden for Claude subscriptions |

## What follows

1. Claude: a config folder an account on each machine, signed in with a one-year `setup-token`, never a copied
   browser sign-in.
2. Codex: a `CODEX_HOME` an account on each machine, each signed in on that machine once by device code.
3. A spent Claude account is read from the response headers or the turn's error, since `/usage` does not answer a
   `setup-token`.
4. Console credits stop at zero when auto-reload is off, and are reached through Grok Build (or the Agent SDK), not
   Claude Code.
5. Folder isolation, not a proxy and not credential swapping, is the mechanism the vendors' own docs describe.
