---
type: Decision
title: "The reference is a line of its own under the sentence, the whole trace id"
date: 2026-11-29
state: answered
governs:
  - packages/foundation/ui-system/ui/src/ReferenceLine.component.tsx#ReferenceLine
reversal: "Print the first 8 characters only, or move the id into the sentence."
---

Question: how a person reads the reference of an "on our side" failure, in a toast and in an alert.

Answer: a line of its own under the sentence, "Reference" and the whole trace id (32 characters), as the Activity
page prints it for a failed confirm. "I chose; the agent recommended the same."

Rationale: one paste into the logs or into Activity's search finds it, and three screens add their own words after
the sentence, where an id inside it would sit mid-paragraph. Rejected: the first 8 characters, and the id inside the
sentence.
