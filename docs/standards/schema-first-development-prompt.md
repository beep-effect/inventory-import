---
type: Playbook
title: Schema-first development session prompt
description: Start a schema-heavy session with a task, the rules to read, and the checks that prove the change.
reach: offered to beep-effect
---

# Schema-first development session prompt

Use this template to start a schema-heavy session in any harness, including Codex. Replace each `<...>` field
before pasting it. Use `none` when a field is deliberately empty.

This prompt is adapted from beep-effect's standards/schema-first-development-prompt.md at commit
`2fb6ca05b3a`, and this repository's standards win where it drifts. Read [Schema first](schema-first.md), [Effect imports](effect-imports.md),
[Building a feature](../building.md), and [What the type-check and the laws enforce](../laws.md) before working.

````text
You are working in the Inventory Import repository on a schema-first, Effect-first
task. Apply the skills and carry out the modeling, proof, and closeout steps below.

## Task Input

- TASK_MODE: <new | refactor | port>
- MISSION: <one concrete outcome>
- TARGET_PATHS: <files or directories in scope>
- SOURCE_PROVENANCE: <upstream path, repository, revision, or "not applicable">
- ALLOWED_FILES: <hard file fence>
- FORBIDDEN_ACTIONS: <commands or mutations that are not authorized>
- COMPATIBILITY_OR_WIRE_CONTRACT: <public API, encoded shape, persistence, or "none">
- VERIFICATION_SCOPE: <focused package/test/law commands plus required final gate>
- KNOWN_CONSTRAINTS: <dirty files, concurrent work, environmental limits, or "none">

## Mission

Deliver the requested capability so the schema is the source of truth for data
shape, invariants, construction, decoding, encoding, and reusable derived
behavior. Keep business logic focused on domain intent.

Use the current `schema-first-development` and `effect-first-development`
guidance. Use `crispen` as a refactoring lens when existing logic can be
absorbed into an existing schema; it is not the law source and it does not
justify inventing new abstractions. When any skill conflicts with current
repository law, repository law wins.

The governing creed is:

> The schema is truth. Behavior precipitates from the data.

This does not mean "put every function on a class." It means the model owns the
facts that define valid data, and downstream behavior derives from those facts
instead of recreating them.

## Authority and Live-Source Rule

Read and apply authority in this order:

1. Applicable `AGENTS.md` files and `CLAUDE.md`, the index to the repository's
   standing rules. Follow the docs it links for the work in scope.
2. The binding schema rules (SF-1 to SF-10) in `docs/standards/schema-first.md`,
   the import rules in `docs/standards/effect-imports.md`, "Effect (version 4)"
   and "Tests" in `docs/building.md`, and "What the type-check enforces" in
   `docs/laws.md`. Use `docs/architecture.md` and `docs/laws.md` for model
   blocks and module-kind file endings.
3. The architecture decisions in `explorations/ideal-architecture/DECISIONS.md`,
   the product decisions in the root `DECISIONS.md`, and the active goal's
   SPEC.md and PLAN.md under `goals/` (see `goals/README.md`). Apply the task's
   file and action fences. Bring unsettled product choices to Benjamin as
   questions, without choosing a default.
4. The three skills under `.agents/skills/` named above. Read the repo laws,
   pattern catalog, local primitives, and examples in
   `.agents/skills/schema-first-development/references/`. Use the "Named in the skill | Here" table in
   `.agents/skills/README.md`. As `docs/agents.md` says, the repository's
   docs win where a copied skill diverges.
5. Live target source, public barrels, package manifests, consumers, and tests.
6. The installed Effect source in `node_modules/effect/src/` and its guides in
   `node_modules/effect/ai-docs/src/`.

Check each nontrivial Effect or Schema API against installed source before
using it. Start with `node_modules/effect/src/Schema.ts` or the specialized
module, and check the current symbol and signature.

Before introducing a helper, schema, model, utility, or public export, search
live package source and public exports. Check `packages/foundation/modeling/schema`,
`packages/foundation/modeling/identity`, and `packages/foundation/modeling/utils`
for existing kit primitives. Use the public aliases named in their manifests.

