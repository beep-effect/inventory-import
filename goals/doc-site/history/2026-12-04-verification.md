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
Benjamin authorized staging deployment after the integration pull request meets its remaining acceptance criteria, passes CI and lands. Benjamin selected `docs-staging.beep-effect.com` for staging. The environment variable and custom domain are to be configured after the pull request lands. Live verification is pending.
