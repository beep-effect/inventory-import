/**
 * The one CURIE codec over the identity registry: expansion, contraction,
 * bindings, deprecation chains and instance minting.
 *
 * **Details**
 *
 * Every lookup is exact. A CURIE expands only when its prefix is a registry
 * namespace and its local is a live term of that namespace, and an IRI
 * contracts only when it is a live term IRI, so nested namespaces never fall
 * back to a longest-prefix guess.
 *
 * **Gotchas**
 *
 * Literal-typed lookups use an internal invariant error for an unresolved
 * registered argument; it is never a caught public failure. When minting
 * refuses a published IRI, a deprecation takes precedence over a namespace.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { constant, dual, identity, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { IRI } from "@beep/iri/Iri"
import { withStatics } from "@beep/schema/SchemaUtils"
import { defect } from "@beep/utils/Defect"

import { RegistryBindings, RegistryDeprecations, RegistryVocab } from "./Registry.data.ts"
import { Namespace, NamespaceIri, Term, TermIri, TermLocal, isNamespaceShapedIri } from "./Term.ts"
import type { Curie, Expand, VocabShape } from "./Vocab.ts"
import { $I } from "./internal/identity.ts"
import { SegmentSchema } from "./internal/segment.ts"

class RegistryInvariantError extends S.TaggedError<RegistryInvariantError, { readonly brand: unique symbol }>(
  $I.id("RegistryInvariantError")
)(
  "RegistryInvariantError",
  { value: S.String },
  {
    description: "A CURIE or prefix asserted registered by its literal type is absent from the registry."
  }
) {}

/**
 * Every namespace of the generated registry: its IRI and its live term locals, keyed by prefix.
 *
 * **When to use**
 *
 * Use when a projection needs a namespace's whole term list as literal types,
 * such as the generated `@beep/rdf` term modules; use {@link expand} and
 * {@link contract} to resolve one term.
 *
 * **Example** (Read a namespace term list)
 *
 * ```ts
 * import { RegistryVocab } from "@beep/rdf/Registry"
 *
 * RegistryVocab.as.iri // => "http://www.w3.org/ns/activitystreams#"
 * RegistryVocab.as.terms // => ["generator"]
 * ```
 *
 * @category constants
 */
export { RegistryVocab } from "./Registry.data.ts"

/**
 * A prefix of the generated registry.
 *
 * @category models
 */
export type RegistryPrefix = keyof typeof RegistryVocab & string

/**
 * A CURIE of a live term of the generated registry, as a literal union.
 *
 * @category models
 */
export type RegistryCurie = Curie<typeof RegistryVocab>

/**
 * The exact IRI literal a registry CURIE expands to.
 *
 * @category models
 */
export type RegistryIri<C extends RegistryCurie> = Expand<C, typeof RegistryVocab>

/**
 * The literal namespace row of a registry prefix.
 *
 * @category models
 */
export type RegistryNamespace<P extends RegistryPrefix> = {
  readonly prefix: P
  readonly iri: (typeof RegistryVocab)[P]["iri"]
}

/**
 * A predicate CURIE expanded to its term IRI and its direction.
 *
 * **Details**
 *
 * `inverse` is set for a `^`-marked (SPARQL inverse-path) predicate.
 *
 * **Example** (Check an expanded predicate)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { ExpandedPredicate, expandPredicate } from "@beep/rdf/Registry"
 *
 * O.exists(expandPredicate("^skos:broader"), ExpandedPredicate.is) // => true
 * ```
 *
 * @see {@link ExpandedPredicate.Encoded} for the `inverse` and `iri` fields
 * @category models
 */
export class ExpandedPredicate extends S.Opaque<ExpandedPredicate, { readonly brand: unique symbol }>()(
  S.Struct({
    inverse: S.Boolean,
    iri: TermIri
  }).pipe(
    $I.annotate("ExpandedPredicate", {
      description: "A predicate CURIE expanded to its term IRI and its direction."
    })
  )
) {
  static readonly is = S.is(ExpandedPredicate)
}

export declare namespace ExpandedPredicate {
  /**
   * Wire shape of an {@link ExpandedPredicate}.
   *
   * @see {@link ExpandedPredicate} for the schema that checks the `inverse` and `iri` fields
   * @category models
   */
  export interface Encoded {
    readonly inverse: boolean
    readonly iri: TermIri.Encoded
  }
}

/**
 * The exact lookups of one registry, generated or built from a vocabulary.
 *
 * @category models
 */