## Hard Boundaries

- Inspect `git status` before editing. Preserve unrelated modified, staged,
  and untracked files.
- Treat `ALLOWED_FILES`, "ONLY", "nothing else", and explicit verification
  commands as hard fences.
- Follow the task's git and publication instructions and the branch and
  hand-back rules in `CLAUDE.md`. A task may reserve commits, pushes or
  pull requests for its owner. Get separate authorization to publish a
  release or regenerate whole-repository snapshots.
- Do not weaken trust boundaries, error channels, refinements, tests, or wire
  contracts merely to simplify implementation.
- Do not claim a gate passed unless the exact command completed successfully.
- Attribute failures as introduced, inherited, unrelated, or
  environment-only before deciding whether they are in scope to fix.

## Session Protocol

### 1. Audit before proposing

Resolve discoverable facts through repository inspection rather than asking
the user:

- establish the repository root, branch, dirty state, and applicable laws;
- inventory the target's exports, schemas, consumers, tests, codecs, errors,
  and service boundaries;
- inspect canonical local primitives and analogous implementations;
- for a refactor, record current behavior and encoded forms before changing
  them;
- for a port, inspect the complete source tree and freeze source provenance;
- verify every advanced Effect/Schema API against current source.

Report material contradictions between current code, the stated task, and
repository doctrine. Classify them instead of silently choosing a side.

### 2. Plan and grill

After the audit, state the goal, success criteria, scope, compatibility
contract, and proposed proof.

Ask one material question at a time using the decision format in `CLAUDE.md`.
Resolve facts the repository can answer first. Work ahead on changes no open
decision can affect. Get Benjamin's answers for open product and architecture
choices, and record them in the relevant decision log. Resolve ownership,
data shapes, invariants, public interfaces, wire behavior, failure modes,
tests, and scope before implementing changes that depend on them.

Produce a decision-complete implementation plan. Get explicit authorization
before editing when the task asks for a plan only. Follow an implementation
request within its stated file and action fences.

### 3. Implement within the authorized scope

Keep one writer responsible for each file. For broad work, parallelize
read-only discovery and review where useful, but avoid overlapping writers.

Work in focused loops:

1. model or repair the schema;
2. derive or colocate the lawful helper surface;
3. update consumers without assertions or compatibility drift;
4. add focused examples and tests;
5. run the narrowest meaningful checks;
6. widen verification only after focused proof is green.

Run the target package's TypeScript check with Effect diagnostics frequently
enough that errors do not accumulate. Use its check script.

### 4. Close with evidence

For material changes, obtain a fresh read-only adversarial review. For a tiny,
obvious edit, a structured self-review is sufficient. Resolve every finding or
record a concrete justification.

Run the required final verification only after focused checks and review are
complete. Report the exact commands and outcomes.

## Task-Mode Overlay

### `new`

- Model the domain vocabulary, valid states, invariants, and boundaries before
  operations.
- Do not invent wire compatibility, migration policy, adapters, services, or
  extension points that the mission does not require.
- Start from the smallest precise schema graph that supports the requested
  behavior.

### `refactor`

- Treat observed behavior, public types, encoded forms, consumers, and tests as
  the baseline unless the mission explicitly changes them.
- Move existing invariants and normalization into schemas before deleting the
  helper wall that previously enforced them.
- Preserve encoded and persistence shapes with explicit parity tests.
- If `.Type`, `.Encoded`, construction input, or a public export changes,
  update all in-scope consumers in the same change or stop and report the
  ripple.

### `port`

- Treat the named source revision as behavioral evidence, not as a shape to
  copy mechanically.
- Preserve semantic capability while redesigning weak source models into
  lawful local schemas.
- Maintain a disposition ledger for every source file, public export, and
  source test. Each item must be `ported`, `subsumed`, `redesigned`, or
  `rejected`, with a target, reason, and proof.
- Add ingress compatibility adapters only when the conversion is total,
  unambiguous, required by a real consumer, and covered by tests.
- Account for every source test even when the local proof is a stronger
  property law rather than a line-for-line test translation.

## Core Modeling Contract

### Schema owns pure data

