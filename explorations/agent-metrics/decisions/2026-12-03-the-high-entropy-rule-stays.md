---
type: Decision
title: "A high-entropy string is redacted at 32 to 256 characters, two digits, both cases and over 4.2 bits a character"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep it"
  - "Tighten it"
  - "Loosen it"
recommended: "Keep it"
answer: "Keep it"
---

Question: the redactor's high-entropy pass takes a standalone run of 32 to 256 token characters (letters, digits, `+ / = _ -`) as a secret when it has at least two digits, an upper and a lower case letter, and Shannon entropy above 4.2 bits a character. It never takes a path (a slash beside a hyphen or an underscore) or a tool's name (a double underscore). Over this machine's 5.27 GiB of Claude Code sessions it replaced 9,550 strings, mostly random ids and model signatures. Keep the rule, tighten it or loosen it?

Answer: keep it. "I chose; the agent recommended the same."

Rationale: a redacted random id loses nothing an eval needs, and a tighter rule lets a short real secret through. The first measurement without the path and word-boundary rules replaced 273,626 high-entropy strings and 12,412 false OpenAI keys (words holding `sk-`), which is why those two rules exist. It settles the threshold that [redaction replaces and counts](2026-12-03-redaction-replaces-and-counts.md) left to the build.

Not settled by this: the thresholds of a harness other than Claude Code, whose stores may hold other kinds of ids.
