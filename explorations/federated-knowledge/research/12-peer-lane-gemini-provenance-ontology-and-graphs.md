---
type: Research
title: "Peer lane 12, Gemini 4 Neon: provenance, typed schemas, ontology and graph engines"
description: "Source-code audit of 12 provenance, ontology, and graph repositories against the federated-knowledge architecture, entity model, taxonomy, and Role A/B hard gates."
---

# Peer lane 12, Gemini 4 Neon: provenance, typed schemas, ontology and graph engines

## 1. Verdict

Deploy zero of the 12 audited repositories in Role A (Cloudflare Workers, Effect v4, `@alchemy.run/domain`, D1,
Durable Objects, PostgreSQL Better Auth) or as a default Role B coding-agent sidecar. None fits the Workers/DO
runtime, and none enforces passkey-signed human rulings (`D16`), server-assigned authorship labels (`D11`), or our
open-ended `Changed`/`Refuted` bitemporal fold (`D09`). Six repositories earn `Port pattern` for Role A
(`trustgraph`, `dkg`, `semantica`, `typedb`, `edgequake`, `cognee`) and six earn `Leave / Anti-pattern` due to
license traps (`FalkorDB` SSPL-1.0/AGPL-3.0-only, `neo4j` GPL-3.0-or-later, `GraphRAG-SDK` transitive FalkorDB
lock-in), hosted NAMS opacity plus a non-production disclaimer (`neo4j-labs--agent-memory`), or monolithic Python
stacks (`neo4j-graphrag-python`, `ApeRAG`). No source finding justifies reversing `D01`-`D32`; five non-reversing
Goal 1-3 refinements and five Plane 0-5 blueprints transfer cleanly from verified code.

## 2. Cluster census and Role A / Role B scorecard

This census inspects every `LICENSE`, manifest, and storage backend directly in the local checkout. Role A hard
gates require an OSI non-copyleft-trap license, source-buildable self-hostability, Workers/D1/DO or clean HTTP/MCP
fit, and zero external LLM-mutated authority over accepted claims. Role B evaluates operator and coding-agent dev
tooling without leaking heavy sidecars or license traps into product runtime.

| Project (@sha) | Verified license | Runtime / stack | Data & storage model | Role A verdict | Role B verdict | Why |
| --- | --- | --- | --- | --- | --- | --- |
| `trustgraph` (`@c999ac2b`) | Apache-2.0 (`LICENSE:2-4`) | Python >=3.10 microservices, Pulsar/Kafka/RabbitMQ, FastMCP (`trustgraph-base/pyproject.toml:11-22`, `trustgraph-mcp/pyproject.toml:11-15`) | RDF + RDF-star quoted triples + named graphs over Cassandra only (`storage/triples/cassandra/write.py`), Qdrant/Milvus vectors, MinIO blobs | `Port pattern` | `Leave / Anti-pattern` | Strongest three-named-graph PROV-O, RDF-star containment, and SHACL-AF query policy donor; Cassandra/Pulsar/Qdrant mesh is too heavy for Role A or Role B. |
| `dkg` (`@60d72f93b`) | Apache-2.0 (`LICENSE:1-3`) | TypeScript/Node 22 pnpm monorepo (`package.json:3-10`) + Rust semantic runtime (`rust/Cargo.toml`), libp2p, stdio MCP | RDF/SPARQL over Oxigraph/Blazegraph (`packages/storage/src/adapters/`), WM/SWM/VM layers, EVM chain anchoring | `Port pattern` | `Leave / Anti-pattern` | Only TS-native donor: hardened RFC 8785 JCS, RDFC-1.0, sealed-once envelopes, public/private Merkle roots; Node+`node:sqlite`+Oxigraph+chain daemon fails Workers fit and MCP recall is lexical-only. |
| `semantica` (`@fef1bd31`) | MIT (`LICENSE:1`, `pyproject.toml:10`, `package.json:15`) | Python 3.11-3.13 (`pyproject.toml:15`), optional FastAPI explorer and stdio JSON-RPC MCP (`semantica_mcp/mcp/server.py`) | In-memory / pluggable graph (Neo4j, AGE, FalkorDB, Neptune), RDF triple stores, vector stores, SQLite/PG provenance | `Port pattern` | `Leave / Anti-pattern` | Useful length-prefixed digest versioning (`checksum_version`), PROV-O versioning-vs-derivation split, and truth-maintenance snapshot filter; default `VOTING` conflict resolver and prose decisions fail authority rules. |
| `typedb` (`@9a82d4ebd`) | MPL-2.0 (`LICENSE:1`, `README.md:214-215`) | Rust 2024 server (`Cargo.toml:5`, `VERSION` 3.15.0), Tonic gRPC + Axum HTTP (`server/lib.rs:308-401`) | Polymorphic Entity/Relation/Attribute/Role store with MVCC over RocksDB (`storage/storage.rs:45,88-96`) | `Port pattern` | `Leave / Anti-pattern` | Verified OSI weak file-level copyleft (not AGPL); best typed n-ary relator, role specialization, and write-type-check model; standalone RocksDB server cannot run in Workers/D1/DO and has no MCP or signing ledger. |
| `cognee` (`@351fc3274`) | Apache-2.0 (`LICENSE:1-3`, `pyproject.toml:14`) | Python 3.10-3.14 (`pyproject.toml:4,12` v1.6.12), FastAPI + FastMCP 3 (`cognee-mcp/pyproject.toml:3,18`) | Poly-store: Ladybug/Kuzu, Neo4j, or non-production `postgres_demo` graph (`postgres_demo/adapter.py:3-6`), LanceDB/pgvector, SQLAlchemy | `Port pattern` | `Leave / Anti-pattern` | Port `DataPoint` `identity_fields`/`ontology_uri`, per-item rollback ledger, and HMAC chain anchors; `postgres_demo` is explicitly demo-only and `cognee-mcp` drags `torch`/`torchvision`/`neo4j` into Role B. |
| `edgequake` (`@139f492f`) | Apache-2.0 (`LICENSE:1-3`, `edgequake/Cargo.toml:127`) | Rust Axum + Tokio + sqlx (`edgequake/Cargo.toml:64-95`), Streamable HTTP MCP with OAuth metadata (`mcp/mod.rs:1-13`) | PostgreSQL default (pgvector + Apache AGE via `age_csv_loader.rs`), optional SQLite, Neo4j, Qdrant (`Cargo.toml:64-75`) | `Port pattern` | `Leave / Anti-pattern` | Port 3-layer PG RLS isolation, fail-closed serving fence, batched BFS hops, chunk-floor token budget, and catalog-bound citation verification; reject best-effort `PostgresLineageSink` and Rust sidecar ops. |
| `neo4j-labs--agent-memory` (`@ee64edf`) | Apache-2.0 (`LICENSE:1-3`, `pyproject.toml:6`, `typescript/package.json:6`) | Python >=3.11 (`v0.8.0`) over Neo4j Bolt, plus Workers-safe TS SDK (`v0.6.0`) targeting hosted NAMS (`typescript/README.md:125`) | Neo4j Labeled Property Graph: short-term, long-term, reasoning traces, `OntologyVersion`, `MemoryReadAudit` (`graph/schema.py:103-133`) | `Leave / Anti-pattern` | `Leave / Anti-pattern` | Explicit non-production disclaimer (`LABS_DISCLAIMER.txt:9`), TS SDK points to opaque hosted NAMS (`memory.neo4jlabs.com`), self-host binds to GPL/commercial Neo4j, and LLM judge auto-reverses decisions (`distillation.py:510-544`). |
| `neo4j` (`@2994b43b44f`) | GPL-3.0-or-later or Commercial (`LICENSE.txt:1-3`, `pom.xml:21-34`) | Java 21 / Maven (`README.asciidoc:25,37`, `pom.xml:7` v2026.10.0) | Native Labeled Property Graph DB with Cypher, ACID transactions, vector/text indexes | `Leave / Anti-pattern` | `Leave / Anti-pattern` | Hard license fail for Role A (strong copyleft GPL-3.0 unless commercially licensed) and heavy JVM server incompatible with Workers/D1/DO and local dev tooling. |
| `neo4j-graphrag-python` (`@8d06fac`) | Apache-2.0 + marked PSF-2.0 (`LICENSE.txt:1-6`, `pyproject.toml:23`) | Python 3.10-3.14 (`pyproject.toml:18,25` v1.24.0), Neo4j Bolt driver (`neo4j>=6.3.1`) | Pydantic `GraphSchema` (`components/schema.py:480`), LLM extraction pipeline writing to Neo4j or Parquet (`kg_writer.py:190,341`) | `Leave / Anti-pattern` | `Leave / Anti-pattern` | Python wrapper coupled to GPL/commercial Neo4j; LLM extraction mutates graph directly without evidence spans, bitemporal fold, or signed rulings; ships no MCP server. |
| `FalkorDB` (`@fb66dab9`) | Dual: SSPL-1.0 OR AGPL-3.0-only (`LICENSE:1-6`, `Cargo.toml:29`) | Rust 2024 (`falkordb-rs`) + C native deps as Valkey/Redis module (`Cargo.toml:25-51`) | Sparse-matrix linear-algebra Property Graph queried via openCypher (`README.md:41-45`) | `Leave / Anti-pattern` | `Leave / Anti-pattern` | Hard license fail: SSPL-1.0 is non-OSI and AGPL-3.0-only is a network copyleft trap; Valkey/Redis module also fails Workers/D1/DO fit. |
| `GraphRAG-SDK` (`@7cadc91`) | Apache-2.0 (`LICENSE:2-4`, `graphrag_sdk/pyproject.toml:11`) | Python >=3.10 (`v1.7.1`), GLiNER + HNSW + FastMCP (`pyproject.toml:34-70`) | FalkorDB-backed property graph (`falkordb[hiredis]>=1.8.0` hard dep at `pyproject.toml:38`, `docker-compose.yml:5`) | `Leave / Anti-pattern` | `Leave / Anti-pattern` | Transitive license trap: hard runtime lock-in to SSPL-1.0/AGPL-3.0-only FalkorDB plus optional AGPL-3.0 `pymupdf` (`pyproject.toml:63-65`); only its zero-LLM table-header snippet (`evidence.py:65-88`) is worth noting. |
| `ApeRAG` (`@8668010b`) | Apache-2.0 (`LICENSE:2-4`) | Python 3.11-3.12 (`pyproject.toml:5`), FastAPI, Celery, Beat, Flower, Next.js UI, FastMCP (`docker-compose.yml:38-180`) | Postgres/pgvector + Qdrant + Elasticsearch + Redis + optional Neo4j/Nebula + forked LightRAG (`lightrag/kg/pg_ops_sync_graph_storage.py`) | `Leave / Anti-pattern` | `Leave / Anti-pattern` | Heavy 7-container stack relying on LLM-extracted LightRAG entities and prose summaries; zero cryptographic provenance, bitemporal versioning, or Workers/DO compatibility. |