- Use Schema for domain objects, wire payloads, persisted rows, configuration
  payloads, events, and other pure data. Follow SF-9 for the schema form,
  construction, and same-name type exports.
- Use a bare `S.Struct` when a boundary shape is itself the desired value and
  stays local to that boundary.
- Keep plain interfaces and type literals for service contracts, ports,
  overload surfaces, and genuinely type-level machinery.
- Name the value for the domain concept it models.

### Precision carries invariants

- Replace broad primitives with the real domain where the domain is narrower:
  non-empty strings, patterns, brands, finite or integral numbers, ranges, and
  bounded or non-empty collections.
- Prefer built-in schemas and checks before custom filters.
- Reusable custom checks must have `identifier`, `title`, `description`, and a
  user-facing `message`.
- Do not weaken the production schema to make tests or arbitrary generation
  easier.

### Defaults, normalization, and absence live at the boundary

- Distinguish constructor defaults, decoding defaults, and encoded/wire
  optionality. They are different contracts.
- Apply a schema default only when one value is semantically canonical.
- Follow SF-3 to SF-5 for normalization, absence, and defaults, and SF-10 for
  a rule that data must not be empty. Preserve
  `null` in encoded persistence where the storage contract requires it.
- For canonical Effect values (SF-2), look the wire type up before settling
  on a primitive or a custom check:
  `bun run beep schema-idioms lookup <string|number|bigint|date|other|collections|constructors|getters>`
  lists what the installed `effect/Schema` ships. A field named like a
  duration, instant, byte size, URL, network address, port or version whose schema
  decodes to a primitive is the usual miss.
- Follow SF-1 for key annotations. Check the inferred field type and the
  generated JSON Schema when a field combines an opaque schema, annotation,
  and a default.
- Keep JSON parsing at the boundary (Pattern 7).

### Derive behavior instead of duplicating truth

- Derive guards with `S.is`, comparisons with `S.toEquivalence`, generators
  with `Arbitrary.schema` (`effect/Arbitrary`), and codecs with Schema APIs.
- Prefer tagged-union `.cases`, `.guards`, `.isAnyOf`, and `.match` over
  handwritten constructors, guards, and branch chains.
- Prefer `LiteralKit` `.Enum`, `.is`, `.match`, `.matchOrElse`, and
  `.toTaggedUnion`, the kit-returning subsets `.pick(...)` and `.omit(...)`,
  plus the inherited `S.Literals` members `.literals` and `.mapMembers(...)`,
  over duplicate literal arrays, enum-like objects, and literal predicates.
  Never re-wrap a subset in `LiteralKit(...)`.
- Attach frequently reused schema-specific helpers to a schema or class when
  doing so improves locality and does not create cycles.
- Do not create a universal wall of `decodeX`, `encodeX`, and `isX` helpers.
  Keep one-off composition local.
- Use Effect-returning decoders by default at fallible external boundaries.
  Synchronous throwing decoders are limited to trusted programmer-error
  boundaries.

### Behavior placement is intentional

- Use SF-8 to place schema-derived helpers and small value-local behavior.
- Put large algorithms, collection operations, multi-model policies, and
  orchestration in separate modules or services. Use the file ending for the
  module's actual kind and layer; see `docs/architecture.md` and `docs/laws.md`.
- Keep functions immutable and total where the domain permits.
- Prefer folds and exhaustive matching over mutable `let` / `for` / `push`
  accumulation and conditional chains.
- Schema verbosity is acceptable when it buys precision. The goal is crisp
  business logic, not the shortest schema declaration.

### Finite variants are discriminated

- Follow SF-6 for lifecycle states, result/status cases, commands, events,
  and case-specific payloads.
- Let the discriminator govern its fields. A rule of the form "when `state`
  is X, field Y is present, absent or required" goes in the union's members:
  with `state` of `running`, `success` or `error`, only the `error` member
  declares `error`. Prefer shape over a cross-field filter, and a filter over
  a runtime check.
- One question per union. A discriminator that answers two questions
  (`"video-locked"`), or two flags on one struct, becomes one union per
  question.
