---
type: Decision
title: "Refresh generated Oxlint overrides at workspace setup and manifest changes with LSP notification"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Generate at workspace setup and on relevant manifest changes, notifying the LSP"
  - "Explicit regeneration through a repository command only"
recommended: "Generate at workspace setup and on relevant manifest changes, notifying the LSP"
answer: "Generate at workspace setup and on relevant manifest changes, notifying the LSP"
---

# Refresh generated Oxlint overrides at workspace setup and manifest changes with LSP notification

## Question

With [the catalog-domain Oxlint override pilot](./2026-12-15-pilot-generated-oxlint-overrides-in-catalog-domain.md) approved, [report 03](../research/03-generated-override-trial.md) found that regenerating the package-local override and sending a configuration-change notification updates a running Oxlint language server without restarting it. When should generated overrides refresh?

## Answer

Generate at workspace setup and on relevant manifest changes, notifying the LSP. Benjamin chose; the agent recommended the same. Workspace setup and manifest changes trigger override regeneration and notify the running language server, and the pilot must prove that a live editor clears stale diagnostics and shows a single fresh diagnostic without restart.

## Rationale

Automatic regeneration plus LSP notification eliminates stale diagnostic windows after dependency or manifest renames while verifying live editor behavior as part of the pilot acceptance bar.

- **Rejected — Explicit regeneration through a repository command only:** Lower initial wiring cost, but leaves stale or missing diagnostics in running editors whenever manifests change until an engineer runs the command manually.

## How to reverse

Record a new decision switching override refresh to explicit manual command invocation only.
