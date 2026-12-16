---
type: History
title: Hosted verification
description: Verification evidence for the doc-site goal.
---

# Hosted verification

The full build emitted 1,226 public module pages and Markdown twins, 38 agent indexes, and 1,264 HTML pages total.
Oxigraph loaded the JSON-LD from every HTML page and found no blank nodes or dangling references.
[Hosted build and graph check](https://github.com/beep-effect/inventory-import/actions/runs/47406899243/job/145299993480)

A later hosted run passed both reference tests and uploaded the screenshots. With JavaScript disabled,
Chromium read the Role module heading and followed the on-page link to the `hasRole` declaration in light
and dark at 1,320 px and in light at 390 px. The test compared the document width to each viewport.
[Hosted Chromium and graph tests](https://github.com/beep-effect/inventory-import/actions/runs/47433516489/job/145393116559)

## Deployment

The staging stack declares the public static Worker once `DOCS_PUBLIC_HOSTNAME` names a host in the
`beep-effect.com` zone. The staging workflow reads this value from its environment’s GitHub variable.

After #1087 landed, Benjamin authorized the staging hostname. The staging environment’s
`DOCS_PUBLIC_HOSTNAME` was set to `docs-staging.beep-effect.com` and read back from GitHub.
The hostname did not resolve at that point.

The security audit owns the isolated staging cutover. Its outstanding evidence covers D1 and Durable Object
continuity and adoption of Alchemy state. The staging deployment flag remains unset. After the cutover,
verify a successful staging deployment and fetch the public index and a module page.

[Staging cutover plan](https://github.com/beep-effect/inventory-import/blob/96a00c8d07f6e34cf888e242d1fe7c52ee5bd376/goals/security-audit/PLAN.md#staging-cutover) · [Skipped staging job](https://github.com/beep-effect/inventory-import/actions/runs/47514179171/job/145655903633)