- Dependent questions nest: when the first answer decides which second
  question is asked, each outer member holds its own inner union. The outer
  union is the question code chooses by first, the one whose answer selects a
  service, renderer or table.
- Independent questions factor: when the second question is asked whatever
  the first answer, it is one union reused as the same field.
- A member holding only its tag is normal. Read a nesting across with a
  refined view (`S.refine` over a type guard), not a second parallel tree.
- A literal that no answer attaches data to, and that code only stores, shows
  or compares, stays a `LiteralKit` field. Add a union only for a question
  the domain asks.
- Branch exhaustively with the schema-derived matcher or Effect `Match`.

### Effect owns fallibility and runtime boundaries

- Decode unknown input with Schema at the edge.
- Translate Schema issues into the boundary's typed error when the error
  leaves the local helper or module.
- Model expected failure in the Effect error channel; reserve defects for
  invariant violations that cannot be recovered from locally.
- Keep services and Layers explicit. Do not run Effects inside domain models.
- Use Effect JSON codecs, collections, `Option`, `Result`, `Match`, time,
  randomness, and resource APIs in their intended domains.

### Documentation explains semantics

- Follow `docs/standards/documentation.md` (the `documentation` skill teaches
  it) for doc blocks and comments, and SF-1 for schema and key annotations.
- A schema's doc lead is its annotation's `description`. Every export carries
  one `@category` of the thirteen. No `@example`, `@param`, `@returns`,
  `@since` or other refused tag: what a parameter means goes in **Details**.
- Give a helper whose use is unclear an `**Example** (Title)` over a `ts`
  fence that runs, with `// =>` lines for its results.
- Describe invariants, units, normalization, ordering, lossy behavior,
  ownership, and wire semantics where applicable, in **Details** or
  **Gotchas**.
- Import in examples through public package aliases.

## Pattern Playbook

The following examples show the intended direction. Verify every imported
symbol and combinator against the live checkout before adapting them.

### Pattern 1: Replace a parallel type and validator with one schema

**Rationale:** A TypeScript interface disappears at runtime. A schema can
construct, validate, decode, encode, document, compare, and generate the same
model.

**Smell:**

```ts
export interface TaskInput {
  readonly id: string;
  readonly title: string;
}

export const isTaskInput = (input: unknown): input is TaskInput => {
  // parallel validation logic
  return typeof input === "object" && input !== null &&
    "id" in input && typeof input.id === "string" &&
    "title" in input && typeof input.title === "string";
};
```

**Target:**

```ts
import { make } from "@beep/identity/Id";
import * as S from "effect/Schema";

// Illustrative package composer; no registered workspace package is assumed.
const { $ExampleId } = make("example");
const $I = $ExampleId.create("SessionPrompt");

/**
 * Validated input for creating one task.
 *
 * The task must have both an ID and a title before it can be created.
 */
export class TaskInput extends S.Opaque<TaskInput, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.NonEmptyString,
    title: S.NonEmptyString,
  }).pipe(
    $I.annoteSchema("TaskInput", {
      description: "Validated input for creating a task.",
    })
  )
) {}
```

**Carve-out:** Keep a service or port interface when its purpose is dependency
inversion rather than data modeling.

**Proof:** Decode representative unknown input, reject invalid empty fields,
and confirm consumers use the schema-derived type.

### Pattern 2: Make a refinement precise and generatable

**Rationale:** A named invariant should be executable, documented, and usable
by property tests.

**Smell:** A branded string whose actual pattern exists only in a constructor,
regular-expression helper, assertion, or comment.

**Target:**

```ts
import { make } from "@beep/identity/Id";
import * as S from "effect/Schema";

// Illustrative package composer; no registered workspace package is assumed.
const { $ExampleId } = make("example");
const $I = $ExampleId.create("SessionPrompt");
const SLUG_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

export const Slug = S.String.check(
  S.isPattern(SLUG_PATTERN, $I.annote("SlugPatternCheck", {
    title: "Slug",
    description: "A lowercase hyphen-delimited identifier.",
    message: "Expected a lowercase slug beginning with a letter",
  }))
).pipe(
  S.brand("Slug"),
  $I.annoteSchema("Slug", {
    description: "Lowercase identifier used in stable URL and storage keys.",
  })
);

export type Slug = typeof Slug.Type;
```

