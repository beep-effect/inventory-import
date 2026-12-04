---
type: History
title: Hosted verification
description: Verification evidence for the doc-site goal.
---

# Hosted verification

The full build emitted 1,226 public module pages and Markdown twins, 38 agent indexes, and 1,264 HTML pages total.
Oxigraph loaded the JSON-LD from every HTML page and found no blank nodes or dangling references.
[Hosted build and graph check](https://github.com/beep-effect/inventory-import/actions/runs/47406899243/job/145299993480)

The same run launched Chromium and started the preview server. The browser test stopped at a harness assertion before
opening the Role module. The revised test still needs hosted proof of the light, dark and 390 px views with JavaScript disabled.

## Deployment

The staging stack declares the public static Worker once `DOCS_PUBLIC_HOSTNAME` names a host in the
`beep-effect.com` zone. The staging workflow reads this value from its environment’s GitHub variable.
The setting awaits Benjamin's deployment authorization.
