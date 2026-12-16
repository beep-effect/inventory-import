---
type: Decision
title: Block proven Record cases and advise on the rest
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options: ["Block proven cases, advise on the rest","Require Oxlint","Block broad patterns with exceptions"]
recommended: Block proven cases, advise on the rest
answer: Block proven cases, advise on the rest
---

## Question

Which Record opportunities should fail a check, and must the implementation use Oxlint?

## Answer

Block proven cases, advise on the rest.

## Rationale

Prefer type-aware Oxlint where the installed tooling supports it. Otherwise use a typed repository check. Require positive and negative fixtures and route ambiguous cases to the hook and trait. Requiring Oxlint could force upstream changes. Broad refusal would require exceptions for uncertain cases such as observable getter order.

## How to reverse

Supersede this decision and repeat the affected census and acceptance checks.