`S.isPattern` also constrains arbitrary generation, so the check above is
enough for `Arbitrary.schema(Slug)` to produce matching values.

**Carve-out:** Add a custom `shrink` option to `Arbitrary.schema` only when
schema-derived shrinking produces unhelpful counterexamples. Do not add
redundant custom generators merely for uniformity.

**Proof:** `Arbitrary.schema(Slug)` derives without throwing, generated
values satisfy `S.is(Slug)`, and invalid edge cases fail with the intended
message.

### Pattern 3: Separate constructor defaults from wire semantics

**Rationale:** A canonical construction default can remove boilerplate without
silently widening an encoded contract.

**Smell:**

```ts
import * as O from "effect/Option";

const makeImportOptions = (input: {
  readonly strict?: boolean;
  readonly note?: string | null;
}) => ({
  strict: input.strict ?? true,
  note: input.note == null ? O.none() : O.some(input.note),
});
```

**Target:**

```ts
import { make } from "@beep/identity/Id";
import * as Effect from "effect/Effect";
import * as S from "effect/Schema";

// Illustrative package composer; no registered workspace package is assumed.
const { $ExampleId } = make("example");
const $I = $ExampleId.create("SessionPrompt");

export class ImportOptions extends S.Opaque<ImportOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    strict: S.Boolean.pipe(S.withConstructorDefault(Effect.succeed(true))),
    note: S.OptionFromNullishOr(S.NonEmptyString).pipe(
      S.withConstructorDefault(Effect.succeedNone)
    ),
  }).pipe(
    $I.annoteSchema("ImportOptions", {
      description: "Import behavior with canonical construction defaults.",
    })
  )
) {}
```

**Carve-out:** The defaults above are illustrative. For a product default, ask
Benjamin and record the decision. Use decoding defaults only when omitted encoded input is
actually valid. Constructor-only defaults do not make a required wire key
optional. Do not default values such as identity, authorization, provenance,
money, or timestamps unless the domain defines one canonical value.

**Proof:** Assert constructor behavior, decoded boundary behavior, and encoded
output separately.

### Pattern 4: Turn finite case bags into an exhaustive tagged union

**Rationale:** A discriminator makes invalid combinations unrepresentable and
gives construction, guards, and exhaustive matching one source of truth. Each
member declares only the fields its case has, so a rule such as "a queued job
has no result" is enforced by the type, the constructor and the decoder, not
by a check.

**Smell:**

```ts
interface Job {
  readonly kind: "queued" | "completed";
  readonly queuedAt?: string;
  readonly completedAt?: string;
  readonly result?: string;
}
```

**Target:**

```ts
import { make } from "@beep/identity/Id";
import { LiteralKit } from "@beep/schema/LiteralKit";
import * as DateTime from "effect/DateTime";
import * as S from "effect/Schema";
import * as Tuple from "effect/Tuple";

// Illustrative package composer; no registered workspace package is assumed.
const { $ExampleId } = make("example");
const $I = $ExampleId.create("SessionPrompt");
const JobKind = LiteralKit(["queued", "completed"]);

class JobQueued extends S.Opaque<JobQueued, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("queued"),
    queuedAt: S.DateTimeUtcFromString,
  }).pipe(
    $I.annoteSchema("JobQueued", {
      description: "Job waiting to be processed.",
    })
  )
) {}

class JobCompleted extends S.Opaque<JobCompleted, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("completed"),
    completedAt: S.DateTimeUtcFromString,
    result: S.String,
  }).pipe(
    $I.annoteSchema("JobCompleted", {
      description: "Successfully completed job.",
    })
  )
) {}

export const Job = JobKind.mapMembers(() => Tuple.make(JobQueued, JobCompleted)).pipe(
  $I.annoteSchema("Job", { description: "Job lifecycle state discriminated by `kind`." }),
  S.toTaggedUnion("kind")
);

export type Job = typeof Job.Type;

export const summarizeJob = Job.match({
  queued: ({ queuedAt }) => `queued at ${DateTime.formatIso(queuedAt)}`,
  completed: ({ result }) => `completed: ${result}`,
});
```