export interface RegistryView {
  /** The live term a code identity is bound to. */
  readonly bindingOf: (code: string) => O.Option<Term>
  /** The CURIE of a live term IRI; `None` for any other IRI. */
  readonly contract: (iri: string) => O.Option<string>
  /** The namespace the prefix of a CURIE-shaped value names, whether or not its local is a term. */
  readonly curieNamespace: (value: string) => O.Option<Namespace>
  /** The live term IRI a CURIE names; `None` for an unregistered prefix or local. */
  readonly expand: (curie: string) => O.Option<TermIri>
  /** The term IRI and direction of a forward or `^`-inverse predicate CURIE. */
  readonly expandPredicate: (predicate: string) => O.Option<ExpandedPredicate>
  /** The namespace a prefix names. */
  readonly namespaceOf: (prefix: string) => O.Option<Namespace>
  /** The live term (or, for a retired namespace IRI, the namespace IRI) a deprecated IRI is replaced by, following the chain. */
  readonly replacementOf: (iri: string) => O.Option<TermIri>
}

const curieOf = (term: Term): string => `${term.namespace}:${term.local}`

const makeView = (data: {
  readonly vocab: VocabShape
  readonly bindings: R.ReadonlyRecord<string, { readonly iri: string }>
  readonly deprecations: R.ReadonlyRecord<string, { readonly replacement?: string | undefined }>
}): RegistryView => {
  const namespaces = R.collect(data.vocab, (prefix, entry) => ({
    namespace: Namespace.make({ prefix, iri: NamespaceIri.make(entry.iri) }),
    locals: entry.terms
  }))
  const terms = A.flatMap(namespaces, ({ namespace, locals }) =>
    A.map(locals, (local) => Term.of(namespace, TermLocal.make(local)))
  )
  const namespaceByPrefix = HashMap.fromIterable(
    A.map(namespaces, ({ namespace }): readonly [string, Namespace] => [namespace.prefix, namespace])
  )
  const termByCurie = HashMap.fromIterable(A.map(terms, (term): readonly [string, Term] => [curieOf(term), term]))
  const termByIri = HashMap.fromIterable(A.map(terms, (term): readonly [string, Term] => [term.iri, term]))
  const bindingByCode = HashMap.fromIterable(
    R.collect(data.bindings, (code, binding): readonly [string, string] => [code, binding.iri])
  )
  const replacementByTerm = HashMap.fromIterable(
    R.collect(data.deprecations, (term, deprecation): readonly [string, O.Option<string>] => [
      term,
      O.fromUndefinedOr(deprecation.replacement)
    ])
  )

  const namespaceIris = HashSet.fromIterable(A.map(namespaces, ({ namespace }): string => namespace.iri))
  const isSuccessor =
    (origin: string) =>
    (iri: string): boolean =>
      isNamespaceShapedIri(origin) ? HashSet.has(namespaceIris, iri) : HashMap.has(termByIri, iri)

  const follow = (step: {
    readonly origin: string
    readonly current: string
    readonly seen: HashSet.HashSet<string>
  }): O.Option<TermIri> =>
    pipe(
      HashMap.get(replacementByTerm, step.current),
      O.flatten,
      O.filter((next) => !HashSet.has(step.seen, next)),
      O.flatMap((next) =>
        isSuccessor(step.origin)(next)
          ? TermIri.makeOption(next)
          : follow({ origin: step.origin, current: next, seen: HashSet.add(step.seen, next) })
      )
    )

  const expandCurie = (curie: string): O.Option<TermIri> =>
    termByCurie.pipe(
      HashMap.get(curie),
      O.map((term) => term.iri)
    )

  return {
    namespaceOf: (prefix) => HashMap.get(namespaceByPrefix, prefix),
    curieNamespace: (value) =>
      pipe(
        Str.indexOf(":")(value),
        O.flatMap((separator) => HashMap.get(namespaceByPrefix, Str.slice(0, separator)(value)))
      ),
    expand: expandCurie,
    expandPredicate: (predicate) => {
      const inverse = Str.startsWith("^")(predicate)
      return O.map(expandCurie(inverse ? Str.slice(1)(predicate) : predicate), (iri) =>
        ExpandedPredicate.make({ inverse, iri })
      )
    },
    contract: (iri) => termByIri.pipe(HashMap.get(iri), O.map(curieOf)),
    bindingOf: (code) =>
      pipe(
        HashMap.get(bindingByCode, code),
        O.flatMap((term) => HashMap.get(termByIri, term))
      ),
    replacementOf: (iri) => follow({ origin: iri, current: iri, seen: HashSet.make(iri) })
  }
}

