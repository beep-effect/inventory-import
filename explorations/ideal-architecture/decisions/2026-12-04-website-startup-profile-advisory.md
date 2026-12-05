---
type: Decision
title: Record Website startup CPU as an advisory result
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - Advisory at first
  - Required at 800 ms
recommended: Advisory at first
answer: Advisory at first
---

I chose what the agent recommended. Record the built Website Worker's active startup CPU in the CI job summary and keep the result advisory.

Cloudflare rejected preview uploads that crossed its one-second CPU limit. One local Wrangler run on `eeb167726` measured 525.5 ms active, with 131.5 ms of self samples in Effect schema files. The local profile is useful for tracking changes in startup work. I want CI measurements before making 800 ms on the runner a requirement.

[Failed preview run](https://github.com/beep-effect/inventory-import/actions/runs/47449225900)
