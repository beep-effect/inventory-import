---
type: Decision
title: "Agents get a service-token path through the previews' Access gate, as a new goal"
date: 2026-12-13
state: answered
chose: benjamin
asked: dialog
options:
  - "Yes, as a new goal"
  - "No, keep email only"
  - "Decide later"
recommended: "Yes, as a new goal"
answer: "Yes, as a new goal"
supersedes:
  - "explorations/verification-ladder/decisions/2026-12-11-an-agent-path-through-preview-access-waits-for-benjamin"
---

# Agents get a service-token path through the previews' Access gate, as a new goal

I chose; the agent recommended the same.

## Question

Every preview sits behind Cloudflare Access: an email of the `preview` list and a one-time code sent to it
(`docs/operations.md`, "Who may open a preview"). No agent can pass it, so a proof that says "on the preview" waits
for me; `goals/take-back-agreement` closed with its fix not seen on the preview for that reason. Should agents get a
way through: a service-token policy beside the email policy on each preview's Access application?

## Answer

Yes, as a goal of its own: a service-token policy on every preview's Access application, the token kept in
1Password, so an agent can run a journey against a preview. It is seeded as
[`goals/preview-agent-access`](../../../goals/preview-agent-access/SPEC.md) and enters one in, one out.

## Rationale

The previews exist to show a change deployed before it merges; a check only I can make is a check that mostly is not
made. The email gate stays for people.

Rejected: email only (preview checks stay mine, or are written down as not seen); decide later (the same question
comes back at the next "on the preview").

## How to reverse

A new decision that drops the goal, or removes the service-token policy once built.