/**
 * Build the registry codec over a bare vocabulary, with no bindings and no deprecations.
 *
 * **When to use**
 *
 * Use with a vocabulary extension whose terms are not all in the generated
 * registry, such as a fixture vocabulary in an ontology fold test.
 *
 * **Example** (Expand over a fixture vocabulary)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { fromVocab } from "@beep/rdf/Registry"
 *
 * const registry = fromVocab({ ex: { iri: "https://example.test/ns#", terms: ["Thing"] } })
 * O.getOrThrow(registry.expand("ex:Thing")) // => "https://example.test/ns#Thing"
 * O.isNone(registry.expand("skos:prefLabel")) // => true
 * ```
 *
 * @category constructors
 */
export const fromVocab = (vocab: VocabShape): RegistryView =>
  makeView({
    vocab,
    bindings: R.empty<string, { readonly iri: string }>(),
    deprecations: R.empty<string, { readonly replacement?: string | undefined }>()
  })

const generated: RegistryView = /*#__PURE__*/ makeView({
  vocab: RegistryVocab,
  bindings: RegistryBindings,
  deprecations: RegistryDeprecations
})

/**
 * The view over the generated registry, the one the module-level lookups read.
 *
 * **Example** (Read a binding through the generated view)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { generatedView } from "@beep/rdf/Registry"
 *
 * O.getOrThrow(generatedView.expand("skos:prefLabel")) // => "http://www.w3.org/2004/02/skos/core#prefLabel"
 * ```
 *
 * @category constants
 */
export const generatedView: RegistryView = generated

const isRegistryCurie = (curie: string): curie is RegistryCurie => O.isSome(generated.expand(curie))

/**
 * Expand a CURIE of the generated registry to its term IRI.
 *
 * **Details**
 *
 * The registry is a closed world: an unregistered prefix, an undeclared
 * local and a deprecated term all give `None`.
 *
 * **Example** (Expand a CURIE)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { expand } from "@beep/rdf/Registry"
 *
 * O.getOrThrow(expand("skos:prefLabel")) // => "http://www.w3.org/2004/02/skos/core#prefLabel"
 * O.isNone(expand("skos:notATerm")) // => true
 * ```
 *
 * @category converting
 */
export const expand = (curie: string): O.Option<TermIri> => generated.expand(curie)

/**
 * Contract a term IRI of the generated registry to its CURIE.
 *
 * **Details**
 *
 * Contraction is an exact lookup of live term IRIs, not a longest-prefix
 * match, so a namespace IRI or an IRI under a namespace that is not a
 * declared term gives `None`.
 *
 * **Example** (Contract an IRI)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { contract } from "@beep/rdf/Registry"
 *
 * O.getOrThrow(contract("http://purl.org/dc/terms/creator")) // => "dcterms:creator"
 * O.isNone(contract("http://purl.org/dc/terms/")) // => true
 * ```
 *
 * @category converting
 */
export const contract = (iri: string): O.Option<RegistryCurie> => O.filter(generated.contract(iri), isRegistryCurie)

/**
 * Expand a forward or `^`-inverse predicate CURIE of the generated registry to its term IRI and direction.
 *
 * **Example** (Expand an inverse predicate)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { expandPredicate } from "@beep/rdf/Registry"
 *
 * O.getOrThrow(expandPredicate("^rdfs:subClassOf")).inverse // => true
 * O.getOrThrow(expandPredicate("rdfs:subClassOf")).iri // => "http://www.w3.org/2000/01/rdf-schema#subClassOf"
 * ```
 *
 * @category converting
 */
export const expandPredicate = (predicate: string): O.Option<ExpandedPredicate> => generated.expandPredicate(predicate)

/**
 * The namespace the prefix of a CURIE-shaped value names in the generated registry.
 *
 * **Details**
 *
 * Only the prefix is looked up, so `rdfs:notATerm` still names the `rdfs`
 * namespace. Use it to tell a CURIE under a registered prefix from an
 * absolute IRI such as `urn:x`.
 *
 * **Example** (Look up the namespace of a CURIE)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { curieNamespace } from "@beep/rdf/Registry"
 *
 * O.map(curieNamespace("rdfs:notATerm"), (ns) => ns.prefix) // => O.some("rdfs")
 * O.isNone(curieNamespace("urn:example:x")) // => true
 * ```
 *
 * @category getters
 */
