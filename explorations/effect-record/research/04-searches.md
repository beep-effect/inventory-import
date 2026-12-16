---
type: Research
title: Record specialist search notes
description: Search expressions, probes, limits and raw counts from the 48 independent symbol audits.
---

# Record specialist search notes

These are the original search notes for the [method](02-method.md). Counts describe
specialist proposals before reconciliation. The [census](03-census.md) owns the final
classification. Commands and probes are evidence from this run. Scratch paths were local.

## R.ReadonlyRecord

````text
R.ReadonlyRecord census
Corpus: .scratch/record/files, 6,225 TypeScript paths at b2e5a1892d4399060cef1ff428bbfec09ade83c5. It includes tests, tooling, configs, and scratchpad; the manifest excludes 115 hashed kit paths and two external skill paths. Checked installed effect 4.2.1 Record.ts:49 and the import standard.

Repeat candidate discovery from the assigned worktree:
  xargs -d '\n' rg -n -U '\bReadonly\s*<\s*(?:(?:Partial\s*<\s*)?Record\s*<|\{\s*\[)' < .scratch/record/files
  xargs -d '\n' rg -n -U '\breadonly\s+\[[^]]+\]\s*\??\s*:|\bReadonlyRecord\b|\b(Record|Readonly)\s+as\b|\b(type|interface)\s+(Record|Readonly|\w*ReadonlyDict\w*)\b' < .scratch/record/files
  xargs -d '\n' rg -n '\([^)]*:\s*Record<[^>]+>\)\s*=>\s*(R\.(map|keys|values|filter|toEntries|some|every|reduce)|Object\.(keys|values|entries))\(' < .scratch/record/files
  xargs -d '\n' rg -li -m1 '@generated|DO NOT EDIT|automatically generated|auto-generated' < .scratch/record/files

Walked every manifest source with the ts-morph TypeScript 6.0.2 compiler API, root compiler options, and its embedded lib declarations. Visit type references, readonly mapped types and singleton readonly index signatures. Resolve Readonly and Record to lib declarations and check explicit key types or their constraints against string | symbol. Walk nested references independently. Exclude mapped types with remapping, homomorphic modifiers or values that depend on the mapped key, and index signatures sharing a declaration with other members, using representative negatives. Report generic key or inference cases for review. Inspect matches in source for fixtures, runtime schema ownership, and known aliases. Existing Effect annotations count as prior adoption; 70 R.ReadonlyRecord tokens in 34 files, including any documentation or namespace references. Direct spellings in fenced examples did not produce a migration candidate. Generated.test.ts:91 is a handwritten index in a test that checks generated Turtle; its type edit belongs in the test. Retain generated outputs and protected files.

1,589 rows across 639 source files:
  1,212 accept (1,211 spelling-only, one privately scoped readonly parameter with traced callers)
    1,121 direct Readonly<Record<K, V>>, 13 optional equivalents preserving Partial, 75 fixed-value mapped types, 2 template index signatures, 1 readonly parameter.
  343 review (337 handwritten string index signatures with known keyof drift, 6 generic-key or inference cases)
  34 reject (28 out-of-domain key types, 2 mapped/homomorphic negatives, 1 mixed declaration, 1 mutable accumulator, 1 runtime codec, 1 prior adoption)
  0 executable examples.

Focused in-memory compiler probe passed on the installed Effect declarations with strict, exactOptionalPropertyTypes and noUncheckedIndexedAccess. It verified type equality for direct string dictionaries, finite mapped keys, unique symbols and Partial placement. It confirmed that keyof { readonly [key: string]: V } is string | number while keyof R.ReadonlyRecord<string, V> is string, and that the two CSS template index signatures keep their template key domain. It also checked an unchecked lookup and expected errors for numeric key arguments and indexed writes. Type erasure preserves the runtime object, access order, identity, symbols, prototypes and existing validation. Prefer a type-only namespace import where the file has no runtime R usage.

Gaps: isolated compiler probes and corpus analysis, without applying the edits or type-checking every owning workspace and consumer. Verify exported type contracts and the Encoded drift tests during migration. The census records explicit readonly dictionary surfaces and the traced private candidate; an unrestricted audit of every mutable Record annotation, inferred object or external alias would require call-site data flow and is outside these counts. Separate native runtime Record operations belong to their own export censuses. Avoid unqualified default or blocking enforcement for handwritten index signatures, numeric/PropertyKey dictionaries and generic or heterogeneous near misses.
````

## R.ReadonlyRecord.IsFiniteString

````text
R.ReadonlyRecord.IsFiniteString census, Effect 4.2.1
Corpus: all 6,225 explicit paths in .scratch/record/files; 877 match "effect/Record".
The tracked TS/TSX/MTS/CTS diff from b2e5a1892d4399060cef1ff428bbfec09ade83c5 to the assigned worktree was empty. Vendor and external ontology exclusions come from the manifest. No direct qualified/imported uses, executable examples, or spelling-only replacements.

