---
type: Decision
title: Inventory and Grafana use trusted HTTPS locally
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - Trusted HTTPS
  - HTTP on 1355
recommended: Trusted HTTPS
answer: Trusted HTTPS
---

# Inventory and Grafana use trusted HTTPS locally

## Question

Which browser origin should be the default when another project already has an HTTP route on port 1355?

## Answer

Benjamin chose “Trusted HTTPS.” Verify certificate trust and Secure cookies at the published origin, and prove existing routes continue serving through workstation setup and teardown.

## Rationale

HTTP on 1355 reuses the existing convention, but it would give sign-in tests that require Secure cookies a different path. Trusted HTTPS may require one-time workstation setup.

## How to reverse

Change the local origin policy and document how developers move their origin-bound credentials.
