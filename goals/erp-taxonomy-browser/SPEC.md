---
type: Goal
title: ERP taxonomy browser
description: A standalone Effect UI app for exploring the ratified ERP vocabulary through a searchable tree, term details and a navigable class graph.
status: active
from: explorations/erp-taxonomy-browser
---

# ERP taxonomy browser

## Objective

Deliver the reference app described in the [signed brief](../../explorations/erp-taxonomy-browser/BRIEF.md). The first vertical slice follows Party → Person → Back on real vocabulary data.

## Non-goals

Public hosting, permanent IRI publication, editing, operational records, translations and the deferred canvas controls are outside this goal.

## Constraints

Use the installed `effect/ui` browser host and a build-time public projection of the decoded canonical vocabulary. Read English labels and definitions from their source. Retain namespace, term kind, edge direction and the distinction between an OWL range and a vocabulary scheme target.

## Acceptance

- [ ] A coverage test compares the public index with every ratified local class, property, scheme and concept. The current baseline is 17 classes, 62 properties, nine schemes and 28 concepts. A projection test verifies Person’s two parents and the scheme target of membershipStatus. The index includes only public model fields.
- [ ] From the production app’s root, use the keyboard to find Party in the tree, open Graph, follow Person and return with Back. Confirm the URL, selection, focused graph and Details stay consistent after Back, Forward and reload. A copied link opens the same term and view in a fresh unsigned session.
- [ ] On Party, enable property connections and find the incoming recordOf edge from SourceRecord. Verify its direction, accessible text equivalent, pan, zoom and fit. Check a class with no children and a gist parent with the same label as a local class.
- [ ] Search for Administrator and open the admin value inside its scheme. Verify lookup by label, alias, term key, notation and IRI. Check a property’s domain and range, a scheme’s members, an empty search result and a missing term link.
- [ ] Inspect the production build in a browser at desktop and phone width, with keyboard navigation. Record the actual terms and relationships seen. The production entry opens without an ERP session or runtime taxonomy API. Run `bun run check`.

## Decisions

The [exploration](../../explorations/erp-taxonomy-browser/README.md) holds the decision files and [source research](../../explorations/erp-taxonomy-browser/research/01-folio-and-effect-ui.md). [Benjamin’s confirmation](../../explorations/erp-taxonomy-browser/decisions/2026-12-03-erp-browser-brief-matches.md) authorizes this goal’s scope.
