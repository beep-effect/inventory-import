---
type: Decision
title: "A person's time zone is stored on the user, with the browser's zone as the fallback"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "On the user, browser as fallback"
  - "The organization's zone"
  - "Optional, UTC when unknown"
recommended: "On the user, browser as fallback"
answer: "On the user, browser as fallback"
reversal: "Make the reader's zone optional and show a date with no zone in UTC, the zone written out."
---

Question: where the server gets a reader's time zone. `Reader` in `@beep/locale` needs a named zone to format a day or
a moment, and the language setting's sources (the person, the organization, `Accept-Language`) carry only a language.

Answer: step 5 of goals/locale-foundations stores a time zone on the sign-in library's `user`, beside the language.
Until one is saved, the browser sends its own resolved zone with each request, and the middleware uses that. "I chose;
the agent recommended the same."

Rationale: every date reads in the person's own zone, wherever they work. Rejected: the organization's zone for
everyone in it (one setting, but wrong for anyone working in another zone); an optional zone with UTC when unknown
(simplest to build, but some people would see UTC times).
