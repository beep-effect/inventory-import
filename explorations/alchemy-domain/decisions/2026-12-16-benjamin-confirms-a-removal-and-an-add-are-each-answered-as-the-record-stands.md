---
type: Decision
title: "Benjamin confirms: a removal and an add of one account meeting are each answered as the record stands"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "Each as the record stands"
  - "The add waits"
recommended: "Each as the record stands"
answer: "Each as the record stands"
confirms:
  - "explorations/alchemy-domain/decisions/2026-12-15-a-removal-and-an-add-of-one-account-are-each-answered-as-the-record-stands"
decides: goals/alchemy-domain-uptake#6
---

# Benjamin confirms: a removal and an add of one account meeting are each answered as the record stands

## Question

The orchestrator chose on 2026-12-15, on Benjamin's behalf, what happens when
[one admin removes a person while another adds the same account](2026-12-15-a-removal-and-an-add-of-one-account-are-each-answered-as-the-record-stands.md)
under a new member id. On 2026-12-16 Benjamin was shown that choice in a dialog and asked whether he confirms it: an
add that lands before the removal is refused with the name of the member who still holds the account, and one that
lands after joins under its own id.

## Answer

Each as the record stands. Benjamin chose it, as the agent recommended. The choice is his now, and the behaviour built
in `RemovingMember` and `AddingMember` stands.

## Rejected

Holding the add until the removal finishes. The admin who sent it would see nothing while it waits, and the model has
no lock across the two decisions.

## What it changes for the person

Nothing new. No press is dropped or applied without a word, and an admin who was refused can send the add again once
the removal has landed.
