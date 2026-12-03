---
type: Research
title: FOLIO browse, tree and entity graph
description: The three reference views, their source files and the Effect UI browser entry points.
---

# From the landing page to a class graph

Benjamin supplied three screenshots on 2026-12-03. The first shows cards for top-level classes. Each card gives a label, an IRI, a definition, a direct subclass count and a link to details. A separate control opens the tree. The live page shows Actor / Player with six subclasses. [FOLIO browse](https://folio.openlegalstandard.org/taxonomy/browse)

The second shows an expandable tree beside Details and Entity Graph tabs. Search sits above the tree. Initially the details pane asks the reader to choose a class or property. The third shows Actor / Player selected in the tree and its six children in the graph. The focused class stays visible in both panes. The graph offers pan, zoom, full screen and a minimap. The first screenshot establishes a possible landing page. Benjamin explicitly requested the tree and the class graph.

| Local checkout under `~/YeeBois/references/ontology/` | Revision inspected | What it contains |
| --- | --- | --- |
| `FOLIO/` | `a8f0d29f8ee78e3bf358ffa5f69edba74c076240` | The legal vocabulary in [FOLIO.owl](https://github.com/alea-institute/FOLIO/blob/a8f0d29f8ee78e3bf358ffa5f69edba74c076240/FOLIO.owl). |
| `folio-api/` | `d91a8cbc3384c5c5952ba3668b71d6817607b85d` | The [tree template](https://github.com/alea-institute/folio-api/blob/d91a8cbc3384c5c5952ba3668b71d6817607b85d/folio_api/templates/jinja2/explore/tree.html), [tree behavior](https://github.com/alea-institute/folio-api/blob/d91a8cbc3384c5c5952ba3668b71d6817607b85d/folio_api/static/js/unified_tree.js) and [graph behavior](https://github.com/alea-institute/folio-api/blob/d91a8cbc3384c5c5952ba3668b71d6817607b85d/folio_api/static/js/entity_graph.js). |

The [taxonomy routes](https://github.com/alea-institute/folio-api/blob/d91a8cbc3384c5c5952ba3668b71d6817607b85d/folio_api/routes/taxonomy.py) supply roots, children, paths and search. The [explorer routes](https://github.com/alea-institute/folio-api/blob/d91a8cbc3384c5c5952ba3668b71d6817607b85d/folio_api/routes/explore.py) serve the tree shell and the focused entity graph. These are reference interactions. The ERP vocabulary has its own [OWL export](../../../packages/ontology/generated/inventory.owl.ttl) and [SKOS export](../../../packages/ontology/generated/inventory.skos.ttl).

## Where the Effect web host lives

In the local Effect checkout at `65be681ff7dc75d6a8b33edb3e9d6bc3f7971314`, `packages/ui/` holds the native host, terminal host and devtools. The browser implementation lives under `packages/effect/src/ui/html/`, including `BrowserHost.ts` and `BrowserRouter.ts`. The examples under `examples/ui/routing/` and `examples/ui/web-components/` demonstrate URL navigation and third-party component integration respectively. Whether the graph needs an external renderer is open.

The repository already has a [trial of Effect UI](../../documentation/research/09-a-trial-page-on-effect-ui.md) and a [goal for a public static API reference](../../../goals/doc-site/SPEC.md). Its signed scope specifies static module pages without client scripts. An interactive taxonomy surface needs an explicit home. The existing [ontology decision log](../../erp-ontology/DECISIONS.md) also reserves the choice of a permanent namespace until publication. Sharing a browser URL and publishing term IRIs are separate decisions.

## What a reader can follow today

At repository revision `20198524d`, vocabulary version 0.2.0 declares 17 local OWL classes, 34 object properties, 28 datatype properties, nine SKOS schemes and 28 concepts. It also selects 12 gist classes. The [typed vocabulary](../../../packages/kernel/src/Terms.vocab.ts) holds the source records. The [projector](../../../packages/ontology/src/Project.rules.ts) writes the OWL and SKOS files. The larger [research term index](../../erp-ontology/research/13-term-index.md) includes proposed terms.

- **Multiple parents.** `Person` is a subclass of both local `Party` and external `gist:Person`. A single term can therefore have two paths. Both lead to the same IRI.
- **Typed relationships.** `SourceRecord` has the object property `recordOf` with range `Party`. A reader following that edge should be able to distinguish it from “is a subclass of.”
- **Controlled values.** Viewer, editor and admin belong to the member-role scheme. Scheme membership and class inheritance have different meanings. All 28 concepts are top concepts of their schemes, with no asserted broader-concept edges.
- **Field provenance.** The source vocabulary records a scheme target for `membershipStatus`. The OWL projector omits a class range for this property. A browser showing that target needs to identify it as vocabulary metadata.

The standing ontology rulings include decisions 2, 12, 17 and 41 in [the ERP decision log](../../erp-ontology/DECISIONS.md). They govern the source, identity and category parents, SKOS use, and the role individuals.
