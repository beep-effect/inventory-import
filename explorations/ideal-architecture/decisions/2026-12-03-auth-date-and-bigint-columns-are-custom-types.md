---
type: Decision
title: "Better Auth's date and bigint columns are custom column types"
date: 2026-12-03
state: answered
governs:
  - packages/drivers/d1/src/DrizzleColumn.rules.ts
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md). Migration 0001 declares Better Auth's timestamps as `date` and `rateLimit.lastRequest` as `bigint`; the stored values are ISO text and numbers. Not checked: Better Auth's adapter converts a Date for a column whose data type is a string, and a custom type reports `custom`, so the helper's own `toDriver` and `fromDriver` must convert; the step that builds it proves a sign-in. He was asked by dialog, with the recommended option
first, and chose it.

- Question: how do the auth tables declare their `date` and `bigint` columns?
- Answer: "Custom column types (Recommended)". Two small `customType` helpers in `@beep/d1`, declared `date` (ISO text) and `bigint` (number), so the tables, the baseline snapshot and every existing database agree. No rebuild of `user`, `session` or `account`.
- Rationale: the drift check then needs no exceptions. Rejected: plain columns with a filtered check, and a rebuild that retypes the columns.
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md).
- Reverse: retype the columns in a hand-written rebuild and use plain columns.
