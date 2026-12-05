---
type: Decision
title: "Agents sign in with a password and a one-time code, and two spikes try passkeys"
date: 2026-12-04
state: answered
chose: benjamin
asked: chat
options:
  - "TOTP default, spike passkeys"
  - "TOTP only"
  - "Agent-owned passkey first"
  - "1Password popup via agent-desktop first"
recommended: "TOTP default, spike passkeys"
answer: "TOTP default, spike passkeys"
---

# Agents sign in with a password and a one-time code, and two spikes try passkeys

## Question

Which sign-in route do agents get for a web console that asks for a second factor or a passkey (GitHub's confirm-access
prompt, Cloudflare's dashboard login)?

## Answer

Benjamin chose; the agent recommended the same. Agents sign in with the password and a one-time code from `op`,
pasted with `op-clip`, in a Chrome profile kept for agents. Two short spikes then test a passkey route each: (a)
agent-desktop confirming the 1Password extension's passkey prompt, and (b) a second passkey owned by the agent, held
in Chrome's virtual authenticator with its private key in 1Password. The one that works is added.

## Rationale

The research (`research/01`) found that 1Password hides its extension while Claude in Chrome drives the browser,
that no CLI, SDK or service account can use a stored passkey, and that agent-desktop on KDE Wayland acts through the
accessibility tree only, with the passkey prompt untested. A password and a one-time code are documented to satisfy
both consoles. Rejected: one-time codes only (no passkey work at all), the agent-owned passkey first (unverified that
either console accepts it) and the extension's prompt first (Benjamin's first idea; it may not work on this desktop).

## How to reverse

A new decision that names another default route; the spikes' results are the evidence for it.