export const curieNamespace = (value: string): O.Option<Namespace> => generated.curieNamespace(value)

/**
 * The namespace a prefix names in the generated registry.
 *
 * **Example** (Look up a namespace)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { namespaceOf } from "@beep/rdf/Registry"
 *
 * O.map(namespaceOf("rdfs"), (ns) => ns.iri) // => O.some("http://www.w3.org/2000/01/rdf-schema#")
 * ```
 *
 * @category getters
 */
export const namespaceOf = (prefix: string): O.Option<Namespace> => generated.namespaceOf(prefix)

/**
 * The live term a code identity is bound to in the generated registry.
 *
 * **Example** (Look up an unbound code identity)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { bindingOf } from "@beep/rdf/Registry"
 *
 * O.isNone(bindingOf("@beep/rdf/Registry/Unbound")) // => true
 * ```
 *
 * @category getters
 */
export const bindingOf = (code: string): O.Option<Term> => generated.bindingOf(code)

/**
 * The live term that replaces a deprecated IRI of the generated registry, following the deprecation chain.
 *
 * **When to use**
 *
 * Use when reading a stored IRI that may have been re-minted: the stored row
 * keeps its bytes and the reader converts it on read.
 *
 * **Example** (Read a live IRI)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { replacementOf } from "@beep/rdf/Registry"
 *
 * O.isNone(replacementOf("http://www.w3.org/2004/02/skos/core#prefLabel")) // => true
 * ```
 *
 * @category getters
 */
export const replacementOf = (iri: string): O.Option<TermIri> => generated.replacementOf(iri)

const unregistered = (value: string) => () => RegistryInvariantError.make({ value })

/**
 * Expand a literal CURIE of the generated registry to its exact IRI literal.
 *
 * **Example** (Expand a literal CURIE)
 *
 * ```ts
 * import { iri } from "@beep/rdf/Registry"
 *
 * const label = iri("rdfs:label")
 * label // => "http://www.w3.org/2000/01/rdf-schema#label"
 * ```
 *
 * @category converting
 */
export function iri<const C extends RegistryCurie>(curie: C): RegistryIri<C>
export function iri(curie: string): string {
  return O.getOrThrowWith(generated.expand(curie), unregistered(curie))
}

/**
 * The literal namespace row of a prefix of the generated registry.
 *
 * **Example** (Read a namespace literal)
 *
 * ```ts
 * import { namespace } from "@beep/rdf/Registry"
 *
 * namespace("skos").iri // => "http://www.w3.org/2004/02/skos/core#"
 * ```
 *
 * @category getters
 */
export const namespace = <const P extends RegistryPrefix>(prefix: P): RegistryNamespace<P> => ({
  prefix,
  iri: RegistryVocab[prefix].iri
})

const baseOf = (base: string): O.Option<IRI> =>
  Str.includes(":")(base) ? generated.expand(base) : O.map(generated.namespaceOf(base), (row) => row.iri)

const baseIri = (base: string): string => O.getOrThrowWith(baseOf(base), unregistered(base))

/**
 * A minted instance IRI would equal a published registry IRI, or its raw key is empty or cannot be percent-encoded.
 *
 * **Details**
 *
 * `reason` is `LiveTerm` when the minted IRI is a live term IRI,
 * `DeprecatedTerm` when it is a deprecated term IRI, `NamespaceIri` when it
 * is a namespace IRI, `EmptyKey` when {@link mintEncoded} gets an empty key and
 * `UnencodableKey` when it gets a key holding a lone UTF-16 surrogate that
 * `encodeURIComponent` refuses.
 *
 * **Example** (Construct a mint refusal)
 *
 * ```ts
 * import { RegistryMintError } from "@beep/rdf/Registry"
 *
 * const error = RegistryMintError.make({ iri: "http://purl.org/dc/terms/Agent", reason: "LiveTerm" })
 * error.reason // => "LiveTerm"
 * ```
 *
 * @see {@link RegistryMintError.Encoded} for fields such as `_tag` and `iri`
 * @category errors
 */