Run each search as xargs -d '\n' rg -n --no-heading -e 'PATTERN' < .scratch/record/files (rg no-match batches can produce xargs 123). Patterns:
- ReadonlyRecord\s*\.|IsFiniteString|IsStringLiteral|FiniteLiteral|IsLiteralString|IsStringFinite
- string extends|\$\{infer [^}]+\}\$\{infer|\$\{(bigint|number|string)\}` extends|\{\}\s+extends
- IsPattern|finite.?string|non.?literal.?key|literal.?key|open.?template|finite.?key|template with a hole|open string|written whole as a literal (case insensitive for prose)
Read Identity's IsPattern through NameProblem, PackageNameProblem and Composer.types.ts. Reviewed broad-index checks, template recursion, D1 grammar, AST spelling checks, and schema pattern matches. Runtime S.isPattern, JSONL open string tags, glob literals, and src text matches do not classify TypeScript string key types.

An in-memory TypeScript 6.0.2 compiler probe (bundled with ts-morph; repo CLI is TypeScript 7.0.2) resolved the installed effect/Record declaration. Compared {} extends { [P in T]: 1 } against IsFiniteString<T>. Empty and finite strings and a finite union returned false/true. Broad string, `${string}Id` and `Role${number}` returned true/false. `Role${bigint}` returned true/true, a mixed finite/numeric-template union returned false/boolean, and never returned true/never. Identity checks the whole required-key set before issuing a diagnostic; Effect's recursive conditional distributes across members. No runtime behavioral changes are proposed. Repo-wide compiler and tests were outside the search scope. Search is text-based; aliases without any lexical clues may evade it.

Counts: accept 0, review 0, reject 9, example 0. One close type-only candidate and eight representative negatives. No behavior-preserving type-only or spelling-only substitutions found.
````

## R.ReadonlyRecord.NonLiteralKey

````text
R.ReadonlyRecord.NonLiteralKey — corpus census

Coverage: all 6,225 paths in .scratch/record/files searched with rg. HEAD is e5131f7907d908ceb75d6e0a2ce2151ef1350b36. git diff --name-only b2e5a1892d4399060cef1ff428bbfec09ade83c5 -- '*.ts' '*.tsx' '*.mts' '*.cts' reported no tracked TypeScript changes, including in the working tree. Manifest exclusions follow 02-method.md.

Reproduce by running xargs -d '\n' rg -nH --no-heading -U -e 'PATTERN' < .scratch/record/files for each pattern below. xargs can return 123 when a constituent rg finds no matches.
  NonLiteralKey|IsFiniteString|[Ww]iden.*[Kk]ey|[Kk]ey.*[Ww]iden
  (string|symbol) extends [A-Za-z_$][A-Za-z_$0-9]*[ >?]|extends\s+(string|symbol|PropertyKey)\s*\?\s*(string|symbol)
  (Record|ReadonlyRecord)\s*<\s*(K|Key|Keys|Name|TKey|TName|typeof|keyof|PropertyKey|Extract<|Exclude<|string\s*\|\s*symbol|symbol)\b
  as\s+(Readonly<\s*)?(Record|R\.ReadonlyRecord)\s*<\s*([^,\n]+)
  \bR\.(empty|fromEntries|fromIterableWith|fromIterableBy|filter|filterMap|getSomes|partition|partitionMap|collectOks|collectErrs)\b|\bObject\.fromEntries\b

Results: 0 accept, 1 review, 9 reject, 0 example. Zero references to NonLiteralKey or IsFiniteString in the manifest. The 569 matching constructor/filter lines are discovery leads. Return declarations, casts, generic and computed keys, and caller contracts were used to select candidate sites.

Installed Effect 4.2.1 Record.ts:104 distributes over its key argument. It widens finite strings and unique symbols to their primitive types, preserves open templates such as `row-${number}`, and excludes number from its input domain. A type-only use preserves runtime allocation, access timing, callbacks, collisions and prototype behavior. Most constructors and filters already apply the alias internally. Applying it to string, symbol, or string | symbol in existing broad declarations is spelling-only.

fromKeys is the only unresolved type-only candidate. Its existing cast claims every TKey is present even when the array can omit a key. Its file does not appear in the protected manifest. The public DataTableConfig.urlKeys declaration still promises specific keys, so changing the helper requires type-checking both callers and deciding where to retain the finite-key guarantee. No migration was applied or type-checked. The textual census covers the pinned manifest and does not resolve arbitrary aliases through the compiler.
````

## R.ReadonlyRecord.IntersectKeys

````text
R.ReadonlyRecord.IntersectKeys census at b2e5a1892d4399060cef1ff428bbfec09ade83c5
Coverage includes all 6,225 paths in .scratch/record/files, including fixtures,
tests, tooling, configs and scratchpad. The manifest excludes 115 protected kit
paths and two external skill files. The assigned HEAD's delta adds exploration
Markdown only. The candidate and negative controls are within the manifest.

Reproducible searches from the assigned worktree
  xargs -d '\n' rg -n --no-heading -i 'IntersectKeys|NonLiteralKey|(?:common|shared|overlapping) keys|(?:key intersection|intersection of keys)|\bR\.intersection\b' < .scratch/record/files
  xargs -d '\n' rg -n --no-heading -U -P '(?:\bExtract\s*<\s*(?:keyof\b|\w*Keys?\b)|\bkeyof\s+[^\s&;,<>()]+\s*&\s*keyof\b|\b\w*Keys?\s*&\s*\w*Keys?\b|\b\w*Keys?\s+extends\s+\w*Keys?\s*\?|\[\s*\w+\s+in\s+keyof[^\n]{0,100}\bas\b[^\n]{0,100}\bkeyof\b)' < .scratch/record/files
  xargs -d '\n' rg -n --no-heading -U -P 'keyof\s*\(|\bExtract\s*<[^<>{};]{0,160}\bkeyof\b|\b(?:A|Iterable|Set|HashSet|Arr|Chunk|ReadonlySet|MutableHashSet)\.intersection\b|\.intersection\(' < .scratch/record/files
  rg -n 'EngineOptionKey|EngineOptionsInput|toEngineOptions' packages/foundation/modeling/glob/src

Reviewed direct uses, bare key intersections, generic/mapped alternatives, and
runtime overlaps. There are zero existing IntersectKeys mentions or R.intersection
calls within the manifest. Runtime tag intersections, string filtering, key
subtraction, tagged-union Extract aliases, and token precedence are lookalikes.
There were no separate executable examples or generated candidates.

TSV counts are 1 accept (spelling-only type equivalent), 0 review, 11 reject,
0 example. The sole accepted site is EngineOptionKey. Its explicit key list
is passed to Struct.pick at GlobPattern.schema.ts:380, and that helper feeds
compilation, escape and unescape. The engine type is EngineOptions.Encoded
(internal/types.ts:125), which extends the explicit GlobPatternOptions.Encoded
at internal/types.ts:106. No runtime edits are proposed. No type-only
precision gains were found.

Installed Effect 4.2.1 Record.ts:129–131 reduces to K1 & K2 if neither operand
makes K1 | K2 include all of string. If one operand is string and the other is
a finite string union, NonLiteralKey widens both to string. The open branch can
preserve a template key domain like `item-${number}`. The alias accepts only string
key types. Extract selects assignable union members directionally. In particular,
Extract<string, "sku"> is never, whereas IntersectKeys<string, "sku"> is string.
That difference matters for generic Metadata.withDerived collision checks.

Parity was assessed from source and traced callers using lightweight searches.
No changes were applied and package checks were not run.
````

## R.ReadonlyRecord.GroupByResult

````text
R.ReadonlyRecord.GroupByResult census

Coverage: all 6,225 paths in .scratch/record/files. The manifest excludes 115
hash-protected kit paths and two external skill paths. The assigned worktree
HEAD is a8946872a600f951e9b76081acc9c25641bdc13f. The source has no tracked
TypeScript diff from pinned b2e5a1892d4399060cef1ff428bbfec09ade83c5 and no
tracked working-tree edits were present at the census. The intervening changes
are exploration Markdown. Source lines are from the assigned worktree.

Queries: run each expression below with
  xargs -d '\n' rg -n --no-heading -e '<expression>' < .scratch/record/files
Use -i for the first broad intent pass and -U -P for the multiline pass.
  GroupByResult|group_?by|groupedBy|bucket(s|ed)?[[:space:]]*:[[:space:]]*(Readonly|Partial|Record|\{)
  \b(A|Iterable)\.groupBy\s*\(
  \bGroupByResult\b|(Object|Map)\.groupBy|const \{[^}]*groupBy[^}]*\} =
  Partial\s*<\s*(R\.ReadonlyRecord|Record)\s*<
  \b(?:Record|ReadonlyRecord)\s*<[^<>]+,\s*(?:ReadonlyArray|Array|A\.NonEmpty[A-Za-z]*Array|readonly |[A-Za-z0-9_.]+\[\])
  \b(?:Record|ReadonlyRecord)<[^>\n]{0,160},[^\S\n]*\n[^\S\n]*(?:ReadonlyArray|Array|A\.NonEmpty|readonly \[)
  \[[^]]+: (string|symbol)\]:.*(\[\]|Array<|NonEmpty)
  \]\s*\?\?=\s*\[|\].*\.push\(|\]\s*=\s*(A\.(append(All)?|prepend|make|of)|\[\.\.\.)
  R\.(assignProperty|set)\([^,]+,[^,]+,\s*(A\.(append(All)?|prepend|make|of)|\[\.\.\.)
  (HashMap|MutableHashMap)\.(empty|make)<[^,]+,\s*(ReadonlyArray|Array|A\.NonEmpty)
  (bucket|grouped|groups|bins|by[A-Z]\w*)\s*=.*(\breduce\(|R\.empty|Object\.create|\bpartition\(|R\.fromEntries)
Also checked computed .groupBy access, local grouping aliases and map updates,
then traced named helpers, consumers and relevant pure-accumulation seeds.

Baseline: zero explicit GroupByResult hits. 125 A.groupBy/Iterable.groupBy
matching lines across 85 files. That count includes pipe and data-last calls,
tests and comments. Inferred grouping calls already receive the alias and
are baseline evidence. No working native Object.groupBy/Map.groupBy sites
were found. Map.groupBy hit checker documentation and a source-string fixture.

Installed Effect 4.2.1: Record.ts:145 defines the alias. It yields optional
finite keys and preserves open index signatures, with no readonly qualifier
of its own. Readonly wrappers preserve existing readonly views where present.
Array.ts:7063 and Iterable.ts:3046 already return the alias with mutable
non-empty array values. Both call the key selector with the value only, in
iteration order, preserve per-key insertion order and multiplicity, retain
symbol properties, and use an ordinary object with own checks and a safe
__proto__ assignment. R.map visits own enumerable string keys; the proposed
Markdown trigger projection uses only known one-character string keys.

Recorded 22 occurrences: 11 accept, 0 review, 9 reject, 2 example.
Acceptances comprise one runtime grouping equivalent, six type-only
non-empty guarantees and four spelling-only annotations. SemVer's three
annotations and planSteps are spelling-only. The Markdown trigger table
replacement should group one entry per registration, project each bucket
with non-empty-preserving A.map, and keep the existing table boundary.
The type-only sites use the canonical R namespace, with a type-only import
where the file has no other Record calls.

Representative negatives include SQL aggregate builders, schema fields and
grouping requests, fixture sentinels, map-backed storage/equality, and
finite flag dictionaries. Other textual matches included role permissions,
column lookup lists, generated schema encodings, static parser registries,
deduplication, single-value indexes and grouping display copy. Manifest-based
text searches can miss opaque generated or indirectly aliased logic. Markdown
and standalone JavaScript are outside the corpus. Recommendations were derived
from source and call sites. No package checks or runtime tests were run.
````

## R.ReadonlyRecordTypeLambda

````text
Symbol: R.ReadonlyRecordTypeLambda
Corpus: all 6,225 TypeScript paths in .scratch/record/files. The working TypeScript tree has no diff from b2e5a1892d4399060cef1ff428bbfec09ade83c5.
Queries (from the effect-record worktree root):
  xargs -d '\n' rg -n --no-heading -e 'ReadonlyRecordTypeLambda|RecordTypeLambda|extends\s+([[:alnum:]_$]+\.)?TypeLambda\b|effect/HKT|\bKind<[[:blank:]]*[^,>]*[Rr]ecord' < .scratch/record/files
  xargs -d '\n' rg -n --no-heading -e '\b(TypeLambda|HKT|Hkt|HigherKinded|Functor|URItoKind|KindOf|ApplyType|TypeConstructor)\b|this\s*\[\s*["\x27]Target["\x27]\s*\]' < .scratch/record/files
  xargs -d '\n' rg -n --no-heading -e '\b(Kind|Kind[234]|HKT[234]|Apply|TypeFn|TypeFunction|TypeLambda\w+|fp-ts|type-fest|hkt-toolbelt)\s*<' -e 'higher[- ]kinded|type lambda|\bthis\s*\[' < .scratch/record/files
  xargs -d '\n' rg -n --no-heading -e '\b(TypeClass|ApplyKind|Kinded|URItoKind2|ReadonlyDict(Type)?Lambda|RecordLambda)\b|fp-ts|hkt-toolbelt|~lambda\.(in|out)' < .scratch/record/files
GNU xargs reports 123 when a batch has no matches. No unreadable paths were reported.
Counts: 0 accept, 0 review, 5 reject, 0 example. Zero direct equivalents, type-only wins or spelling-only migrations.
Installed Effect 4.2.1 Record.ts:177 and HKT.ts define a type-only constructor with fixed string keys and one shared Target value type. The corpus returned no Effect HKT imports, TypeLambda declarations or Kind applications. The effect/HKT literals are generator metadata and a render fixture. Other hits cover a Struct schema lambda, Data.TaggedEnum generic witnesses, runtime field access and a graph map test. Plain readonly record types and ordinary generic record helpers require no HKT encoding.
Limits: text census with representative negatives. The manifest excludes foundation vendor files, the external ontology skill and non-TypeScript files. No migration or candidate typecheck was needed.
````

## R.empty

````text
R.empty census — b2e5a1892d4399060cef1ff428bbfec09ade83c5, Effect 4.2.1.

Coverage: .scratch/record/files, all 6,225 paths. Parsed with oxc-parser parseSync(path, text, { sourceType: "unambiguous" }); zero files with parse errors. Walked visitorKeys and indexed all 7,723 empty ObjectExpression nodes. Ranked typed, mutating and contextual dictionary seeds. Inspected surrounding code for retained keys, construction timing, and representative fixture classes. Checked every ledger row against the manifest, kit exclusions, and current source lines.

Repeat from the assigned worktree:
  xargs -d '\n' rg --with-filename -n -e '\bR\.empty\b|Object\.create\((null|Object\.prototype)\)|new Object\(' < .scratch/record/files
  xargs -d '\n' rg --with-filename -n -e '\bRecord<.*(=|\?\?)\s*\{\s*\}|\{\s*\}\s+(as|satisfies)|\[\s*\w+\s*:\s*(string|symbol|number)' < .scratch/record/files
  xargs -d '\n' rg --with-filename -n -U -e '(R|Record|Object)\.(fromEntries|fromIterable(With|By))\(\s*\[\s*\]\s*\)|\{\s*__proto__:\s*null\s*\}' < .scratch/record/files
  xargs -d '\n' rg --with-filename -n -e '(A|Effect|Iterable)\.reduce|O\.(match|getOrElse)|on(None|Empty|Failure):|[Hh]ashMap\.empty|vi\.hoisted|constructorDefault|withDecodingDefault' < .scratch/record/files
AST follow-up: inspect declaration and enclosing annotation (including return types and aliases); on empty variable seeds search later computed writes and calls taking the seed. For fallback/argument positions check parent call, schema, declared property, or opposite branch; follow A.reduce, Option and Result callbacks, parser helpers, property names (headers, env, params, fields, bindings, dependencies), and Tree/SavedDecisions/Sides/RowChanges aliases. Use textual hits separately for quoted checker fixtures and executable examples.

Ledger: 225 rows. 165 accept (124 spelling-only, 41 type-only simplification, 0 other direct equivalents), 18 review, 42 reject, 0 example. 35 existing R.empty match lines; included one as a negative control. No empty fromEntries/fromIterable call surfaced in the explicit-empty-array query. Protected kit files are excluded by the supplied manifest. Reviewed registry seeds are in the hand-written Registry.ts view; the generated vocab, bindings and deprecations are separate inputs.

Evidence: installed Record.ts:201 supplies a new {} each call. Bun smoke checked distinct instances, Object.prototype, absence of own keys, symbol and own __proto__ insertion, and independence of later mutation. Keep existing descriptor-based insertion and mutation. Schema default rows preserve the schema combinator and whether allocation occurs eagerly or inside a callback. Candidate patches and their workspace type-checks/tests were not run.

False positives include null-prototype/proxy inputs, persistent maps, empty named structs, options and tagged payloads, heterogeneous spreads, vi.hoisted initializers, prototype or identity probes, and source text parsed by checker tests. Review items identify numeric and finite/generic key contracts or inferred schema boundary types. Discovery is syntax-led. Arbitrary factory aliases, inferred call arguments, and unchecked test literals without a dictionary cue could hide further sites; ordinary empty literals and embedded text do not establish dictionary intent. No executable documentation migration was identified.
````

## R.isEmptyRecord

````text
R.isEmptyRecord census at b2e5a1892d4399060cef1ff428bbfec09ade83c5, using installed Effect 4.2.1.
Read all 6,225 paths in .scratch/record/files. The manifest excludes 115 hash-protected files and two external skill files.

Reproduce searches from the assigned worktree. Pass each expression to
xargs -d '\n' rg -n --no-heading -U -e '<expression>' < .scratch/record/files

- Existing predicates and aliases: isEmpty(Readonly)?Record|getHasKeys|hasOwnKeys|isEmptyObject|isRecordEmpty|isObjectEmpty|hasEntries|hasFields|hasMeta
- Enumeration and cardinality: (Object|Reflect|Struct|R|Record)\s*\.\s*(keys|values|entries|toEntries|size|ownKeys|getOwnPropertyNames|getOwnPropertySymbols|getOwnPropertyDescriptors)\b
- Also search computed operation names, R.some/every with constant callbacks, pipe stages (A.length and array empty/nonempty guards), zero comparisons in both directions, truthiness, matcher calls and empty-list or empty-object comparisons.
- Track bindings initialized from keys/entries/values/size (including Struct.keys, native enumeration, and pipe) to uses of .length, numeric zero, array predicates and assertions in the same file. Follow helper definitions to their call sites. Inspect for-in loops and test fixtures or embedded executable strings before assigning a candidate.

43 recorded occurrences. 12 accept, 3 review, 17 representative rejects, 11 executable examples.
Existing use totals are 35 matching lines for R.isEmptyRecord and 13 for the readonly alias. These are baselines, outside the candidate counts. No direct native Object.keys(...).length guard surfaced.
All 12 accepts are spelling-only at runtime. The readonly alias targets readonly/static or schema-derived records where appropriate. The new predicate can narrow a true branch to never-valued entries, but no accepted site needs that refinement to eliminate a cast or fix an error. Both helpers allocate an array of keys and preserve the distinction between a missing key and an enumerable key whose value is undefined.
Three inherited-key helpers remain under review, since the relevant callers use row caches or supplied selection state. No candidate is in a protected source or a generated output. Example rows currently demonstrate counts and can retain those counts.

Verified the installed implementation against 8 runtime cases using Object.keys, R.keys, Struct.keys and R.size as controls. Covered empty, undefined and false values, null prototype, inherited keys, symbol keys, non-enumerables and an enumerable getter. Two negative controls exercised inherited keys under for-in and the getter read under R.toEntries. No application changes or package test runs. The in-memory candidate type-check attempt could not use the compiler API exposed by installed TypeScript 7.0.2, so candidate compilation remains unverified.

Other false positives include exact/nonzero counts used in diagnostic assertions, snapshots reused across operations, Reflect.ownKeys descriptor-sensitive checks, Array/Map/HashSet size, explicit field-value predicates, and schema-owned shapes compared structurally against {}. Representative negatives preserve the original failures and observation timing. Text searches and same-file binding tracing cannot prove exhaustive discovery of dynamically constructed names or multihop aliases.
````

## R.isEmptyReadonlyRecord

````text
R.isEmptyReadonlyRecord census at b2e5a1892d4399060cef1ff428bbfec09ade83c5

Coverage: all 6,225 manifest paths (including tests, tooling, hidden paths and scratchpad) scanned with xargs -d '\n' rg; the parent manifest excludes 115 hash-protected kit files and two external skill files. Working code, tests and original source fences are included. The generated examples are represented by their source fences. Existing calls to R.isEmptyReadonlyRecord are baseline evidence, not migration rows (13 hits). R.isEmptyRecord has 35 hits, including one source fence.

Reproduce from the assigned worktree root:
xargs -d '\n' rg -n --no-heading -e 'isEmpty(Readonly)?Record|\b(?:R|Object|Struct|Reflect)\.(keys|entries|values|ownKeys|toEntries|size)\b' < .scratch/record/files
xargs -d '\n' rg -n -U --no-heading -e 'A\.is(?:Readonly)?Array(?:Non)?Empty\s*\(|\.length\s*[=!<>]=?=?\s*[01]\b|\b(?:Object|R|Struct)\s*\[\s*["\x27](?:keys|size|values|entries|toEntries)["\x27]|\bfor\s*\(\s*(?:const|let)\s+\w+\s+in\s' < .scratch/record/files
xargs -d '\n' rg -n --no-heading -e 'isEmpty\b|\bkeysOf\b|\bpublicKeys\b|R\.(?:keys|values|toEntries)\s*,|JSON\.stringify\([^)]*\)\s*[!=]+=+\s*["\x27]\{\}' < .scratch/record/files

For the longer queries, trace key/entry/count variables and helpers to their definitions and callers. Inspect raw comparisons, assertion matchers, nonempty-array guards, pipes, computed namespace accesses and aliases. Compare each anchor with the pinned source, then run awk -F '\t' '{ print $4 }' .scratch/record/isEmptyReadonlyRecord.tsv | sort | uniq -c.

Results: 47 accept (20 direct behavior-preserving forms, 27 spelling/type-only changes), 3 review, 26 representative or specific rejection rows, 12 example. Accept rows that convert key-list assertions to booleans have less detailed failure output unless the existing keys are added to the failure message.

Installed Effect 4.2.1 Record.ts:222 and :241 use the same function body and runtime identity. The true branch narrows to ReadonlyRecord<K, never>, with K extends string. R.size (:513), R.keys (:1556) and Struct.keys (Struct.ts:244) use the same own-enumerable-string-key model. No getter reads and no inherited, non-enumerable or symbol keys. An isolated Bun parity probe passed for eight inputs including undefined values, a getter, a null prototype, inherited/symbol/non-enumerable keys and numeric keys, plus a proxy probe and alias identity. No candidate edits or feature tests run. Package typechecks remain to be run when applying the census.

Review: the three data-grid for-in helpers include inherited enumerable keys, stop on the first key and may have different proxy trap and allocation costs. Their input provenance needs proof before a blanket substitution. Other exclusions include filtered keys, reused key snapshots, exact cardinality, structural shape checks, own-key descriptor verification and meaningful exact-key diagnostics. No general Object.entries/Object.values replacement is inferred because those can read values and invoke getters.

Discovery is textual plus manual follow-up. Dynamically constructed names, wrappers with no searched terms and generated sources with no identifiable marker could escape it. The existing preferEffectRecord rule is already configured as an error in tsconfig.base.json. This export census did not measure that rule's coverage.
````

## R.fromIterableWith

````text
# R.fromIterableWith census

Pinned source b2e5a1892d4399060cef1ff428bbfec09ade83c5. Parsed all 6,225 paths in .scratch/record/files with the installed oxc-parser, with zero reported parse errors. Installed Effect 4.2.1 source and declarations govern parity.

Run the lexical passes from the assigned worktree:

    xargs -d '\n' rg --no-ignore --hidden -n -e 'fromIterableWith|fromIterableBy|fromEntries|assignProperty' < .scratch/record/files
    xargs -d '\n' rg --no-ignore --hidden -n -U -e 'fromEntries\s*\(\s*(A|Iterable|Chunk|List|HashMap|MutableHashMap)\s*\.' -e '\.map\(' -e '\.reduce\(' -e 'for\s*\(' < .scratch/record/files
    xargs -d '\n' rg --no-ignore --hidden -n -e 'Object\.fromEntries|\[["\x27]fromEntries["\x27]\]|(defineProperty|setPrototypeOf)\(Object\.prototype' < .scratch/record/files

For multiline and intermediate forms, parse each manifest path with oxc-parser parseSync(path, source). Visit CallExpression nodes and resolve single-initializer, same-file identifiers passed to fromEntries. Classify calls by the producer's last property name. Include bracket access, simple local aliases, destructuring, and picked imports. Inspect callback arity, source construction and projected pair. For pipe, flow and receiver.pipe look for fromEntries passed as a stage and inspect the preceding producer. For reduce, reduceRight and forEach look for callbacks with computed writes, R.set, R.assignProperty or Object.assign. For computed AssignmentExpression nodes walk up to the loop and inspect the seed, write cardinality, early exit and identity. Trace named producers and downstream consumers of the surfaced candidate when necessary.

AST hints include 151 direct or intermediate map producers, 12 pipe/flow shapes, 57 computed writes under loops, 45 fold/forEach hints and four assignProperty calls. Two existing fromIterableWith invocations cover both calling forms. One existing fromIterableBy is a control. FlatMap/filterMap (30/28), already-produced pairs, snapshots, effectful collection, schema encoding and fixtures are common lookalikes. The Object.fromEntries hit is generated subprocess fixture source consuming already-built pairs. No executable documentation example for this export surfaced in the manifest.

TSV counts: 130 accept, 34 review, 35 reject, 0 example (199 total). Accept is a source-level migration candidate with a verification step. Review records a concrete input, inference or ordering question. Both installed signatures apply ReadonlyRecord.NonLiteralKey to the inferred key. There is no standalone type-only migration for this value export. Its contextual tuple return can remove a local as const used only for tuple shape, as in samples.test.ts. Keep assertions that preserve important value literals or readonly properties until checked. Adding identity projection to constructed pairs and expanding an existing fromIterableBy are spelling-only.

A Bun runtime probe confirmed key order, symbols, last-write collision, undefined as an own value, matching descriptors for __proto__, prototype identity and generator closing on a thrown projection. It reproduced the sparse-array difference: R.fromEntries(A.map(Array(1), project)) throws on the hole, while R.fromIterableWith(Array(1), project) invokes the projector on undefined. A.map uses native map. Its length snapshot, skipped holes, custom map or iteration and callback source mutation matter when fusing. Indexed projection needs the explicit original index. Keep the eager snapshot if changing traversal timing or iterator closing would alter behavior. R.fromEntries defines own properties, whereas R.fromIterableWith uses assignment except for __proto__, so custom setters on Object.prototype also defeat universal equivalence.

Coverage is structural, without a compiler-wide call graph. Indirect/computed calls, cross-module wrappers, template-generated programs and ambiguous aliases can evade it. Manifest exclusions follow 02-method.md. Migration, workspace typechecking and application tests were outside this pass.
````

## R.fromIterableBy

````text
Symbol: R.fromIterableBy
Corpus: pinned revision b2e5a1892d4399060cef1ff428bbfec09ade83c5, manifest .scratch/record/files, 6,225 paths. Ran from the assigned worktree. At hand-back, the shared branch had advanced to a8946872a6 with no TypeScript diff from the pinned revision. A file-match sweep using '^|$' returned 6,225 paths. Searches passed the manifest as explicit arguments, including hidden TS, tests, CLI generator sources, and tracked scratchpad. The shared method excludes 115 vendor-manifest paths and 2 external ontology skill paths.

Searches
All used xargs -d '\n' rg --hidden -n --no-heading [flags] -e 'QUERY' < .scratch/record/files. Counts are matching lines unless described otherwise.
- -P: \bfromIterableBy\b|\b(?:fromEntries|fromIterableWith)\s*[(<]|\b(?:indexBy|keyBy|indexById)\b (376).
- -P: \((\w+)\)\s*=>\s*\[\s*(?:\1[.\[][^,\n]{1,90}|\x60\$\{\1[^}\n]{0,90}\}\x60|[\w.]+\(\1\)|\1|"[^"\n]{1,60}")\s*,\s*\1\s*\] (61). Followed identity pair occurrences into their consumer, including HashMap and data-last pipelines.
- -P: \bR\.fromEntries\b(?!\s*[(<])|\b(?:R\.assignProperty|Object\.defineProperty)\s*\(|\b\w+\[[^\]\n]+\]\s*=\s*\w+\s*;?$|\b(?:A|Iterable|Object)\.groupBy\( (322).
- -U -C 6: \b(fromEntries|fromIterableWith)\b for intermediate inputs, bare pipe consumers, aliases, and multiline expressions. Checked byId/byName/byKey/byPath/byRow/rowsById, new Map/HashMap, setter calls, and groupBy with nearby head/last/reducer calls. Followed matches into source definitions and consumers. One broader exploratory PCRE pattern hit a match limit in GroupStore.port.ts. The bounded queries above ran independently and the file had no direct or identity-pair hit.

Counts
43 rows: 19 accept (18 owned source/test sites, 1 tracked scratch experiment), 2 review, 22 reject (21 negative controls and 1 existing use serving as a positive control), 0 example.
19 accepts remove an intermediate key/value projection. No spelling-only replacements or standalone type-only wins were found. The native Object.fromEntries hit is JS fixture text with existing literal pairs. Existing R.fromEntries already uses the same key widening helper as R.fromIterableBy. The two typed plain-string review dictionaries retain their annotations. The Metadata.unsafeOf cast remains because the constructor does not encode a per-field typed reader relationship.

Parity and gaps
Effect 4.2.1 Record.ts:334 delegates to fromIterableWith; internal/record.ts:19 uses defineProperty for "__proto__" and regular assignment otherwise. The old Effect R.fromEntries is Object.fromEntries. In a Bun comparison on dense inputs, old and replacement had equal own-property descriptors and key order, the same ordinary prototype, last object identity for repeated keys including "__proto__", symbol key support, and an empty record for empty input. A.map uses native map, while fromIterableBy consumes the iterator. The accepted sites use ordinary dense repository data and key-only selectors. Sparse, exotic iterators, getters that mutate the input, and setters added to Object.prototype can distinguish the implementations and were not assumed safe as general replacements. Current filtered builders that capture the key during validation have unresolved reread timing. Null-prototype and reused table indexes, numeric positional keys, projected values, persistent Map/HashMap, and first-wins or all-item groups are distinct cases. Source checks and the installed-runtime probe were performed; migration patches and package test runs are outside this census.
````

## R.fromEntries

````text
R.fromEntries census at b2e5a1892d4399060cef1ff428bbfec09ade83c5
Corpus: all 6,225 paths in .scratch/record/files, including source, tests, tooling,
fixtures, configs and scratchpad. 115 protected paths and two external skill paths
were excluded by the manifest. Reviewed the protected Struct helper separately
for semantic comparison. No Markdown, arbitrary JavaScript, or ignored code was
counted. No runtime or tracked source was changed.

Queries, from the effect-record worktree:
  xargs -d '\n' rg -n --no-heading -i 'from[._ ]?entries|frompairs|zipobject|zip_object|entriesToObject|pairsToObject' < .scratch/record/files
  xargs -d '\n' rg -n --no-heading -F 'R.fromEntries' < .scratch/record/files
  xargs -d '\n' rg -n --no-heading 'definePropert(y|ies)\(|Object\.assign\b|\.toRecord\b|\.entries\(\)|\b(A|Iterable|Chunk)\.zip(With)?\b|(HashMap|MutableHashMap)\.toEntries\b|Object\.create\(' < .scratch/record/files
  xargs -d '\n' rg -n -U -P 'for\s*\(\s*(?:const|let)\s+\[[^\]\n]+\]\s+of\s+[^\n]+\n(?:(?!\n\s*\}).*\n){0,7}.*(?:\[[^\]\n]+\]\s*=(?!=)|defineProperty|R\.set\(|R\.fromEntries)' < .scratch/record/files
  xargs -d '\n' rg -n -U -P '(?:A|Iterable)\.reduce\([\s\S]{0,220}?R\.empty<[\s\S]{0,330}?R\.set\(' < .scratch/record/files
  xargs -d '\n' rg -n --no-heading -P '^\s*(?:if\s*\(.*\)\s*)?[\w$.]+\[[^]\n]+\]\s*(?:=|\?\?=)(?!=)' < .scratch/record/files

Inspected direct spellings, local aliases, bracket access, pipes, tuple materializers,
dictionary folds, Maps, property writes, and representative matches before tracing
calls and ownership. Existing R.fromEntries: 389 textual mentions across 386 lines
and 238 files, including comments and bare pipeline references. These are existing uses,
not migration candidates in this census. No standalone executable documentation in
the manifest requires a change. One native spelling appears in executable child
fixture text at PrePushPlan.test.ts:377. Zero native calls in owned TypeScript code
and zero accepted spelling-only sites. A grep count also sees the Wink same-named
helper and names in managed-section tests. SQL entries CTEs and tuple traversals
without dictionary outputs are unrelated.

TSV: 4 accept (entry construction), 3 review, 9 reject, 0 example. Direct aliases and
type evidence: installed Effect 4.2.1 Record.ts:411-413 is exactly Object.fromEntries.
An in-memory Bun assertion confirmed function identity, descriptors, insertion order,
last-wins, own __proto__, string/symbol keys, and parity for the proposed positional
args builder with falsy, missing and repeated arguments. An in-memory ts-morph type
probe inferred Record<symbol | row-template, 1 | 2> against native's string index,
and confirmed Effect widens finite literal string keys and rejects raw numbers.
These are possible type-only wins of the alias, with no new native TS site in the
manifest to realize them. Neither signature relates heterogeneous keys to specific
values. Protected packages/foundation/modeling/utils/src/Struct.ts:684 does retain
that relationship, accepts numeric keys and defines __proto__, constructor and
prototype non-enumerably. It cannot be swapped for R.fromEntries mechanically.

Runtime/type probes are isolated. Package tests and changes were outside this
census; TSV last column records migration verification. Bounded multiline searches
may miss locally composed builders that hide pair intent and writes across distant
helper boundaries. No borrow of raw source from generated docs or protected kit.
````

## R.collect

````text
R.collect census — b2e5a1892d4399060cef1ff428bbfec09ade83c5, installed Effect 4.2.1

Coverage: Read all 6,225 paths in .scratch/record/files; the AST pass reported 6,225 successful reads. The manifest excludes 115 hash-protected files and two externally owned skill files. It includes working code, tests, fixtures, tooling and tracked scratchpad code. The table records the callback/map line for a projection, and the expression/loop line for a control. No generated output or protected source is proposed for edits. The site in ontology/test/Generated.test.ts is a consumer test of generator output.

Reproduce the broad search from the worktree root:
  xargs -d '\n' rg -n --no-heading -e '(Object|R|Record)\.(entries|toEntries|keys|values|collect)|Reflect\.ownKeys|Object\.getOwnPropertyNames|for\s*\([^)]*\bin\s' -- < .scratch/record/files
  xargs -d '\n' rg -n --no-heading -U -e 'R\.(toEntries|keys|values)\s*,\s*\n\s*(A|Iterable)\.(map|flatMap)|Object\s*\[\s*["\x27](entries|keys|values)|R\.reduce\([^\n]*(\[\]|Array|append|push)' -- < .scratch/record/files
  git grep -nE '(R|Record)\.collect\(' -- '*.md'
  rg -n 'export const (collect|toEntries|keys|values)' node_modules/effect/src/Record.ts

AST cross-check with the installed ts-morph TypeScript parser: parse files containing entries/toEntries/keys/values/collect/hasOwn. Follow single-definition intermediates for up to two alias hops. Normalize literal bracket property names. Find direct map/flatMap/filterMap and traversal calls whose first argument is an enumerator call or its local binding. Find data-last adjacent enumeration and projection stages in pipe(...) and receiver.pipe(...). Inspect the direct A.map hits, aliases and pipe stages, enumerate for-of and for-in loops, and inspect filter/flatMap lookalikes. The AST emitted 136 A.map calls, seven data-last A.map stages, one Iterable.map and one existing R.collect. Text scans also surfaced embedded scripts and executable examples which the TypeScript parser treats as text. Manual review distinguishes the exact projections from false positives, and retains representative negatives for other families.

Rows: 102 accept, 16 review, 40 reject, 0 example (158 total). Two accepted rows are spelling-only, the TOML renderer and its test oracle, which already read each value once while projecting over the keys. Other accepted matches eliminate an intermediate entries/values array. No stand-alone type-only win found; R.toEntries already retains typed string keys and typed values. Some rows need to retain tuple annotations, branded keys, or a string/number union during migration. No executable R.collect example found in the repo corpus. Catalog.task.ts has one existing live call, recorded as a positive control under reject because it needs no migration.

Parity: R.collect snapshots Object.keys and invokes (key, value) immediately after each value read. Changing R.toEntries or R.values plus A.map changes the timing from full snapshot to interleaved reads. Entries/values fusion assumes stable plain input and no observing callbacks. Reject key-only projections, shared snapshots, sorted/filtered/reordered streams, lazy or effectful traversal, descriptor/symbol and inherited-key enumeration, and early-exit validation. Flattening and variable cardinality are different unless the flatten step is explicitly preserved. Keep fromEntries when needed for last-write collisions and own __proto__ semantics, and leave schema ownership with schema APIs.

Verification: Ran smoke assertions against installed Effect for own key order, numeric-looking keys, undefined and falsy values, symbol/inherited/non-enumerable exclusion, own __proto__ as data via fromEntries, data-first/data-last parity, and the distinct getter/callback order. No edits or package-level type-checks of proposed migrations. Static alias discovery does not resolve arbitrary cross-module re-exports, dynamically computed calls, or embedded strings other than the text searches. Review rows identify the local provenance or type facts still to establish.
````

## R.toEntries

````text
R.toEntries census — installed Effect 4.2.1

Coverage
- Ran each search against all 6,225 paths in .scratch/record/files (6,342 tracked
  TypeScript paths less 115 kit-manifest paths and two external skill paths).
  Pinned commit b2e5a1892d4399060cef1ff428bbfec09ade83c5. The branch advanced
  during the census; git diff of the four TypeScript suffixes against the pin
  was empty. Local UI files in the TSV are outside the kit exclusion manifests.
- Ran from the assigned worktree. Reproduce with rg/PCRE-style identifier
  spelling and cross-line matching using these commands:

  xargs -d '\n' rg -nHU --no-heading -e '(?:\bObject\s*(?:\?\.|\.)\s*entries\b|\bObject\s*\[\s*["\x27]entries["\x27]\s*\]|\bentries\s*(?::\s*\w+)?\s*[,}]\s*=\s*Object\b|\btoEntries\b|\bR\.collect\b)' < .scratch/record/files | LC_ALL=C sort
  xargs -d '\n' rg -nHU --no-heading -e '(?:\b(?:Object|R|Struct)\s*\.\s*(?:keys|getOwnPropertyNames)\b|\bReflect\s*\.\s*ownKeys\b|\bfor\s*\(\s*(?:(?:const|let|var)\s+)?[$\w]+\s+in\s+)' < .scratch/record/files | LC_ALL=C sort
  xargs -d '\n' rg -nHU --no-heading -e '(?:\.\s*entries\s*\(|\b(?:const|let|function)\s+[\w$]*(?:Entries|entriesOf|entriesFrom)[\w$]*|\bObject\b\s*\.\s*getOwnPropertyDescriptors\b)' < .scratch/record/files | LC_ALL=C sort
  xargs -d '\n' rg -nHU --no-heading -e '\b(?:\w+\.)?(?:keysOf|ownKeysOf|keysFor|objectKeys)\b|(?:\bflatMap|\bmap)\(\s*\w+(?:\.\w+)*,\s*(?:\(\s*)?\w+(?:\s*\))?\s*=>\s*\[\s*\w+\s*,\s*\w+(?:\.\w+)*\[' < .scratch/record/files | LC_ALL=C sort

- First query returned 511 matching lines: 481 existing R.toEntries lines,
  28 HashMap.toEntries lines (including compound lines), one R.collect for a
  non-identity projection, and one native call. Already-migrated callers
  include data-first calls, pipes and definitions such as
  proposalFactObjectEntries and grantedEntries. No direct native call in
  module code, direct aliases, or executable documentation candidate surfaced.
- Reviewed key-only, computed lookup and intermediate-binding hits, including
  the app-map keysOf helper, the decoded CatalogShapes axes, and the earlier
  I18n accumulation work (already using R.collect for a projecting callback).

Disposition totals
- 29 rows: 8 accept, 11 review, 10 reject, 0 example.
- The native occurrence is a spelling-only equivalent for its literal,
  and it lives in executable browser fixture text. The evaluated realm has
  no R binding, so the row is a rejection.
- Tuple inference can keep finite string keys on homogeneous inputs. Two
  parser loops may also drop their parser assertions, pending typechecks and
  stable read scheduling. No independently accepted type-only migration.
  The installed signature gives a value union, not dependent key/value pairs.
- Installed R.toEntries is R.collect of [key, value]. R.collect uses the
  Object.keys snapshot followed by value reads in that order. Both native
  entries and R.toEntries allocate fresh tuples and ignore symbols, hidden
  and inherited properties for ordinary own data dictionaries. Native
  Object.entries can recheck ownership/enumerability during iteration when
  getters or proxies mutate later properties; R.toEntries reads the saved keys.
- False positives include HashMap/URLSearchParams/Headers/Array iterators,
  filesystem directory entries, keys-only membership and ordering, schema
  vocabulary projections, and descriptor-aware readers. Pre-filtered,
  sorted, lazy or effectful reads are sensitive to eager value access.
  Pair order and duplicate keys remain governed by the existing downstream
  transform; recommended replacements keep those stages.
- Limits: text search plus targeted source inspection, not compiler-wide
  alias resolution. Dynamic reflection and standalone JavaScript are outside
  the claimed coverage. Source parity was inspected; candidate replacements
  were neither applied nor compiled. Test column describes future validation.
````

## R.size

````text
R.size census at b2e5a1892d4399060cef1ff428bbfec09ade83c5
Corpus: all 6,225 manifest paths (.scratch/record/files), including tests, tooling, and scratchpad. The manifest excludes 115 protected foundation vendor paths and two .agents paths. Local UI source remains in scope. Executable documentation rows refer to the source fences that generate ignored tests.

Searches (each rg receives the full manifest via xargs -d '\n'; use rg -n --no-heading, with -UP for multiline and backreferences):
- '\b(?:R|Record)\.size\b' and 'import.+["\x27]effect/Record["\x27]' for current coverage and nonstandard aliases. Found 30 existing uses on 29 lines, including six documentation examples. These existing uses are baseline, outside the candidate TSV.
- '(?:Object\s*\.\s*(?:keys|entries|values|getOwnPropertyNames|getOwnPropertySymbols)|Reflect\s*\.\s*ownKeys|\b(?:R|Record)\.(?:keys|toEntries|values)|\bfor\s*\([^)]*\sin\s)' for native and Effect enumeration, including files without Record imports. Also checked quoted computed access, bare references and passes to a pipe or callback.
- 'keyCount|entryCount|fieldCount|countKeys|countEntries|countFields|countProperties|countOwn|countEnumerable|numKeys|numberOfKeys' for intent. Reviewed representative Map/Set size, array length, sums, and filtered counts.
- In parsed TypeScript (oxc-parser), checked .length and A.length, emptiness predicates, and toHaveLength receivers or inputs for enumeration calls and nearby key/value/entry bindings. Cross-checked text for documentation fences, running an additional multiline binding search: '(?:const|let)\s+(\w+)\s*=\s*(?:R\.(?:keys|toEntries|values)|Object\.(?:keys|entries|values))\s*\((?s:.{0,850}?)(?:\b\1\.length\b|\b(?:A\.length|expect)\(\1\))'. Followed matching definitions and surrounding consumers. Lexical search and local binding inspection can miss dynamically composed aliases and indirect wrappers.

TSV: 30 accept, 0 review, 23 representative reject, 10 example. Two Funding operands share a source line and have distinct occurrence rows. The 30 accepts and 10 example migrations are spelling-only at runtime. Two assertion rewrites change failure diagnostics. Boolean-only sites can also use the relevant emptiness predicate where its type fits. No type-only win: Effect 4.2.1 exposes size as a unary runtime generic with a number result.

Parity: size calls keys(self).length. It keeps Object.keys enumeration, allocation and key/descriptor proxy traps. It counts own enumerable string keys (including stringified numeric keys), ignores inherited, hidden and symbol keys, counts undefined-valued properties, and never reads a property value. A Bun probe passed for these cases, for __proto__, a throwing getter, null-prototype dictionaries, grouping, proxy trap order, and both direct lengths. Replacing entries/values materialization can skip getter reads and alter failures. Re-reading a record to count keys after a snapshot exists can add observation and lose narrowing. Native Map/Set and Reflect.ownKeys count different things. Filtered counts, weighted sums, and key identity assertions are distinct operations. Type and package tests are listed for migration and were not run against proposed rewrites.
An in-memory TypeScript 6.0.2 spot check against the installed declarations passed for broad object, PropertyKey, numeric and symbol-indexed shapes. Both helpers reject an inferred finite optional key when it is treated as required. Explicit string widening compiled for that probe.
````

## R.has

````text
R.has census at b2e5a1892d4399060cef1ff428bbfec09ade83c5. All 6,225 paths in files parsed successfully with installed oxc-parser parseSync(file, source).
TSV counts: 5 accept, 8 review, 25 reject, 0 example. Negative controls are representative. No standalone type-only win. One direct own-presence equivalent (descriptor check); four indirect membership checks avoid a key array and linear scan.

Reproduce lexical passes with xargs -d '\n' rg -n --no-heading -e PATTERN < .scratch/record/files.
Patterns: \bhasOwn\b|\bhasOwnProperty\b|\bpropertyIsEnumerable\b|\bReflect\.has\b; getOwnPropertyDescriptor|getOwnPropertyNames|Reflect\.ownKeys; toHaveOwnProperty|assert\.(notOwnProperty|ownProperty); \bR\.has\s*[<(]; \b[P]\.(hasProperty|hasOwnProperty)\b.
Search \b(?:Object|R|Record)\.keys\b in both directions with contains|includes|indexOf|some|find|HashSet\.fromIterable, then trace assigned arrays and set inputs to callers. Reviewed helper returns and nested membership. The SBOM checks use a local known helper, an intermediate documentKeys binding and a local known binding.
On parsed programs recursively visit nodes. Extract BinaryExpression operator in (201), comparison to undefined/null/void 0 with a computed member (25), and CallExpression callee ending in hasOwn, hasOwnProperty, hasProperty, propertyIsEnumerable or Reflect.has (208 exact AST-call matches from this pattern; borrowed enumeration .call forms checked lexically). Search namespace literals/aliases and R.has data-first/data-last uses. The direct R.has spelling search returned 288 hits, including text, plus four generic call spellings. No direct Object.hasOwn calls or borrowed hasOwnProperty calls found; two hasOwnProperty string hits are hostile-key test inputs.

Installed Effect 4.2.1 delegates to Object.hasOwn. Probe passed with own undefined, hidden/accessor keys, a symbol, absence and inherited keys. Getter reads stayed zero, and descriptor-existence results matched. P.hasProperty uses in after an object/type guard and sees inherited keys. S.is(S.JsonObject) accepts an object with an inherited definition, so that schema guard is insufficient parity evidence.
Checked BrowserGuard and all four SBOM proposals in virtual in-memory TypeScript overlays using typescript/unstable/async API with fs.readFile. Per-file semantic diagnostics were zero in baseline and overlay. Actual CycloneDX fixture maps had identical Object.keys/includes and R.has results for their own keys and explicit absent names. Proposed file tests in TSV were not run.
Overlay checks rejected direct R.has substitution for optional Translation dictionaries (TS2379), for dynamic S.Json export map (new type errors), and removal of all four existing explicit type argument pairs (TS2345). VendorSync.test.ts already had a baseline TS2339 in the standalone API check.
False-positive families: inherited behavior, unknown-discriminant guards, value and sentinel checks, filtered vocabulary membership, descriptor/attribute use, array gaps and private brands, and Map/Set membership. No safe bulk rewrite from in, Predicate.hasProperty, index reads or enumerable key checks. Existing R.has sites are baseline except the explicit type argument controls. JS in generated strings stays native. Scan limits include arbitrary aliases and helper indirection without whole-program symbol resolution, and documentation outside the TypeScript manifest.
````

## R.get

````text
R.get census at b2e5a1892d4399060cef1ff428bbfec09ade83c5
Coverage: 6,225 of 6,225 manifest paths searched. The manifest excludes 115 hash-protected kit files and two external skill files. The manifest and kit lists have no intersecting paths. Installed effect 4.2.1 Record.ts:629–634 is the contract.

Counts: 49 rows. 13 accept (12 new uses and one spelling/control-flow simplification of an existing R.get), 12 review, 24 reject, 0 example. No type-only win for this value export. The direct TOML equivalent is getOwnProperty. Raw-return compositions preserve fallback timing and payloads but can allocate a Some. Review rows name unresolved invariants. Reject rows are representative controls, including checker inputs and outputs, existing calls, and generated subprocess code.

Queries, from the assigned worktree:
xargs -r -d '\n' rg --color never --no-heading -n -e '\bR\.get\b' < .scratch/record/files  # 762 matching lines, including data-last and fixture text
xargs -r -d '\n' rg --color never --no-heading -n -e '\b(?:Record|ReadonlyRecord|Rec)\.get\b|\bR\[.[g]et.\]|(?:typeof|Parameters<|ReturnType<)\s*R\.get\b' < .scratch/record/files  # qualified alternate spelling, computed spelling and type references
xargs -r -d '\n' rg --color never --no-heading -n -e '\b(?:hasOwn(?:Property)?|R\.has)\b' < .scratch/record/files  # 284 matching lines
xargs -r -d '\n' rg --color never --no-heading -n -U -e '\b(?:hasOwn(?:Property)?|R\.has|hasProperty)\b[^\n]*(?:\n[^\n]*){0,2}?[\[\?]' < .scratch/record/files  # neighboring multiline guard and access
xargs -r -d '\n' rg --color never --no-heading -n -U -e '(?:O|Option)\.(?:fromUndefinedOr|fromNullishOr|fromNullable)\(\s*(?:[\w.]+\??\.)?[\w.]+\??\[' < .scratch/record/files  # Option conversion around computed property access
xargs -r -d '\n' rg --color never --no-heading -n -e '(?:fromNullishOr|fromUndefinedOr|fromNullable|(?:O|Option)\.some)\([^)]*\[' < .scratch/record/files  # looser Option shape, including O.some
xargs -r -d '\n' rg --color never --no-heading -n -e '\[[^\[\]]+\](?:\?\.[\w.]+|\.[\w.]+)?\s*(?:\?\?|===? (?:undefined|null)|!==? (?:undefined|null))' < .scratch/record/files  # 323 matching lines, including raw-value fallback or absence guard
xargs -r -d '\n' rg --color never --no-heading -n -e '\s+in\s+[\w.]+\s*[)?&]|Reflect\.get\(' < .scratch/record/files  # in guard and Reflect.get
xargs -r -d '\n' rg --color never --no-heading -n -e '(?:\b(?:P\.hasProperty|Object\.getOwnPropertyDescriptor|Reflect\.get|Record\.get|HashMap\.get)|\bR\s*\[\s*["\x27]get["\x27])' < .scratch/record/files  # predicate, descriptor and persistent map comparisons
xargs -r -d '\n' rg --color never --no-heading -n -e '\b(?:O|Option)\.liftPredicate\([^)]*\[|\b(?:Object\.hasOwn|hasOwnProperty)\b|\.pipe\(R\.get|\b(?:const|let)\s+\{[^}]*\bget\b[^}]*\}\s*=\s*R\b' < .scratch/record/files
xargs -r -d '\n' rg --color never --no-heading -n -U -e '\b(?:Object\.hasOwn|R\.has)\([^\n]+\)\s*\?\s*(?:O\.(?:some|fromUndefinedOr|fromNullishOr)\(\s*)?[\w.]+\[' < .scratch/record/files  # direct guarded lookup

False positives include arrays, strings and regex captures, schema-owned heterogeneous structs, membership-only checks, presence checks using inherited properties, descriptor/proxy behavior, persistent maps, mutations, and pre-existing calls. A raw field/member access provides weak evidence by itself. Bare dot properties and indirect dataflow outside searched shapes, especially dynamic third-party or prototype-mutated objects, remain a gap. This is a lexical census with source inspection, not a type-aware completeness proof or rule coverage result. Proposed edits and their site tests were not applied or run.
````

## R.modify

````text
R.modify census

Corpus: 6,225 paths from .scratch/record/files. Pinned TypeScript source b2e5a1892d4399060cef1ff428bbfec09ade83c5 matched worktree HEAD e5131f7907d908ceb75d6e0a2ce2151ef1350b36 and working files by git diff. The manifest excludes 115 protected vendor paths and two external skill paths. Reviewed relevant tests/fixtures as source, with representative negatives below. No generated source or executable documentation candidate surfaced for modify.

From the worktree root, run each rg below through scan; multiline patterns use PCRE2 backreferences. Counts from search output include lookalikes and are separate from the TSV disposition counts.

scan() { xargs -d '\n' rg -n --no-heading "$@" < .scratch/record/files; }
scan -e '\bmodify\b|\bmodifyAt\b|\bmodifyOption\b|\bupdateAt\b'
scan -P '\b(?:R|Record)\s*(?:\.\s*modify|\[\s*["\x27]modify["\x27]\s*\])|\{\s*modify(?:\s*:|\s*})\s*=\s*R\b'
scan -P '^\s*import.*["\x27]effect/Record["\x27]'
scan -e '\bR\.(set|replace)\b'
scan -UP '(?:\b\w+\.(?:has|get)|Object\.hasOwn)\(\s*([\w$.]+),\s*([^\n,()]+)\s*\)(?s:.{0,750}?)(?:R\.(?:set|replace)\(\s*\1,\s*\2\b|\.\.\.\s*\1\s*,\s*\[\2\]\s*:)'
scan -UP '\.\.\.\s*[\w$.]+,\s*\[[^\]\n]+\]\s*:'
scan -UP '\.\.\.\s*([\w$.]+),\s*(\w+)\s*:\s*[^\n]{0,100}?\b\1\.\2\b'
scan -e '\b(?:Object\.assign|Struct\.assign|R\.assignProperty)\('
scan -P '\b(\w+(?:\.\w+)*)\[([^]\n]+)\]\s*=\s*[^;\n]{0,100}\1\[\2\]|\b\w+(?:\.\w+)*\[[^]\n]+\]\s*(?:\+\+|--|\+=|-=)'

Inspected the Record import spellings, nearby presence checks, direct/dual/pipe name results, compound writes, and the initializer/caller paths of proposed sites. No existing R.modify or R.replace call surfaced. Other modify names refer to refs, persistent maps, arrays, requests, workflow handles, document text and comments. Other repeated families were first-key upserts, mutations in private builders, captured-snapshot writes, heterogeneous/schema-owned updates, and intentionally invalid fixtures. The TSV rejects representative cases from these families.

Dispositions: accept 13, review 0, reject 19, example 0. Accepts comprise one guarded R.get/assert/R.set equivalent and twelve spelling-only increments of locally initialized total numeric records. There is no independent type-only win: modify returns Option<Record<K, A | B>>, preserves the declared key domain, and can widen values. The spellings using O.getOrThrow rely on totality under each initializer and subsequent updates. Transfer and AnnotatedTextGraph need the canonical R import; Transfer also needs O.

Installed Effect 4.2.1 source at Record.ts:658 was authoritative. Runtime probes passed for present zero, present undefined, inherited miss without callback, fresh copy/symbol retention, getter/spread/callback order, and an own __proto__ data key. The accepted assertions preserve the original failure message for a reachable missing key. Measurements did not type-check proposed edits or run their targeted project tests. Text matching is bounded around guards and cannot prove the absence of indirect wrappers, distant aliases, generated source outside the manifest, or equivalent constructions with different syntax.
````

## R.replace

````text
R.replace census

Corpus: .scratch/record/files, 6,225 unique tracked TS/TSX/MTS/CTS paths. Pinned source b2e5a1892d4399060cef1ff428bbfec09ade83c5. HEAD a8946872a600f951e9b76081acc9c25641bdc13f at review with no TS path diff from the pin. The corpus omits 115 hash-protected foundation paths and two external ontology skill paths. Checked the installed effect package metadata and Record.ts (4.2.1, modify at 658, replace at 737). replace delegates to modify. It tests own presence, spreads on success, reads the old value after the spread, then overwrites. It takes the replacement value eagerly.

From the assigned worktree root:
  wc -l .scratch/record/files
  LC_ALL=C sort -cu .scratch/record/files
  git diff --name-only b2e5a1892d4399060cef1ff428bbfec09ade83c5 HEAD -- '*.ts' '*.tsx' '*.mts' '*.cts'
  xargs -d '\n' rg -n --no-heading -e '["\x27]effect/Record["\x27]' -e '\b(R|Record)\s*(\.\s*(replace|modify)\b|\[\s*["\x27](replace|modify)["\x27])' -e '\b(replace|modify)\s+as\b' < .scratch/record/files
  xargs -d '\n' rg -n --no-heading -e '\b(R\.(has|get|set)|Object\.hasOwn|hasOwnProperty)\s*\(' -e '\b(HashMap|MutableHashMap|Map|Struct)\.(modify|modifyAt|updateIfPresent|replace)\(' < .scratch/record/files
  xargs -d '\n' rg -n -U --no-heading -e '\{\s*\.\.\.[^{}\n]+,\s*\[' -e 'Object\.assign\([^\n]*\[' < .scratch/record/files
  xargs -d '\n' rg -n -U -P --no-heading -e '(?:R\.has|R\.get|Object\.hasOwn|[\w$.]+\[[^\n\]]+\]\s*(?:!==?|===?)\s*(?:undefined|null))\b[^\n]*?(?:\n[^\n]*){0,4}?\n? *(?:R\.set|\{[^\n]*\.\.\.[^\n]*\[|[\w$.]+\[[^\n\]]+\]\s*=(?!=))' < .scratch/record/files
  xargs -d '\n' rg -n --no-heading -i -e '\b(?:replace(?:existing|entry|value|key|field|at)|update(?:ifpresent|existing|entry|value|key|field|at)|overwrite(?:existing|entry|value|key|field|at))\b' < .scratch/record/files

Occurrences: 1 accept, 1 review, 16 reject, 0 example. Zero direct calls, constant R.modify calls, and type-only sites. The accepted site is a conditional replacement within the JSON vocabulary transformation. It leaves the schema boundary intact. The review site is the generic schema-owned assessment update. The handwritten test support counter, draft tally, rebuild tally and patch parser continuation are spelling-only candidates for replace. A combining migration there belongs to modify. No generated equivalent surfaced. Nonmatches include text replacements and edits, array positions, Map/HashMap updates, optional or new slots, schema-shaped structs and mutating descriptor writes.

Search limits: this is a lexical census with source inspection, not a whole-program points-to analysis. It can miss reflectively built calls or guards and updates connected through unfamiliar helper names. The accepted site's own-property parity is for the fixed keys in values decoded from JSON. Getter/proxy inputs are outside that path. Tests in the TSV are verification targets for a migration; no migration or tests were run here.
````

## R.remove

````text
R.remove census
Pinned source b2e5a1892d4399060cef1ff428bbfec09ade83c5. The worktree packet commit adds only Markdown.
6,225 TypeScript paths searched from .scratch/record/files, including hidden, fixtures, configs and scratchpad. Of 6,342 tracked TypeScript paths, 115 protected kit paths and two external skill paths are excluded by the manifest. The double-quoted effect/Record module string appears in 877 files. There are 27 existing R.remove calls, including nested calls, tracked here as existing usage rather than migration rows.

Reproduce from the assigned worktree. Run each via xargs -d '\n' rg -n --no-heading [options below] < .scratch/record/files.
- -e '\bdelete\s+' -e 'Reflect\.deleteProperty' to inspect mutation and shallow copies. Read accumulator initializers, return values and callers.
- -U -e '\{\s*(?:(?:\[[^]\n]+\]|[\w$]+|["\x27][^"\x27]+["\x27])\s*(?::\s*[\w$]+)?\s*,\s*){1,10}\.\.\.[\w$]+\s*\}\s*(?:=|[),])' for static/computed rest, nested bindings and parameter destructuring.
- -e '\b(R|Record)\s*(?:\.\s*(?:remove|filter|pop)|\[\s*["\x27]remove)' -e '\b(omit|omitBy|omitKeys|removeKey|withoutKey|deleteKey|dissoc)\b' -e 'effect/(Record|Struct)' for direct APIs, aliases, schema methods and helpers.
- -U -e 'R\.filter\(\s*(?:[^,\n]+,\s*)?\([^)]*\)\s*=>\s*(?:[\w$.]+\s*!==|!A\.contains|!HashSet\.has)' -e '(?:R|Object)\.(?:keys|entries|toEntries|fromEntries)' for key filtering and enumeration, then narrow by exclusion predicates and follow intermediates. Read EffectSchema.rules.ts without at lines 74–77 and its two callers.
- -e '^\s*\*.*(?:Struct\.omit\(|R\.remove\(|Record\.remove\()' for executable comment examples. No matching calls found.

Installed Effect 4.2.1: remove tests own presence, spreads own enumerable string and symbol properties and deletes from the copy when present. Even a miss allocates. A deleted enumerable getter is read by spread. Rest destructuring reads the excluded property first, even if inherited or non-enumerable, while filter and toEntries traverse string keys. Struct.omit reads own enumerable property values while traversing and preserves per-field Omit types. remove's Exclude<K, X> can retain precise finite homogeneous keys after literal omission. Exclude<string, "literal"> leaves string, and using a union-valued X can exclude all static union members even though only one runtime key is removed. Existing collection filters, schema field operations and typed heterogeneous Omit inputs retain their current form.

18 accept (15 spelling-only), 5 review, 36 reject and 0 example, 59 rows total.
The accepted filter/entry rewrites simplify a single-key omission. Spelling-only equivalents are marked on their rows. No standalone type-only win was established. Reject rows sample false-positive families, including multi-key batching, alias-visible mutation, sparse arrays, other collection types, typed schema fields, embedded checker fixtures and a vendor patch template. Existing R.remove calls include production choices, test fixtures and one scratchpad experiment. No target executable examples were identified.
Review gaps and migration-specific tests are recorded per row. Census uses lightweight lexical discovery and source inspection. Dynamic indirection without a lexical cue can escape it. No proposed edit was applied or compiled, and no runtime test suite was run.
````

## R.pop

````text
R.pop census
Source corpus: b2e5a1892d4399060cef1ff428bbfec09ade83c5 via .scratch/record/files. All 6,225 listed paths searched (6,225 unique, no TypeScript edits in the exploration commit). Manifest SHA-256 f7d9774e9ab721f5d18bd9bc6f7d38568c60ba52a75633a66d952f4ce35c5d78. Exclusions as declared by 02-method.md.

Queries (from assigned worktree; narrow by matched file and inspect context for intent):
q() { xargs -d '\n' rg "$@" < .scratch/record/files; }
q -n -e '\bpop\b|\b(?:dissoc|extractKey|pluck|takeKey|takeProperty|withoutKey|removeKey|omitKey|consumeKey)\b'
q -n -P -e '(?:^\s*|[;{}]\s*|\)\s*|else\s+)delete\s+(?!where\b)|Reflect\.deleteProperty'
q -Un -e '\{[^{};]{0,500},\s*\.\.\.[A-Za-z_$][\w$]*\s*\}\s*(?:=|:|\)|,)'
q -n -e '\b(?:R|Record|Struct)\.(?:remove|omit|filter)\b|\b(?:Object|Reflect)\.(?:entries|keys|ownKeys)\b'
q -Un -l -e '(?s)\b(?:R|Record)\.(?:get|has)\([^\n]{1,200}\).{0,800}\b(?:R|Record)\.remove\('
q -Un -e '(?s)\b(?:hasOwn(?:Property)?\(|R\.get\(|getOwnPropertyDescriptor\().{0,280}\b(?:delete\s+\w|\.remove\()'
q -n -e '\[\s*[^,\[\]]+,\s*(?:\{\s*\.\.\.|R\.remove|Struct\.omit)|\breturn\s+\{\s*(?:value|removed|popped|rest|remaining)\b'

Counts: 2 accept (both spelling-only), 1 review, 29 representative rejects, 0 executable R.pop examples. Zero existing R.pop invocations and zero type-only wins. The installed library's own examples and the exploration export table are outside the manifest.

Checks: Effect 4.2.1 Record.ts:900-947 checks own presence, returns Some([oldValue, freshPlainRemainder]), and does not copy a miss. The removed enumerable getter can run twice, while destructuring excludes it from the copy. Enumerable symbol siblings survive spread. Bun probes passed for O.all followed by pop vs destructuring, the actual FieldColumns plain fixture, inherited miss, own undefined, getter order and symbol retention. FieldColumns rejected the required-key omission. No migrated source or project typecheck/full suite was run. Candidate tests are in the TSV.

Lookalikes: array stack pop, shared in-place delete, copied output with unused removed values, different source and destination records, database/Map/storage deletes, schema-level omit, exact heterogeneous object/props rest, generator and checker fixture strings. Review site requires proof that flags normalization preserves the stored choice and the filter still makes removal conditional. Text search may miss nonlocal equivalents hidden behind unrelated helper names or generated aliases.
````

## R.map

````text
R.map census

Source pin b2e5a1892d4399060cef1ff428bbfec09ade83c5. Ran from the shared effect-record worktree. The worktree advanced during the census. git diff against the pin over *.ts, *.tsx, *.mts and *.cts showed no differences. The manifest contains 6,225 paths after the method's 115 hash-protected and two external exclusions. The two local data-table files and use-data-grid.ts are in the manifest. The vendored @beep/utils/Record facade re-exports Effect Record and adds two other helpers. Its in-corpus alias imports add no R.map adoption sites.

Reproduce with xargs -d '\n' rg -n --no-heading [flags] -e 'pattern' < .scratch/record/files. Search the complete list for each family.
- Existing spellings and aliases: \b(R|Record|Rec|EffectRecord|ReadonlyRecord)\.map\b|mapValues|mapObject|mapRecord|mapDictionary ; then inspect imports, function wrappers and callers. Canonical R.map and Record.map alone yielded 152 matching lines, including the local each wrapper. These are leads, not migration counts.
- Native and Effect constructions: \b(?:Object|R)\.(?:fromEntries|toEntries|entries|keys)\b|R\.(?:fromIterableWith|fromIterableBy|mapEntries)\b. Check computed/string-literal access and destructured aliases too. In this corpus the native Object.fromEntries match is inside a generated subprocess test fixture.
- With -U, look for (?:Object\.entries|\b\w+\.toEntries)\([^\n]*\)[,\s\n]*(?:\.map|A\.map|Iterable\.map) and \b(?:R|Object)\.(?:fromEntries|fromIterableWith)\b(?s:.{0,120})\b(?:R\.(?:keys|toEntries)|Object\.(?:entries|keys))\b. Search the reverse order with distances 0–180 and 181–600 to catch pipes, intermediate bindings and later consumers. Use -UP and \[\s*(key|name|id|field|columnId|rowId|path)\s*,(?s:.{0,110})\[\s*\1\s*, to locate same-key tuples independently of imports.
- Loops and indexed writes: for\s*\(.*(?:Object\.(entries|keys)|\bR\.(toEntries|keys)|\bin\b), and \]\s*=(?!=|>) with -P. Use -UP for bounded loops containing same-key writes, and search assignProperty, setOwnProperty and Reflect.set. Also search record construction via reduce with a spread and computed property.
- Typed and representation lookalikes: \b(?:Struct|HashMap|MutableHashMap|Map|Dict|Obj)\.map\b|\.mapFields\( and fromKeys. Follow schemas and consumers. The local fromKeys assertion cannot be removed with R.map because the input list has no completeness guarantee. Struct.map retains per-field inference. No standalone type-only adoption proved.

Counts: 17 accept (3 implementation simplifications and 14 spelling-only calls to one already-delegating test wrapper), 4 review, 25 representative rejects, 0 executable example migrations. The three simplifications are the pnpm specifier projection, Yarn dependency prefix normalization and TOML differential test canonicalization. Accept rows keep key shape and runtime result. No finer key type claim for those string dictionaries. The four review rows record the unresolved getter, symbol, descriptor, or public input assumption.

Installed Effect 4.2.1 source at Record.ts:970–1019 takes (value, key). It spreads first and then reads own enumerable string-keyed values again as it invokes the mapper. It can retain untransformed enumerable symbols. Plain parser output and pure mapping agree with the entries rebuild, including ordinary object prototype and own __proto__ data. Bun runtime probes confirmed getter order, symbol survival, string-schema decoding excluding symbols, same-key output, the pnpm projection shape, and a smol-toml parsed own __proto__ data property. The TOML implementation's buildValue materializes tables as plain data and the canonicalizer handles arrays and dates earlier. Existing tsconfig tests explicitly require reading each path getter once, ruling out the superficially equivalent helper migration. These probes checked semantics without editing or running package migration suites.

False positives include rekeys, filtered key sets, order changes, multi-record unions, duplicate-sensitive list construction, native code embedded in fixtures, effectful serial calls, already-adopted domain boundaries and structural schema transforms. A text-led census can miss a semantically equivalent rewrite expressed entirely through an application-specific name or across distant dataflow. Checked the earlier accumulation seeds as leads, including the existing Rebuild.task.ts maps.
````

## R.mapKeys

````text
R.mapKeys census against b2e5a1892d4399060cef1ff428bbfec09ade83c5.
Coverage: all 6,225 paths in .scratch/record/files, including tests, hidden paths and scratchpad. The manifest excludes 115 vendored foundation paths and two external ontology skill paths. None of the retained candidates is in .scratch/record/kit.

Reproduce searches from the assigned worktree:
  xargs -d '\n' rg -n --no-heading -e '\bmapKeys\b|\.fromEntries\b|\.fromIterable(?:With|By)\b' < .scratch/record/files
  xargs -d '\n' rg -n --no-heading -e '\b(?:R|Object|Struct|HashMap)\.(?:toEntries|entries|keys)\b|\b(?:S|Schema)\.encodeKeys\b|\b(rekey\w*|remapKeys\w*|renameKeys\w*|transformKeys\w*)\b' < .scratch/record/files
  xargs -d '\n' rg -nU --no-heading -P -e '\(\[\s*(\w+)\s*,\s*(\w+)\s*\]\)\s*(?::[^=\n]+)?=>\s*(?:\{\s*(?:const[^\n]+\n\s*){0,4}return\s*)?\[\s*(?!\1\s*,)[^\n]{1,140},\s*\2\s*\]' < .scratch/record/files
  xargs -d '\n' rg -n --no-heading -P -e '\bfor\s*\(\s*(?:const|let|var)\b[^\n]*\b(?:in\s+|(?:R|Object|Struct|HashMap)\.(?:entries|toEntries|keys)\b)|\[\s*(?:Str\.|\w+\s*\(|`)[^\n]+\]\s*=|\b(?:R\.assignProperty|Reflect\.set)\b' < .scratch/record/files
