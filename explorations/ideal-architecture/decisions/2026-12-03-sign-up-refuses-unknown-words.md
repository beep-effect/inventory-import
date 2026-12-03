---
type: Decision
title: SIGN_UP refuses unknown words
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options: ["Refuse unknown words", "Keep today's handling"]
recommended: "Refuse unknown words"
answer: "Refuse unknown words"
---

I chose to count each nonempty token after splitting SIGN_UP on commas and whitespace. An empty setting is closed.
A lone open or closed keeps its meaning. In a list every token must be an email, so an unknown word stops the deploy.
For example, both `open ada@example.com` and `opne` fail at entry 1.
