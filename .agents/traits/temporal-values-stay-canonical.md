---
name: temporal-values-stay-canonical
subject: "Decoded instants, resolved civil days and elapsed intervals."
requirement: >-
  Carry and operate on the corresponding DateTime.Utc or Duration.Duration value until encoding.
applicability: >-
  Repository-owned TypeScript after interpretation. Allow raw inputs, transport formats, display formatting
  and clock samples at the boundaries that require them. A resolved civil day uses UTC midnight.
purpose: "Preserve units and the meaning of a calendar day throughout business logic."
---

A breach extracts epoch milliseconds from two decoded instants to decide which came first.

```ts
const expired = DateTime.toEpochMillis(deadline) <= DateTime.toEpochMillis(now)
```

The DateTime order expresses the same inclusive deadline.

```ts
const expired = DateTime.isLessThanOrEqualTo(deadline, now)
```
