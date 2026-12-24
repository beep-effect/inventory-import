/**
 * Declared terms: namespaces, term IRIs, and term locals.
 *
 * **Details**
 *
 * A published IRI is declared, never derived from a code path.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, flow } from "effect/Function"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { IRI } from "@beep/iri/Iri"
import { withStatics } from "@beep/schema/SchemaUtils"

import { SafePnPrefix, isSafeLocal } from "./PnLocal.ts"
import { $I } from "./internal/identity.ts"

/**
 * A registry-declared term IRI.
 *
 * **Details**
 *
 * A published term IRI, declared in the registry and never derived from a code path.
 *
 * **Example** (Decode a term IRI)
 *
 * ```ts
 * import { TermIri } from "@beep/rdf/Term"
 *
 * TermIri.is("http://www.w3.org/ns/prov#Activity") // => true
 * TermIri.is("not an iri") // => false
 * ```
 *
 * @see {@link TermIri.Encoded} for the term iri supplied as a string
 * @category models
 */
export const TermIri = IRI.pipe(
  S.brand("TermIri"),
  $I.annotate("TermIri", { description: "A registry-declared term IRI." }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type TermIri = typeof TermIri.Type

export declare namespace TermIri {
  /**
   * Wire shape of a {@link TermIri}.
   *
   * @see {@link TermIri} for the schema that checks the term iri supplied as a string
   * @category models
   */
  export type Encoded = string
}

const isTermLocal: (local: string) => boolean = flow(Str.split("/"), A.every(isSafeLocal))

/**
 * The local name of a declared term.
 *
 * **Details**
 *
 * One or more safe `PN_LOCAL` segments joined by `/`. Multi-segment locals
 * exist for versioned contract IRIs that keep their bytes, such as
 * `receipts/accepted/v2`.
 *
 * **Example** (Check term locals)
 *
 * ```ts
 * import { TermLocal } from "@beep/rdf/Term"
 *
 * TermLocal.is("Activity") // => true
 * TermLocal.is("receipts/accepted/v2") // => true
 * TermLocal.is("receipts//v2") // => false
 * ```
 *
 * @see {@link TermLocal.Encoded} for the term local supplied as a string
 * @category models
 */
export const TermLocal = S.String.check(
  S.makeFilter(
    (local: string) =>
      isTermLocal(local) ? undefined : "Expected one or more safe PN_LOCAL segments joined by a slash.",
    {
      title: "Term Local",
      description: "One or more safe PN_LOCAL segments joined by a slash."
    }
  )
).pipe(
  S.brand("TermLocal"),
  $I.annotate("TermLocal", { description: "The local name of a declared term." }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type TermLocal = typeof TermLocal.Type

export declare namespace TermLocal {
  /**
   * Wire shape of a {@link TermLocal}.
   *
   * @see {@link TermLocal} for the schema that checks the term local supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Check whether an IRI has the shape of a namespace IRI: it ends with `/` or `#`.
 *
 * **Details**
 *
 * A {@link TermLocal} never ends with `/` or `#`, so no term IRI does, and a
 * {@link NamespaceIri} always does.
 *
 * **Example** (Tell a namespace IRI from a term IRI)
 *
 * ```ts
 * import { isNamespaceShapedIri } from "@beep/rdf/Term"
 *
 * isNamespaceShapedIri("http://www.w3.org/ns/prov#") // => true
 * isNamespaceShapedIri("https://beep-effect.com/ns/research-library/") // => true
 * isNamespaceShapedIri("http://www.w3.org/ns/prov#Activity") // => false
 * ```
 *
 * @category predicates
 */
export const isNamespaceShapedIri = (iri: string): boolean => Str.endsWith("/")(iri) || Str.endsWith("#")(iri)

/**
 * An IRI that ends with the separator its terms follow.
 *
 * **Details**
 *
 * A term IRI is the namespace IRI followed by a local, with nothing between
 * them, so the namespace IRI carries the separator itself (`/` or `#`).
 *
 * **Example** (Refuse an IRI without a separator)
 *
 * ```ts
 * import { NamespaceIri } from "@beep/rdf/Term"
 *
 * NamespaceIri.is("http://www.w3.org/ns/prov#") // => true
 * NamespaceIri.is("https://example.test/old") // => false
 * ```
 *
 * @see {@link NamespaceIri.Encoded} for the namespace iri supplied as a string
 * @see {@link Term} for how `Term.of` combines a namespace IRI and a local name
 * @category models
 */
export const NamespaceIri = IRI.check(
  S.makeFilter(
    (iri: string) => (isNamespaceShapedIri(iri) ? undefined : "Expected a namespace IRI that ends with / or #."),
    {
      title: "Namespace IRI Separator",
      description: "A namespace IRI ends with the separator its terms follow, a slash or a hash."
    }
  )
).pipe(
  S.brand("NamespaceIri"),
  $I.annotate("NamespaceIri", { description: "An IRI that ends with the separator its terms follow." }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type NamespaceIri = typeof NamespaceIri.Type

export declare namespace NamespaceIri {
  /**
   * Wire shape of a {@link NamespaceIri}.
   *
   * @see {@link NamespaceIri} for the schema that checks the namespace iri supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A registry namespace: prefix and IRI.
 *
 * **Example** (Make a namespace)
 *
 * ```ts
 * import { Namespace, NamespaceIri } from "@beep/rdf/Term"
 *
 * const prov = Namespace.make({ prefix: "prov", iri: NamespaceIri.make("http://www.w3.org/ns/prov#") })
 * prov.prefix // => "prov"
 * ```
 *
 * @see {@link Namespace.Encoded} for the `prefix` and `iri` fields
 * @category models
 */
export class Namespace extends S.Opaque<Namespace, { readonly brand: unique symbol }>()(
  S.Struct({
    prefix: SafePnPrefix.annotateKey({ description: "CURIE prefix, for example prov or oa." }),
    iri: NamespaceIri.annotateKey({ description: "Namespace IRI the prefix expands to, ending with / or #." })
  }).pipe($I.annotate("Namespace", { description: "A registry namespace: prefix and IRI." }))
) {}

export declare namespace Namespace {
  /**
   * Encoded namespace row.
   *
   * @see {@link Namespace} for the schema that checks the `prefix` and `iri` fields
   * @category models
   */
  export interface Encoded {
    readonly prefix: SafePnPrefix.Encoded
    readonly iri: NamespaceIri.Encoded
  }
}

/**
 * A registry term: IRI, namespace and local name.
 *
 * **Example** (Declare a term under a namespace)
 *
 * ```ts
 * import { Namespace, NamespaceIri, Term, TermLocal } from "@beep/rdf/Term"
 *
 * const prov = Namespace.make({ prefix: "prov", iri: NamespaceIri.make("http://www.w3.org/ns/prov#") })
 * const activity = Term.of(prov, TermLocal.make("Activity"))
 * activity.iri // => "http://www.w3.org/ns/prov#Activity"
 * ```
 *
 * @see {@link Term.Encoded} for fields such as `iri` and `namespace`
 * @category models
 */
export class Term extends S.Opaque<Term, { readonly brand: unique symbol }>()(
  S.Struct({
    iri: TermIri.annotateKey({ description: "The term IRI: the namespace IRI followed by the local." }),
    namespace: SafePnPrefix.annotateKey({ description: "Prefix of the namespace that declares the term." }),
    local: TermLocal.annotateKey({ description: "Local name inside the namespace." })
  }).pipe($I.annotate("RegistryTerm", { description: "A registry term: IRI, namespace and local name." }))
) {
  /**
   * Declare the term `local` of `namespace`, whose IRI is the namespace IRI followed by the local.
   *
   * **Gotchas**
   *
   * Throws the schema validation error when the concatenation is not an IRI, for
   * example when the local holds a `PN_LOCAL` code point RFC 3987 refuses.
   *
   * @category constructors
   */
  static readonly of: {
    /**
     * Data-first: namespace and local name in one call.
     *
     * **Example** (Declare a multi-segment term)
     *
     * ```ts
     * import { Namespace, NamespaceIri, Term, TermLocal } from "@beep/rdf/Term"
     *
     * const qa = Namespace.make({ prefix: "qa", iri: NamespaceIri.make("https://beep-effect.com/ns/qa/") })
     * Term.of(qa, TermLocal.make("receipts/accepted/v2")).iri // => "https://beep-effect.com/ns/qa/receipts/accepted/v2"
     * ```
     */
    (namespace: Namespace, local: TermLocal): Term
    /**
     * Data-last: local name first, returning a constructor over a namespace.
     *
     * **Example** (Declare a term in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { Namespace, NamespaceIri, Term, TermLocal } from "@beep/rdf/Term"
     *
     * const prov = Namespace.make({ prefix: "prov", iri: NamespaceIri.make("http://www.w3.org/ns/prov#") })
     * pipe(prov, Term.of(TermLocal.make("Activity"))).iri // => "http://www.w3.org/ns/prov#Activity"
     * ```
     */
    (local: TermLocal): (namespace: Namespace) => Term
  } = dual(2, (namespace: Namespace, local: TermLocal): Term =>
    Term.make({ iri: TermIri.make(`${namespace.iri}${local}`), namespace: namespace.prefix, local })
  )
}

export declare namespace Term {
  /**
   * Encoded term row.
   *
   * @see {@link Term} for the schema that checks fields such as `iri` and `namespace`
   * @category models
   */
  export interface Encoded {
    readonly iri: TermIri.Encoded
    readonly namespace: SafePnPrefix.Encoded
    readonly local: TermLocal.Encoded
  }
}
