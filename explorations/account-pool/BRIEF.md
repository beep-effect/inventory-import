---
type: Brief
title: Account pool brief
description: Every subscription and credit pool as its own T3 Code instance on five machines, signed in once, with the server moving a spent thread to the next account.
---

# Account pool brief

## Problem

Benjamin has four Claude plans, four Console credit pools of $200 a month and two ChatGPT plans. A machine holds
one sign-in a vendor, so using another account is a browser or device-code sign-in on every machine, by him. The
credits are reachable on DankStation only, through `grokc`. When an account is spent a thread stops until he
switches it. He leaves on 2026-12-10 near noon for some days with a phone only
([his request](CAPTURE.md), [today's state](research/01-current-state.md)).

## Appetite

One evening, 2026-12-09. What cannot be proven tonight is cut and listed, not left half-working.

## Sketch

1. **A manifest** in beep-effect: the accounts by short name, each pool's instances, the order a spent thread
   falls through, the machines, the MCP servers. NET-NEW, beside `beep accounts`.
2. **Ten instances a machine**, written into `~/.t3/userdata/settings.json` (reloaded on edit) by one enroll
   command, over the fleet's SSH wrappers (`auth-environments`' host list):
   - four `claudeAgent` instances on the shared `~/.claude`, each with its plan's one-year `setup-token` in its
     environment ([decision](decisions/2026-12-09-one-setup-token-a-plan-on-every-machine.md));
   - four Local ACP command instances running `grokc <account> agent stdio`
     ([decision](decisions/2026-12-09-credits-run-through-grokc-never-the-claude-harness.md)), with `grokc` and
     `~/.grok-console` installed on each machine;
   - two managed ChatGPT connections
     ([decision](decisions/2026-12-09-chatgpt-plans-are-t3-codes-managed-connections.md)).
   Secrets go once into T3 Code's own store
   ([decision](decisions/2026-12-09-secrets-are-written-once-into-t3-codes-store.md)).
3. **The switch** in the T3 Code fork's server, beside `UsageLimitRecoveryWorker`: a pool setting (an ordered list
   of instances), and a rule that continues a run failed with `usage_limit` on the next instance not spent, the way
   the Resume button does ([decision](decisions/2026-12-09-the-switch-lives-in-the-t3-code-forks-server.md),
   [order](decisions/2026-12-09-a-spent-account-falls-to-its-vendor-then-credits-then-the-other-vendor.md)).
   NET-NEW in the fork; shipped by the fork's publish and pull.
4. **A skill and a page here** telling an orchestrator what the pools are, which instance ids exist and the policy.
5. **Benjamin, tonight:** four `claude setup-token` sign-ins, and two ChatGPT sign-ins on each of five machines.

## Rabbit holes

- `grokc agent stdio` under the generic ACP driver is untested in this build. It is tried on DankStation first; if
  it fails, the credits stay a command for orchestrators and leave the automatic order.
- A Console key with no credit left is not classified as `usage_limit` anywhere. The rule needs that case, or a
  thread on a spent key stops.
- A `setup-token` cannot read usage, so "most usage left first" may be the manifest's order in practice.
- One token on five machines at once is not confirmed by Anthropic's docs.
- The fork change must not break the upstream sync's gate.

## No-gos

- No proxy holding subscription sign-ins, and no copying of a sign-in file between machines.
- No auto-reload or payment method on a Console organization: the credits stop at zero.
- No account address, token, environment id or host address in either repository.
- grok-bot ([decision](decisions/2026-12-09-every-machine-but-grok-bot.md)).

## Map

- `account-pool` (first slice, tonight): the manifest and enroll command in beep-effect
  ([decision](decisions/2026-12-09-the-command-lives-in-beep-effect.md)), the switch in the fork, the skill and
  page here, five machines enrolled and one forced switch seen on DankStation.
- Later, when he is back: usage for `setup-token` instances read from response headers; `beep accounts` rows for
  every instance and the Console balances; grok-bot; retiring `/auth-environments`.
