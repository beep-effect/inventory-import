---
type: History
title: The ERP taxonomy browser in a local production build
description: Reader journeys checked with a keyboard in Chromium at desktop and phone widths.
---

# The first production build

Built with `bun run --cwd apps/taxonomy build` and opened with `bun run --cwd apps/taxonomy preview`. The ontology CLI decoded vocabulary 0.2.0 before it wrote the public JSON file used by Vite. Its coverage tests compare the complete set of local terms, selected gist terms, scheme memberships and public field names against the source.

- At 1440 × 900, Tab reached Party in the tree. Enter opened its details. The Entity Graph link opened a diagram with Person and Organization as subclasses. Enter on the Person relationship opened its graph. Back restored Party, Forward restored Person, and reload kept the selected term and Graph view. A fresh unsigned Chromium context opened the copied Person graph link. The gist:Person link opened its distinct external class.
- With Party selected, Property connections showed the dashed arrow from Source record through recordOf **into Party**. The connected terms also appeared as text links. Zoom reached 125%. Arrow-key and pointer panning moved the diagram, and Fit restored the initial view. On Source record, the contactAt and primaryContact edges returned to the focused node.
- Searching for Administrator selected Admin under Member role. Its details showed the admin notation and Administrator alias. Searching by the membershipStatus key put the exact property first and displayed Member as its domain and Membership status as its **value scheme**. A full IRI matched its term. A missing identifier and a query with no results each rendered a recovery action.
- At 390 × 844 in dark mode, a direct Admin link revealed the selected row in the tree and the term heading at the same time. The page measured 390 pixels wide. The Party hierarchy also fit the narrow viewport. The browser loaded documents, scripts, styles and fonts from the local build.
