---
type: Decision
title: "Every translation is a file in this repository; no hosted service is the source of truth"
date: 2026-12-03
state: answered
reversal: "Let a named class of text be fetched from a service at build or run time, with a decision that names the class."
---

Question: whether translated words must live in this repository's git history or may be served by a hosted service such as General Translation's CDN.

Answer: in git, always. A service may produce the files, but the app runs with the service gone, a translation changes by pull request, and `bun run check` can count what is missing or stale. "I chose; the agent recommended the same."

Rationale: no lock-in, and the laws can see the words. Rejected: hosted as the source of truth (the app's words depend on a third party the laws cannot read), and git for terms with hosted for the rest (two pipelines to keep in step).
