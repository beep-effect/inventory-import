# Our Shelf, their Location

North and South both use the label “Location 17”. Run one client mapping at a time against the same [stock vocabulary](../Stock.ttl), [projected observations](../Counts.ttl) and [query](counts.rq).

| Mapping | Client record | Confirmed shelf | Units returned |
| --- | --- | --- | --- |
| [North](North.ttl) | `https://north.example/location/17` | A1 | 6 |
| [North](North.ttl) | `https://north.example/location/18` | Unknown | Unbound |
| [South](South.ttl) | `https://south.example/location/17` | B2 | 11 |

## Two different claims

North uses “Location” for exactly what we call a shelf. Its mapping says so once for the two **classes**.

```turtle
north:Location owl:equivalentClass stock:Shelf .
```

North also confirmed that its location 17 and our shelf A1 are **one physical individual**. This second claim is what lets the reasoner carry the count across.

```turtle
<https://north.example/location/17> owl:sameAs <https://example.org/shelf/A1> .
```

The only asserted six is on A1. HermiT can now infer the following statement.

```turtle
<https://north.example/location/17> stock:unitsOnHand 6 .
```

North 18 is a shelf by class equivalence alone. Its count is unknown. South uses “Location” for rooms too, so [South.ttl](South.ttl) says only that every shelf is a location. South 17 is known to be a shelf because its own identity link points to B2.

## Reproduce the result

The [test](../../experiments/identity-ontology-as-projection/test/IdentityOntologyAsProjection.test.ts) runs two commands against a fresh host, waits for the projection, and snapshots the values read back from the store. This snapshot precedes any recount. The TypeScript runtime knows neither client's vocabulary. OWL inference runs separately over the exported facts.

From the repository root, with Java 17 and the repository's cached ROBOT 1.9.11 jar, run the following command. Change only `client=North` to `client=South` for the other mapping.

```sh
cd scratchpad/identity-ontology-as-projection
client=North
jar="${XDG_CACHE_HOME:-$HOME/.cache}/inventory-import/robot/v1.9.11/robot.jar"
out=$(mktemp -d)
java -jar "$jar" merge --input Stock.ttl --input Counts.ttl --input "clients/$client.ttl" \
  reason --reasoner HermiT --axiom-generators "classassertion propertyassertion" --include-indirect true \
  query --query clients/counts.rq "$out/counts.csv"
cat "$out/counts.csv"
```

For another client, supply a separate mapping with that client's own IRIs and confirmed links. Load only the selected client's mapping and the observations it may see. The example uses two synthetic observations and assumes access to both. Selecting a mapping does not enforce authorization.

Use identity only when both IRIs name exactly the same thing. All OWL facts transfer in both directions. A matching label, a shared number, or a room containing a shelf is insufficient. A conflicting current count on a linked location makes the graph inconsistent because the count is functional.