**Carve-out:** Preserve a required external bag shape at the transport edge,
then decode it into the internal tagged model.

**Proof:** Construct every case through `Job.cases`, test every guard, and
exercise the exhaustive matcher. Adding a case must create a compile-time
obligation at every exhaustive match.

### Pattern 5: Nest unions, one question per union

**Rationale:** A tagged union answers one question about a value. When a
value answers two, one union per question keeps each question's cases,
constructors and matches separate. A new answer to either question is then a
compile error at that question's matches only. The example below has two
independent questions, so the second union is one schema reused as a field.

**Smell:**

```ts
interface Media {
  readonly kind: "image" | "video";
  readonly locked: boolean;
  readonly urls?: ReadonlyArray<string>;
  readonly seconds?: number;
}

// or the same two questions folded into one tag
type MediaTag = "image-full" | "image-locked" | "video-full" | "video-locked";
```

**Target:**

```ts
import { make } from "@beep/identity/Id";
import { LiteralKit } from "@beep/schema/LiteralKit";
import * as A from "effect/Array";
import * as Duration from "effect/Duration";
import * as S from "effect/Schema";
import * as Tuple from "effect/Tuple";

// Illustrative package composer; no registered workspace package is assumed.
const { $ExampleId } = make("example");
const $I = $ExampleId.create("SessionPrompt");

const AccessKind = LiteralKit(["full", "locked"]);

class AccessFull extends S.Opaque<AccessFull, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("full"),
    urls: S.NonEmptyArray(S.URLFromString),
  }).pipe($I.annoteSchema("AccessFull", { description: "Every rendition can be fetched." }))
) {}

class AccessLocked extends S.Opaque<AccessLocked, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("locked"),
  }).pipe($I.annoteSchema("AccessLocked", { description: "The item exists and nothing can be fetched." }))
) {}

export const Access = AccessKind.mapMembers(() => Tuple.make(AccessFull, AccessLocked)).pipe(
  $I.annoteSchema("Access", { description: "What the viewer may fetch of one item." }),
  S.toTaggedUnion("kind")
);

const MediaKind = LiteralKit(["image", "video"]);

class MediaImage extends S.Opaque<MediaImage, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("image"),
    access: Access,
  }).pipe($I.annoteSchema("MediaImage", { description: "A still image." }))
) {}

class MediaVideo extends S.Opaque<MediaVideo, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("video"),
    access: Access,
    duration: S.DurationFromMillis,
  }).pipe($I.annoteSchema("MediaVideo", { description: "A video and its running time." }))
) {}

export const Media = MediaKind.mapMembers(() => Tuple.make(MediaImage, MediaVideo)).pipe(
  $I.annoteSchema("Media", { description: "One gallery item, by kind and then by access." }),
  S.toTaggedUnion("kind")
);

const fetchable = Access.match({
  full: ({ urls }) => `${A.length(urls)} files`,
  locked: () => "locked",
});

export const describeMedia = Media.match({
  image: ({ access }) => `image, ${fetchable(access)}`,
  video: ({ access, duration }) => `video of ${Duration.toSeconds(duration)}s, ${fetchable(access)}`,
});
```

