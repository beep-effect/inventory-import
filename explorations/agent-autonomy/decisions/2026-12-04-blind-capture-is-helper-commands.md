---
type: Decision
title: "A new secret reaches 1Password through helper commands that return a reference, not a broker"
date: 2026-12-04
state: answered
chose: benjamin
asked: chat
options:
  - "Helper commands, hygiene"
  - "Hygiene now, broker later"
  - "Broker from the start"
recommended: "Helper commands, hygiene"
answer: "Helper commands, hygiene"
---

# A new secret reaches 1Password through helper commands that return a reference, not a broker

## Question

How far does storing a new secret without the model reading it go, given that an agent with a shell and the
service-account token can always `op read` any item in its vaults?

## Answer

Benjamin chose; the agent recommended the same. Commands mint or capture a secret and write it to 1Password,
returning only the `op://` reference, the length, the prefix and a hash: generated inside 1Password, minted through
the provider's API and piped to `op`, read from the page by a helper attached to Chrome when a token is shown once,
a QR code decoded locally for a one-time-code seed, the clipboard as a fallback, and a hook that redacts tool output
as a backstop.

## Rationale

This keeps values out of transcripts and prevents accidents, which is what he asked for. It is not a security
boundary and is not presented as one. Rejected: a broker service under its own Unix user, later or from the start
(a real boundary; it needs a second service account and a daemon, and is slower to remove him as the bottleneck).

## How to reverse

A new decision that adds the broker; the helper commands become its clients.