Relative to the earlier `beep-effect` baselines (`docs/agent-memory-infra/00-recommendation.md`,
`trustgraph-clone.md`, `origintrail-clone.md`, `cognee-clone.md`), all Role A verdicts match, and three fresh
checkout changes update those reads. First, `trustgraph@c999ac2b` dropped FalkorDB/Neo4j triple-store adapters
and now persists triples in Cassandra only, with append-only versioned quads and SHACL-AF query policies.
Second, `dkg@60d72f93b` advanced to `v10.1.4` (`mainnet-gnosis` default, hardened JCS, W3C RDFC-1.0,
`packages/okf`, and a Rust semantic runtime). Third, `cognee@351fc3274` (`v1.6.12`) renamed its Postgres graph
adapter to `postgres_demo` and marked it non-production, overturning `beep-effect`'s earlier "all-Postgres" praise
and reinforcing `Leave / Anti-pattern` for Role B in `inventory-import`.

## 3. Deep source dives

Each deep dive compares verified source code against four parts of `explorations/federated-knowledge`: our JCS
SHA-256 ruling digest signed by a passkey touch (`D16`, [design/01-architecture.md](../design/01-architecture.md)),
our support set with server-assigned authorship labels (`D11`,
[design/04-entity-model-and-data-dictionary.md](../design/04-entity-model-and-data-dictionary.md)), our deferred
PROV-O/SKOS exports ([design/05-taxonomy-and-words.md](../design/05-taxonomy-and-words.md)), and our
`@alchemy.run/domain` single-DO commits feeding rebuildable D1 projections (`VersionRows`, `ProposalRows`,
`atLeast`).

### 3.1 TrustGraph (`trustgraph@c999ac2b`)

- **Three named graphs and RDF-star containment.**
  `trustgraph@c999ac2b:trustgraph-base/trustgraph/provenance/namespaces.py:144-146` separates core facts
  (`GRAPH_DEFAULT = ""`), extraction provenance (`GRAPH_SOURCE = "urn:graph:source"`), and query-time
  explainability (`GRAPH_RETRIEVAL = "urn:graph:retrieval"`). Instead of per-triple reification,
  `trustgraph@c999ac2b:trustgraph-base/trustgraph/provenance/triples.py:283-361` builds one `tg:Subgraph` per
  chunk and links extracted facts via RDF-star quoted triples (`Term(type=TRIPLE, triple=extracted_triple)` in
  `trustgraph@c999ac2b:trustgraph-base/trustgraph/schema/core/primitives.py:7,41`) using `tg:contains` (`:326-333`),
  then attaches `prov:wasDerivedFrom`, `prov:wasGeneratedBy`, `prov:Activity`, `prov:used`, and `prov:Agent`
  (`:336-360`).
- **Query-time explainability and bounded GraphRAG.**
  `trustgraph@c999ac2b:trustgraph-flow/trustgraph/retrieval/graph_rag/graph_rag.py:66-70` exposes explicit bounds
  (`entity_limit=50`, `triple_limit=30`, `max_path_length=2`, `edge_limit=25`, `max_reranker_input=350`) and
  streams PROV-O trace stages (`Question -> Grounding -> Exploration -> Focus -> Synthesis`) into `GRAPH_RETRIEVAL`
  (`:99-306`), recording cross-encoder `tg:score` on `tg:EdgeSelection` nodes
  (`trustgraph@c999ac2b:trustgraph-base/trustgraph/provenance/triples.py:508-594`). `trace_source_documents`
  (`graph_rag.py:319-421`) resolves quoted edges back to source documents across at most four `prov:wasDerivedFrom`
  hops inside `GRAPH_SOURCE`.
