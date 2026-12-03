---
type: Exploration
title: Architectural boundaries
description: Which workspace import boundaries Oxlint can express and which need the repository's dependency checks.
status: active
stage: research
next: Compare scoped Oxlint rules with the allowed and forbidden imports in the boundary law's tests.
---

# Architectural boundaries

Can a developer see a forbidden dependency at the import line while the repository keeps one authoritative description of which packages may depend on which? The [first trial](research/01-scoped-imports.md) establishes what native Oxlint configuration catches.

The next experiment is to take a domain importing another context's domain and a Worker allowed to import both. Run both through the current law and a candidate Oxlint configuration. Repeat after renaming a package and after spelling the dependency as a relative path. Record which diagnostics change and what policy had to be edited twice.

Before proposing a goal, identify the check that should own each boundary, the examples that prove it, and how the same result reaches an editor and CI. If native rules miss a required case, compare keeping the existing law with the cost of adding a resolver-aware tool.

## Trail

- 2026-12-03 — Opened the packet and tried a file-scoped import restriction with the repository's pinned Oxlint.
