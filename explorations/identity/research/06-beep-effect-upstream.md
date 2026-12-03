---
type: Research
title: "Lane 06: the beep-effect identity pattern, for contrast"
description: "How beep-effect builds, registers, lints and calls its identity composers, what it changed since our copy, and which of its ideas the redesign should keep or drop."
from: explorations/identity
---

# Lane 06: the beep-effect identity pattern, for contrast

The redesign has no upstream. This report records what beep-effect does with `@beep/identity` so the design knows
what it is leaving. It was read at beep-effect `6220169e5c1` (its HEAD on 2026-12-03), read-only. Files of the other
repository are cited as `beep-effect:<path>`; files of this one by repo-relative path.

Every count below names the command that produced it. In the commands, `$G` stands for this ripgrep glob set,
run from the repository root:

```sh
G=(-g '*.ts' -g '*.tsx' -g '!node_modules' -g '!**/dist/**' -g '!**/build/**' -g '!.repos' \
   -g '!**/generated/**' -g '!.claude' -g '!.scratch')
```

Multi-line counts use `rg -P -U --count-matches` summed with awk, never `rg -o | wc -l`, which counts the lines of a
multi-line match instead of the matches.

## 1. The package upstream, and what changed since our copy

The upstream source tree (`find src -type f | xargs wc -l`, in `beep-effect:packages/foundation/modeling/identity`):

| File | Lines | Role |
| --- | ---: | --- |
| `src/packages.ts` | 4,271 | The central registry: 223 `export const $XxxId` composers |
| `src/Id.ts` | 2,121 | `IdentityComposer`, `createComposer`, `make` |
| `src/Term.ts` | 1,932 | Declared-term registry model: shards, snapshot, `TermIri`, `CodeId`, release checks |
| `src/internal/generated/Registry.data.ts` | 965 | Generated literal data: 42 namespaces, bindings, deprecations |
| `src/Iri.ts` | 953 | RFC 3987 `IRI`, `IRIReference`, `AbsoluteIRI` schemas |
| `src/Registry.ts` | 729 | The CURIE codec: expand, contract, mint, deprecation chains |
| `src/PnLocal.ts` | 452 | SPARQL `PN_LOCAL` grammar for safe CURIE locals |
| `src/IdentityRegistry.ts` | 373 | Registry lookups over `RegistryBindings` |
| `src/Fibered.ts` | 219 | Fibered identity helpers |
| `src/index.ts` | 185 | Barrel |
| `src/Vocab.ts` | 107 | `VocabShape`, `Curie`, `Predicate`, `Expand` types |
| `src/internal/Segment.ts`, `src/internal/schemaStatics.ts` | 107, 98 | Segment validation, static preservation |
| `src/Root.ts`, `src/Defect.ts`, `src/Authority.ts` | 63, 43, 38 | Registry-free root, invariant defect, authority constant |
| **Total** | **12,656** | |

Upstream also keeps `registry/namespaces/*.json` (42 shards, `ls registry/namespaces | wc -l`) and
`registry/term-snapshot.json`, the sources of `Registry.data.ts`.

**Nothing changed since our copy.** `git -C beep-effect log --oneline 27cb31276e38..HEAD --
packages/foundation/modeling/identity` prints no commit (the range holds 16 commits in all, none touching the
package). `diff -rq` between the two `src` trees shows every vendored file differing only by its first line, the
provenance header `bun run beep vendor sync` writes (`diff beep-effect:.../src/Id.ts
packages/foundation/modeling/identity/src/Id.ts` prints one added line). One file is upstream only: `src/Registry.ts`,
the CURIE codec, which our `vendor.json` does not list. Our copy is 11,942 lines (`wc -l` over the same tree).

The last changes before our base, by theme, from `git log -- packages/foundation/modeling/identity/src/Id.ts` (42
commits) and `-- src/packages.ts` (213 commits):