- **Append-only Cassandra versioning, ontology subsetting, and SHACL-AF policy gate.** Unlike the older
  `beep-effect` clone, `trustgraph@c999ac2b` ships only Cassandra under
  `trustgraph-flow/trustgraph/storage/triples/`, using `quads_by_entity` with `version DESC` clustering and
  `is_deleted` tombstones
  (`trustgraph@c999ac2b:trustgraph-flow/trustgraph/direct/cassandra_kg.py:23-114`), paired with `version-bump`,
  `version-label`, `revert`, and `diff` operations
  (`trustgraph@c999ac2b:trustgraph-base/trustgraph/schema/triples.py:44-80`).
  `trustgraph@c999ac2b:trustgraph-flow/trustgraph/ontology/service.py:96-200` parses JSON-LD OWL ontologies with
  `rdflib` and embeds classes/properties to pick a top-k subset for extraction. On the read path,
  `trustgraph@c999ac2b:trustgraph-flow/trustgraph/policy/triples/service.py:5-11,107-121` enforces fail-closed
  SHACL-AF filtering: when policies exist and `user_context` is missing, the query returns a
  `policy-enforcement-error`.
- **Contrast with `federated-knowledge`.** TrustGraph has no passkey or cryptographic ruling digest (`D16`), no
  independent-vs-self-sourced authorship separation (`D11`), no bitemporal `validFrom`/`recordedAt` split (`D09`),
  and no human acceptance gate before LLM-extracted triples enter `GRAPH_DEFAULT`. Its `tg:score` is a retrieval
  reranker float, not claim trust. Its three-named-graph PROV-O split and RDF-star containment remain the strongest
  blueprint when our Plane 2/5 PROV-O export gate opens
  ([design/05-taxonomy-and-words.md](../design/05-taxonomy-and-words.md)).

### 3.2 OriginTrail DKG (`dkg@60d72f93b`)

- **Hardened TypeScript RFC 8785 JCS and W3C RDFC-1.0.**
  `dkg@60d72f93b:packages/core/src/canonical-json.ts:18-191,262-310` implements RFC 8785 JCS and strict parsing
  (`parseJsonStrict`, `parseCanonicalJson`) with hard ceilings (`MAX_CANONICAL_JSON_BYTES = 8 MiB`,
  `MAX_CANONICAL_JSON_DEPTH = 64`), rejecting non-finite numbers, cycles, sparse arrays, non-plain prototypes,
  UTF-8 BOMs, duplicate keys, and unpaired UTF-16 surrogates. For RDF graphs,
  `dkg@60d72f93b:packages/core/src/crypto/canonicalize.ts:12-47` uses W3C `RDFC-1.0` with an explicit
  `maxWorkFactor: 1` guard to block blank-node isomorphism DoS attacks.
- **Sealed-once knowledge-asset envelopes, UALs, and Merkle proofs.**
  `dkg@60d72f93b:packages/core/src/assertion-seal.ts:1-22,39-99` enforces an invariant directly applicable to our
  envelope design: the cryptographic seal (`assertionMerkleRoot`, EIP-712 `authorAttestationR`/`VS`,
  `assertedAtChainId`, `reservedKaId`) writes once at finalize into `_meta` and never re-derives at publish time as
  the assertion moves `WM -> SWM -> VM`. `dkg@60d72f93b:packages/core/src/ka-ual-identity.ts:19-113` defines
  rootless UALs (`did:dkg:<chain>/<author>/<number>`) packing a 160-bit author address and 96-bit counter into
  `uint256`, normalizing case on build while requiring strict lowercase on parse.
  `dkg@60d72f93b:packages/core/src/crypto/v10-merkle.ts:29-156` sorts and deduplicates leaves lexicographically,
  hashes pairs with `keccak256`, and combines public and private sub-roots via
  `V10MerkleTree.computeKARoot(publicRoot, privateRoot)` (`:141-149`) for selective disclosure.
  `dkg@60d72f93b:packages/core/src/ka-bundle-v1.ts:12-95,146-180` frames `projectionBytes` and `sealBytes` with
  64-bit big-endian lengths and domain-separated SHA-256 prefixes (`"dkg-ka-projection-v1\n"`,
  `"dkg-ka-transfer-v1\n"`). `dkg@60d72f93b:packages/publisher/src/assertion-lifecycle-record.ts:16-80` reads
  strict typed lifecycle reservations and rejects case-alias ambiguity with `KA_WM_LIFECYCLE_CORRUPT`.
- **Contrast with `federated-knowledge`.** DKG's `canonical-json.ts` transfers directly to our Goal 1
  `Digest.rules.ts` ([design/02-domain-design.md](../design/02-domain-design.md)). However, DKG signs with a hot
  agent wallet key rather than a hardware-verified human passkey touch (`D16`), so it proves agent authorship, not
  human governance on a shared workstation. Its runtime (`Node 22` + `node:sqlite` + libp2p + Oxigraph/Blazegraph +
  EVM gas/TRAC for VM finality) cannot run inside Cloudflare Workers/DO, and its `WM -> SWM -> VM` lifecycle has no
  bitemporal `validFrom`/`recordedAt` fold (`D09`) or machine-checked repository probes (`D12`).

### 3.3 Semantica (`semantica@fef1bd31`)

- **Versioned injective provenance digests and PROV-O tombstone ledger.**
  `semantica@fef1bd31:semantica/provenance/integrity.py:28-69,136-185` documents a real v1 hash-collision bug
  (field concatenation without delimiters allowed boundary shifts) and fixes it in v2 with a header
  (`b"prov-v2\x00"`), typed tags (`_TAG_SCALAR`, `_TAG_LIST`, `_TAG_NULL`), 4-byte length prefixes, and a per-row
  `checksum_version` column so historical rows keep verifying on upgrade.
  `semantica@fef1bd31:semantica/provenance/schemas.py:85-174` separates `previous_version_id` (correction of the
  same fact) from `derived_from_id` (`prov:wasDerivedFrom` across sources), types `agent_type`
  (`person | software_agent | organization`), `is_automated`, and `role` (`prov:hadRole`), and records
  non-destructive `invalidated*` tombstones (`semantica/provenance/manager.py:1088-1160`) chained by
  `(sequence_id, previous_checksum)` and checked by `verify_chain(expected_count, expected_head)` (`:1506-1559`).
- **Snapshot-pinned truth maintenance for governed reads.**
  `semantica@fef1bd31:semantica/context/truth_maintenance_filter.py:31-165` validates cached retrieved contexts
  against an immutable `TruthMaintenanceSnapshot`, verifying both `required_facts.issubset(snapshot.facts)` and
  `required_supports.issubset(active_ids)` (`:159-164`), then closes the retrieval TOCTOU window via
  `assert_current(snapshot)` (`:114-128`), which raises `ProcessingError` if the session version moved.
