---
type: Goal
title: Inventory observability audit
description: Exercise inventory workflows and follow their traces, logs and metrics through Grafana, fix what the evidence exposes and repeat independent review on one pull request.
status: active
from: explorations/observability
carriedFrom: goals/rich-telemetry
---

# Inventory observability audit

Benjamin requested this goal on 2026-12-04. The [earlier goal](../rich-telemetry/PLAN.md) records which signals were tested and which collector observation was left open.

## Objective

Give an operator enough evidence to explain what happened to an import, where it spent time and why it succeeded or failed. Exercise the running app and compare the visible result with what its telemetry says.

## Non-goals

Unrelated application refactors and changes to inventory business rules.

## Constraints

- Deliver the project-level Grafana MCP setup first. Keep the configuration, evidence, fixes, regression coverage and final review in one pull request.
- Follow the [telemetry standard](../../docs/standards/config-and-logs.md) for attribute names, bounded metric labels, correlation, privacy and export.
- Use synthetic inventory data and keep credentials and raw payloads out of review evidence.

## Acceptance

- [x] Exercise each project registration with a real Grafana query. Record native discovery and native calls separately from direct launch tests in the [local proof](history/2026-12-04-local-proof.md).
- [x] Exercise the app with a browser and synthetic imports. Record what appeared on screen and the corresponding Tempo trace, Loki log and Prometheus metric queries, including the expected signal for failures.
- [x] Review the codebase's producers, propagation, exporters, operational queries and tests. Record findings with source or runtime evidence and the check that demonstrates each fix in the [review record](history/2026-12-04-review.md).
- [ ] Run targeted regression tests and the repository checks. Repeat independent review and fixes until reviewers report zero findings under the agreed scope. Record the revision reviewed.
- [ ] Submit the packet, implementation, proof and review together on the goal branch for a single pull request.
- [x] Open the provisioned dashboard in local Grafana and verify its [diagnostic queries](../../docs/observability-queries.md) against the exercised journeys.

## Decisions

The [observability exploration](../../explorations/observability/README.md) owns the decisions. The [plan](PLAN.md) tracks the work.
- [Run the audit now](../../explorations/observability/decisions/2026-12-04-audit-delivery.md)
- [Prove arrival in local Grafana](../../explorations/observability/decisions/2026-12-04-audit-proof.md)
- [Provide diagnostic queries and a dashboard](../../explorations/observability/decisions/2026-12-04-audit-dashboard.md)
- [Query every Grafana registration](../../explorations/observability/decisions/2026-12-04-audit-harness.md)
- [Exercise the full operator workflow](../../explorations/observability/decisions/2026-12-04-audit-journeys.md)
- [Include local model telemetry](../../explorations/observability/decisions/2026-12-04-audit-local-model.md)
- [Correct cumulative model metrics in the pinned exporter](../../explorations/observability/decisions/2026-12-05-audit-model-cumulative-metrics.md)
