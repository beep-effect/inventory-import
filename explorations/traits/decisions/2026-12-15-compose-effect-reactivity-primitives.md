---
type: Decision
title: "Compose Effect reactivity primitives"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Advisory trait, discovery guidance and a client review"
  - "Blocking law or custom lint rule"
recommended: "Advisory trait, discovery guidance and a client review"
answer: "Advisory trait, discovery guidance and a client review"
---

Benjamin approved phases 1 through 3. They cover the
[trait](../../../.agents/traits/compose-effect-reactivity-primitives.md), a discovery step in the
[Effect-first skill](../../../.agents/skills/effect-first-development/SKILL.md) and a review of client atoms and runtimes.

The choice depends on what the user sees between two answers and when work may stop. A subscription alone
cannot tell a check whether a consumer needs the next value, the first matching value or every update.
That judgment belongs in advisory review under [TR-1](../../../docs/standards/traits.md#tr-1-a-trait-holds-only-a-rule-no-law-can-decide).