- **Severe authority and bitemporal flaws.**
  `semantica@fef1bd31:semantica/conflicts/conflict_resolver.py:102-112,156-158` defaults to
  `ResolutionStrategy.VOTING` (majority frequency count across sources), directly violating our `D11`
  anti-echo-chamber rule ("3 sessions, 1 source"). `semantica@fef1bd31:semantica/kg/temporal_model.py:27-58`
  defines `BiTemporalFact`, yet line 56 falls back missing `recorded_at` to `valid_from`, silently collapsing
  system time into valid time. `semantica@fef1bd31:semantica/context/decision_models.py:87-103` stores
  unconstrained prose (`scenario`, `reasoning`, `outcome`) plus a scalar `confidence` float (violating `D10`), and
  `semantica@fef1bd31:semantica/context/decision_recorder.py:120-131` catches and logs evaluator exceptions while
  still recording the decision. Even `semantica@fef1bd31:semantica/context/causal_analyzer.py:150-151` shows
  validation drift (`if not (1 <= max_depth <= 100): raise ValueError("max_depth must be between 1 and 20")`).
- **Contrast with `federated-knowledge`.** Semantica shows why our strict Effect Schema `WorkItem` aggregate,
  mandatory two-clock reads, closed `Reason` catalog (`D10`), and human-signed rulings (`D16`) beat unconstrained
  context-graph libraries. Only its `checksum_version` + domain-separated framing, `previous_version_id` vs
  `derived_from_id` PROV-O split, and `TruthMaintenanceContextFilter` snapshot check transfer cleanly.

### 3.4 TypeDB (`typedb@9a82d4ebd`)

- **License clarity and runtime architecture.** Unlike AGPL/SSPL graph engines, TypeDB 3.15.0
  (`typedb@9a82d4ebd:VERSION:1`) ships under the OSI-approved **MPL-2.0** (`typedb@9a82d4ebd:LICENSE:1`,
  `README.md:214-215`), a file-level weak copyleft license with no AGPL/SSPL network clause. It is a Rust 2024
  standalone server (`Cargo.toml:5`) running MVCC snapshots over RocksDB
  (`typedb@9a82d4ebd:storage/storage.rs:45,88-96`, `storage/Cargo.toml:54`) behind Tonic gRPC and Axum HTTP
  (`typedb@9a82d4ebd:server/lib.rs:308-401`).
- **Polymorphic Entity/Relation/Attribute/Role schema and static write checks.** TypeDB replaces binary
  property-graph edges with four disjoint meta-categories: `EntityType` (`concept/type_/entity_type.rs:54-150`),
  `RelationType` (`concept/type_/relation_type.rs:55-160`), `AttributeType`, and `RoleType`
  (`concept/type_/role_type.rs:52-150`). Relations declare n-ary `Relates` capabilities
  (`concept/type_/relates.rs:37-160`) with `@abstract`, `@distinct`, `@card(min..max)`
  (`DEFAULT_UNORDERED_CARDINALITY = 0..1`, `DEFAULT_ORDERED_CARDINALITY = 0..`), and role specialization
  (`set_specialise`, `:82-91`). Types declare `Plays` capabilities (`concept/type_/plays.rs:35-99`). At compile
  time, `typedb@9a82d4ebd:compiler/annotation/write_type_check.rs:30-160` validates `Has` and `Links` write
  combinations against declared schema capabilities, using three explicit inference modes in
  `typedb@9a82d4ebd:compiler/annotation/type_inference.rs:20-24` (`ConcreteSubtypesOnly` for queries,
  `IncludeAbstractSubtypes` for schema functions, `ExactAndExplicit` for writes). In TypeDB 3, schema-defined
  `Function` blocks (`typedb@9a82d4ebd:function/function.rs:13-43`) replace legacy inference rules for composable
  read-time derivation.
- **Contrast with `federated-knowledge`.** TypeDB cannot run inside Cloudflare Workers/D1/DO and would create a
  second stateful authority beside our `WorkItem` Durable Object. Its value is conceptual for Planes 2-5 and
  `explorations/erp-ontology`: our pilot already encodes closed sum types in Effect Schema (`Reason`, `Correction`,
  `Pointer`), and when the schema expands to multi-party endorsements, delegated rulings, or alternative support
  sets, TypeDB's first-class n-ary relators and `ExactAndExplicit` write checking match UFO/OntoClean discipline
  far better than ad-hoc property-graph edges.

### 3.5 EdgeQuake (`edgequake@139f492f`)

- **Three-layer fail-closed tenant isolation and serving fence.** EdgeQuake is an Apache-2.0 (`LICENSE:1-3`,
  `edgequake/Cargo.toml:127`) Rust Axum/Tokio/sqlx LightRAG-inspired server defaulting to PostgreSQL (pgvector +
  Apache AGE via `age_csv_loader.rs`) with optional `sqlite`, `neo4j`, and `qdrant` features (`Cargo.toml:64-75`)
  and a Streamable HTTP MCP gateway with OAuth resource metadata
  (`edgequake/crates/edgequake-api/src/mcp/mod.rs:1-13`).
  `edgequake@139f492f:edgequake/crates/edgequake-api/src/services/tenant_isolation.rs:1-28,118-169` enforces three
  isolation layers: handler filters, JWT/membership auth binding, and PostgreSQL `FORCE RLS` via transaction-local
  GUCs (`is_local=true`), forbidding autocommit RLS connections and failing closed when tenant scope is missing
  (`:137-142`). For asynchronous projections,
  `edgequake@139f492f:edgequake/crates/edgequake-storage/src/adapters/postgres/serving_fence_query.rs:1-164`
  implements a fail-closed serving fence (`PgVisibilityRepository`): an object revision serves ONLY when
  `lifecycle == Active && is_current && required_bindings > 0 && completed_bindings == required_bindings`
  (`:94-97`).
- **Bounded graph hops, evidence-floor token budgets, and catalog-bound citations.**
  `edgequake@139f492f:edgequake/crates/edgequake-query/src/graph_hops.rs:13-64` replaces N+1 node queries with
  batched frontier BFS (`edges_within_depth`) capped by `depth`, `max_edges`, `tenant_id`, and `workspace_id`.
  `edgequake@139f492f:edgequake/crates/edgequake-query/src/truncation.rs:16-53,119-139` reserves a minimum chunk
  floor (`min_chunk_budget_ratio = 0.40`) so noisy graph entities and relations never starve primary evidence text.
  `edgequake@139f492f:edgequake/crates/edgequake-query/src/citation_verify.rs:1-12,28-140` enforces `LAW-142-1` and
  `LAW-142-5`: locators come strictly from storage (`CitationCatalog`), never LLM tokens, and unknown `[N]` markers
  or uncatalogued page numerals are stripped.
- **Lineage anti-pattern.** In contrast to its serving fence,
  `edgequake@139f492f:edgequake/crates/edgequake-api/src/postgres_lineage_sink.rs:3-5,54-61,85-92` makes
  `chunk_entity_links` and `chunk_relation_links` writes best-effort: SQL failures log a warning and return
  `Ok(())`, and missing migration 066 silently falls back to `NoopLineageSink`.
