---
type: Decision
title: "Authenticator enrolment shows a QR code drawn with uqr"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "Yes, uqr package"
  - "Yes, our own encoder"
  - "No: key with copy"
recommended: "Yes, uqr package"
answer: "Yes, uqr package"
---

## Question

Enrolment shows only a text key. The server's enrolment answer already carries the address a QR code encodes; only an encoder is missing. A new library falls under the hold on new vendored libraries in [person-session](../../../goals/person-session/SPEC.md). Does enrolment show a QR code, and with what?

## Answer

Benjamin chose "Yes, uqr package"; the agent recommended the same. The `uqr` package is installed, pinned, and read through one rule file. The code is drawn dark on light whatever the theme, so a phone can scan it, and the text key stays below it with a copy button. Benjamin lifts the person-session hold for this one library only.

## Rationale

- `uqr` has no dependencies and is what better-auth-ui uses.
- Rejected, our own encoder: much code to own for one picture.
- Rejected, key only: typing a 32-character key on a phone is the step people fail.

## How to reverse

A new decision.
