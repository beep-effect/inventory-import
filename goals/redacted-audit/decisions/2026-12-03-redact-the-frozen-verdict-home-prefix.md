---
type: Decision
title: Redact the home prefix in one frozen verdict
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options: ["Redact prefix", "Exempt existing line"]
recommended: "Redact prefix"
answer: "Redact prefix"
---

Benjamin selected “Redact prefix”. His exception authorizes replacing only the private home prefix on
[line 2090 of the frozen verdicts](../../defaults-at-boundaries/VERDICTS.md#L2090) with `~`.

The SHA-256 of the file changed from `9f7686b16a8a0ead754a93a34f2730bd1b328b38d0d20ba341cdf64d9387c567`
to `6d063892915ed82a7cde5c3e432ae2748d699ed43edb631e918b3bb9c33cb738`. Replacing that prefix in the
committed bytes produced the edited file byte for byte. The seven other frozen logs matched their committed
bytes, and the freeze manifest differed only in the digest for this file.