- **Declared terms split from code identity** (#3439, #3449, 2026-11-22): a term registry with shards, a snapshot and a
  release rule, so a published IRI leaves only through a deprecation. Motivated by an audit finding quoted in section 5.
- **Bundle hygiene** (#3422 "make every registry composer an independent pure leaf", #3431 `Root.ts`, 2026-11-19).
- **One annotation grammar** (#1990 "canonical IdentityComposer annotations ($I.annoteSchema, annote, annoteKey)",
  2026-10-21; #2410 "isolate and enforce schema static preservation", 2026-10-31).
- **No-throw kit** (`057fe0dc8ff`, `7bb668d143a`, 2026-11-29): the invariant `defect` replaced thrown errors.

## 2. `packages.ts`: the central registry and its tooling

### How it is built

`beep-effect:packages/foundation/modeling/identity/src/packages.ts:52` builds the root:

```ts
export const $I = Identity.make("beep", { authority: IdentityAuthority, prefix: "beep" }).$BeepId;
```

Two pure `$I.compose(...)` groups follow: `generatedComposers` (219 slugs, lines 55-279,
`sed -n 55,340p src/packages.ts | rg -c '^\s+"'`) and `generatedLabComposers` (7 lab slugs, lines 280-288, inside
`// GENERATED LAB COMPOSERS` markers). The groups exist only as the list the tools read and as the source of the
`RegisteredComposers` type; a `$LangExtractId` alias at line 316 papers over the accessor that `compose` derives from
the slug `langextract` (`$LangextractId`). Each package then gets its own exported leaf with a JSDoc block, 223 in all
(`rg -c '^export const \$' src/packages.ts`), for example line 341:

```ts
export const $ApiDocsId: Identity.IdentityComposer<"@beep/api-docs"> = /*#__PURE__*/ $I.create("api-docs");
```

Each leaf block is 17 lines of JSDoc and code, which is why the file is 4,271 lines for 223 one-line facts.

### Who writes and checks it

- **`beep create-package`** registers the new slug and writes its leaf through ts-morph:
  `beep-effect:packages/tooling/tool/cli/src/commands/CreatePackage/internal/IdentityRegistration.ts` (375 lines),
  `IdentityExportBlock.ts` (109), `IdentityBulkRegistration.ts` (75), `LabIdentitySegment.ts` (386).
- **`beep lint identity-registry`** (`beep-effect:packages/tooling/tool/cli/src/commands/Lint/IdentityRegistry.ts`,
  783 lines) enforces, per its header: every `@beep/*` workspace has a slug and a leaf; each leaf is an independent
  pure `$I.create("<slug>")` whose literal equals its slug; lab packages sit inside the lab markers; no package outside
  `@beep/identity` builds its own root with `make(...)`; `$BeepId` appears only in `src/internal/<Composer>.ts`
  leaves; and the declared-term registry keeps every term a base ref published. `--fix` regenerates; the marker
  comment at line 323 says "On merge conflict, rerun `bun run beep lint identity-registry --fix`".
- **`beep identity registry | rebind | deprecate`** (`beep-effect:packages/tooling/tool/cli/src/commands/Identity/`,
  `Registry.ts` 1,770 lines, `ShardEdit.ts` 763, `RegistryBase.ts` 176) generate `Registry.data.ts` and the term
  snapshot from the shards and edit shards.

The identity tooling is 3,692 lines across the lint and the `Identity` commands, plus 945 lines in create-package
(the three `Identity*.ts` files and `LabIdentitySegment.ts`), 4,637 in all (`wc -l` over the files named above).

### The `Root.ts` leaf pattern and why it exists

`beep-effect:packages/foundation/modeling/identity/src/Root.ts:60` builds the same root without importing
`packages.ts`:

```ts
export const $BeepId: Identity.IdentityComposer<"@beep"> = Identity.make("beep", {
  authority: IdentityAuthority,
  prefix: "beep",
}).$BeepId;
```

A package whose modules land in a deployed bundle derives its composer in a leaf, as
`beep-effect:packages/foundation/modeling/schema/src/internal/SchemaId.ts` does:

```ts
export const $SchemaId = /*#__PURE__*/ $BeepId.create("schema");
```

The reason is the bundle graph. Importing one composer from `packages.ts` put the whole registry module in the
Lambda handler bundles of the CI runners, so registering any new package changed those bundles, their source maps
and their hashes (Root.ts module header; commit `a673b306097`, #3431, "keep the identity registry out of the Lambda
handler bundles"). Upstream has only three leaf packages: `rg --files -g '**/src/internal/*Id.ts'` outside the
identity package finds `ci-runners/src/internal/InfraCiRunnersId.ts`,
`alchemy-github-runners/src/internal/AlchemyGithubRunnersId.ts` and `schema/src/internal/SchemaId.ts`.

Our repository took the leaf shape and made it universal: 18 packages have `src/internal/identity.ts`
(`rg --files -g '**/src/internal/identity.ts' | wc -l`).

### What the central registry costs

1. **Churn on a shared file.** 213 commits touch `packages.ts`, 29 of them since 2026-11-03
   (`git log --since=2026-11-03 --oneline -- .../src/packages.ts | wc -l`). Every new, renamed or retired package
   edits it, so parallel branches conflict on it; the file carries a conflict-recovery instruction in a comment.
2. **Bundle coupling.** The registry module had to be split from the root (`Root.ts`) and every leaf made pure
   (#3422) so one import would not drag in 223 composers.
3. **A second home for the package list.** The workspace manifests already list the packages; the registry repeats
   them and needs a 783-line lint plus ts-morph writers to keep the two in step.
4. **Indirection at the call site.** A package imports its own name from another package
   (`import { $GithubId } from "@beep/identity/packages"`), so renaming a package touches `@beep/identity`.
5. **Accessor derivation quirks.** `compose` derives `$LangextractId` from `langextract`; the registry needed an alias.
6. **Size.** 4,271 lines of near-identical JSDoc, all of it vendored into this repository, where we import five of
   its exports (section 4).

### What the registry gives that per-package files lose

1. **One list to check for collisions.** Two packages cannot claim one slug, because the slugs are keys of one
   `compose` call. With per-package files a collision check must scan the files.
2. **An enforced root.** The lint forbids any package from calling `make(...)` for its own root, so every identifier
   starts `@beep/`. Our repository already has two roots: `Id.make("inventory")` in nine product packages and the
   vendored `$I` (`@beep/...`) in nine foundation, driver and infra packages (listing of the 18 files, section 4).
3. **IRI namespace registration.** The `beep` authority (`https://beep-effect.com/ns/`, `src/Authority.ts`) and the
   prefix make every composer carry `iri` and `curie`. A package-local `make("inventory")` with no authority has
   neither.
4. **Generated `Registry.data.ts`.** Upstream generates it from shards, with a snapshot gate on published terms. Our
   copy has the generated file and none of its sources or generator, so it is frozen beep-effect data.

## 3. How upstream call sites use a composer

### The per-file composer

Almost every upstream module that annotates anything opens with a file-level child composer named `$I`:

```ts
const $I = $GithubId.create("GitHubContent");
```

(`beep-effect:packages/drivers/github/src/GitHubContent.ts:30`). 3,700 such lines exist
(`rg -o $G 'const \$I = \$\w+Id\.create\("[^"]*"\)' .`), across 215 packages (each file walked up to its nearest
`package.json`) out of 11,591 TypeScript files (`rg --files $G . | wc -l`). The argument is the module's path under
`src` without extension in 2,829 of them, a prefix or suffix of it in 753, and something else in 118 (awk comparison
of the argument with the path after `/src/`). `standards/effect-first-development.md:59` states the rule:
`const $I = $PackageNameId.create("relative/path/to/file/from/package/src")`.

### Method counts on `$I` (whole repository, identity package included)

Command: `rg -o --no-filename $G "\\\$I\\.$m\\b" . | wc -l` and `rg -l ... | wc -l` per method; the template tag is
`` rg -o $G '\$I`' ``.

| Member | Calls | Files |
| --- | ---: | ---: |
| `annoteSchema` | 17,663 | 2,998 |
| `annoteKey` | 4,509 | 408 |
| template tag `` $I`Name` `` | 3,471 | 1,481 |
| `annote` | 3,256 | 876 |
| `annoteError` | 1,186 | 693 |
| `create` | 319 | 23 |
| `compose` | 48 | 13 |
| `make` | 41 | 18 |
| `class` | 29 | 7 |
| `key` | 23 | 4 |
| `annoteClass` | 3 | 3 |
| `annoteHttp` | 1 | 1 |

Five members carry the load. `annoteClass`, `annoteHttp`, `class`, `key`, `rebase`, `symbol`, `string`, `curie` and
`vocabRegistry` are close to unused: outside the identity package, `\$[A-Za-z]*\.rebase\(`, `.curie`, `.symbol(` and
`.vocabRegistry` match 0 times, `.iri` 9 times in 6 files, `.class(` 32 times in 5 files, `.key(` 13 times in 2.

### The dominant shapes, and what receives them

Counts with `rg -P -U --count-matches` summed:

| Shape | Matches | Files |
| --- | ---: | ---: |
| `X.pipe($I.annoteSchema("Name", {...}))` on structs, literals, brands, unions | 16,281 | 2,905 |
| `.pipe($I.annoteKey("Parent.key", {...}))` on struct fields | 4,076 | 401 |
| `S.Class<X>($I\`X\`)({...}, $I.annote("X", {...}))` trailing argument (`\}\s*,\s*\$I\.annote\(`) | 1,887 | 495 |
| `S.TaggedError<X>($I\`X\`)` | 1,295 | |
| `$I.annoteError<X>(...)` | 1,181 | |
| `S.Class<...>($I\`...\`)` | 828 of 945 `extends S.Class<` | |
| `Context.Service<...>()($I\`...\`)` | 670 of 1,010 `extends Context.Service<` | |
| checks and filters, `S.isX(..., $I.annote(...))` | 669 | 262 |
| `S.TaggedClass<...>($I\`...\`)` | 158 | |
| `Context.Reference<...>($I\`...\`)` | 21 | |

No `Rpc.make($I...)`, `HttpApi.make($I...)`, `HttpApiGroup.make($I...)` or `Model.Class<X>($I...)` call exists (0
matches each). `annoteHttp` has one caller. The composer serves Schema and `Context.Service`, not the RPC or HTTP API
builders.

A typical class, `beep-effect:packages/drivers/github/src/CheckRun.ts:170`:

```ts
export class CheckRunOutput extends S.Class<CheckRunOutput, { readonly brand: unique symbol }>($I`CheckRunOutput`)(
  {
    title: S.String.pipe(
      $I.annoteKey("CheckRunOutput.title", { description: "The heading GitHub displays above the check run's summary" })
```

### Repetition the API forces

- The class name appears three times (declaration, template tag, `annote` identifier) in 589 of 945 `S.Class`
  declarations (`class (\w+) extends S\.Class<\1\b[^>]*>\(\s*\$I`\1`\)[\s\S]{0,6000}?\$I\.annote\(\s*"\1"`).
- The service name appears twice in 584 of 1,010 services (`class (\w+) extends Context\.Service<\1\b[^(]*\(\)\(\s*\$I`\1`).
- A `const` and its `annoteSchema` identifier repeat the name 7,703 times (`const (\w+) = [^;]{0,3000}?\$I\.annoteSchema\(\s*"\1"`).
- `annoteKey` is called with a dotted `"Parent.key"` string 4,301 times (`\$I\.annoteKey\(\s*"\w+\.\w+"`): the parent
  and the key are both typed by hand, though the class and the field name are known at the call site. The curried
  typed form `annoteKey<Parent>()` is used 2 times.

### Upstream is not consistent either

Bare annotations remain beside the composer: `.annotateKey({` 11,074 matches in 824 files, `.annotate({` 2,116 in
133, `.annotate({ identifier:` 91 in 34, `S.Class<X>("literal")` 90 in 36, `Context.Service<...>()("literal")` 223 in
138. The standard allows a raw `.annotate({...})` on a field (`standards/effect-first-development.md:336`), and the
two lint rules below forbid only a composer used in the wrong form, not the absence of a composer.

### Wrappers built over the composer

`rg -l $G 'IdentityComposer<'` outside the identity package and tests finds 7 files. Two are wrappers:

- `beep-effect:packages/foundation/modeling/epistemics/src/Factory/Factory.model.ts:62` defines
  `export type SchemaIdentity = IdentityComposer<string>;` and 27 declarations take `readonly $I: SchemaIdentity`
  (`rg -c 'readonly \$I: SchemaIdentity' packages/foundation/modeling/epistemics/src`), so a caller-owned composer
  names the schemas a factory builds.
- `beep-effect:packages/shared/domain/src/entity/EntityId.ts:472` takes `identity: IdentityComposer<string>` to mint
  entity id schemas.

Both say the same thing: the composer is passed around as a value whose only use is "name the thing I build", with
the full 20-member interface as the parameter type. No wrapper in `@beep/schema` adds verbs; the missing verbs show up
instead as the repetition above and as the two lint rules.

## 4. The ontology half: who uses it, upstream and here

### Upstream

Imports per module outside the identity package (`rg -o --no-filename $G 'from "@beep/identity(/[A-Za-z]+)?"' .`):

| Module | beep-effect | inventory-import |
| --- | ---: | ---: |
| `@beep/identity/packages` | 3,011 | 176 |
| `@beep/identity` (barrel) | 638 | 2 |
| `@beep/identity/Iri` | 184 | 0 |
| `@beep/identity/Registry` | 112 | not vendored |
| `@beep/identity/Term` | 105 | 0 |
| `@beep/identity/Root` | 9 | 2 |
| `@beep/identity/Defect` | 9 | 7 |
| `@beep/identity/Id` | 0 | 10 |
| `@beep/identity/Vocab` | 0 | 6 |
| `@beep/identity/Authority` | 4 | 0 |
| `@beep/identity/IdentityRegistry` | 2 | 0 |
| `@beep/identity/PnLocal` | 1 | 0 |
| `@beep/identity/Fibered` | 1 | 0 |

Upstream the RDF half is live. `Iri` is used by `rdf` (11 files), `ontology` (11), `law-practice/domain` (4),
`jsonc` (4), `text` (3), `annotation` (3) and a 51-file `scratchpad/effect-ontology`. `Registry` and `Term` serve
`ontology`, `annotation`, `nlp-processing`, `langextract`, `semantic-web`, `law-practice/use-cases` and the CLI. The
named imports are `IRI` (170), `TermIri` (72), `iri` (60), `TermSnapshot` (18), `IRIReference` (16), `RegistryVocab`
(10), `RegistryTable` and `RegistryShard` (9 each), then the codec functions `mint`, `view`, `expand`, `contract`
(`rg -o ... 'import (type )?\{[^}]+\} from "@beep/identity/(Registry|Term|Iri)"'`, split and counted). These are IRI
syntax, the published term set and the CURIE codec: the knowledge stack's needs, not schema naming.

### Here

None of `Term`, `Iri`, `PnLocal`, `IdentityRegistry` or `Fibered` is imported anywhere outside the identity package
(counts above). The composer members that project to RDF (`.iri`, `.curie`, `.rebase(`, `.class(`, `.key(`,
`.vocabRegistry`, `.symbol(`, `.annoteHttp(`, `.annoteClass(`) match 0 times outside the package. What is live:

- `Vocab`: 6 type-only imports of `Curie` and `VocabShape`, in `packages/foundation/modeling/vocabulary/src/Pointer.ts:27`,
  `packages/foundation/modeling/vocabulary/src/Rdf.vocab.ts:11`, `packages/kernel/src/Terms.rules.ts:11` and three
  tests. Our vocabulary package defines its own vocabulary and uses only these two type shapes.
- `Defect`: 7 imports of `defect` in `@beep/utils` and `@beep/schema`; it has nothing to do with identity.
- `Id`: 10 imports, all `import * as Id from "@beep/identity/Id"` in a `src/internal/identity.ts` or the
  create-package template (`packages/tooling/tool/cli/src/commands/CreatePackage/CreatePackage.data.ts:416`).
- `packages`: 176 imports of five names: `$RepoCliId` 159, `$I` 10, `$UtilsId` 5, `$SchemaId` 1, `$CiopsId` 1, and
  `$RepoUtilsId` twice through the barrel. 161 of the 176 are in `packages/tooling/tool`.

Inside the package, `Id.ts` imports only `Defect`, `internal/Segment`, `internal/schemaStatics` and types from
`Authority`, `internal/generated/Registry.data` (`RegistryVocab`) and `Vocab` (`rg -n '^import' src/*.ts`). `Term.ts`
and `Iri.ts` import `$IdentityId` from `packages.ts`; nothing imports them back. So `Term.ts`, `Iri.ts`, `PnLocal.ts`,
`IdentityRegistry.ts`, `Fibered.ts` and `packages.ts` (8,206 of 11,942 lines, `wc -l`) are reachable
only from the barrel and their own tests. `Registry.data.ts` (966 lines) is reached by `Id.ts` only as a type, for
the default vocabulary of a composer, and it describes beep-effect's 42 namespaces, none of them ours.

Our 18 composer files, two roots and two shapes (`rg -N '^export const' <each src/internal/identity.ts>`):

```ts
export const $KernelId = Id.make("inventory").$InventoryId.compose("kernel").$KernelId
export const $AccessWebId = Id.make("inventory").$InventoryId.compose("access").$AccessId.compose("web").$WebId
export const $CsvId = $I.compose("csv").$CsvId
```

Nine product packages use `Id.make("inventory")` (`kernel`, `ontology`, `review`, `form`, the four `access/*`,
`usage/contract`); nine foundation, driver and infra packages use the vendored `$I`, whose identifiers start `@beep/`.
Upstream would write the third line as `$I.create("csv")`; we use `compose(...).$CsvId`, which builds a record to read
one key from it.

## 5. What upstream's documents say about identity

530 Markdown files mention the package or its verbs (`rg -l -i -g '*.md' '@beep/identity|\$I\.annote|annoteSchema|identity composer' . | wc -l`).
The rules that matter are in `beep-effect:standards/effect-first-development.md` EF-8 and EF-12, the JSDoc pattern
and two lint rules.

Rules worth carrying over, verbatim:

- EF-8, line 231: "Service identity must use package-specific composer `.create("path")` and the tagged template key
  form `$I\`ServiceName\``."
- EF-12, lines 316-321: "Non-class schemas (structs, literals and `LiteralKit`, brands, unions, tagged unions)
  annotate with `.pipe($I.annoteSchema("Name", {...}))`, never `.annotate($I.annote(...))`. `annoteSchema` writes the
  same identifier, title and schema id, types its extras against the schema, and keeps the schema's statics: a raw
  `.annotate` on an `S.toTaggedUnion(...)` result drops `match`, `cases`, `guards` and `isAnyOf` at runtime."
- EF-12, lines 329-330: "Never hand-build `{ identifier: $I\`Name\`, ... }`: it skips the schema id, IRI and CURIE
  the composer writes."
- EF-12, lines 331-333: "A caller-supplied `title` wins over the title the composer derives from the identifier;
  `identifier`, `schemaId`, `iri` and `curie` always come from the identity."
- EF-12, line 343: "Annotation descriptions should encode intent, not repeat the symbol name."
- `beep-effect:.patterns/jsdoc-documentation.md:60-66` ("Lead source"): "An annotated schema or schema-backed class
  takes its lead from its own `$I.annote*` `description` ... Docgen supplies the derived lead when the block has no
  lead". The annotation is the single source of a symbol's one-line description.
- `beep-effect:standards/architecture/DECISIONS.md:1428-1438`: `$I.annoteError` "returns identity metadata and
  documentation extras and installs no hook"; class equivalence is Effect's own.

Enforcement upstream is two GritQL rules run by Biome
(`beep-effect:packages/tooling/policy-pack/lint-rules/rules/prefer-identity-annote-pipe.grit`,
`no-hand-built-identity-annotation.grit`). They reject a composer in the wrong form; neither requires a composer.
The second says so: "String-literal identifiers (`identifier: "Foo"`) are out of scope."

Complaints and problems recorded upstream:

- `beep-effect:goals/text-knowledge-stack-rebuild/research/2026-11-08-reader-b-modeling-audit.md:481`, ranked smell 2:
  "IRIs derive from TS package and file paths (`Ontology.models`)" ... "Refactoring changes published identifiers;
  code identity is confused with term identity" ... "Separate `CodeId` from `TermIri`; terms minted in a versioned,
  explicit namespace". This led to #3439 and #3449.
- The same audit, smell 3: "Registry fragments; `prov:`/`oa:`/`xsd:` not expandable".
- `beep-effect:standards/effect-first-development.md:336-338`: "When a recursive class's own base expression trips
  TS2310 on the pipe form, apply the helper directly: `$I.annoteKey("Parent.key", {...})(S.suspend(() => Node))`." The
  pipe form fails the type checker in recursive classes.
- `DECISIONS.md:1500-1506`: hand-derived comparators with "explicit `annoteClass<S.declare<Self>, ...>` type
  arguments were re-deriving what the hook receives; across ~390 declarations they also registered as Fallow clones,
  grew a consumer bundle, and produced a base-type cycle under docgen's `tsc`." `annoteClass` now has 3 callers.
- The marker comment in `packages.ts:323`: "On merge conflict, rerun `bun run beep lint identity-registry --fix`."

I found no document in which upstream calls the composer syntax itself awkward; the evidence of awkwardness is the
repetition counts and the rules written to steer people to the right one of five annotation verbs.

## What this means for the redesign

### Ideas worth keeping

1. **A file-level child composer**, so a file names its things by short names. Upstream's
   `create("<path under src>")` matches the file path 2,829 times in 3,700; the path could be derived or checked
   rather than typed.
2. **The identifier is never written by hand.** `identifier`, schema id and title come from the composer; a caller
   title wins over the derived one (EF-12). Our check can carry both GritQL rules' intent.
3. **Static preservation.** `annoteSchema` returns the schema with its statics (`match`, `cases`, `guards`) kept,
   which a raw `.annotate` loses (#2410, `internal/schemaStatics.ts`). Any new verb for non-class schemas must keep it.
4. **The description as the one source of a symbol's lead** (`.patterns/jsdoc-documentation.md` "Lead source").
5. **Pure, independent per-package composers** so a bundle loads only its own; our `src/internal/identity.ts` already
   does this without a registry.
6. **A collision check over all composers**, which the registry gave for free. A per-package design needs a command
   that reads every `src/internal/identity.ts` and the workspace manifests.
7. **Separating code identity from term identity**, if this repository ever publishes IRIs: code identifiers can move
   with files; published terms cannot.

### Ideas to drop

1. **`packages.ts` and its registry tooling.** We use 5 of its 223 exports; the per-package file removes the shared
   file (4,271 lines), its 213-commit churn, its conflict instructions, and the 4,637 lines of lint, `identity`
   commands and create-package code upstream keeps it with.
2. **The RDF half, here.** `Term`, `Iri`, `PnLocal`, `IdentityRegistry`, `Fibered` and the generated
   `Registry.data.ts` have 0 importers outside the package; the RDF composer members have 0 callers. What
   `@beep/vocabulary` and `@beep/kernel` need is two types (`Curie`, `VocabShape`), which can live in the vocabulary
   package. The `beep-effect.com` authority means nothing for this product.
3. **Rarely used verbs**: `annoteClass` (3 upstream callers, 0 here), `annoteHttp` (1, 0), `class` and `key` (ontology
   fold only), `rebase`, `symbol`, `string`, `vocabRegistry`.
4. **`compose(...)` for a single segment**, which builds a record to read one `$XxxId` key and derives accessor names
   with casing quirks (`$LangextractId`).
5. **`Defect` inside identity.** It is an invariant helper used by `@beep/utils` and `@beep/schema`, unrelated to
   naming.

### The awkward parts, as upstream itself lives them

1. **Names typed two or three times**: 589 of 945 classes write the class name three times, 584 of 1,010 services
   twice, 7,703 schemas repeat their `const` name. A verb that takes the name once and returns both the key and the
   annotation (or a class-builder that reads it) removes this.
2. **Five annotation verbs chosen by schema kind** (`annote` for classes and checks, `annoteSchema` for non-class
   schemas, `annoteKey` for fields, `annoteError` for errors, the template tag for keys), with a standard and two lint
   rules to keep them apart. A redesign could pick the verb by what it is given, or offer one verb per Effect API that
   receives an identity.
3. **`annoteKey("Parent.key", ...)`** spelled by hand 4,301 times, and failing in the pipe form inside recursive
   classes (TS2310).
4. **The composer as a parameter type**: wrappers type it `IdentityComposer<string>` (20 members) when they need only
   "name this".
5. **Composers do not cover RPC, HTTP API or `Model.Class`**: 0 call sites upstream. Ours must decide whether
   `@alchemy.run/domain` blocks (the capture's `Catalog.model.ts:147` example) and our RPC groups get a verb.
6. **Consistency is not enforced.** Upstream still has 11,074 bare `.annotateKey({` and 223 string-literal service
   keys, because its rules police the form of composer use, not its presence. Benjamin's request for repository-wide
   enforcement goes beyond what upstream does; there is no upstream rule to copy for it.

### Options for the redesign

- **A. Keep `IdentityComposer`, trim it.** Drop the registry, the RDF modules and the rare verbs; add a one-call
  package composer (`Id.package("access/web")` or similar) so `internal/identity.ts` is one short line. Cheapest;
  keeps the five-verb grammar and the repetition.
- **B. Reshape the verbs around the receiving API.** One verb per receiver (schema class, non-class schema, field,
  error, service, domain block, RPC), each taking the name once. Removes the triple-name repetition and makes a
  presence check possible ("every `S.Class`, `Context.Service` and domain block passes through the composer").
- **C. Derive the file path.** Make the file-level child composer check (or compute) its path from the file, as
  2,829 of 3,700 upstream calls already match, and fail the check where it disagrees.

Each option needs a repository check of composer presence, which upstream never built.

## What I did not check

- I did not run any beep-effect command (no install, no lint, no tests); counts are ripgrep and git over its working
  tree at `6220169e5c1`.
- I did not read `Term.ts`, `Iri.ts`, `Registry.ts` or the identity tooling beyond their headers and imports.
- Regex counts of shapes are lower bounds where a declaration spans unusual formatting (for example a class whose
  `$I.annote` falls more than 6,000 characters after its header). The 215-package figure counts each file's nearest
  `package.json`, which also counts scratchpad and lab workspaces.
- The `scratchpad/` tree of beep-effect is included in the upstream counts; it holds 51 `Iri` importers in
  `scratchpad/effect-ontology` and some composer users.
- I did not look at how this repository's own call sites use the composer beyond the import and RDF-member counts;
  other lanes cover that.
- I did not check beep-effect's goals archive repository, only documents in its working tree.
