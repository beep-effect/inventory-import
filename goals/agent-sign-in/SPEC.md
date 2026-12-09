---
type: Goal
title: Agent sign-in
description: Establish an agent Chrome profile and a repeatable password and one-time-code sign-in.
status: done
from: explorations/agent-autonomy
---

# Agent sign-in

Graduated on 2026-12-04 from the [agent-autonomy brief](../../explorations/agent-autonomy/BRIEF.md). Read [report 01](../../explorations/agent-autonomy/research/01-sign-in-and-secret-capture.md) and [report 02](../../explorations/agent-autonomy/research/02-where-work-waited.md) for the evidence behind this goal.

This goal is seeded and waits for Benjamin's word to start. [Start decision](../../explorations/agent-autonomy/decisions/2026-12-04-the-two-rewrites-start-at-once.md).

## Objective

An agent can use GitHub and Cloudflare from a dedicated Chrome profile. Use API or CLI for supported operations and the documented password and one-time-code flow for browser-only work, including GitHub confirm access.

> **Sign-ins.** API or CLI first. In a browser, the password and one-time code from 1Password, pasted with
> `op-clip`. If a sign-in cannot be completed that way (a passkey with no other method, a device approval, a
> CAPTCHA), say exactly which screen stopped you and ask with the ask tool; write no script for him to run.

## Non-goals

- App registration, token minting and infrastructure ownership belong to `consoles-as-code`.
- The passkey trials use a throwaway account.

## Constraints

- Benjamin moves the GitHub owner login item into an agent-readable vault once. Handle the account through the approved vault and browser profile.
- Use `op-clip` for the password and one-time code. Record success and the stopping screen by observation, with values absent from evidence.
- Ask through the harness for a human-only challenge that still blocks sign-in.

## Acceptance

- [x] A fresh agent Chrome profile reaches GitHub confirm access and then the requested screen using the password and one-time code. The observed result is recorded without secret values. Met by the [step-2 witness](history/2026-12-05-step-2-witness.md#github-confirm-access-with-the-password): the password alone was asked, after one GitHub Mobile sign-in ([decision](../../explorations/agent-autonomy/decisions/2026-12-05-the-github-witness-meets-the-first-acceptance-box.md)).
- [x] The same profile signs into Cloudflare. The skill gives the API-first choice and the exact-screen handoff for a passkey-only, device or CAPTCHA blocker. [Witness](history/2026-12-05-step-2-witness.md#cloudflare-the-dashboard-loaded).
- [x] Two dated throwaway-account spike notes record the 1Password extension prompt via agent-desktop and the Chrome virtual authenticator with key material held in 1Password. The skill gains a passkey route only when a spike establishes one. [Step 3](history/2026-12-05-step-3-extension-spike.md) and [step 4](history/2026-12-05-step-4-virtual-authenticator.md); step 4 established the agent-owned passkey route.

## Decisions

- [Graduate all five goals](../../explorations/agent-autonomy/decisions/2026-12-04-five-goals-graduate.md)
- [GitHub API first and owner login for browser-only steps](../../explorations/agent-autonomy/decisions/2026-12-04-github-is-api-first-with-the-owner-login-in-a-vault.md)
- [Use password and one-time code and test passkeys](../../explorations/agent-autonomy/decisions/2026-12-04-sign-in-is-password-and-one-time-code.md)
- [Keep the packets here and open PRs in the changed repositories](../../explorations/agent-autonomy/decisions/2026-12-04-the-goals-live-here.md)
- [Preserve the hard stops](../../explorations/agent-autonomy/decisions/2026-12-04-the-hard-stops-are-money-deletion-people-and-dns.md)
- [Start two rewrites and seed the builds](../../explorations/agent-autonomy/decisions/2026-12-04-the-two-rewrites-start-at-once.md)
- [The step-2 GitHub witness meets the first acceptance box](../../explorations/agent-autonomy/decisions/2026-12-05-the-github-witness-meets-the-first-acceptance-box.md)