- **Contrast with `federated-knowledge`.** EdgeQuake's serving fence complements our Alchemy `atLeast` waits once
  Plane 1-4 adds multiple projections beyond D1 `VersionRows`/`ProposalRows`, and its batched BFS, chunk floor, and
  catalog-bound citation verification form a strong Plane 4 retrieval donor. Its best-effort lineage sink and
  LLM-mutated entity graph are explicit anti-patterns for our authoritative `WorkItem` commit boundary.

### 3.6 Cognee (`cognee@351fc3274`)

- **DataPoint identity/index annotations and ontology grounding.** At `v1.6.12` (`pyproject.toml:4,14`,
  Apache-2.0), `cognee@351fc3274:cognee/infrastructure/engine/models/DataPoint.py:16-26,48-65,89-121` combines
  deterministic node IDs via `identity_fields` (`Annotated[str, Dedup()]`), per-field vector collections via
  `index_fields` (`Annotated[str, Embeddable()]`), pipeline provenance stamps (`source_pipeline`, `source_task`,
  `source_node_set`, `source_user`, `source_content_hash`), and end-to-end `ontology_valid` + `ontology_uri`
  preservation (`:102-108`) so persisted graph nodes retain external IRIs for RDF export.
  `cognee@351fc3274:cognee/modules/ontology/rdf_xml/RDFLibOntologyResolver.py:47-129` parses nine RDF/OWL formats
  and supports optional `"owl_rl"` closure reasoning.
- **Per-item rollback ledger and external HMAC anchors.**
  `cognee@351fc3274:cognee/modules/cognify/rollback.py:27-70,110-238` shows hard-won projection rollback mechanics:
  rollback scopes strictly to unfinished items in `pipeline_run_id`, excludes `PipelineRunAlreadyCompleted` items
  so one bad file cannot wipe earlier runs' markers (`:30-49`), and recovers affected `data_ids` from graph source
  refs when `data_ingestion_info` is absent after a crash (`:53-69,200-222`).
  `cognee@351fc3274:cognee/modules/provenance/anchors.py:1-21,71-180` adds external HMAC-SHA256 anchoring of the
  provenance chain head `(sequence_id, checksum)` to an append-only JSONL file outside the database so a writer who
  rewrites and re-chains DB rows still fails `verify_anchors()`.
- **Three fresh source-verified limitations.** First,
  `cognee@351fc3274:cognee/infrastructure/databases/graph/get_graph_engine.py:387-389` and
  `cognee@351fc3274:cognee/infrastructure/databases/graph/postgres_demo/adapter.py:3-9` downgrade Cognee's Postgres
  graph backend to `postgres_demo`: `"Using Postgres as a graph store is currently a demo feature and is not
  production-ready... rely on a graph-native backend such as Kuzu or Neo4j for production workloads."` Second,
  `cognee@351fc3274:cognee/modules/provenance/edge_evidence/capture.py:54-60` admits narrow evidence coverage:
  `improve()` enrichment, conflict links, code-graph writes, and session bridging record zero edge evidence. Third,
  `cognee@351fc3274:cognee-mcp/pyproject.toml:9,14-35` pins Python `<3.14` and pulls
  `cognee[postgres-binary,docs,neo4j]`, `torch`, and `torchvision` directly into the MCP server package.
- **Contrast with `federated-knowledge`.** Our Alchemy D1 projections rebuild cleanly from Durable Object streams,
  so we do not need Cognee's poly-store runtime. Its `identity_fields`/`ontology_uri` pattern, per-item rollback
  idempotency, and out-of-band chain-head anchoring remain clean donors for Planes 1-4, while its `postgres_demo`
  status and `torch` MCP weight confirm `Leave / Anti-pattern` for Role B here.

### 3.7 Neo4j Labs Agent Memory (`neo4j-labs--agent-memory@ee64edf`)

- **Three-tier memory model, versioned ontologies, and read auditing.**
  `neo4j-labs--agent-memory@ee64edf:src/neo4j_agent_memory/graph/schema.py:103-188` separates short-term
  (`Conversation`, `Message`), long-term (`Entity`, `Preference`, `Fact`, `Summary`, `Decision`), reasoning
  (`ReasoningTrace`, `ReasoningStep`, `Tool`, `ToolCall`), hygiene (`ConsolidationRun`, `MemoryReadAudit`), and
  versioned ontologies (`Ontology`, `OntologyVersion`, `OntologyLock`).
  `neo4j-labs--agent-memory@ee64edf:src/neo4j_agent_memory/ontology/models.py:51-77` binds entity types to POLE+O
  and enforces `RESERVED_NODE_LABELS` so user ontology labels cannot hijack system uniqueness constraints or vector
  indexes. `neo4j-labs--agent-memory@ee64edf:src/neo4j_agent_memory/memory/consolidation.py:394-450` provides an
  explicit opt-in `MemoryReadAudit` (`(:User)-[:PERFORMED_READ]->(:MemoryReadAudit)`), avoiding the 2x write tax of
  auditing every trivial read. Its TypeScript Cloudflare Workers example
  (`typescript/examples/cloudflare-agents-edge/wrangler.jsonc:66-70`, `README.md`) shows clean `fetch`-only Workers
  hygiene (zero `nodejs_compat`, `ctx.waitUntil` persistence, `Server-Timing` headers).
- **Disqualifying authority, self-host, and maturity blockers.** Four source facts force `Leave / Anti-pattern`:
  1. `neo4j-labs--agent-memory@ee64edf:LABS_DISCLAIMER.txt:9` states the project is `"not intended or approved for
     use in production or pre-production environments."`
  2. Its TypeScript SDK (`typescript/package.json:4`, `typescript/README.md:58,125-126`) targets **NAMS**
     (`https://memory.neo4jlabs.com/v1`), a hosted service whose server source is absent from this checkout, while
     self-hosted Bolt access is Python-only over GPL-3.0/commercial Neo4j (`README.md:39,67-86`).
  3. `neo4j-labs--agent-memory@ee64edf:src/neo4j_agent_memory/memory/distillation.py:508-544` lets an LLM judge
     mutate authority: whenever `row.probability >= $close_above`, Cypher sets `e.status = 'reversed'` and closes
     `e.valid_until` on existing `Decision` and `Fact` nodes without human approval.
  4. `neo4j-labs--agent-memory@ee64edf:src/neo4j_agent_memory/memory/long_term.py:37-73` auto-merges entity nodes at
     `auto_merge_threshold = 0.90` embedding similarity (only flagging `0.85..0.90` as pending `SAME_AS`).
- **Contrast with `federated-knowledge`.** Our architecture rejects every one of those authority shortcuts (`D09`,
  `D10`, `D12`, `D16`). Only two small defensive idioms transfer: `RESERVED_NODE_LABELS` collision tests and opt-in
  read instrumentation for Goal 3's paired run.

## 4. Donor blueprints

### 4a. Candidate pilot changes (Goal 1-3)

#### (i) Proposed `supersedes:` reversals against named `D01`-`D32` decisions

None. This audit proposes zero `supersedes:` reversals against `D01` through `D32`. Checking all 12 source
codebases confirms the pilot decisions where alternatives looked tempting:

- Keep **`D09` (open-ended versions, `Changed` or `Refuted`, no `validUntil`).** Both `semantica`
  (`temporal_model.py:56`) and `neo4j-labs--agent-memory` (`distillation.py:517,538`) show how mutable
  `valid_until` properties invite clock conflation and in-place mutation of past facts.
- Keep **`D11` (one support set, server-assigned authorship labels, source counts).** `semantica`'s default
  `VOTING` conflict resolver (`conflict_resolver.py:156-158`) shows the exact echo-chamber failure mode `D11`
  prevents.
- Keep **`D16` (one WebAuthn passkey touch per ruling).** DKG's agent-held hot EIP-712 key
  (`assertion-seal.ts:42-47`) and Cognee's shared env-var HMAC key (`anchors.py:50-56`) prove only process
  possession, which fails on a shared workstation where agents share Benjamin's shell and git author
  ([design/01-architecture.md](../design/01-architecture.md)).
- Keep **`D15` (on-demand reads only, no session-start injection).** `beep-effect`'s live Cognee auto-recall miss
  (`docs/agent-memory-infra/00-recommendation.md:187-191`) and `neo4j-labs`'s `waitUntil` caveats confirm the rule.

#### (ii) Non-reversing Goal 1-3 refinements

1. **Harden `Digest.rules.ts` JCS serialization and add domain-separation + profile version (Goal 1).** Port the
   strict I-JSON guards from `dkg@60d72f93b:packages/core/src/canonical-json.ts:63-141,262-310` (reject non-finite
   numbers, cycles, sparse arrays, non-plain prototypes, and unpaired UTF-16 surrogates, and enforce byte/depth
   ceilings). Add explicit domain-separation prefixes or a `profileVersion: 1` field (`"fk-proposal-v1\n"` vs
   `"fk-ruling-v1\n"`, from `dkg@60d72f93b:packages/core/src/ka-bundle-v1.ts:12-21` and
   `semantica@fef1bd31:semantica/provenance/integrity.py:28-39,69`) so a proposal digest never collides with a
   ruling digest and a future v2 canonical profile stays verifiable alongside v1 stored digests without a global
   flag.
2. **Enforce fail-closed projection writes with zero silent `Noop` fallback (Goal 2).** Contrasting
   `edgequake@139f492f:edgequake/crates/edgequake-api/src/postgres_lineage_sink.rs:3-5,54-61,85-92` against
   `serving_fence_query.rs:94-97`, require `VersionRows.projection.ts` and `ProposalRows.projection.ts` to fail
   loudly on D1 write errors or missing migrations instead of degrading to a no-op sink; failed D1 guards must fail
   the batch and keep `atLeast` callers blocked until healthy.
3. **Preserve Markdown table headers deterministically in `OpenEvidence` (Goal 2).** Port the zero-LLM table-header
   helper from `GraphRAG-SDK@7cadc91:graphrag_sdk/src/graphrag_sdk/ingestion/evidence.py:65-88` into the
   `EvidenceReader` adapter for `PlanRow` and Markdown `GitRange` pointers so Benjamin sees the table header row on
   screen while the verified `Digest` covers the exact cited `Span` bytes only.
4. **Assert vocabulary and reserved-word disjointness in `Catalogs.test.ts` (Goal 1).** Adopting the defensive
   pattern of `neo4j-labs--agent-memory@ee64edf:src/neo4j_agent_memory/ontology/models.py:54-77`, add a unit test
   in `packages/knowledge/contract/test/Catalogs.test.ts` asserting that facet display labels never collide with
   each other (extending test 8's `"Could not check"` vs `"Not checked"` check) or with reserved repo words in
   [design/05-taxonomy-and-words.md](../design/05-taxonomy-and-words.md).
5. **Measure read latency and read counts explicitly without bloating the domain (Goal 2-3).** Combine
   `neo4j-labs--agent-memory@ee64edf`'s opt-in `MemoryReadAudit` rationale (`consolidation.py:394-400`) with
   `Server-Timing` HTTP response headers (`typescript/examples/cloudflare-agents-edge/README.md`) to log
   `GetWorkItem` on-demand reads cleanly for Goal 3's paired run without adding write amplification to `WorkItem`
   Durable Objects.

### 4b. Later-gate blueprints (Planes 0-5)

1. **Three-named-graph PROV-O and SKOS projection (`trustgraph` + `semantica`, Planes 2 and 5).**
   - *Gate:* non-model external reader exists and the repository's ontology generator admits `prov:` and full SKOS
     predicates ([design/05-taxonomy-and-words.md](../design/05-taxonomy-and-words.md)).
   - *Blueprint:* Project `WorkItem` events into three named graphs
     (`trustgraph@c999ac2b:trustgraph-base/trustgraph/provenance/namespaces.py:144-146`): default graph for
     accepted claims (`skos:Concept` reason codes in one `skos:ConceptScheme` per facet), `urn:graph:source` for
     `EvidenceRef` pointers and `AcceptProposal` `prov:Activity` records using RDF-star containment
     (`triples.py:326-360`) and `semantica`'s split between `previous_version_id` (`Changed`/`Refuted` version
     chain) and `derived_from_id` (`prov:wasDerivedFrom` source evidence,
     `semantica@fef1bd31:semantica/provenance/schemas.py:115-122`), and `urn:graph:retrieval` for read-time
     explainability traces. Add fail-closed SHACL/policy query filtering modeled on
     `trustgraph@c999ac2b:trustgraph-flow/trustgraph/policy/triples/service.py:107-121` once multi-reader ACLs
     open.
2. **Cryptographic knowledge-asset envelopes and selective disclosure (`dkg`, Planes 0, 2, and 3).**
   - *Gate:* second reader exists (`D11` private vs released sources) or cross-organization federation begins.
   - *Blueprint:* Preserve DKG's sealed-once invariant (`dkg@60d72f93b:packages/core/src/assertion-seal.ts:10-15`):
     compute the immutable digest and WebAuthn/passkey ruling seal once at accept, never re-deriving on export or
     replication. Frame exported bundles with `u64be` lengths and domain-separated SHA-256 digests
     (`ka-bundle-v1.ts:12-95,146-180`). When private and released `EvidenceRef` partitions split, compute separate
     public and private Merkle sub-roots combined into one version commitment (`V10MerkleTree.computeKARoot`,
     `v10-merkle.ts:141-149`) so external verifiers validate public support without learning private excerpts. Use
     W3C `RDFC-1.0` with `maxWorkFactor: 1` (`crypto/canonicalize.ts:12-47`) when canonicalizing RDF exports.
3. **Typed n-ary relator and role modeling (`typedb`, Planes 2 and 5).**
   - *Gate:* multi-party endorsements, delegated rulings (`D02`), or cross-item dependency graphs enter the model.
   - *Blueprint:* Model complex claims and acts (`Ruling`, `Supersession`, `Challenge`, `SupportAttachment`) as
     first-class Effect Schema relators with explicit role fields, cardinality bounds, and role specialization
     modeled on `typedb@9a82d4ebd:concept/type_/relation_type.rs:55-160`, `role_type.rs:52-150`, and
     `relates.rs:37-91`, rather than flattening them into untyped binary edges. Separate write-time
     `ExactAndExplicit` validation from read-time subtype polymorphism
     (`compiler/annotation/type_inference.rs:20-24`, `write_type_check.rs:30-160`) and express derived views as
     pure read-only functions (`function/function.rs:13-43`).
