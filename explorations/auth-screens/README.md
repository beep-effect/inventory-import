---
type: Exploration
title: Auth screens
description: Which pieces of better-auth-ui are ported into Inventory's own sign-in, account, organization and outside-caller screens, built to this repository's standards on the ui-sdk kit, and the goal that builds them.
status: graduated
stage: graduated
next: "Graduated to the goal auth-screens, seeded and not yet begun; its first pull request is the driver and the sign-in card."
---

# Auth screens

Benjamin finds the screens of Inventory's sign-in features poor and wants the useful pieces of
[better-auth-ui](https://better-auth-ui.com/llms.txt) ported to this repository's standards: Effect first, schema
first, state in `effect/reactivity` atoms read with `@effect/atom-react`, no React state hooks, tagged unions, and the
ui-sdk kit. The server side is done ([better-auth-plugins](../../goals/better-auth-plugins/SPEC.md)); this packet is
about what a person sees. His words are in [CAPTURE.md](CAPTURE.md).

## Research

| Report | What it answers |
| --- | --- |
| [01 Our auth surface](research/01-our-auth-surface.md) | Every capability the server composes, the stages that serve it, the screen a person reaches it by, and the ones with no screen |
| [02 Our screens, seen](research/02-our-screens-seen.md) | The sign-in, account and organization screens as a person sees them, at 1440 and 390 px, light and dark |
| [03 better-auth-ui: signing in](research/03-better-auth-ui-signing-in.md) | Everything a signed-out person meets, matched to ours |
| [04 better-auth-ui: account and security](research/04-better-auth-ui-account-and-security.md) | Settings, sessions, passkeys, two factor, accounts on this browser, matched to ours |
| [05 better-auth-ui: organizations and clients](research/05-better-auth-ui-organizations-and-clients.md) | Organizations, people, teams, roles, consent, devices, matched to ours |
| [06 better-auth-ui in Effect](research/06-better-auth-ui-in-effect.md) | Its Effect package and EffectCN views: what can be reused, ported or left |
| [07 The kit for auth](research/07-the-kit-for-auth.md) | What our kit and ui-sdk offer for each part an auth screen needs |
| [08 The rules an auth screen obeys](research/08-the-rules-an-auth-screen-obeys.md) | The file kinds, laws, standards and recorded decisions a port must follow |
| [09 Claims checked](research/09-claims-checked.md) | A sceptic's re-check of the eight reports, the corrections and the gaps |

## Decisions

Each decision is one file in `decisions/`; `bun run beep decisions list explorations/auth-screens` lists
them.

## Trail

- 2026-12-16. Opened from Benjamin's request. Cloned better-auth-ui (11c508b, 1.7.36) and ui-sdk (21c2516) to the
  references folder; eight research reports and a sceptic's check written.
- 2026-12-16. Benjamin answered every question by dialog in seven rounds (decisions in `decisions/` and the root
  `decisions/2026-12-16-*`), and [confirmed the brief matches](decisions/2026-12-16-the-auth-screens-brief-matches.md).
  Graduated to [auth-screens](../../goals/auth-screens/SPEC.md).
