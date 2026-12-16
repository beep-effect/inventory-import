---
type: Decision
title: "Inventory gets its own Google and Entra test clients"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "New Inventory test clients"
  - "Reuse beep-effect's clients"
recommended: "New Inventory test clients"
answer: "New Inventory test clients"
decides: goals/better-auth-plugins#9
---

# Inventory gets its own Google and Entra test clients

**Question.** Google and Microsoft sign-in need an OAuth client registered with each provider. Which registrations does the integration stage use?

**Answer.** Benjamin chose New Inventory test clients, as recommended.

**Rationale.** A separate Google web client and Entra application carry the integration stage's callback only, in the existing Google Cloud project and Entra tenant, with their secrets in 1Password. beep-effect's clients are untouched. Where Alchemy or Distilled supports the registration it is made there; a console step that stops at a passkey or a device approval is asked of Benjamin.

**Reversal.** Remove the two registrations and their 1Password items.
