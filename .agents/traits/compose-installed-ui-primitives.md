---
name: compose-installed-ui-primitives
subject: "A widget or visual component built in Inventory’s React feature code."
requirement: "Compose the installed @inventory/ui primitive or house component when it provides the interaction or presentation the feature needs."
applicability: "Handwritten React UI, including feature-specific wrappers. Plain semantic HTML for text, structure, and layout is fine. The kit's own wrappers on ui-sdk parts, the effect/ui docs app, and UI with no fitting kit component fall outside the rule."
purpose: "Give people the keyboard behavior, accessible semantics, and appearance already provided by the kit."
---

A feature that draws a tab strip from clickable spans and tracks the selected panel by hand duplicates the kit’s
`Tabs`, `TabsList`, `TabsTab`, and `TabsPanel`. Composing those parts lets the kit handle focus and arrow keys.

A colored span with pill styling around a review outcome duplicates `StatusPill`. Use the house component for that
outcome. A span around the quantity beside it can remain plain text.
