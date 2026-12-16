---
type: Decision
title: Cover all owned TypeScript
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options: ["All owned TypeScript","Maintained workspaces only","All owned code and examples"]
recommended: All owned TypeScript
answer: All owned TypeScript
---

## Question

Which files count toward migration and the blocking check?

## Answer

All owned TypeScript.

## Rationale

Include tests, tooling, configs and scratchpad. Trace generated hits to their authors and document external and protected files. Limiting work to maintained workspaces misses owned code. Review executable examples separately because their context can differ from a compiled module.

## How to reverse

Supersede this decision and repeat the affected census and acceptance checks.
