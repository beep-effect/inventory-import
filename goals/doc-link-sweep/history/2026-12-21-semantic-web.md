---
type: History
title: Follow a semantic web request from its schema to the driver contract
description: Two readers checked 67 items across the canonicalization, SHACL and SPARQL contracts and their support files.
---

# Follow a semantic web request from its schema to the driver contract

Both readers checked the [semantic web package](../../../packages/foundation/capability/semantic-web)
at `6446f51bbf`. All 11 files matched the inventory at `a04ec2c364`. The readers verified
the identifiers, source ranges and hashes for 67 items. They agreed on 46 missing directions
between 23 schemas and their encoded inputs.

The headers now lead to the three services. Each service links to the operations a driver
must provide. The SHACL report leads to the findings it contains and to the separate error
that prevents a report. The SPARQL fallback leads to the failure it returns for every query.

The readers differed on the metadata helper. One kept its description because it already
explains when validation runs. The other wanted a route to the validation code. I linked
the RDF constructor that the helper calls when the module loads.

The package's nine tests, lint and type check passed. Independent review of the edited
revision and the comparison after merge remain open.

The package inventory resolved 91 links locally. The workspace run stopped before
it could check the remaining link. I traced the import in
[the helper](../../../packages/foundation/capability/semantic-web/src/internal/serviceContractMetadata.ts)
through the [RDF export map](../../../packages/foundation/modeling/rdf/package.json)
to [makeSemanticSchemaMetadata](../../../packages/foundation/modeling/rdf/src/SemanticSchemaMetadata.ts).
The named export validates the input through makeSemanticSchemaMetadataResult and
throws on failure. The workspace resolver still needs to confirm the link.
