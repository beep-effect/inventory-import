---
type: Decision
title: "A trait's file is the rule, and one standard lists the traits"
date: 2026-12-03
state: answered
reversal: "Write the rules in the standard and generate the trait files from it, with a check that they match."
---

Question: where a rule lives when it is both a rung of the crispen skill and a trait, given that crispen's `SKILL.md` is copied from beep-effect and not edited here, and this repository's rules go in `docs/standards/`, each with its check.

Answer: the five fields of `.agents/traits/<name>.md` are the one statement of the rule as it is checked. A new `docs/standards/traits.md` says what a trait is for, lists the traits with the crispen rung each judges, and names the check (`check_traits`). The crispen skill stays the method and is not touched. No text is generated from other text. "I chose; the agent recommended the same."

Rationale: one home a rule, and the standards index shows the rules exist and how they are checked. Rejected: the standard as the source with traits generated (a generator and a drift check to build), and traits with no standard.