4. **Rollback-ledger projections, serving fences, and snapshot truth maintenance (`cognee` + `edgequake` +
   `semantica`, Planes 1 and 4).**
   - *Gate:* Plane 1/4 introduces multi-step or multi-store projections (D1 + vector index + graph index).
   - *Blueprint:* Annotate derived projection records with `identity_fields`, `index_fields`, and preserved
     `ontology_uri` (`cognee@351fc3274:cognee/infrastructure/engine/models/DataPoint.py:16-26,102-108`). Track each
     projection batch in a rollback ledger that skips `PipelineRunAlreadyCompleted` items and recovers from storage
     refs after crashes (`cognee/modules/cognify/rollback.py:27-70,150-238`). Gate multi-projection reads behind a
     fail-closed serving fence requiring `lifecycle == Active && is_current && completed_bindings ==
     required_bindings`
     (`edgequake@139f492f:edgequake/crates/edgequake-storage/src/adapters/postgres/serving_fence_query.rs:94-164`),
     and validate cached semantic packets against an immutable versioned snapshot with `assert_current` before
     returning (`semantica@fef1bd31:semantica/context/truth_maintenance_filter.py:31-128`). Write externally signed
     head-revision anchors (`cognee/modules/provenance/anchors.py:1-180`) if off-Cloudflare audit verification is
     later needed.
5. **Bounded subgraph retrieval and catalog-verified citations (`trustgraph` + `edgequake`, Plane 4).**
   - *Gate:* measured miss rate justifies keyword, vector, or graph retrieval beyond direct `WorkItemRef` lookup.
   - *Blueprint:* Bound every traversal with explicit `depth`, `entity_limit`, `triple_limit`, and `max_edges`
     knobs (`trustgraph@c999ac2b:trustgraph-flow/trustgraph/retrieval/graph_rag/graph_rag.py:66-70`,
     `edgequake@139f492f:edgequake/crates/edgequake-query/src/graph_hops.rs:13-64`), using batched frontier lookups
     scoped by `organizationId`. Reserve a hard primary-evidence budget floor (`min_chunk_budget_ratio = 0.40`,
     `edgequake/crates/edgequake-query/src/truncation.rs:16-53`) so graph summaries never crowd out accepted claims
     and `EvidenceRef` pointers. Strip any uncatalogued locator token deterministically using a storage-backed
     `CitationCatalog` (`edgequake/crates/edgequake-query/src/citation_verify.rs:1-12,28-140`).

## 5. Anti-patterns, license traps, and ontology/graph failure modes observed in source

1. **Dual SSPL-1.0 / AGPL-3.0-only database license trap.** `FalkorDB@fb66dab9:LICENSE:1-6` and `Cargo.toml:29`
   dual-license FalkorDB under `SSPL-1.0 OR AGPL-3.0-only`, both failing our Role A non-copyleft OSI gate.
2. **Transitive license trap inside an Apache-2.0 SDK.** `GraphRAG-SDK@7cadc91:LICENSE:2-4` and
   `graphrag_sdk/pyproject.toml:11` declare `Apache-2.0`, yet `pyproject.toml:38` hard-requires `falkordb[hiredis]`,
   `docker-compose.yml:5` pulls `falkordb/falkordb:v4.22.2` (SSPL-1.0/AGPL-3.0-only), and optional `pdf-fast`
   (`pyproject.toml:63-65`) pulls AGPL-3.0 `pymupdf`.
3. **GPL-3.0 strong copyleft server behind Apache-2.0 client SDKs.** `neo4j@2994b43b44f:LICENSE.txt:1-3` and
   `pom.xml:21-34` license Neo4j Community under `GPL-3.0-or-later` (superseded only by a Commercial Agreement),
   blocking self-hosted production deployment for both `neo4j-graphrag-python` and Bolt-mode
   `neo4j-labs--agent-memory`.
4. **Opaque hosted backend and non-production disclaimer behind a Workers-ready TS SDK.**
   `neo4j-labs--agent-memory@ee64edf:typescript/package.json:4` and `typescript/README.md:58,125-126` wire the
   Workers-compatible TS SDK strictly to hosted NAMS (`https://memory.neo4jlabs.com/v1`), whose server source is
   missing, while `LABS_DISCLAIMER.txt:9` declares the repo unapproved for production or pre-production use.
5. **LLM judge auto-mutating authoritative decisions and valid intervals.**
   `neo4j-labs--agent-memory@ee64edf:src/neo4j_agent_memory/memory/distillation.py:510-544` mutates `Decision` and
   `Fact` nodes to `status = 'reversed'` and closes `valid_until` whenever an LLM judge score meets `$close_above`.
6. **Majority-voting conflict auto-resolution (echo-chamber amplification).**
   `semantica@fef1bd31:semantica/conflicts/conflict_resolver.py:102-112,156-158` defaults to
   `ResolutionStrategy.VOTING`, letting duplicate sessions echoing one faulty source outvote independent evidence.
7. **Silent transaction-time collapse into valid time.**
   `semantica@fef1bd31:semantica/kg/temporal_model.py:56` fills missing `recorded_at` with `valid_from`, destroying
   the distinction between "what was true on date X" and "when we learned it".
8. **Best-effort lineage sink silently dropping provenance.**
   `edgequake@139f492f:edgequake/crates/edgequake-api/src/postgres_lineage_sink.rs:3-5,54-61,85-92` catches SQL
   errors and returns `Ok(())`, and degrades silently to `NoopLineageSink` if migration 066 is unapplied.
9. **Unframed digest concatenation causing hash-boundary collisions.**
   `semantica@fef1bd31:semantica/provenance/integrity.py:28-39` documents how unframed v1 field concatenation
   allowed distinct records to collide, proving why JCS plus version/domain separation is required from commit one.
10. **Embedding-threshold auto-merge of entity identity.**
    `neo4j-labs--agent-memory@ee64edf:src/neo4j_agent_memory/memory/long_term.py:37-73` silently merges entities at
    `0.90` cosine similarity without human approval.
11. **"All-Postgres" graph backend marked demo-only in source.**
    `cognee@351fc3274:cognee/infrastructure/databases/graph/postgres_demo/adapter.py:3-9` and
    `get_graph_engine.py:387-389` explicitly warn that Postgres graph storage is a non-production demo feature, and
    `cognee/modules/provenance/edge_evidence/capture.py:54-60` records zero edge evidence outside `DocumentChunk`
    batches.
12. **Ontology label collision with system graph labels.**
    `neo4j-labs--agent-memory@ee64edf:src/neo4j_agent_memory/ontology/models.py:54-77` shows how untyped property
    graphs allow user ontology labels to hijack system uniqueness constraints (`Fact`, `Decision`,
    `OntologyVersion`) unless guarded by an explicit `RESERVED_NODE_LABELS` deny list.

