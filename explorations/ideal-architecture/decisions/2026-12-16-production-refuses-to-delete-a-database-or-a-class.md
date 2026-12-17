---
type: Decision
title: "Production refuses to delete a database or a Durable Object class"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "Yes, before the next release"
  - "Decide at the next release"
  - "Leave production as it is"
recommended: "Yes, before the next release"
answer: "Yes, before the next release"
---

# Production refuses to delete a database or a Durable Object class

I chose; the agent recommended the same.

## Question

Staging refuses to delete its database or a Durable Object class. Production has only its plan check, which stops a
lost database or model Worker and does not look at single classes. Should production refuse too?

## Answer

Yes, before the next release. The same removal protection is turned on for production, in its own pull request. It
takes effect at the next release I approve.

## Rationale

A later release that dropped a class could delete its records for good. Nothing is at risk yet: the last release,
v0.7.0, has no model Worker.

Rejected: deciding at the next release, and leaving production as it is.

## How to reverse

A new decision. To remove the database or a class on purpose, the protection is lifted first.