export class RegistryMintError extends S.TaggedError<RegistryMintError, { readonly brand: unique symbol }>(
  $I.id("RegistryMintError")
)(
  "RegistryMintError",
  {
    iri: S.String,
    reason: S.Literals(["LiveTerm", "DeprecatedTerm", "NamespaceIri", "EmptyKey", "UnencodableKey"])
  },
  {
    description:
      "A minted instance IRI would equal a published registry IRI, or its raw key is empty or cannot be percent-encoded."
  }
) {}

export declare namespace RegistryMintError {
  /**
   * Wire shape of a {@link RegistryMintError}.
   *
   * @see {@link RegistryMintError} for the schema that checks fields such as `_tag` and `iri`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "RegistryMintError"
    readonly iri: string
    readonly reason: "LiveTerm" | "DeprecatedTerm" | "NamespaceIri" | "EmptyKey" | "UnencodableKey"
  }
}

const deprecatedTerms: R.ReadonlyRecord<string, unknown> = RegistryDeprecations

const publishedReasons: R.ReadonlyRecord<string, RegistryMintError["reason"]> = {
  ...R.fromIterableWith(R.values(RegistryVocab), (entry): readonly [string, "NamespaceIri"] => [
    entry.iri,
    "NamespaceIri"
  ]),
  ...R.map(deprecatedTerms, constant<RegistryMintError["reason"]>("DeprecatedTerm"))
}

const publishedAs = (minted: string): O.Option<RegistryMintError["reason"]> =>
  O.isSome(generated.contract(minted)) ? O.some("LiveTerm") : R.get(publishedReasons, minted)

const mintedOrRefused = (minted: string): Result.Result<string, RegistryMintError> =>
  O.match(publishedAs(minted), {
    onNone: () => Result.succeed(minted),
    onSome: (reason) => Result.fail(RegistryMintError.make({ iri: minted, reason }))
  })

const underBase = (args: { readonly base: string; readonly tail: string }): string =>
  IRI.make(Str.includes(":")(args.base) ? `${baseIri(args.base)}/${args.tail}` : `${baseIri(args.base)}${args.tail}`)

const joinUnder = (args: { readonly base: string; readonly tail: string }): string =>
  Result.match(mintedOrRefused(underBase(args)), { onSuccess: identity, onFailure: defect })

/**
 * Mint an instance IRI under a registry term or namespace with the identity segment grammar.
 *
 * **Details**
 *
 * A CURIE base takes `/` before the first segment; a namespace base already
 * ends with its separator.
 *
 * **Gotchas**
 *
 * Throws the segment schema error for an empty segment or one with a leading
 * or trailing `/`, and the `IRI` schema error when a segment holds a
 * character an IRI refuses, such as a space; {@link mintEncoded} takes free
 * text. Throws {@link RegistryMintError} when the result is an IRI
 * the registry publishes, such as `mint("dcterms", ["Agent"])`, which is the
 * term `dcterms:Agent`.
 *
 * @category constructors
 */
export const mint: {
  /**
   * Data-last: segments first, returning a minter over a base CURIE or prefix.
   *
   * **Example** (Mint an instance under a term in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { mint } from "@beep/rdf/Registry"
   * import type { RegistryCurie } from "@beep/rdf/Registry"
   *
   * const base: RegistryCurie = "skos:Concept"
   * pipe(base, mint(["legal", "patent"])) // => "http://www.w3.org/2004/02/skos/core#Concept/legal/patent"
   * ```
   */
  (segments: A.NonEmptyReadonlyArray<string>): (base: RegistryCurie | RegistryPrefix) => string
  /**
   * Data-first: base CURIE or prefix and segments in one call.
   *
   * **Example** (Mint an instance under a term)
   *
   * ```ts
   * import { mint } from "@beep/rdf/Registry"
   *
   * mint("skos:Concept", ["legal", "patent"]) // => "http://www.w3.org/2004/02/skos/core#Concept/legal/patent"
   * mint("dcterms", ["agents", "alice"]) // => "http://purl.org/dc/terms/agents/alice"
   * ```
   */
  (base: RegistryCurie | RegistryPrefix, segments: A.NonEmptyReadonlyArray<string>): string
} = dual(2, (base: RegistryCurie | RegistryPrefix, segments: A.NonEmptyReadonlyArray<string>): string =>
  joinUnder({
    base,
    tail: A.join(
      A.map(segments, (segment) => SegmentSchema.make(segment)),
      "/"
    )
  })
)

/**
 * Mint an instance IRI under a registry term or namespace from one raw key, percent-encoded.
 *
 * **When to use**
 *
 * Use when the key is free text, such as a fixture key or a canonical URL,
 * that the segment grammar would refuse.
 *
 * **Gotchas**
 *
 * The key is free text, so a refusal is a value, never a throw: a
 * `Result` that fails with {@link RegistryMintError} for an empty key
 * (`EmptyKey`), a key holding a lone UTF-16 surrogate that cannot be
 * percent-encoded (`UnencodableKey`), and a result that is an IRI the
 * registry publishes.
 *
 * @category constructors
 */
export const mintEncoded: {
  /**
   * Data-last: raw key first, returning a minter over a base CURIE or prefix.
   *
   * **Example** (Mint an instance from a raw key in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as Result from "effect/Result"
   * import { mintEncoded } from "@beep/rdf/Registry"
   * import type { RegistryCurie } from "@beep/rdf/Registry"
   *
   * const base: RegistryCurie = "skos:Concept"
   * Result.getOrThrow(pipe(base, mintEncoded("a b/c"))) // => "http://www.w3.org/2004/02/skos/core#Concept/a%20b%2Fc"
   * ```
   */
  (raw: string): (base: RegistryCurie | RegistryPrefix) => Result.Result<string, RegistryMintError>
  /**
   * Data-first: base CURIE or prefix and raw key in one call.
   *
   * **Example** (Mint an instance from a raw key)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { mintEncoded } from "@beep/rdf/Registry"
   *
   * Result.getOrThrow(mintEncoded("skos:Concept", "a b/c")) // => "http://www.w3.org/2004/02/skos/core#Concept/a%20b%2Fc"
   * Result.isFailure(mintEncoded("skos:Concept", "")) // => true
   * ```
   */
  (base: RegistryCurie | RegistryPrefix, raw: string): Result.Result<string, RegistryMintError>
} = dual(2, (base: RegistryCurie | RegistryPrefix, raw: string): Result.Result<string, RegistryMintError> => {
  const refused = (reason: RegistryMintError["reason"]) => RegistryMintError.make({ iri: baseIri(base), reason })
  return Str.isEmpty(raw)
    ? Result.fail(refused("EmptyKey"))
    : Result.try({ try: () => encodeURIComponent(raw), catch: () => refused("UnencodableKey") }).pipe(
        Result.flatMap((encoded) => mintedOrRefused(underBase({ base, tail: encoded })))
      )
})

const unknownCurie = (curie: string) => new SchemaIssue.InvalidValue({ message: `Unknown CURIE: ${curie}` }, curie)
const unknownIri = (term: string) => new SchemaIssue.InvalidValue({ message: `Unknown IRI: ${term}` }, term)

/**
 * Codec between a registry CURIE and the live term IRI it names.
 *
 * **Details**
 *
 * Decoding refuses an unregistered or deprecated CURIE and encoding refuses
 * an IRI that is not a live term, so a round trip is the identity on every
 * registered term.
 *
 * **Example** (Decode and encode a CURIE)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { CurieFromIri } from "@beep/rdf/Registry"
 *
 * const term = Result.getOrThrow(CurieFromIri.decodeUnknownResult("owl:Class"))
 * term // => "http://www.w3.org/2002/07/owl#Class"
 * Result.getOrThrow(CurieFromIri.encodeResult(term)) // => "owl:Class"
 * ```
 *
 * @see {@link CurieFromIri.Encoded} for the compact CURIE string before expansion
 * @see {@link TermIri} for the expanded identifier
 * @category models
 */
export const CurieFromIri = S.String.pipe(
  S.decodeTo(
    TermIri,
    SchemaTransformation.transformEffect({
      decode: (curie: string) =>
        pipe(
          generated.expand(curie),
          Effect.fromOption(() => unknownCurie(curie))
        ),
      encode: (term: string) =>
        pipe(
          generated.contract(term),
          Effect.fromOption(() => unknownIri(term))
        )
    })
  ),
  $I.annotate("CurieFromIri", {
    description: "Codec between a registry CURIE and the live term IRI it names."
  }),
  withStatics((schema) => ({
    decodeUnknownResult: S.decodeUnknownResult(schema),
    encodeResult: S.encodeResult(schema)
  }))
)

export type CurieFromIri = typeof CurieFromIri.Type

export declare namespace CurieFromIri {
  /**
   * Wire shape of a {@link CurieFromIri} (a registry CURIE string).
   *
   * @see {@link CurieFromIri} for how the codec expands a CURIE to a live term IRI
   * @category models
   */
  export type Encoded = string
}
