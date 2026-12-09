---
name: schema-owns-its-views-and-presets
subject: "A named alternate representation or complete preset of a repository-owned schema."
requirement: >-
  Expose it on the schema under its meaning, such as Row.FromJson or State.empty, preserving wire validation, field defaults and value freshness.
applicability: >-
  Maintained source and tests. Exclude scenario fixtures, request-specific choices and generic schema parameters.
purpose: "Callers express the representation or starting state directly."
---