Inspect multiline constructors and pipe tails, then follow intermediate entries, dynamic writes and helper definitions into the callers. The single native Object.fromEntries hit is JavaScript embedded in a test fixture. The exact mapKeys identifier has zero hits in the manifest.

Counts: 6 accept (one runtime site, five fixture/test sites), 1 review, 11 reject, 0 example. All accepts are direct equivalents that remove intermediate arrays. There are no type-only wins or spelling-only changes. VendorSync's replacement carries forward its existing template literal key type.

Installed Effect 4.2.1 snapshots Object.keys via R.keys, then for each own enumerable string key reads the input once, calls f(key, value) and writes that value into a fresh ordinary object. Symbols, inherited keys and nonenumerable keys are skipped on both sides of the accepted replacements. Last visited collision wins. The internal write defines __proto__ as data and otherwise uses assignment, whereas Object.fromEntries defines every output key as data. The accepted paths use ordinary object prototypes and do not install inherited setters. R.toEntries reads every value before running any key mapper. The accepted mappers are pure on the plain data in scope. KitPart needs review because it reuses a captured entries snapshot for both description and theme.

False positives include lists turned into indexes, case-folded names checked for duplicates, schema wire renames, two-sided key/value transformations, sorted or reversed inputs, HashMap conversions and embedded JavaScript. Text search may miss indirect or generated patterns beyond the inspected aliases, declarations and callers. These are source findings. No replacements were applied, compiled or exercised.
````

