---
name: derive-traversal-results
subject: "Owned code that builds one result from an input traversal starting with an empty collection, empty text, zero or another identity."
requirement: "Express the result with the most direct behavior-preserving pure transform, collection constructor or immutable fold. Use a sequential Effect or stream traversal when producing elements requires effects."
applicability: "Includes tests, tooling and delegated visitor callbacks. Preserve order, equality, duplicate and tie handling, early exit, resource lifetime and asymptotic cost. Exclude state whose purpose spans independent calls, such as caches, subscriptions and test recorders."
purpose: "Make the relationship between input and result visible and keep intermediate state local to the traversal."
---

For one output per row, use A.map. For keyed results, build entries and construct the record once. Repeatedly spreading a growing array inside a reducer can turn a linear traversal quadratic. A test exporter that records independent callbacks has a different lifetime.