## 6. Sceptic claim ledger (`L12-01` .. `L12-20`)

| ID | Falsifiable claim | Exact source citation |
| --- | --- | --- |
| `L12-01` | TrustGraph separates core facts, extraction provenance, and query-time explainability into three named graphs (`""`, `urn:graph:source`, `urn:graph:retrieval`). | `trustgraph@c999ac2b:trustgraph-base/trustgraph/provenance/namespaces.py:144-146` |
| `L12-02` | TrustGraph models extraction provenance via RDF-star quoted-triple containment (`tg:contains <<s p o>>`) attached to a `tg:Subgraph` entity. | `trustgraph@c999ac2b:trustgraph-base/trustgraph/provenance/triples.py:326-341` |
| `L12-03` | TrustGraph `c999ac2b` enforces fail-closed SHACL-AF query filtering, returning `policy-enforcement-error` when policies exist without `user_context`. | `trustgraph@c999ac2b:trustgraph-flow/trustgraph/policy/triples/service.py:107-121` |
| `L12-04` | TrustGraph `c999ac2b` stores triples in Cassandra (`quads_by_entity` with `version DESC` clustering and `is_deleted`), and ships no FalkorDB or Neo4j triple-store writer. | `trustgraph@c999ac2b:trustgraph-flow/trustgraph/direct/cassandra_kg.py:95-114` |
| `L12-05` | OriginTrail DKG v10.1.4 implements hardened TypeScript RFC 8785 JCS and strict parsing with explicit byte/depth limits and unpaired UTF-16 surrogate rejection. | `dkg@60d72f93b:packages/core/src/canonical-json.ts:18-191` |
| `L12-06` | OriginTrail DKG canonicalizes RDF datasets with W3C `RDFC-1.0` and pins `maxWorkFactor: 1` to bound blank-node canonicalization DoS. | `dkg@60d72f93b:packages/core/src/crypto/canonicalize.ts:12-47` |
| `L12-07` | OriginTrail DKG writes an assertion's Merkle root and EIP-712 author attestation once at finalize and forbids re-deriving the seal at publish time. | `dkg@60d72f93b:packages/core/src/assertion-seal.ts:10-48` |
| `L12-08` | OriginTrail DKG combines separate public and private Merkle sub-roots into one Knowledge Asset root via `V10MerkleTree.computeKARoot`. | `dkg@60d72f93b:packages/core/src/crypto/v10-merkle.ts:141-149` |
| `L12-09` | Semantica fixes v1 provenance checksum boundary collisions with length-prefixed v2 framing (`b"prov-v2\x00"`) and per-row `checksum_version`. | `semantica@fef1bd31:semantica/provenance/integrity.py:28-69` |
| `L12-10` | Semantica's `TruthMaintenanceContextFilter` validates candidate facts and supports against an immutable snapshot and raises `ProcessingError` if session version moved. | `semantica@fef1bd31:semantica/context/truth_maintenance_filter.py:114-165` |
| `L12-11` | Semantica's `ConflictResolver` defaults to `ResolutionStrategy.VOTING` and `BiTemporalFact` falls back missing `recorded_at` to `valid_from`. | `semantica@fef1bd31:semantica/conflicts/conflict_resolver.py:156-158`; `semantica@fef1bd31:semantica/kg/temporal_model.py:56` |
| `L12-12` | TypeDB 3.15.0 uses OSI-approved MPL-2.0 (not AGPL) and runs MVCC storage over RocksDB behind Tonic gRPC and Axum HTTP. | `typedb@9a82d4ebd:LICENSE:1`; `typedb@9a82d4ebd:storage/storage.rs:45,88-96`; `typedb@9a82d4ebd:server/lib.rs:308-401` |
| `L12-13` | TypeDB statically checks `Has` and `Links` write combinations using `ExactAndExplicit` type inference over first-class `RelationType`, `RoleType`, and `Relates` capabilities. | `typedb@9a82d4ebd:compiler/annotation/write_type_check.rs:30-101`; `typedb@9a82d4ebd:compiler/annotation/type_inference.rs:20-24` |
| `L12-14` | EdgeQuake enforces fail-closed multi-projection visibility via `PgVisibilityRepository`, serving a revision only when active, current, and all required bindings complete. | `edgequake@139f492f:edgequake/crates/edgequake-storage/src/adapters/postgres/serving_fence_query.rs:94-97` |
| `L12-15` | EdgeQuake bounds multi-hop retrieval via batched frontier BFS (`edges_within_depth`), reserves a 0.40 chunk budget floor, and strips uncatalogued citations. | `edgequake@139f492f:edgequake/crates/edgequake-query/src/graph_hops.rs:13-64`; `edgequake@139f492f:edgequake/crates/edgequake-query/src/truncation.rs:48-52`; `edgequake@139f492f:edgequake/crates/edgequake-query/src/citation_verify.rs:5-11` |
| `L12-16` | EdgeQuake's `PostgresLineageSink` swallows SQL errors as warnings returning `Ok(())` and silently falls back to `NoopLineageSink` when migration 066 is absent. | `edgequake@139f492f:edgequake/crates/edgequake-api/src/postgres_lineage_sink.rs:42-92` |
| `L12-17` | Cognee `v1.6.12` explicitly marks its Postgres graph adapter (`postgres_demo`) as a non-production demo feature, while providing external HMAC chain-head anchoring and per-item rollback. | `cognee@351fc3274:cognee/infrastructure/databases/graph/postgres_demo/adapter.py:3-9`; `cognee@351fc3274:cognee/modules/provenance/anchors.py:1-21`; `cognee@351fc3274:cognee/modules/cognify/rollback.py:27-50` |
| `L12-18` | `neo4j-labs--agent-memory` disclaims production/pre-production use, auto-reverses `Decision` and `Fact` nodes via LLM judge scores, and points its TS SDK at hosted NAMS. | `neo4j-labs--agent-memory@ee64edf:LABS_DISCLAIMER.txt:9`; `neo4j-labs--agent-memory@ee64edf:src/neo4j_agent_memory/memory/distillation.py:510-544`; `neo4j-labs--agent-memory@ee64edf:typescript/README.md:125-126` |
| `L12-19` | FalkorDB is dual-licensed `SSPL-1.0 OR AGPL-3.0-only`, and Apache-2.0 `GraphRAG-SDK` hard-depends on `falkordb[hiredis]` and `falkordb/falkordb:v4.22.2`. | `FalkorDB@fb66dab9:LICENSE:1-6`; `FalkorDB@fb66dab9:Cargo.toml:29`; `GraphRAG-SDK@7cadc91:graphrag_sdk/pyproject.toml:11,38`; `GraphRAG-SDK@7cadc91:docker-compose.yml:5` |
| `L12-20` | Neo4j Community uses `GPL-3.0-or-later` (with Commercial Agreement override), and ApeRAG bundles a 7-container FastAPI/Celery/Postgres/Qdrant/ES/Redis stack. | `neo4j@2994b43b44f:LICENSE.txt:1-3`; `neo4j@2994b43b44f:pom.xml:21-34`; `ApeRAG@8668010b:docker-compose.yml:38-190` |