## R.mapEntries

````text
# R.mapEntries census

Pinned worktree HEAD b2e5a1892d4399060cef1ff428bbfec09ade83c5. Searched all 6,225 paths in .scratch/record/files (tracked TS/TSX/MTS/CTS after the 115 hash-protected kit paths and two external skill exclusions). Counts are occurrence rows: 13 accept, 5 review, 16 reject, 0 example. The existing test lookup call at xlsx/test/oracle.property.test.ts:176 is one recorded rejection as already adopted. No independent type-only migration. Contextual tuples can replace explicit readonly tuple assertions in several accepted rows. No spelling-only mapEntries substitution. The single native fromEntries expression is embedded child JavaScript building from an array, outside this symbol.

Run each pattern from the worktree with xargs -d '\n' rg -n --no-heading -e "$pattern" < .scratch/record/files. Add -U for the three patterns with \s* or [\s\S]. Some xargs batches have zero matches and can yield status 123.

- \b(mapEntries|mapKeys|mapValues|mapObjIndexed|mapObject|mapRecord|transformEntries)\b|\bObject\.(entries|fromEntries|keys)\b
- \bfromEntries\b|\b(?:R|Object|Record)\.(?:toEntries|entries|keys)\b
- fromEntries\b[\s\S]{0,180}?(?:\.toEntries|Object\.entries|\.keys)\b|(?:\.toEntries|Object\.entries|\.keys)\b[\s\S]{0,180}?fromEntries\b
- (?:R|Rec|Record)\.(?:toEntries|entries|keys)\([^ \n]*[^\n]*\)[, ]*\n[^\n]*\b(?:A|Array|Iterable)\.map\(
- (?:fromEntries|\.toEntries|Object\.entries)[^\n]*\n(?:[^\n]*\n){0,4}[^\n]*(?:\.reduce|\.forEach|\.assignProperty|A\.map\()
- \b(?:const|let)\s+\w+\s*=.*(?:R\.toEntries|Object\.entries|R\.keys)|\bfromEntries\b
- \bfor\s*\([^\n]*\b(?:of|in)\s+.*|\b(?:rekey|remap|invert|rename)\w*\b|\.assignProperty\(|Reflect\.ownKeys\(|\.getOwnPropertyNames\(
- as \w+ from ["']effect/Record|Object\s*\[\s*["'](?:entries|keys|fromEntries)|\{[^}]+(?:toEntries|fromEntries)[^}]+\}\s*=

The broad counts were 389 lines containing fromEntries and 928 lines containing an R/Object/Record entries or keys spelling. Checked direct compositions, nearby stages, standalone pipe endpoints and local entry bindings, plus computed writes in enumeration loops. False positives include array/Map construction, sorting or reversing before rebuild, optional and stateful filtering, fan-out, generated test-program text, read-only projections, and browser fixture code. Snapshot reuse in KitPart leads to an iterable projection recommendation, not a direct mapEntries rewrite.

Installed Effect 4.2.1 source at Record.ts:1104 and internal/record.ts:19 governs parity. mapEntries snapshots enumerable string keys, then interleaves reads, callbacks and writes to a new ordinary object. It takes (value, key), accepts only string output keys in its TS overloads, and overwrites duplicate names. The data-first overload calls for a mutable return tuple. It defines own __proto__ as data, but other keys use ordinary assignment rather than native fromEntries data-property creation. Under a modified Object.prototype with inherited setters or read-only properties, that distinction can be observable. No short circuit, omission or key sorting. Current accepted examples either use normal-prototype plain data, decoded dictionaries or pure callbacks with equivalent traversal and the repo's normal prototype assumptions. Key-only sites also fit mapKeys. Value-only lockfile/TOML sites retain the old own-string semantics; R.map spreads first and may retain symbols or read getters twice.

This is a bounded lexical search and review of candidates, without TypeScript dataflow analysis or a rewrite/typecheck run. Custom transformations hidden across files or reached through computed aliases can evade the queries. Test proposals belong to individual TSV rows. No source migration was applied.
````

## R.filterMap

````text
R.filterMap census, b2e5a1892d4399060cef1ff428bbfec09ade83c5
Coverage: 6,225 TypeScript paths in .scratch/record/files. Pinned HEAD verified.
Installed Effect 4.2.1, Record.ts:1170-1223; import namespace R.
20 rows: 4 accept, 2 review, 14 reject, 0 example.
Nine existing R.filterMap calls across eight files. No R.getSuccesses call or
getSuccesses(map(...)) fusion found. All 905 namespace-import lines use R,
including snippets. The accepted sites remove tuple staging. The GitHub
permission guard already narrows to PermissionLevel and still does. No
standalone type-only win surfaced. BlockFiles' optional ReadonlyRecord
annotation substitution is spelling-only. The checked-in example in the
GitHub driver already exercises its own constructor and remains a fixture
for the working code. The existing application and tooling calls are uses
of the target operation. One appears in the TSV as a control.

Reproduce the searches at the worktree root:
  wc -l .scratch/record/files
  xargs -d '\n' rg -n --no-heading -e '\b(filterMap|getSuccesses)\b' < .scratch/record/files
  xargs -d '\n' rg -n --no-heading -e 'import\s+\*\s+as\s+\w+\s+from\s+[^[:alnum:]]effect/Record' < .scratch/record/files
  xargs -d '\n' rg -n -U --no-heading -e '\b(?:R|Record)\s*\[\s*["\x27](?:filterMap|getSuccesses)["\x27]\s*\]' -e 'fromEntries\(\s*(?:[\w.]+\(\s*){0,3}(?:R\.toEntries|Object\.entries|R\.keys|Object\.keys|A\.getSomes|A\.getSuccesses)' < .scratch/record/files
  xargs -d '\n' rg -n -U --no-heading -e 'fromEntries\(\s*(?:A|Iterable)\.(?:flatMap|filterMap|filter)\(' -e '(?:R\.toEntries|Object\.entries)\([^\n]+\)[\s\S]{0,160}?(?:A|Iterable)\.(?:filterMap|flatMap|filter)\([\s\S]{0,320}?\bfromEntries\b' < .scratch/record/files
  xargs -d '\n' rg -n -U --no-heading -e '\bfor\s*\([^\n]*(?:R\.toEntries|R\.keys|Object\.entries|Object\.keys)[^\n]+\)\s*\{[\s\S]{0,400}?(?:continue|isSuccess|isSome|isFailure)[\s\S]{0,180}?(?:assignProperty|\[[^\]\n]+\]\s*=|\.push\(\[)' < .scratch/record/files

Followed the staged entry/tuple bindings and the relevant method owners.
Representative lookalikes include array outputs and index-dependent input
arrays, renaming, predicate-only filters, schema helpers with key-first access,
separate failure outputs, and checker vocabulary. Candidate sources were
checked against the protected-path manifest. No candidate was generated output.
Queries are lexical and bounded between stages. A renamed custom wrapper or
distant binding with no matching cues may escape discovery.

Installed runtime probes passed for own enumerable strings, ordinary key
order, ignored symbol/inherited/hidden fields, including zero/false/undefined
successes, an own __proto__ property, and fresh ordinary-object output.
A trace confirmed that entries-first reads all fields before projection, while
filterMap interleaves reads and projection. The QuickBooks reader takes unknown
public input even though its CLI caller supplies parsed JSON. Two candidates
remain under review for that contract. No migration patches compiled and no
site tests run.
````

## R.filter

````text
R.filter census. HEAD b2e5a1892d4399060cef1ff428bbfec09ade83c5.
Scanned the 6,225 paths in .scratch/record/files; 877 contain the exact double-quoted Effect Record module string. Tracked TypeScript inputs have no differences from HEAD. Manifest exclusions omit hash-protected vendored paths and the external ontology skill. Searches included local test and generator inputs and scratchpad paths.

Reproduction queries from the worktree root:
  xargs -d '\n' rg --no-ignore -n --no-heading -e '\b(R|Record)\.filter\b|Object\.fromEntries|\b(R|Record)\.from(Entries|Iterable\w*)\b' < .scratch/record/files
  xargs -d '\n' rg --no-ignore -nU -e '(?s)(?:Object|R|Record)\.from(?:Entries|Iterable\w*)\s*\(.{0,450}?\b(?:A\.filter\b|\.filter\s*\(|Iterable\.filter\b)' -e '(?s)(?:R\.toEntries|Object\.entries|R\.keys|Object\.keys)\s*\(.{0,450}?(?:\bA\.filter\b|\.filter\s*\(|\bIterable\.filter\b).{0,450}?\b(?:R|Object|Record)\.from(?:Entries|Iterable\w*)\b' < .scratch/record/files
  xargs -d '\n' rg --no-ignore -nU --pcre2 -e '(?:A|Iterable)\.filter\(\s*(?:R\.toEntries|Object\.entries|R\.keys|Object\.keys)' -e '(?:R\.toEntries|Object\.entries|R\.keys|Object\.keys)(?:\([^;\n]*\))?,\s*(?:A|Iterable)\.filter\(' -e '(?s)(?:R\.toEntries|Object\.entries|R\.keys|Object\.keys)\s*\(.{0,450}?(?:\bA\.reduce\b|\.reduce\s*\(|\bIterable\.reduce\b)' < .scratch/record/files
  xargs -d '\n' rg --no-ignore -nU --pcre2 -e '(?s)\bfor\s*\([^;\n]+?\s+(?:of|in)\s+[^\n]+\)\s*\{.{0,600}?\b(?:R\.assignProperty\s*\(|[a-zA-Z_]\w*\[[^\]\n]+\]\s*=(?!=))' < .scratch/record/files
  xargs -d '\n' rg --no-ignore -n -e '\b(pickBy|omitBy|filterRecord|filterEntries|filterKeys|filterValues|omitUndefined\w*)\b|delete\s+\w+\[|R\.(filterMap|getSomes|partition|remove|intersection|difference)\b|Struct\.omit\b' < .scratch/record/files

Followed intermediate bindings and helper callers with targeted searches (grantedEntries, safeFields, restOf, extractPassthrough, stripEmptyDependencyMaps, keptLocal). Checked installed Effect 4.2.1 Record.ts:1293-1326 and internal/record.ts. R.filter takes (value, key); for each snapshotted own enumerable string key it reads the value, tests it, and safely writes retained entries into a fresh ordinary object. Value refinements narrow values and finite string keys can widen.

28 rows: 5 accept, 3 review, 18 reject, 2 example. Five accepted direct equivalents, two with a type-only narrowing or inference win; zero spelling-only edits. Three open parity questions cover assignment semantics and getter timing. There were 60 qualified R.filter/Record.filter text lines in the corpus, including existing calls, comments, and source embedded in checks or generator fixtures. R.filter already serves as a positive control where used. Representative negatives cover array consumers, in-place mutation, typed struct projection, reads that must skip keys, multi-output routing, and transformations that change surviving values.

Search is lexical with contextual follow-up. Arbitrary computed aliases and widely separated transformations can evade bounded regexes. Suggested migrations were checked against source; no source patches were created, so candidate typechecks and tests remain unrun.
````

## R.getSomes

````text
R.getSomes census
Pinned tree b2e5a1892d4399060cef1ff428bbfec09ade83c5, installed Effect 4.2.1.
All 6,225 paths in .scratch/record/files were searched, including tests, CLI, configs, and scratchpad. 115 manifest-protected paths and two external skill paths are outside that manifest. 877 corpus files contain the exact double-quoted effect/Record specifier. The searches were manifest-wide, independent of imports.

Reproduce from the assigned worktree. xargs uses Bash/GNU syntax below.
  wc -l .scratch/record/files
  xargs -d '\n' rg -n --no-heading -e '\bgetSomes\b' < .scratch/record/files
  xargs -d '\n' rg -n --no-heading -e '\bR\.getSomes\b' < .scratch/record/files
  xargs -d '\n' rg -n -U --no-heading -e '\b(?:Object|R|Record)\.(?:fromEntries|fromIterableWith)\([\s\S]{0,170}?(A\.getSomes|Filter\.fromPredicateOption|O\.toArray|O\.match|\? \[\]|=== undefined|!== undefined|isNotNullish)' -e '\b(?:A|Iterable)\.(?:filterMap|getSomes),\s*(?:R|Object)\.fromEntries' < .scratch/record/files
  xargs -d '\n' rg -n -U --no-heading -e '\b(?:R|Record)\.filterMap\([\s\S]{0,180}?(Result\.fromOption|O\.match\(|O\.isSome\(|O\.isNone\(|O\.from(?:Undefined|Nullish)Or)' -e '(?:Object|R)\.(?:entries|toEntries)\([^\n]+\)[\s\S]{0,130}?(?:isSome|isNone|!== undefined|!= null|Result\.fromOption|_tag === "Some")' < .scratch/record/files
  xargs -d '\n' rg -n -U --no-heading -e 'onNone: \(\) => \(\{\}\)|onNone: R\.empty' -e '\.\.\.\(?[^\n]+(?:!==? undefined|===? undefined|O\.isSome|O\.isNone)[^\n]+\?' -e 'if \([^\n]+(?:undefined|null|isSome|isNone)[^\n]*\)\s*\{?\s*(?:R\.assignProperty\(|\w+\[[^\n]+?\]\s*=[^=])' -e 'omitUndefined|compactRecord|omitNullish|definedEntries|collectSomes|Record<[^;]*O\.Option' < .scratch/record/files
  awk -F '\t' '{count[$4]++} END {for (d in count) print d, count[d]}' .scratch/record/getSomes.tsv

Counts
  466 matching lines for the leaf name, of which 77 lines in 54 files use R.getSomes. The direct-use tally includes declarations in use, pipelines, tests and experiments. The TSV records representative current uses rather than counting them as migrations.
  98 TSV rows: 51 accept, 23 review, 23 reject, 1 executable JSDoc example. The accept rows include singleton spelling-only rewrites and a type-only return annotation for frameColumnOf. The other accepts identify Option-of-entry producers that can keep each key alongside its Option without changing which entries survive.
  125 lines in 65 files match onNone: () => ({}). That token match includes fallback groups, constructor inputs, embedded fixtures and multi-property callbacks. The TSV contains reviewed examples and singleton candidates, rather than every fallback spelling.

Semantics and verification
  Installed R.getSomes visits a snapshot of own enumerable string keys in Object.keys order. It reads each Option once, keeps Some(undefined), false, zero, and the empty string, drops None, and creates a fresh ordinary object using safe assignment for __proto__. Symbol and inherited input keys are skipped. R.getSomes takes one argument; pipelines pass the Option record to that argument. Its return type widens finite string keys and gives all surviving keys one value type.
  Runtime Bun probes passed for false, zero, empty string, explicit undefined, None, enumerable symbols, own __proto__, and the difference between filtering Option tuples before record construction and constructing a duplicate-key Option record first. A later None can erase an earlier Some only when the duplicate is materialized before filtering. For live data with accessors, keep snapshot timing and avoid R.map's extra reads. For heterogeneous structures, keep named and key-specific types.
  False-positive families include array results, optional renames, multi-field spreads, schema refinements, stateful accumulation, explicit clear values, and checker fixtures. The provenance check used the current protected manifest, not directories by name. Tests listed in the TSV are follow-up tests for proposed migrations. No repository typecheck or application test suite was run for this scratch census.
  Search is lexical with targeted definition and caller inspection. It can miss deeply factored or renamed helpers, multiline singleton forms beyond the search windows, and constructions that encode omission without the searched tokens. Reviews identify source-specific uncertainty such as duplicate keys, property reads, or inferred optional fields.
````

## R.getFailures

````text
R.getFailures census at b2e5a1892d4399060cef1ff428bbfec09ade83c5
Coverage: 6,225 paths in .scratch/record/files. HEAD matched and tracked TypeScript had no diff from the pin. The manifest excludes the 115 vendor and two external skill paths specified in 02-method.md. Searches included tests, fixtures, TypeScript generator inputs, doc snippets and scratchpad.
Counts: accept 0, review 0, reject 10, example 1. Type-only wins 0. Spelling-only R.getFailures wins 0. Two logged Array-only spelling equivalents are outside this symbol. All 30 literal getFailures references used A.getFailures.

Reproduce by running each regex against the whole manifest:
  xargs -d '\n' rg -n --no-heading -e '<regex>' < .scratch/record/files
  \b(getFailures|getFailure|failureOption)\b|Result\.(isFailure|flip|match)\b|\.failure\b|["\x27]Failure["\x27]
  \b(?:ReadonlyRecord|Record|Map)<[^>;]*,\s*(?:Result\.)?(Result|Failure)\b|\b(?:errors|failures|issues|problems)By[A-Z]\w*|\b(?:errors|failures|issues|problems)\[[^\n]+\]\s*=
  (?:R|Rec|Record)\.(filterMap|filter|map|reduce|collect|partition|separate|getSomes|getSuccesses)\b|Result\.all\b|mode:\s*["\x27](result|validate|either)["\x27]
Use rg -U additionally for nearby native or helper chains:
  (?:R\.(map|filterMap|reduce|collect|toEntries)|Object\.(entries|fromEntries))\([\s\S]{0,250}(?:\.failure\b|Result\.(isFailure|match|flip|getFailure)|["\x27]Failure["\x27])
Cross-check files with effect/Result or Result.(fail|match|isFailure|getFailure) against Object.(entries|fromEntries|keys) or R.(toEntries|fromEntries|collect|filterMap|map|reduce|partition|getSomes) to catch local bindings across expressions. This intersection contains 170 files.

Installed Effect 4.2.1 source (Record.ts:1379, internal/result.ts:75, internal/record.ts:19) reads own enumerable string keys in Object.keys order and reads each visited value once. It only unwraps Failure payloads, including undefined, and uses safe assignment of "__proto__" to a fresh plain object. Symbols, inherited and non-enumerable input keys are skipped. Finite key sets widen because any key can be absent. Replacing an eager entries snapshot could change getter/callback ordering. A replacement must preserve the failure discriminator, not just inspect a property named failure.

Main false positives: arrays of Results, scalar Option extraction, Effect Exit and AsyncResult, product values with an optional failure field, fail-fast Result.all, schema issue grouping by normalized path, and partitions whose success side is still consumed. No keyed projection of existing Results was found. This is a source census using text searches and candidate inspection. Dynamically synthesized names and unrecognizable aliases are outside the search guarantees. No migration code or application tests were run.
````

## R.getSuccesses

````text
R.getSuccesses census at b2e5a1892d4399060cef1ff428bbfec09ade83c5.
Corpus: all 6,225 tracked TypeScript paths in .scratch/record/files (115 hash-protected files and two external skill files excluded by the manifest). No Record import requirement.
Counts: accept 1 (needs an intermediate keyed representation), review 0, reject 9 representative controls, example 0. Direct existing R.getSuccesses or identity-filterMap equivalents 0; type-only wins 0; spelling-only changes 0.

Reproduce the literal and alias/property search from the worktree:
  xargs -d '\n' rg -n --no-heading -e '\bgetSuccesses\b|\b(isSuccess|isFailure|getSuccess)\b|\.(success|right|ok)\b' < .scratch/record/files
  xargs -d '\n' rg -n --no-heading -e '\bR\.(filterMap|getSomes|separate|partition)\b|(?:Object|R|Record)\.(entries|toEntries|fromEntries|fromIterableWith)' < .scratch/record/files
  xargs -d '\n' rg -U -n --no-heading -e '(?:R\.(?:ReadonlyRecord|Record)|Record)\s*<\s*(?:\w+(?:\.\w+)*|[^,\n]+),\s*(?:Result\.|Success\s*<|Exit\.)' -e 'R\.(?:map|filterMap)\([^;\n]{0,180}(?:Result\.getSuccess|Result\.isSuccess|\bidentity\b)' < .scratch/record/files
  xargs -d '\n' rg -ni --no-heading -e '\bsuccess(es|ful)?(By\w*|Map|Record|Entries|Values)|\bsuccess(es|ful)\s*[:=\[]|\b(isRight|isOk|isErr|onSuccess|onFailure)\b' < .scratch/record/files
Also intersect result signals with native/Effect key traversal, entry collection, and indexed writes in ±5 lines and check multiline candidates within 460 characters. Trace intermediate bindings to their consumers. Exact getSuccesses: 32 matching lines in 22 paths, all Array calls, including Array used as a callback. Nearby positives included a Result around a whole record, an AST-ordered collection with all errors retained, a numeric-keyed HashMap, Options, and quoted checker input. Other false positives included assertions, scalar unwraps and fallback rendering, effects and exits, all-or-nothing results, and runtime schemas.

Installed Effect 4.2.1 snapshots enumerable own string keys, reads each once in order and preserves successful payloads including undefined. Output is a fresh Object.prototype object with a safe own __proto__ property when present. Symbols, inherited keys and non-enumerable keys are skipped. The return is Record<string, A> even for narrower input keys. Result.getSuccess checks for Failure while getSuccesses checks for Success, so compare only well-formed Results if substituting that projection.

The accepted site can use R.getSuccesses with indexed, unique generated module paths. The rewrite adds Result wrappers on successes and intermediate dictionaries, so adoption trades those allocations for a named keyed projection. Scope it per source callback: moving the conversion across sources could change collision behavior. A successful entry followed by a failure under the same key is a counterexample to the rewrite in a general collection. The collector's later precedence and separate refusal reporting are kept.

Verification: TypeScript 7.0.2 in-memory overlay reports zero syntactic or semantic diagnostics for the changed file. Bun comparison against installed Effect passed five cases including empty, refusal, collector precedence, and special keys, plus demonstrated the repeated-key counterexample. An API probe checked one read per getter, exclusion of inherited/non-enumerable/symbol keys, undefined success, and __proto__ behavior. Workspace and generator tests were not run. The search is lexical with call-site review. Arbitrary alias chains or indirect dynamic property dispatch remain a search gap.
````

## R.partition

````text
R.partition census
Source pin b2e5a1892d4399060cef1ff428bbfec09ade83c5. Verified the assigned worktree has no TypeScript diff against that pin and all 6,225 unique manifest paths returned at least one source line. Corpus excludes hash-held vendor paths and the external ontology skill as defined by 02-method.md. Inspected local foundation matches, which are absent from the protected path list.

From the assigned worktree, reproduce with .scratch/record/files:
  xargs -d '\n' rg -n --no-heading -e '\b(partitionMap|getSuccesses|getFailures)\b|\.\s*(partition|separate)\b|\bpartition\s*\(' < .scratch/record/files
  xargs -d '\n' rg -n -P -e '\b(?:R|Record|Rec)\s*\[\s*["\x27](?:partition|separate)["\x27]|\bconst\s*\{[^}]*\b(?:partition|separate)\b[^}]*\}\s*=|\b(?:partitionBy|splitBy|partitionRecord|partitionEntries|Object\.groupBy|Map\.groupBy)\b' < .scratch/record/files
  xargs -d '\n' rg -l -e '(Object\.(entries|keys)|R\.(toEntries|collect|keys|reduce)|for \(.+ in )' < .scratch/record/files | xargs -d '\n' rg -n -e 'Result\.(succeed|fail|isFailure|isSuccess|match)|A\.partition|A\.separate'
  xargs -d '\n' rg -n -UP -e 'R\.filter\(\s*(?<src>\w+),[^\n]*(?:\n(?!.*R\.filter\()[^\n]*){0,28}\n[^\n]*R\.filter\(\s*\k<src>,' -e 'R\.(?:assignProperty|set)\((?<out>\w+),\s*(?<key>\w+),[^\n]*(?:\n[^\n]*){0,10}\n[^\n]*R\.(?:assignProperty|set)\((?!\k<out>\b)\w+,\s*\k<key>,' -e '\b(?<first>\w+)\[(?<idx>\w+)\]\s*=(?!=)[^\n]*(?:\n[^\n]*){0,7}\n\h*(?:else\s+)?(?!\k<first>\b)\w+\[\k<idx>\]\s*=(?!=)' < .scratch/record/files
  xargs -d '\n' rg -n -UP -e '(?:Object|R)\s*\.\s*(?:fromEntries|fromIterableWith|fromIterableBy)\([^\n]*(?:\n[^\n]*){0,8}\n[^\n]*(?:Object|R)\s*\.\s*(?:fromEntries|fromIterableWith|fromIterableBy)\(' -e '\(\s*[^\n?]+\?\s*\w+\s*:\s*\w+\s*\)(?:\[|\.push\()' < .scratch/record/files

Installed Effect 4.2.1 Record.ts:1450-1519 uses (value, key), snapshots own enumerable string keys, reads then classifies each entry once, and assigns unwrapped payloads to two fresh plain records in success/failure order. The internal assignment handles __proto__ as an own data property. R.separate is partition(identity); the census found no paired Record success/failure projections or separate preclassified record to migrate. The two accepted changes keep string dictionary types and alter traversal or representation. Neither is type-only or spelling-only.

Counts: 2 accept, 0 review, 9 reject (one existing target call), 0 example. Rejects are representative: ordered Result arrays and pipelines, schema validation sequences, two independent filters, sparse cache writes, CI/storage terminology, and existing use. The installed dependency examples and packet inventory are references outside this manifest. Search is lexical with local tracing; widely separated or indirectly named complementary branches could evade the proximity queries. No source migration, type-check of a proposed patch, or behavioral test was run.
````

## R.separate

````text
R.separate census

Coverage: all 6,225 paths in .scratch/record/files (tracked TypeScript, with
115 protected foundation kit paths and two external skill paths excluded).
Working HEAD e5131f7907d908ceb75d6e0a2ce2151ef1350b36; git diff against
b2e5a1892d4399060cef1ff428bbfec09ade83c5 was empty for the TypeScript extensions.
The installed Effect 4.2.1 source defines separate as partition(identity).
Result payloads are split success first into two fresh plain records.
It reads each own enumerable string key once in Object.keys order, excludes
symbol and hidden keys, and handles __proto__ with safe assignment. The
return types widen finite key sets because either output can omit any key.

Core searches (run from the assigned worktree):
  xargs -d '\n' rg -n --no-heading -w separate < .scratch/record/files
  xargs -d '\n' rg -n --no-heading -e '\b(?:R|Record|A|Iterable|Result|Either|Effect)\.(?:partition|partitionMap|separate)\b' < .scratch/record/files
  xargs -d '\n' rg -n --no-heading -P -U -e '\bpartition(?:Map)?\s*\(\s*(?:[^,;\n]{1,100},\s*)?(?:(?:F\.)?identity\b|\(?\s*(\w+)\s*\)?\s*=>\s*\1\s*[,)]|Result\.(?:succeed|fail)\s*[,)])' < .scratch/record/files
  xargs -d '\n' rg -n --no-heading -e 'Record\s*<.{0,150}\b(?:Result|Either)\b|\b(?:R|Record)\.(?:filterMap|getSomes)\b|\bResult\.all\b' < .scratch/record/files
  xargs -d '\n' rg -l -U '(?:Object\.(?:entries|keys)|(?:R|Record)\.(?:toEntries|keys))[^\n]*(?:\n[^\n]*){0,14}\n[^\n]*(?:Result\.(?:isSuccess|isFailure|match|succeed|fail|getSuccess|getFailure)|\._tag === "(?:Success|Failure)")' < .scratch/record/files
Also cross-checked Result getSuccess/getFailure with entry conversions and
Result branch callbacks with keyed writes. Read enclosing bindings and consumers
for nearby two-bucket cases.

Counts: 0 accept, 0 review, 13 reject (seven A.separate sites plus six
representative negatives), 0 example. 0 direct or spelling-only wins and
0 type-only wins. No in-corpus R.separate use or record partition with an
identity mapper found. Most name matches are prose or unrelated identifiers.
Other false positives include ordered Result arrays/generators, Result.all on
heterogeneous structs, inline classification, Option extraction, and failure
values intentionally discarded. Bounded text searches plus source inspection
do not constitute a type-resolved AST census. No source migration or tests run.
````

## R.keys

````text
R.keys census
Pinned source b2e5a1892d4399060cef1ff428bbfec09ade83c5, installed Effect 4.2.1.
Manifest .scratch/record/files covers 6,225 tracked TypeScript paths. Run from the assigned worktree.

Reproduce the broad queries:
  wc -l .scratch/record/files
  xargs -d '\n' rg -n --no-heading -U -e '\bObject\s*(\.|\?\.)\s*keys\b|\bObject\s*\[\s*["\x27]keys["\x27]|\bReflect\s*(\.|\?\.)\s*ownKeys\b|\bObject\.(getOwnPropertyNames|getOwnPropertySymbols)|\bStruct\.keys(?:NonEmpty)?\b|\bR\.keys\b' < .scratch/record/files
  xargs -d '\n' rg -n --no-heading -U -e 'for\s*\(\s*(const|let|var)\s+\w+\s+in\s|\bpropertyIsEnumerable\b|\bownEnumerableKeys\b|\bR\.toEntries\b|\bObject\.entries\b' < .scratch/record/files
  xargs -d '\n' rg -n --no-heading -U -P '(?:\b(?:R\.toEntries|Object\.entries)\b[^\n]{0,160}\n?(?:\s*\))?,\s*(?:\(\[\w+\]\)|\w+\s*=>\s*\w+\[0\])|\b(?:R\.toEntries|Object\.entries)\([^\n]{0,120}\)\s*\.\s*map\(\s*\(\[\w+\]\))' < .scratch/record/files
  xargs -d '\n' rg -n --no-heading -e '\b(keys|ownKeys|keysOf)\b' < .scratch/record/files | rg 'HashMap\.keys|\.storage\.keys|\.key\(|\bkeysOf\b|=\s*Object|as (Readonly)?Array<.*keyof'

56 recorded sites. 4 accept (3 runtime candidates and one type-only cleanup), 9 review, 41 reject, 2 example.
The 464 lexical R.keys references establish existing use; ordinary already-adopted calls are not rows.
Two Object.keys calls occur in strings evaluated by Playwright or a sandbox; two other native mentions occur in prose. No owned host-side native call or typed Object.keys cast surfaced.
R.keys wraps Object.keys without reading values. Ordinary ordering, string-key scope and fresh array match. Struct.keys offers the same enumeration with keyof typing and is already appropriate for heterogeneous schema structs. In getOperationNames a direct spelling swap alone gives no benefit. Returning finite operation names would change the public type only.
Other negative controls cover inherited for-in keys and early exit, symbols and non-enumerables, descriptor-copy routines, collection iterators, storage APIs, entry traversals that need values, and the vendor rewrite strings that match upstream text.
Search limits: lexical discovery followed by inspection and producer tracing. This does not prove absence of opaque aliases or arbitrarily computed API names. Protected vendor paths and external skill files are excluded by the shared manifest. No candidate was applied or executed. Suggested checks in the TSV are for implementation.
````

## R.values

````text
R.values census at b2e5a1892d4399060cef1ff428bbfec09ade83c5
Corpus: all 6,225 manifest paths read from the assigned worktree. See 02-method.md for ownership exclusions. No source or index edits.
Counts: 5 accept (3 spelling-only at the operation level, 2 composition changes), 1 review, 14 representative rejects, 0 migration examples. Zero type-only wins. The installed Record module exports no Values type. Existing R.values instances already infer or explicitly select their element types; keyed indexed-access types serve other purposes.
Queries: xargs -d '\n' rg -n --no-heading -P -e PATTERN < .scratch/record/files, replayed for each family:
  \bObject\s*(?:\.|\?\.)\s*values\b|\bObject\s*\[\s*["\x27]values["\x27]\s*\]  (zero)
  \b(?:Object|R)\s*\.\s*(?:entries|toEntries|keys|collect)\b
  \bR\.values\b (185 mentions on 180 lines, including the compliant Rdf.ts doc example)
  \.values\b|\b(?:objectValues|recordValues|valuesOf|getValues|dictValues|toValues)\b
  \b(?:Reflect\.ownKeys|Object\.getOwnPropertyNames)\b|\bfor\s*\([^)]*\bin\b
  ValueOf<|\[keyof\s
Used the installed ts-morph TypeScript parser on every manifest file. Looked for tuple second-slot projections (binding destructure and numeric element access), indexed reads from callback keys, discarded entry keys in callbacks and for-of loops, entry/key materializers in pipes, collectors and reductions, and Object aliases. Inspected intermediate bindings and local helpers followed from the matches, including capture payloads, AST children, and export targets. Looked for native spellings, computed access, and source-string fixtures. No candidate in generated production output was found.
Parity probe on installed Effect 4.2.1 passed for entry projection, grouped projection and key-filtered projection. Covered integer key order, falsy and undefined values, inherited and symbol keys, a getter deleting a later key, and own __proto__. The getter deletion demonstrated that Object.values can omit a key that R.values keeps as undefined. No migration patches or package suites were run.
False-positive families: named entries retained by predicates, diagnostics and writers; shared key/value snapshots; indexed reads over explicit schema order; sorted/ranked tuple payloads; Map, HashMap, Set and array iterators; Reflect.ownKeys and for-in with broader visibility; page fixture strings. The audit uses syntax and targeted manual tracing, so arbitrary cross-module aliases or dynamically assembled property names are a residual gap.
````

## R.set

````text
R.set census at b2e5a1892d4399060cef1ff428bbfec09ade83c5
Effect 4.2.1, node_modules/effect/src/Record.ts:1592–1634.

Coverage
- Read and parsed all 6,225 paths from .scratch/record/files with oxc-parser parseSync(path, contents). Zero files reported parse errors. The manifest excludes 115 hashed kit and 2 external skill files. The three data-grid paths in the TSV are local additions under the kit package and flagged for ownership review.
- 877 paths mention effect/Record. 861 import it as namespace R in executable source. 34 namespace calls to set, including the two data-last calls in ObjectType.ts. Existing calls are baseline evidence, outside the TSV candidate count.
- Walk every ObjectExpression. Match exactly two properties: properties[0].type === "SpreadElement" and properties[1].type === "Property". Split by properties[1].computed. This yields 172 computed-key and 3,134 fixed-key copies. Review the computed set without restricting the spread expression to an identifier. For fixed keys, prioritize dictionary bindings and paired branches of a computed update. Static fields of structured models are a false-positive class.
- Supplement with calls, mutation, and broad text probes across the same manifest. Reproduce with xargs -d '\n' rg -n -U --pcre2 '<pattern>' < .scratch/record/files using:
    \.\.\.[\w.$()?!]+,\s*\[[^\]\n]+\]\s*:
    (Object\.assign|Struct\.assign)\(\s*(\{\s*\},\s*)?[^,\n]+,\s*\{\s*\[[^\]\n]+\]\s*:
    \bR\.set\b|Object\.defineProperty\(|\bR\.assignProperty\(|R\.(union|unionWith)\(
    \[[^\]\n]+\]\s*(\?\?=|\+=|=(?!=))|\b(HashMap|MutableHashMap|MutableRef)\.set
  Search earlier accumulation seeds and trace relevant helpers, including setName, JSON decoding, state accumulators, and file-tree fixtures. Existing R.set evidence includes nested schema construction, data-last piping, and caller-local folds.

Dispositions
- 217 TSV rows: 119 accept (20 outside /test/, 99 in /test/), 58 review, 40 reject, 0 executable examples in the repository corpus. Installed Effect's inline examples are reference evidence only.
- The 119 accepts are direct equivalents with spelling or API consistency benefits. No standalone type-only win was established. Preserve precise structs where Record<K | K1, A | B> would mix fields, e.g. DimensionsDraft and Written. The CaptureHttpBinding helper is a direct homogeneous Struct.assign equivalent.
- R.set always copies using object spread and a computed last property. The installed runtime probe passed for own enumerable symbols, inherited and non-enumerable omission, own __proto__, ordinary prototype, overwrite and fresh identity, and data-last operation. A getter probe demonstrated that an inline argument expression runs before getters with R.set and after getters in the source literal. Computed key coercion can also move relative to value evaluation for a non-primitive key. Check these before a rewrite. Existing branch checks, schema constructors, and error behavior are part of each migration.
- Representative negatives include mutation and descriptors, persistent HashMap, multi-write copy, heterogeneous structs, and fixtures that independently exercise a raw property boundary. The outer helper for a synthetic file tree may be spelling-only even when the source strings inside test the checker.
- TSV proposals are source-reviewed. They were not applied or type-checked as a patch. The spelling-only test classifications rely on the depicted data fixture shapes. Fixed-key discovery is selective within the parser scan. There is no whole-program alias/dataflow proof for copies assembled via arbitrary statements or for proposals involving getters on external inputs.
````

## R.assignProperty

````text
R.assignProperty census
Corpus: all 6,225 paths in .scratch/record/files, pinned source b2e5a1892d4399060cef1ff428bbfec09ade83c5. Worktree HEAD a8946872a600f951e9b76081acc9c25641bdc13f adds exploration Markdown only. Manifest omits 115 hashed kit files and two external skill files. UI component candidates listed here are inside the manifest.
Queries (run from assigned worktree):
  xargs -d '\n' rg -n --no-heading -e '\bassignProperty\b' < .scratch/record/files
  xargs -d '\n' rg -n --no-heading --pcre2 -e '\bassignProperty\b|__proto__|(?:Object|Reflect)\s*(?:\.\s*(?:assign|set|defineProperty|defineProperties)\b|\[\s*["\x27](?:assign|set|defineProperty|defineProperties)["\x27]\s*\])' < .scratch/record/files
  xargs -d '\n' rg -n --no-heading --pcre2 -e '\]\s*(?:\?\?=|\|\|=|&&=|[+*/|%-]?=(?!=|>)|\+\+|--)' < .scratch/record/files
  Follow up with rg -n -C 5 on local helper names, accumulator writes, key definitions, callers and relevant tests.
The first query finds four existing calls across two YAML modules. The broader property/descriptor query emits 616 matching lines and the indexed-write query emits 3,230. These are text hit counts, including type annotations, checker fixtures, array/typed array writes and embedded JavaScript. Most fixed-field mutations were outside the dictionary migration intent. No separate executable documentation example was identified for this symbol.
Installed 4.2.1 uses strict ordinary assignment for ordinary keys, including symbols, and defines an own writable enumerable configurable data property for the literal string __proto__. It returns void and has no dual form. An inherited setter or read-only descriptor for an ordinary name is still observable. Object.defineProperty bypasses those setters. Reflect.set may report false, and Object.assign returns its target, copies multiple properties and can trigger a different access pattern.
Accepted entries include spelling-only writes, one equivalent wrapper removal and one singleton Object.assign replacement. Zero type-only wins. The object/PropertyKey/unknown signature removes native key/value checking and does not refine the result. Retain native assignments where inferred intersections or precise heterogeneous relationships matter. Preserve schema decoding and validation where an internal assignment changes spelling.
Open parity questions include reserved keys in dynamic dictionaries, inherited setters in JSONC, Reflect failure semantics, and the installed TanStack dictionary's descriptors and prototype. Search is textual and does not prove that metaprogrammed aliases or unusual multiline writes were found. Tests in the TSV are proposed verification for a migration. This census used source inspection only.
TSV 69 rows: 23 accept, 30 review, 16 reject, 0 example.
````

## R.isSubrecordBy

````text
R.isSubrecordBy census. Pinned source b2e5a1892d4399060cef1ff428bbfec09ade83c5. The assigned worktree's added commit changes only Markdown. Installed Effect 4.2.1, node_modules/effect/src/Record.ts:1704. The left key snapshot is Object.keys. The right lookup is Object.hasOwn, including a hidden own key. Reads are left then right after presence, with first-failure short circuit. The binary call permits right extras and requires both sides to share a compatible string key type.

Coverage: 6,225 manifest paths. wc -l .scratch/record/files and xargs -d '\n' rg -l --no-ignore --hidden -e '^' < .scratch/record/files | wc -l each returned 6,225. The corpus excludes 115 hash-protected kit paths and two external skill files per 02-method.md. Rechecked candidate paths against the kit list.

Reproduce from the worktree by applying each pattern separately with xargs -d '\n' rg -n --no-heading --no-ignore --hidden -U -e '<pattern>' < .scratch/record/files.
- Direct names, aliases and adjacent constructs: isSubrecord|sub[Rr]ecord|R\.makeEquivalence|[Ss]ubset|[Ss]uperset|[Cc]ontains[Aa]ll
- Intermediate names: (same(Entries|Keys|Fields|Values|Extensions)|records(Equal|Match)|sameRecord|sameObjects)
- Native/Effect traversal: (Object\.(keys|entries)|R\.(keys|toEntries)|Reflect\.ownKeys)\([^\n;]*\)\s*(\.pipe\(\s*(A\.)?|\.)(every|some|find)\(|A\.(every|some|find)\(\s*(Object\.(keys|entries)|R\.(keys|toEntries)|Reflect\.ownKeys)\(
- Presence and paired indexed comparisons: (Object\.(hasOwn|prototype\.hasOwnProperty\.call)|R\.has)\([^\n]+\)\s*&&|\b\w+\[\w+\]\s*(===|!==|==|!=)\s*\w+\[\w+\]|(?:Eq\.equals|Object\.is|equivalence|eq)\(\w+\[\w+\],\s*\w+\[\w+\]\)
- Loops, key-array aliases and comparators: (?:for \([^)]+ in [^)]+\)|(?:every|some)\(\w*[Kk]eys,).*\n[^\n]{0,180}(?:!==|===|equals\(|Object\.is\(|Equal\(|R\.has\()|A\.every\([^\n]+\n[^\n]{0,165}(R\.get\(|R\.has\(|Object\.hasOwn\(|Object\.is\()
- Scope of test lookalikes: toMatchObject|objectContaining. Traced plausible definitions to callers and verified the precise source lines in the TSV.

Counts: 1 accept, 2 review, 12 representative rejects, 0 executable examples, 0 direct isSubrecordBy spellings, 0 type-only wins. The accepted JSONC change is spelling-only for observed behavior and adds a left enumeration on an equal-count comparison. The YAML and ImportResult rows record concrete parity questions. The existing R.makeEquivalence use needs equality in both directions. Array/set membership, schema-derived equality, diagnostics, eager value snapshots and asymmetric test matchers produce false positives.

Limits: source inspection and manifest searches only. No patch, type-check or runtime tests. Dynamic aliases and patterns beyond the textual searches may escape this census.
````

## R.isSubrecord

````text
R.isSubrecord census

Coverage: 6,225 of 6,225 manifest paths visited, including files without Effect imports. HEAD e5131f7907d908ceb75d6e0a2ce2151ef1350b36 had no tracked TypeScript diff from pin b2e5a1892d4399060cef1ff428bbfec09ade83c5 and no tracked worktree edits at inspection. Used installed Effect 4.2.1 Record.ts and Equal.ts, 01-exports.md, the import standard and the accumulation seeds. The seeds supplied no subrecord lead.

Reproduce search families from the assigned worktree:
  xargs -d '\n' rg -n --no-heading -e '\bisSubrecord(By)?\b' < .scratch/record/files
  xargs -d '\n' rg -ni --no-heading -e 'sub.?record|subset|superset|containsAll|hasAll|includesAll|partialMatch|matchesRecord|matchesProperties' < .scratch/record/files
  xargs -d '\n' rg -n --no-heading -e '(Eq|Equal)\.(equals|asEquivalence)|Object\.is\(|deepEqual\(|deepStrictEqual\(|toMatchObject\(|objectContaining\(' < .scratch/record/files
  xargs -d '\n' rg -n --no-heading -U -e 'R\.every\(|(Object\.(entries|keys)|R\.(toEntries|keys))\([^\n]+\)(\n\s*)?\.every\(|\b(Object\.hasOwn|R\.has|hasOwnProperty\.call)\([^\n]+\).{0,15}(&&|\|\|)' < .scratch/record/files
  xargs -d '\n' rg -n --no-heading --pcre2 -e '\b\w+\[([^\]\n]+)\]\s*(===|!==)\s*\w+\[\1\]|(?:Eq\.equals|Object\.is)\(\s*\w+\[([^\]\n]+)\],\s*\w+\[\3\]' < .scratch/record/files

Counts: 2 accept, 1 review, 11 reject, 0 example. No existing isSubrecord or isSubrecordBy uses and no type-only wins. Both accepted sites are spelling-only singleton checks. Followed candidate entry/key snapshots, loops, comparator aliases, and relevant callers. Negative controls cover array/set membership, key-only checks, custom deep or schema equality, identity, nested matchers and difference reporting. Comparator-specific overlap belongs to isSubrecordBy and requires independent access-timing checks.

Gaps: lexical searches do not prove arbitrary helper alias coverage. The 943 toMatchObject or objectContaining lines were treated as a matcher family with a representative inspected control. This census reviewed source. It did not compile the replacements or run suites. Parity uses the installed implementation: own-right presence, ignored left symbol and non-enumerable keys, and cached structural value equality.
````

## R.reduce

````text
R.reduce census
Pinned source b2e5a1892d4399060cef1ff428bbfec09ade83c5. In the assigned worktree, .scratch/record/files contains 6,225 owned tracked TypeScript paths after excluding 115 manifest-protected kit paths and two external skill files. The worktree's tracked TypeScript matched the pinned source when checked. Local foundation additions were included.

Queries run over the full manifest (counts are raw matching lines, including comments and overlap):
  xargs -d '\n' rg -nH '\b(reduce|reduceRight|sumAll|multiplyAll|minAll|maxAll|combineAll|foldLeft|foldRight)\b' < .scratch/record/files
  xargs -d '\n' rg -nH -U '(\b(?:Object|R)\s*(?:\.\s*(?:entries|values|keys|toEntries)|\[\s*["\x27](?:entries|values|keys|toEntries)["\x27]\s*\])|\b(?:Reflect\.ownKeys|Object\.getOwnPropertyNames)\b|\bfor\s*\([^;\n]*\bin\s)' < .scratch/record/files
  xargs -d '\n' rg -nH -U '\bfor\s*(?:await\s*)?\([^\n;]{0,130}\b(?:in|of)\b[^\n]{0,170}\)|(?:^|[^\w])(?:A\.|Iterable\.)?forEach\b' < .scratch/record/files
  xargs -d '\n' rg -nH --pcre2 -U '(?:reduce|sumAll|foldLeft|foldRight)\s*(?:<[^;\n]+>)?\s*\(\s*(?:Object|R)\s*\.\s*(?:keys|values|entries|toEntries)|\b(?:R|Record)\s*\.\s*reduce\b' < .scratch/record/files

The first two passes returned 681 fold-keyword and 1,138 enumeration matches. Compared same-file line neighborhoods and local enumeration bindings with fold and loop matches. Read the nested BundleReport folds, QuickBooks callers, decoded vendor exports, table parser and selection loops, registration paths, and JSONC's members helper in context. Also searched computed access, destructured helper names, native method chains, numeric extrema, and the pure-accumulation inventory leads. Strict.test.ts is a synthetic diagnostic fixture. Existing R.reduce at Imports.handler.ts:271 is a positive control recorded as reject for migration. No matching generated-source migration or executable documentation occurrence was identified.

Installed Effect 4.2.1 source confirms the two call forms and callback order (accumulator, value, key). The key list is snapshotted with Object.keys. Each value is read just before its callback, including on iterations after a callback's accumulator has reached its final value. R.values and R.toEntries also snapshot keys but read every value before a subsequent loop or fold. The TSV records read-order, failure and prototype concerns where relevant. Key-only loops, ordered array or HashMap traversals, descriptor or symbol traversal, lazy generation, early exits and effectful folds are representative false-positive families.

44 occurrences: 16 accept (5 spelling-only, 11 avoid intermediate traversal arrays or tuples), 12 review, 16 reject, 0 example. No type-only win found for the reduce function. For computed call sites and cross-file wrappers, coverage is search plus source inspection, with no full compiler data-flow analysis. Replacement sketches were source-reviewed. They were not applied, type-checked or run. The last TSV field records targeted verification for a later migration.
````

## R.every

````text
R.every census. Source pin b2e5a1892d4399060cef1ff428bbfec09ade83c5.
The shared HEAD was ahead with no tracked TS/TSX/MTS/CTS differences from the pin and no working-tree TypeScript diff at inspection. Installed Effect 4.2.1.
Coverage: all 6,225 paths in the supplied manifest, including hidden and explicitly listed ignored paths. The existing manifest excludes the vendor and external-skill paths documented in 02-method.md.

Queries (append < .scratch/record/files to each):
  xargs -d '\n' rg --hidden --no-ignore -n --no-heading -e "\bevery\s*[(<]|[\"']every[\"']|\.all(?:Match|Satisfy|Pass)\b"
  xargs -d '\n' rg --hidden --no-ignore -U -n --no-heading -e '\b(?:every|some|findFirst|find|filter|reduce)\(\s*(?:R\.(?:values|keys|toEntries)|Object\.(?:values|keys|entries))|(?:R\.(?:values|keys|toEntries)|Object\.(?:values|keys|entries))\([^;\n]*\)(?:\.pipe\(|,|\.)\s*(?:(?:A|Bool|Array|Arr)\.)?(?:every|some|findFirst|find|filter|reduce)\('
  xargs -d '\n' rg --hidden --no-ignore -n --no-heading -e '\b(?:const|let) \w+\s*=\s*(?:R\.(values|keys|toEntries)|Object\.(values|keys|entries))\b'
  xargs -d '\n' rg --hidden --no-ignore -n --no-heading -e 'effect/Record'
  xargs -d '\n' rg --hidden --no-ignore -n --no-heading -B 8 -A 2 -e '\breturn false\b'
  xargs -d '\n' rg --hidden --no-ignore -n --no-heading -e '\bfor\s*\([^;]*(?:\bin\b|\bof\s+[^)\n]*(?:keys|entries|values))'
  xargs -d '\n' rg --hidden --no-ignore -U -n --no-heading -e '(?:!A\.some|A\.isReadonlyArrayEmpty\(\s*A\.filter|O\.isNone\(\s*A\.findFirst|!\s*R\.some|A\.isReadonlyArrayEmpty\(\s*R\.keys\(\s*R\.filter|R\.isEmptyRecord\(\s*R\.filter)\('
Cross-reference enumeration bindings with every matches in the same file and inspect nearby definitions and callers. Inspect early-return contexts for record sources and expand the record enumeration loops. Check Effect's dual overloads and collect/keys implementations.

Counts: 13 accept (6 spelling only), 4 review, 13 reject, 0 example. Two already-direct R.every calls are counted as rejects for migration. The executable FilterBehavior example is a representative wrong-symbol match. No proven type-only cleanup. Assessments and socket payload checks expose refinement opportunities, but consumers do not use those narrower types.

Parity: R.every captures own enumerable string keys, ignores symbols and inherited keys, calls (value, key), stops at false, and succeeds on no keys. It reads each value just before calling the predicate. R.values and R.toEntries read all values first, and R.keys alone never reads values. Retain explicit required-key, equal-count and schema checks as indicated in TSV.

Limits: search and source inspection only, with no candidate edits, compile or test run. Multiline searches and local binding/caller follow-up cover common indirect forms; custom cross-file wrappers or dynamically composed property names may escape lexical discovery. False positives include array/index and list quantifiers, boolean collections, HashMap/HashSet, schema and query constructors, checker method-name tokens, and JS strings. No manifest-protected candidate was proposed.
````

## R.some

````text
Symbol: R.some
Census: 6,225 TypeScript paths via .scratch/record/files. The manifest excludes the 115 hash-protected and 2 external skill paths. No tracked TypeScript diffs against b2e5a1892d4399060cef1ff428bbfec09ade83c5 at verification; ambient HEAD was e5131f7907d908ceb75d6e0a2ce2151ef1350b36.

Run from the assigned root. All searches use xargs -d '\n' rg -nuU --no-heading < .scratch/record/files with -e patterns (the -u also picks up ignored paths on the manifest):
- Existing direct/qualified/bracket: \b(R|Record)\.some\b and \b(R|Record)\s*\[['"]some['"]\]; check Effect Record imports for aliases.
- Direct calls/lookup: (?:A|Iterable)\.(?:some|contains|findFirst)\(\s*(?:R\.(?:values|toEntries|keys|collect)|Object\.(?:values|entries|keys))\( .
- Piped projection: (?:R\.(?:values|toEntries|keys)|Object\.(?:values|entries|keys))\s*,\s*(?:A|Iterable)\.(?:some|contains|findFirst)\( . Also checked native .some, .includes and .find after projections.
- Aliases and helpers: pair (?:const|let) \w+\s*=\s*(?:R\.(?:values|toEntries|keys|filter|collect)|Object\.(?:values|entries|keys)) with A.some/A.contains/Iterable.some or .some/.includes on the assigned identifier in the same file, then follow actual bindings/callers. Includes Keywords.keys inside printEnum and SetWiring.registered across a caller.
- Cross-check for-in, for-of over own-key/entry/value enumerations with early return, negated every, O.isSome(findFirst(...)), filtered results used only for emptiness, and a Record map/collect before some. No other clearly equivalent boolean loop found.
- False positives: row/array checks, key lookup where the key or value is returned, exhaustive collections/failure reporting, object nonemptiness or inherited for-in, coincidental identifier reuse, and two already migrated R.some sites (one inside test validation). The export inventory supplies usage examples; none is a separate executable-doc occurrence in the searched corpus.

Installed effect/Record.ts: R.some snapshots Object.keys, then reads one value per predicate call in (value, key) order, stops on first true, and returns false for empty input. R.values and R.toEntries use collect to finish all reads before A.some runs. R.keys + A.some previously did not read values at all. Thus eager reads and snapshots can be observable with accessors, proxies or mutation, and inherited, own nonenumerable and symbol keys are never visited by R.some. Native Object.values/entries can additionally recheck enumerability during collection. No type-only migration found: R.some is boolean with no type guard, unlike A.some when its input array is retained.

30 rows: 22 accept, 4 review, 4 reject, 0 example. Two accepted predicate occurrences share the same source line. Nine accepts are explicitly spelling-only key predicates, including two where a shared key array makes migration less attractive. PatchesCheck and Scratch also have exact-key alternatives. Four review rows cover a build-host bundle, an unknown nested export target, and both uses of a shared registry snapshot. Text search and source inspection only; suggestions have not been patched, compiled, or executed. Dynamic calls and alias chains beyond traced matches are a census limitation.
````

## R.union

````text
R.union census
Source b2e5a1892d4399060cef1ff428bbfec09ade83c5. Assigned research worktree has a packet commit above the source; git diff of TypeScript paths against the pin was empty. Read installed Effect 4.2.1 Record.ts, internal/record.ts, export inventory and import standard. The older pure-accumulation Record inventory served as a lead.

Coverage: 6,225 TypeScript paths in .scratch/record/files. Representative commands, each applied to the full manifest:
  xargs -d '\n' rg -n --no-heading -e '\b(R|Rec|Record|ReadonlyRecord|HashMap|MutableHashMap|Map)\s*\.\s*union\b|unionWith|mergeWith|makeReducerUnion' < .scratch/record/files
  xargs -d '\n' rg -n --no-heading -e 'Object\.assign\(|Object\[["\x27]assign["\x27]\]|\{\s*assign\s*\}\s*=\s*Object|Struct\.(assign|merge)|shallowMerge|mergeRecords' < .scratch/record/files
  xargs -d '\n' rg -U -n --no-heading -e '(?:\{|,)\s*\.\.\.[^,{}]{1,140},\s*\.\.\.' < .scratch/record/files
  xargs -d '\n' rg -n --no-heading -e '\.\.\.R\.fromEntries|\b(?:A|R)\.reduce\(.{0,110}\.\.\.|\[[^]]+\]\s*(\?\?=|\+=|=).*\[[^]]+\]' < .scratch/record/files
  xargs -d '\n' rg -n --no-heading -e '\b(merge|combine|union)(Dependencies|Headers|Envs?|Options|Records|Values|Fields|Patches|Dicts|Entries)\b|from\s+["\x27](effect/Record|fp-ts/(Readonly)?Record|lodash[^"\x27]*)' < .scratch/record/files
Narrowed output by path and domain terms where necessary, then read source and callers for surfaced candidates. Read the hash-excluded manifest and checked every TSV path belonged to the corpus. The MIME table is an owned local addition reflected by the vendor manifest. The generator source string, executable doc examples and checker fixtures appear as representative controls.

46 rows: 16 accept, 12 review, 16 reject, 2 example. Three already-adopted calls are included as reject controls against migration. The StackSources folds can carry explicit homogeneous accumulator types; no standalone R.union type-only substitution exists. Most accepts are spelling-only with a callback naming the established collision policy. Key-only consumers and n-ary merges may have a more direct operation or cheaper native formulation. Acceptance means source-level semantic parity on the verified input shape, not recommendation for a mechanical check or a mass rewrite.

Parity: the two-sided branch processes left own enumerable string keys in order, reads left and right before each overlap callback, and then reads remaining right own enumerable string keys. An own non-enumerable right property can participate in an overlap when the right has other enumerable keys. A string-key-empty side triggers a spread of the other side, so symbol copies depend on the branch. The result is fresh; __proto__ is written as own data. Spread reads left then right and copies enumerable symbols. Assign can mutate, invoke setters, or expose target identity. Union widens heterogeneous property values to a common union. Keep the schema-owned or persistent-map operation where its type or semantics matter.

False positives include array concatenation and object rest, fixed/heterogeneous struct construction, optional property overlays, mutation and callable augmentation, layer/route/set/persistent-map unions, scoped JSONL/deep-merge security and cycle handling, and code emitted or inspected by a checker. Lightweight lexical discovery does not resolve arbitrary renamed aliases, inferred types, unusual formatting, dynamic keys or getters in every transitive caller. Review rows name open parity facts. No implementation replacements, type-checks or application tests were run; the eighth column names the parity check for a proposed migration.
````

## R.intersection

````text
R.intersection census
Coverage: all 6,225 paths in .scratch/record/files, including hidden paths, tests, configs and scratchpad. No TypeScript diff from pinned b2e5a1892d4399060cef1ff428bbfec09ade83c5 to current e5131f7907d908ceb75d6e0a2ce2151ef1350b36. The manifest has no missing tracked paths. 877 files contain the exact double-quoted Record module specifier.

Counts: 6 accept (5 runtime left projections including one test, 1 type-only spelling using IntersectKeys), 0 review, 14 reject, 0 example. Found zero existing R.intersection calls and zero migration candidates that combine both values. Runtime accepts express equivalent intent for the observed data records. Defaults adds an intermediate record, and the type-only spelling lengthens its alias.

Reproduce with xargs -d '\n' rg --hidden -n --no-heading -e 'PATTERN' < .scratch/record/files. Use -U for multiline passes.
- Search \b(intersection|intersect|IntersectKeys|sharedKeys|commonKeys|overlappingKeys)\b, including qualified and bracket spellings, aliases and pipes.
- Scan (R\.(filter|filterMap)|Object\.fromEntries)\([^;]{0,170}?(R\.has|Object\.hasOwn|hasOwnProperty)\( and the same filter/map/entry contexts around R.get. Search key and entry enumerators (Object.keys, Object.entries, R.keys, R.toEntries) with nearby filter, has, includes or intersection. Trace intermediate bindings and callers.
- Search same-index reads with rg -P using \b\w+\[(\w+)\][^\n]{0,105}\b\w+\[\1\]. Check keyof intersections and Extract<keyof ...> for type-only consumers.

Installed Effect 4.2.1 returns early if either operand has zero own enumerable string keys. Otherwise R.intersection walks own enumerable left string keys in left order, checks own right presence, reads left then right and invokes the combiner. R.filter reads all left values and does not read right values. Both create fresh plain records and preserve an emitted own __proto__ data property. Inherited and symbol keys are excluded. A hidden right key can match when the right record also has an enumerable string key. The projections rely on observed plain data inputs. For broader contracts check getters, proxies, hidden-only masks, and key widening when one side uses broad string.

False positives include Array and HashSet intersections, key-only queries, schema validation, typed failures, equality, complements, checker fixtures, and ontology membership. Struct.pick remains the runtime operation for glob options. No tests or typechecks ran for this search-only census. Text matching can miss opaque wrappers, computed/generated names, or same-key reads outside the multiline patterns.
````

## R.difference

````text
R.difference census. All 6,225 paths in .scratch/record/files searched. Worktree HEAD at census e5131f7907d908ceb75d6e0a2ce2151ef1350b36. Git diff against b2e5a1892d4399060cef1ff428bbfec09ade83c5 showed only exploration documentation, with no differences in tracked TypeScript paths.

Reproduction from this worktree. Run each rg pattern below with xargs -d '\n' rg --with-filename -n --no-heading -e 'PATTERN' < .scratch/record/files. Add -U for multiline shapes and -i for intent terms as needed.
- \bdifference\b|symmetric.?diff|exclusive.?keys|leftOnly|rightOnly|onlyLeft|onlyRight|keysOnly
- \.(difference|symmetricDifference)\s*\(|\[["\x27]difference["\x27]\]|\b(difference\s+as|as\s+difference)\b
- missing.{0,25}(extra|unexpected|added)|removed.{0,20}added|added.{0,20}removed|only (in|on) (either|one|each)
- (!Object\.hasOwn\(|!\w+\.hasOwnProperty\(|!R\.has\(|!\([^ ]+ in )|\bdelete \w+\[
- (?:R\.(?:filter|filterMap)|Object\.fromEntries)\([\s\S]{0,130}?(?:!R\.has|!Object\.hasOwn|!\w+\.(?:has|includes)\(|=== undefined)
- (?:R\.(?:keys|toEntries)|Object\.(?:keys|entries))\([^\n]{0,100}\n(?:[^\n]*\n){0,4}[^\n]*(?:!R\.has|!Object\.hasOwn|!A\.contains|!\w+\.(?:has|includes)\()
- \b(Omit|Exclude)\s*<[^\n]*keyof[^\n]*keyof
Followed the local VocabDrift difference helper to both callers and checked the bucket.ts lead at its current line.

Installed 4.2.1 implementation uses Object.keys for empty checks and enumeration, and Object.hasOwn to exclude shared keys even when one side supplies a nonenumerable own property. Both nonempty branches read only retained values, copy left before right into a fresh plain object, and define __proto__ as an own data property when retained. An empty side takes a spread fast path and can copy enumerable symbols. Shared keys are removed regardless of values. The declared result unions both input key and value types even when some keys are absent at runtime.

Counts: accept 0, review 0, reject 13, example 0. Zero existing direct or aliased Record.difference calls, spelling-only rewrites, direct replacements or type-only wins found. Representative negatives cover bidirectional arrays and sets with directional reporting, an order- and multiplicity-sensitive array symmetric difference, one-sided dictionary exclusion, deep value equality, type-level excess-key checks, and bytewise digest comparison. No executable corpus example of this export; installed dependency examples sit outside the manifest. Hash-protected vendor files and standalone JavaScript are out of scope per the method. Lightweight pattern census with local tracing; distant generated aliases could evade textual search. No implementation changes or tests.
````

## R.makeEquivalence

````text
R.makeEquivalence census — effect-record worktree
Corpus: all 6,225 sorted unique TS/TSX/MTS/CTS paths in .scratch/record/files,
including tests, tooling and scratchpad. No tracked TypeScript diff from pinned
b2e5a1892d4399060cef1ff428bbfec09ade83c5 in the assigned checkout. Exclusions
are the prebuilt vendor/external-skill manifest's. Installed Effect 4.2.1
Record.ts hash matches 01-exports.md.

Reproduce from the assigned worktree. Each numbered pattern was run through
xargs -d '\n' rg -n --no-heading -e 'PATTERN' < .scratch/record/files.
Use -U on the multiline pass. Broad equality/assertion hits were triaged by
shape; per-symbol counts below are audited rows, not raw search hits.

1. \bmakeEquivalence\b|\bisSubrecord(By)?\b
2. \b(Eq|Equal)\.equals\b|\bEquivalence\.(Struct|struct|asEquivalence)\b|\b(isDeepStrictEqual|deepStrictEqual|shallowEqual|deepEqual|dequal)\b
3. ((Object|R)\.keys\([^)]*\)\.length|[[:alnum:]_$]+(Keys|Entries)\.length|R\.size\([^)]*\)).{0,36}[!=]==|\bR\.every\([^\n]*(===|!==|Eq\.equals|R\.has|R\.get)
4. (Object\.(keys|entries)|R\.(keys|toEntries))\([^)\n]+\)[^\n]*\n([^\n]*\n){0,2}[^\n]*(\.every\(|A\.every\(|Eq\.equals\(|(hasOwn|R\.has)\(|\.length [!=]==)
5. Case-insensitive intent: same(keys|record|dictionary|fields|properties)|equal(records|dict|keys|fields|properties)|equiv.{0,24}(record|dict)|(record|dictionary|dict).{0,24}equiv|shallow.?compar|shallow.?equal
6. Indexed comparisons, matching names and own-key checks: (\[[[:alnum:]_$]+\])\s*([!=]==|&&)\s*[[:alnum:]_$.]+(\[[[:alnum:]_$]+\]) and \b(same|compare|match)(records?|dictionaries|attributes|properties|headers|mapping|options|labels|metadata)|\b(R\.(get|has)|Object\.hasOwn)\((a|b|self|that|left|right|before|after|other|expected|current|wanted|actual)\s*,
7. Followed names and callers for matchesRemovalRecord, coveredBy, flatLiterals,
   deepEqual, sameObjects, sameExtensions, withoutLedger, readsBack and the YAML
   frontmatter checks. Read installed Record.ts, Equivalence.ts and Equal.ts
   (including internal key selection) to compare the candidate contracts.

26 rows: 2 accept, 4 review, 18 reject, 2 example. One exact production use
already exists in TrialRemoval.task.ts; kept as a negative for migration, with
the two runnable JSDoc callers counted separately. The only working call is
AuthTrialRemoved.command.ts:61 and retains its local domain wrapper. Accepted
ConfigSync is a direct behavior-preserving spelling change. Accepted
schemaOperationsCode compares previously validated unique literal-field names
and spellings via keyed lookup instead of nested array scans. No type-only
substitution for this runtime export; comparator type comes from Equivalence
and record type spellings belong to the ReadonlyRecord census.

Typical false positives: ordered arrays and HashMaps, whole-struct or
schema-derived comparisons, projection into a larger record, key-set-only
tests, collecting changed keys, deep assertions in test fixtures, and an
allocation-sensitive reference reuse guard. The checker sources are analyzed
as running code; compared AST literals are data, not application records.
The UnityCatalog row is experimental scratch code; the YAML e2e comparator
is a test oracle. The selected candidates are outside the kit exclusion.

Limits: lexical searches with targeted caller reads, no whole-program alias
resolution, code edits, compilation or tests. A deep comparator may appear
equivalent for plain objects while differing for hidden own keys, symbols,
mutation, getters, or cycles. R.makeEquivalence short-circuits over two
directions, reversing comparator arguments in the second pass; recursive
comparators can repeat the same nested work at every level.
````

## R.singleton

````text
R.singleton census

Corpus: all 6,225 paths in .scratch/record/files, based on b2e5a1892d4399060cef1ff428bbfec09ade83c5.
The assigned worktree adds the research packet. Its parent is the pinned source.

Rows: 871. Accept 653, review 168, reject 28, example 22.
Most accepts are spelling-only. The known literal __proto__ key in selected one-pair fromEntries calls has a type-only gain as well. TokenPermissions preserves the existing broad string key with an explicit type argument, because its loop variable is a union and one invocation writes just one property.

Reproduce text discovery with xargs -d '\n' rg -n --no-heading -e PATTERN < .scratch/record/files, using these patterns:
  \b(R|Record)\.singleton\b|\bsingleton\b.*effect/Record
  (\{|=>|return|^)\s*\[[^]]+\]\s*:
  (Object\.fromEntries|fromIterable(By|With)|Object\.defineProperty|R\.set)
  \b(singletonRecord|oneEntryRecord|oneKeyRecord|singletonObject|recordOf)\b
  ^\s*\*.*\{\s*\[[^]]+\]\s*:
Refine with a syntax-only walk using ts-morph's ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true). For each ObjectLiteralExpression with exactly one property, take computed PropertyAssignments, and look at static names where the parent suggests a header, environment map, file map or a Record annotation. For each CallExpression ending in fromEntries, fromIterableBy or fromIterableWith, unwrap parentheses/as/satisfies/type assertions on argument zero and inspect singleton array literals. For fromEntries also unwrap the sole pair. Check aliases, callers, and intent with the text queries. Read JSDoc example matches separately.

Parity: installed Effect 4.2.1 singleton uses a computed data property on a fresh ordinary object. The Bun probe compared own descriptors with a computed literal and Object.fromEntries for ordinary strings, __proto__, constructor, numeric-looking strings and an actual symbol, and checked prototype, reference-valued payload and fresh allocation. Keep validation, guards, setters and writes at their original call sites. Key coercion can move past value evaluation for a non-primitive key, and number is outside the singleton signature. Treat a finite union, contextual tuple, literal discriminator, or key/value-correlated schema patch as a type-check item.

False positives include multi-entry spreads, uncomputed __proto__ initializers, writes to existing targets, singleton values of other collection types, declaration/option structs and literals that serve as checker syntax. Existing qualified calls are recorded as controls. Header, environment and fixture rows describe candidate spelling changes without implying a benefit. Generated example code is represented at its JSDoc source. The search excludes the protected kit and external skill files recorded in the manifest.

Gaps: syntax and targeted caller inspection do not prove the type of every inferred key or contextual value. Arbitrary dynamic producers and static literals with no dictionary cues can escape the search. Per-site changes were not applied or typechecked. The test column is a verification target for migration.
````

## R.makeReducerUnion

````text
Symbol: R.makeReducerUnion
Corpus: 6,225 TypeScript paths in .scratch/record/files (6,342 tracked minus 115 vendor-manifest paths and two external skill paths). Pinned b2e5a1892d4399060cef1ff428bbfec09ade83c5. Worktree HEAD e5131f7907d908ceb75d6e0a2ce2151ef1350b36 differs in exploration Markdown only. No working-tree TS changes observed. 877 manifest files have the exact double-quoted "effect/Record" import path. Working code and test support were both searched. No protected path was proposed for migration.

Reproduce: run xargs -d '\n' rg -n --no-heading -e '<pattern>' -- < .scratch/record/files. Each query uses the complete manifest, independent of import. For multiline use -U and for backreferences use -P.
- \b(makeReducerUnion|R\.union|Reducer\.(make|flip)|Combiner\.(make|first|last)|combineAll)\b. Also checked other namespace union calls. Zero current makeReducerUnion hits and three R.union lines, all binary.
- \.reduce(Right|Effect)?\s*\( and \bObject\.assign\( (581 and 214 matching lines respectively, including fixture/source strings). Checked reduce seeds, data-first/last, callbacks and intermediate bindings. Cross-search multiline bounded fold bodies for spreads, R.set, R.union, HashMap.union and Object.assign.
- \b([\w$]+)\s*=\s*\{\s*\.\.\.\1\b.*\.\.\. for sequential spread assignment. Also searched two-property spreads, Object.assign aliases/bracket form, computed indexed self-updates, typed record/empty seeds and named merge/overlay/accumulation helpers. Followed mergePlans, shallowMerge, StyleEvidence.combine, and schema definition generation to their implementations or callers.

Counts: 3 accept (2 production, 1 test), 0 review, 14 reject, 1 example. The SameSchemas fold also carries a narrower generated value type. There is no standalone type-only migration for this runtime constructor. Binary .combine wrappers and wrapping a fixed spread are spelling-only and listed as controls. No complexity reduction is claimed: combineAll still copies a growing accumulator. Entry-oriented folds, heterogeneous schema merges, mutable checker fixtures, set/string reducers, and stateful patch replay were false-positive families.

Parity checked in installed Effect 4.2.1 source (Record.ts:2125–2147,2369–2373, Reducer.ts:120–136 and Combiner.ts:242–244). combineAll is order-preserving and uses the combiner only for collisions, with arguments earlier then later. The empty seed is reused within one reducer instance, so construct it at the current fold expression if fresh empty output matters. The accepted inputs are plain own enumerable string-key data records produced by JSON decoding, R.map or JSON Schema generation. Under ordinary object prototypes the output keeps the first position and latest value, numeric enumeration and own __proto__. Generic spreads with symbol keys, hidden keys or observable property reads require separate proofs: the normal union path reads a right collision while traversing left keys and the empty fast paths spread. No test or compiler run in this source census. Heuristic searches cannot rule out unrecognizably named helpers, aliases or dynamically dispatched folds.
````

## R.makeReducerIntersection

````text
R.makeReducerIntersection census

Coverage
Searched all 6,225 paths in .scratch/record/files, including tests, configs,
tooling and scratchpad. Verified 6,225 unique paths via xargs rg --files.
The current worktree HEAD was e5131f7907d908ceb75d6e0a2ce2151ef1350b36 at
the source check. The working TypeScript corpus had zero differing tracked
paths against the prescribed b2e5a1892d4399060cef1ff428bbfec09ade83c5 baseline.
The manifest excludes 115 hash-protected paths and two external skill paths.
Installed Effect 4.2.1 source and 01-exports.md govern parity.

Queries
Each expression was applied with xargs -d '\n' rg -n --no-heading -e PATTERN
< .scratch/record/files. Use --pcre2 -U for multiline/backreference searches.
- makeReducerIntersection|makeCombinerIntersection|\b(R|Record)\.intersection\b|semigroupIntersection|getIntersectionSemigroup|getIntersectionMonoid|IntersectionReducer
- \b(Combiner|Reducer)\.(make\w*|flip)\b|\.(combine|combineAll)\(|effect/(Combiner|Reducer)
- Case-insensitive \b(intersect\w*|combineAll)\b and intent names commonKeys, sharedKeys,
  intersectWith, intersectionBy, intersectionWith, innerJoin, zipRecords, mergeRecords.
- \b(?:R\.filter|R\.filterMap|R\.collect|R\.map|Object\.fromEntries)\b.{0,160}(?:R\.(?:get|has)\b|Object\.hasOwn\b|\b\w+ in \w+\b)
- (?:Object\.(?:keys|entries)|R\.(?:keys|toEntries|filter|reduce|collect))\([^,\n]+,?[\s\S]{0,180}?(?:\b(?:Object\.hasOwn|R\.(?:has|get)|HashMap\.get|HashSet\.has)\(|\b\w+ in \w+\b)
- \b\w+\[([a-zA-Z_$][\w$]*)\]\s*=\s*[^;\n]{0,100}\[\1\]
Also checked the earlier accumulation inventory and followed reducer, membership
filter and merge definitions into the relevant callers. Intent searches surfaced
array or set operations, lexicographic ordering, SQL joins, type intersections,
schema range intersections, record equality, generated entity data and keyed
filters, joins or unions. Those supply representative negative controls.

Counts
0 accept, 0 review, 13 reject, 0 example. No direct use, equivalent reducer,
type-only win or spelling-only change identified. Results are a text census.
Dynamically synthesized properties and indirection beyond the searched shapes
can evade it. No runtime tests were run.

Parity boundary
Installed Record.ts:2398 builds a homogeneous string-key reducer whose binary
combine delegates to intersection and the supplied combiner's binary function.
Record.ts:2206 allocates a fresh plain result, checks string-key emptiness and
visits left enumerable own string keys in Object.keys order. It requires an
own right property, reads left then right on a hit and calls combine in that
order. Symbols and inherited properties are excluded. A right non-enumerable
own key can match only if the right side passes the enumerable-string emptiness
check. The assignment helper stores __proto__ as an own data property. A
membership filter reads the left value before checking membership and does
not read the right value at all. Reducer.ts:120 starts combineAll at {}, which
absorbs each pairwise intersection. Iteration continues even though the result
stays empty. Finite required key types can overstate the actual result if inputs
omit keys at runtime. A nonempty fold preserving common keys needs a first-input
seed and pairwise intersection. No matching reusable binary operation surfaced.
````

## R.findFirst

````text
R.findFirst census

Corpus: all 6,225 paths in .scratch/record/files. The assigned worktree has a documentation-only commit over b2e5a1892d4399060cef1ff428bbfec09ade83c5; git diff --name-only from that pin for the four TypeScript extensions returned no paths. Kit paths and the two external skill files are excluded by the manifest. QueryWords.rules.ts is present in the corpus and absent from .scratch/record/kit. No tracked direct call to R.findFirst or Record.findFirst, no executable example, and no pure spelling-only or type-only migration. QuickBooks has a possible value-refinement win as part of a runtime migration. The import target already narrows via P.isString and should retain that type.

Repeat from this worktree. Each search below uses the entire manifest. Combine with -e as needed. An rg exit of 1 means no matches in that invocation.

xargs -d '\n' rg -n --no-heading -e '\b(R|Record|Rec)(\.findFirst\b|\s*\[\s*["\x27]findFirst)' -e '\bfindFirst\b' -e '\b(findKey|findEntry|findOwn|findOwnKey|findValue|firstEntry|firstKey|firstValue|findWhere)\b' < .scratch/record/files
xargs -d '\n' rg -n -U --no-heading -e '\b(?:A|Arr|Array|Iterable)\.(?:head|findFirst|findLast|findFirstIndex|findFirstWithIndex)\(\s*(?:A\.(?:filter|filterMap|map|getSomes)\(\s*){0,2}(?:Object|R|Record|Rec)\.(?:keys|entries|toEntries|values)' -e '(?:Object|R|Record|Rec)\.(?:keys|entries|toEntries|values)\([^;]{0,230}?\)\s*[,.]\s*(?:A\.)?(?:find|findFirst|findIndex|head|filter)\b' -e '\b(?:Object|R|Record)\.(?:entries|keys|values|toEntries)\s*,\s*(?:A|Arr|Array|Iterable)\.findFirst\(' < .scratch/record/files
xargs -d '\n' rg -n --no-heading -e '\b(?:const|let)\s+\w+\s*=\s*(?:Object|R|Record|Rec)\.(?:entries|keys|values|toEntries)\b' -e '\b(?:const|let)\s*\{[^\n]*(?:findFirst|toEntries)[^\n]*\}\s*=\s*(?:Object|R|Record|Rec)\b' -e '\bfindFirst\(\s*(?:\w+\s*,\s*)?\(\[' -e '\.find\(' < .scratch/record/files
xargs -d '\n' rg -n -U --no-heading -e 'for\s*\([^\n]*(?:(?:Object|R|Record)\.(?:entries|keys|values|toEntries)|Reflect\.ownKeys|Object\.getOwnPropertyNames|\bin\s+)[^\n]*\)\s*\{?\n(?:[^\n]*\n){0,7}?\s*(?:if\b[^\n]*\s*)?(?:return|break)\b' < .scratch/record/files

Joined the same-file enumeration bindings to later A.findFirst(binding, ...) by exact binding name to find kindEntries, schemas, keys and written. Checked native .find near record enumeration, tuple-shaped predicates, and filter/head/sort compositions. Followed direct candidates to their definitions or call sites. Reviewed tracked seeds in goals/pure-accumulation/inventory/Record.md. Native enumeration is infrequent in the corpus (5 lines matching Object.entries, Object.keys or Object.values in the combined search). Representative controls include ranked patterns, actual ordered pairs, persistent HashMap entries, embedded browser JavaScript, effectful early exit, and schema validation that returns a computed error.

Installed effect/Record uses Object.keys and reads self[key] immediately before each predicate, passing (value, key) and returning the matched [key, value]. It skips symbol, non-enumerable and inherited keys, includes own enumerable "__proto__", and does not mutate the source. R.toEntries/R.values eagerly traverse the same keys first. Key-only search reads no values. A.findFirst also has an Option-mapper overload, so a returned Option must not be passed to R.findFirst as its predicate. Type-narrowing predicates can carry a refined value into the result. Preserve key order, first match, no-match representation and fresh tuple behavior where relied upon.

Counts: 34 observations; 11 accept, 5 review, 18 reject, 0 example. All 11 accepted sites search eagerly materialized entries. Four of those are hostile-input test assertions whose own enumerable semantics are material. Review items require source-contract confirmation for getter timing or for the OA decoder's retained snapshot.

Limits: targeted text search with source tracing, not compiler-level call graph or alias closure. Deeply split, generated-at-runtime or irregular multi-hop searches can escape the queries. Suggested replacements and test cases are proposals from reading source; no migrations were applied and no test suite was run.
````
