---
type: Brief
title: Browse the ERP vocabulary
description: The reader journey, release boundary and proof for a standalone public Effect UI taxonomy browser.
---

# Browse the ERP vocabulary

## Problem

A reader who encounters “Party” needs to see what it means, which things are kinds of Party, and which records refer to one. Today those answers are split between a TypeScript vocabulary and its OWL and SKOS projections. A term link should open directly on the answer and work without an ERP account.

## Appetite

One standalone reference app, through a locally served production build. The first goal covers the whole ratified English vocabulary and ends when a reader can complete the journeys below. Public hosting is a later step. The [scope decision](decisions/2026-12-03-erp-browser-first-goal.md) sets the boundary.

## Sketch

The root opens a searchable ERP tree with sections for classes, properties and controlled vocabularies. A local class appears beneath its local parent, or at the root of the class section when it has none. Values appear beneath their schemes. Results show kind and match labels, aliases, keys, notations and IRIs. Select a result to open its context.

Select **Party**, then Entity Graph. Its immediate subclasses include **Person** and **Organization**. Follow Person and the graph and term URL move together. Details and Graph distinguish ERP Party from the external parent gist:Person. Keep gist outside the local tree. A referenced gist class can be distinguished by namespace even when its label matches an ERP class.

Go Back to Party and enable property connections. The incoming **SourceRecord → recordOf → Party** link has an explicit label and direction. Parents and children remain distinguishable from property edges. Pan, zoom and fit are available, and the same neighbors are reachable from a keyboard-accessible text list. Details and Graph links survive refresh and browser history.

Search **Administrator** and open the admin value in its member-role scheme. Details show the label, definition, aliases, identifier and kind where supplied, and link to relevant parents, domain, range, value scheme or scheme members. A scheme target comes from typed metadata and must retain that meaning. The graph is a class view.

## Rabbit holes

- Two terms can share a label. Selection, URL identity and graph endpoints use term identity. Gist context is limited to the subset declared in the vocabulary.
- The current kit has tabs and navigational primitives. Its internal tree helper rewrites view nodes. Accessible taxonomy tree behavior and graph layout still need implementation proof. Choose the simplest renderer that passes keyboard, text-equivalence, zoom and fit checks on actual terms.
- The public index is an explicit projection. Read canonical term fields at build time. Keep fixture records, author evidence and operational data out of its output.

## No-gos

The first goal excludes ontology editing, tenant records, a runtime taxonomy API, a separate card landing page, full-text definition search, the permanent namespace cutover, Spanish translation, a minimap, full screen and hand-positioned nodes.

## Map

First goal: `erp-taxonomy-browser`. Its first vertical slice is Party → Person → Back, through a production build loading a real generated vocabulary index.

| Part | Source or new work | Proof |
| --- | --- | --- |
| Public vocabulary index | [Canonical terms](../../packages/kernel/src/Terms.vocab.ts), [OWL and SKOS projection rules](../../packages/ontology/src/Project.rules.ts). NET-NEW public projection and build integration. | Compare coverage with the decoded source and verify the two parents of Person, the domain and range of recordOf, scheme membership and the membershipStatus scheme target. |
| Web app, tree, details and search | Installed Effect 4.2.0 browser host and kit. NET-NEW standalone workspace app, tree behavior, term routes and reader-facing details. [Local Effect trial](../documentation/research/09-a-trial-page-on-effect-ui.md) | From the root, find Party and Administrator. Follow a copied term URL in a fresh session. Show a useful missing-term state. |
| Class graph | [FOLIO interaction reference](research/01-folio-and-effect-ui.md). NET-NEW layout, typed edges, optional property connections, synchronized selection, keyboard links and viewport controls. | Follow both a subclass and a typed property connection. Verify Back, reload, keyboard traversal, and use at narrow width against the production build. |
| Later | Public URL and hosting after a hosting decision. Spanish when the [localization sidecars](../i18n/decisions/2026-12-03-term-labels-in-a-sidecar-per-language.md) are available. Permanent identifiers when the [ontology publication ruling](../erp-ontology/DECISIONS.md) is revisited. | Each has a separate acceptance condition. |
