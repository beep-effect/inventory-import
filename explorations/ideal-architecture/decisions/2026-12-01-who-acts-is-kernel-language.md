---
type: Decision
title: "who acts is kernel language, no longer an exception"
date: 2026-12-01
state: answered
---

The audit of [the kernel holds shared language only](2026-12-01-the-kernel-holds-shared-language-only.md), files 3
to 6: `Identity.middleware.ts`, `Actor.context.ts`, `Agent.context.ts` and `SessionLookup.port.ts`. On 2026-11-18
(frozen log, "CurrentActor") he kept them in the kernel, "names unchanged", as a recorded exception to the doctrine
of beep-effect. Asked by dialog on 2026-12-01. He chose the option the agent recommended.

- Question: does that answer stand under the new rule?
- Answer: "They stay, as language (Recommended)". "Who acts, in which organization, with which role" is language
  that each context shares. The four files pass the test, so they are not an exception. Nothing moves.
- Rejected: they stay and the document still calls them an exception. They move to the access context (a change to
  the boundaries law, about 85 files).
- The rest of the audit, by the agent, with no question: `Role.schema.ts`, `Member.schema.ts`, `Activity.schema.ts`,
  `AgentRun.schema.ts`, `AccessError.errors.ts` (less `CrossSiteRequest`), `Terms.vocab.ts` and `Terms.rules.ts` each
  name the business or who acts, and stay.
- Reverse: a new decision moves them to the access context.