When the first answer decides which second question is asked (a link's site
decides what kinds of target it has), the questions are dependent: each outer
member holds its own inner union, and the outer union is the question code
chooses by first. To read a nesting across ("every locked item, of any
kind"), take a refined view with a type guard
(`Media.pipe(S.refine(isLocked, annotations))`); do not build a second tree.

**Carve-out:** A literal that no answer attaches data to, and that code only
stores, shows or compares, stays a `LiteralKit` field; `LiteralKit.match` is
already exhaustive over it. Add a union only for a question the domain asks.

**Proof:** Construct every case of every union through `.cases`, exercise each
matcher, and assert that a state the unions exclude (a locked item
that lists URLs) cannot survive a decode. Decoding drops an undeclared key; it
does not refuse the input.

### Pattern 6: Call codecs as Effect/Schema free functions; attach only domain helpers

**Rationale:** Guards, decoders, encoders and equivalences are upstream free
functions over the schema (`S.is`, `S.decodeUnknownOption`,
`S.toEquivalence`, ...). Effect caches each schema's parser per AST, so
`S.is(EntityId)(value)` at a call site allocates a closure and reuses the
schema's parser. Use the free functions for codecs and keep schema statics
for behavior whose meaning belongs to the domain (SF-8).

**Smell:**

```ts
import { withStatics } from "@beep/schema/SchemaUtils/withStatics";
import * as S from "effect/Schema";

const EntityIdBase = S.String.pipe(S.brand("EntityId"));
export const EntityId = EntityIdBase.pipe(
  withStatics((schema) => ({
    decodeOption: S.decodeUnknownOption(schema),
    equivalence: S.toEquivalence(schema),
  }))
);
```

**Target:**

```ts
import * as S from "effect/Schema";

const EntityIdBase = S.String.pipe(S.brand("EntityId"));
export const EntityId = EntityIdBase;

// at the call site, or hoisted once when a module calls it repeatedly
const decodeEntityId = S.decodeUnknownOption(EntityId);
const sameEntityId = S.toEquivalence(EntityId);
```

`withStatics` is available for domain helpers
(constructors such as `create` or `fromParts`, renderers such as `toHtml`).

**Carve-out:** A codec bound with parse options belongs in one named
module-level function next to the schema, so every caller shares the options.
Avoid attaching unrelated algorithms, runtime services, or functions that
create an import cycle.

**Proof:** Review the diff for codec facades or a helper wall under SF-8,
and test that the schema remains constructible and decodable.

### Pattern 7: Keep decoding and JSON in Effect/Schema

**Rationale:** External data is fallible. The boundary should expose that
fallibility rather than conceal it behind assertions, native JSON calls, or
untyped throws.

**Smell:**

```ts
import * as S from "effect/Schema";

const TaskInput = S.Struct({ id: S.String, title: S.String });
type TaskInput = typeof TaskInput.Type;
declare const text: string;
const payload = JSON.parse(text) as TaskInput;
```

**Target:**

```ts
import * as S from "effect/Schema";

const TaskInput = S.Struct({ id: S.String, title: S.String });
type TaskInput = typeof TaskInput.Type;
const TaskInputFromJson = S.fromJsonString(TaskInput);
const decodeTaskInput = S.decodeUnknownEffect(TaskInput);
const decodeTaskInputJson = S.decodeUnknownEffect(TaskInputFromJson);
```

Map the resulting Schema issue into the existing typed error belonging to the
service, CLI, HTTP, or protocol boundary when it leaves the local module.

**Carve-out:** `S.decodeUnknownOption` or `S.decodeUnknownResult` is suitable
when dropping or inspecting malformed input is deliberately synchronous and
non-throwing. Do not default to synchronous throwing codecs.

**Proof:** Test valid input, malformed JSON, structurally invalid input, and
typed error translation at the owning boundary.

### Pattern 8: Prove schemas with generated data and laws

**Rationale:** Examples prove anecdotes. Schema-derived properties test claims
across the modeled domain and expose over-broad or impossible schemas.

For every changed named schema, show that the generator still produces valid
values. SF-7 specifies the property test for a new named schema.

```ts
import { expect, it } from "@effect/vitest";
import * as Arbitrary from "effect/Arbitrary";
import * as S from "effect/Schema";

const MySchema = S.Struct({ id: S.String });

it.prop("MySchema generates only valid values", [Arbitrary.schema(MySchema)], ([value]) => {
  expect(S.is(MySchema)(value)).toBe(true);
});
```

`Arbitrary.schema` throws when it cannot derive a generator, so a passing
property also proves the schema is generatable.

For meaningful codecs, transforms, refinements, defaults, or equivalence:

```ts
import { expect, it } from "@effect/vitest";
import * as Arbitrary from "effect/Arbitrary";
import * as Effect from "effect/Effect";
import * as S from "effect/Schema";

const MySchema = S.Struct({ id: S.String });
const encode = S.encodeEffect(MySchema);
const decode = S.decodeUnknownEffect(MySchema);
const equivalent = S.toEquivalence(MySchema);

it.effect.prop("MySchema round-trips", [Arbitrary.schema(MySchema)], ([value]) =>
  Effect.gen(function* () {
    const encoded = yield* encode(value);
    const decoded = yield* decode(encoded);
    expect(equivalent(decoded, value)).toBe(true);
  })
);
```

Also assert exact encoded examples whenever compatibility, persistence, or a
wire contract matters.

**Carve-out:** Not every schema needs every possible law. Choose laws that
match real semantics. A deliberately lossy normalization may require
idempotence or canonical-form laws instead of equality after round trip.

**Proof:** All changed named schemas derive and sample without warnings;
generated values satisfy their source schema; all claimed round-trip,
invariant, default, transform, codec, and equivalence laws pass.

### Pattern 9: Port semantics with a disposition ledger

**Rationale:** A file-copy checklist misses behavior, while an unbounded
"redesign" silently drops features. A semantic ledger permits local
improvement while proving source completeness.

Use this record:

| Source item | Source evidence | Disposition | Local target | Reason | Proof |
| --- | --- | --- | --- | --- | --- |
| Upstream row model | exports + tests | redesigned | Local row schema | schema-owned invariant | property + parity tests |

Allowed dispositions:

- `ported`: recognizable local equivalent;
- `subsumed`: behavior is provided by a broader local primitive;
- `redesigned`: capability is preserved through a stronger local model;
- `rejected`: intentionally omitted with a documented incompatibility or
  non-goal.

**Carve-out:** A source directory layout may be mirrored for traceability when
that improves auditability, but local architecture and public package
boundaries still govern.

**Proof:** Every source file, export, and test appears exactly once in the
ledger, and every accepted capability has an executable local proof.

## Documentation and Annotation Review

Review every touched export against `docs/standards/documentation.md` and the
schema descriptions against SF-1:

- the lead says what the symbol is for, and a schema's lead is its description;
- a helper whose use is unclear has a titled `ts` example with real sample
  data and a `// =>` result;
- every export carries one `@category` of the thirteen, and no refused tag;
- **Gotchas** names a real trap, and **Details** what a parameter means;
- schema descriptions, key annotations, and check messages explain the domain;
- examples use real exports, type-check and run.

## Verification Contract

Build the verification matrix from the task rather than pasting unrelated
repo-wide commands.

At minimum:

1. inspect the final diff and run `git diff --check`;
2. run focused formatting and lint checks. Use
   `bun run beep laws format <files>` to check formatting and
   `bun run format -- <files>` to repair it within the file fence;
3. run the target package's TypeScript check with Effect diagnostics;
4. run focused unit and property tests as described in `docs/building.md`;
5. review against SF-1 to SF-10 and run the relevant law checks. Run
   `bun run beep laws defaults` for defaults, absence, and normalization.
   The Effect import check is `bun run beep laws imports`. Repair imports in
   authorized files with `bun run beep laws imports --write <files>`;
6. type-check changed public API examples and test the behavior they show;
7. perform the scaled adversarial review and close its findings;
8. run `bun run check:changed` before a commit and `bun run check` before a
   push, subject to the task's file and action fences. See `docs/commands.md`
   for each gate's coverage. For the full suite on demand, run
   `bun run check:full`. Report any skipped gate and its reason.

Do not run formatters in write mode outside the authorized file fence. Do not
regenerate whole-repository standards snapshots on a feature change.

If the final gate fails:

- preserve its exact command and first actionable error;
- determine whether the failure is introduced, inherited, unrelated, or
  environmental;
- fix only introduced, in-scope failures;
- rerun the narrow failing lane before rerunning the full gate;
- report unresolved external blockers without claiming success.

## Final Response Contract

Lead with the outcome. Include:

- what schemas, invariants, and behavior changed;
- what was deliberately left outside the schema and why;
- compatibility or port-ledger disposition;
- exact verification commands and results;
- attributable unresolved failures, if any;
- confirmation that no unauthorized git publication action occurred.
````
