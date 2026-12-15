---
type: Decision
title: "Each vendor offer has its own node (decision 64)"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "One VendorItem per offer — Model each offer under gist:Offer with its own vendorName, vendorSku, unitPrice, leadTime, and isPreferred, allowing multiple offers from one supplier without inferring party identity from a name."
  - "Fields on the item — Keep supplier details directly on the crate, requiring another way to associate each price and lead time with the right supplier."
recommended: "One VendorItem per offer — Model each offer under gist:Offer with its own vendorName, vendorSku, unitPrice, leadTime, and isPreferred, allowing multiple offers from one supplier without inferring party identity from a name."
answer: "One VendorItem per offer — Model each offer under gist:Offer with its own vendorName, vendorSku, unitPrice, leadTime, and isPreferred, allowing multiple offers from one supplier without inferring party identity from a name."
decides: goals/catalog-and-shacl
---

# Each vendor offer has its own node (decision 64)

## Question

(Decision 64) The crate lists Acme Industrial at USD 3.35 and Tidewater Fasteners at USD 3.87 with 43 days of lead time. How should the ontology keep each supplier's terms together?

## Answer

Benjamin chose the recommended option. Represent each Vendor occurrence as a VendorItem under gist:Offer. Keep its name, optional vendor SKU, price, optional lead time and preference together. A supplier may make multiple offers. A name supplies no party identity.

## Rationale

The [crate sample](../../../apps/inventory/public/samples/items_messy.csv) associates USD 3.35 with Acme Industrial. The [stored read](../../../apps/inventory/test/server/Imports.slow.test.ts) associates USD 3.87 and 43 days with Tidewater Fasteners even though its vendor SKU is absent. Flattening both offers onto the crate would lose those associations without another grouping mechanism.

## How to reverse

Demonstrate that replacement paths keep each offer's values together, including two offers from the same supplier and an offer with no vendor SKU.
