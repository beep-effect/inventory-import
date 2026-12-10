/**
 * The RDFC-1.0 canonical labelling of blank nodes, ported from `rdf-canonize`
 * 5.0.0 under the BSD 3-Clause licence in `LICENSE.rdf-canonize` beside this module.
 *
 * **Details**
 *
 * Hashing runs through the `Digest.Digest` service. The work bound counts
 * Hash N-Degree Quads calls, the quantity upstream bounds with
 * `maxDeepIterations`, so one input passes or fails the same way on every
 * machine. First-degree N-Quads are sorted in Unicode code point order, the
 * order the W3C Recommendation states, where upstream sorts UTF-16 code units.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Digest from "effect/crypto/Digest"

import type { GraphTerm, ObjectTerm, Subject } from "../../Rdf.ts"
import { BlankNode, Quad, serializeQuad } from "../../Rdf.ts"
import { $I } from "../identity.ts"

const encoder = new TextEncoder()

const utf8Of = (value: string): ReadonlyArray<number> => A.fromIterable(encoder.encode(value))

const byCodePoint: Order.Order<string> = Order.mapInput(Order.Array(Order.Number), utf8Of)

/**
 * Sort strings in Unicode code point order, the order RDFC-1.0 sorts N-Quads in.
 *
 * **Details**
 *
 * It differs from JavaScript's default UTF-16 order only when a
 * supplementary-plane character meets a character in U+E000 to U+FFFF.
 *
 * @category formatting
 */
export const sortByCodePoint = (lines: Iterable<string>): Array<string> => A.sort(lines, byCodePoint)

class Issuer extends S.Opaque<Issuer, { readonly brand: unique symbol }>()(
  S.Struct({
    prefix: S.String,
    counter: S.Int,
    issued: S.HashMap(S.String, S.String),
    order: S.Array(S.String)
  }).pipe(
    $I.annotate("Issuer", {
      description: "An identifier issuer: the prefix, the next counter and the identifiers issued in issue order."
    })
  )
) {}

const makeIssuer = (prefix: string): Issuer => Issuer.make({ prefix, counter: 0, issued: HashMap.empty(), order: [] })

const issue = (options: { readonly issuer: Issuer; readonly old: string }): readonly [string, Issuer] =>
  options.issuer.issued.pipe(
    HashMap.get(options.old),
    O.match({
      onSome: (id): readonly [string, Issuer] => [id, options.issuer],
      onNone: (): readonly [string, Issuer] => {
        const id = `${options.issuer.prefix}${options.issuer.counter}`
        return [
          id,
          Issuer.make({
            prefix: options.issuer.prefix,
            counter: options.issuer.counter + 1,
            issued: options.issuer.issued.pipe(HashMap.set(options.old, id)),
            order: A.append(options.issuer.order, options.old)
          })
        ]
      }
    })
  )

class Permutations extends S.Opaque<Permutations, { readonly brand: unique symbol }>()(
  S.Struct({
    current: S.Array(S.String),
    leftward: S.HashSet(S.String),
    done: S.Boolean
  }).pipe(
    $I.annotate("Permutations", {
      description: "Steinhaus-Johnson-Trotter permutation state: the current order and the elements moving left."
    })
  )
) {}

class Mobile extends S.Opaque<Mobile, { readonly brand: unique symbol }>()(
  S.Struct({
    element: S.String,
    position: S.Int,
    swap: S.Int,
    neighbour: S.String
  }).pipe(
    $I.annotate("Mobile", {
      description: "A mobile permutation element, its position and the neighbour it swaps with."
    })
  )
) {}

const startPermutations = (list: ReadonlyArray<string>): Permutations =>
  Permutations.make({ current: A.sort(list, Order.String), leftward: HashSet.fromIterable(list), done: false })

const mobileAt = (options: {
  readonly state: Permutations
  readonly element: string
  readonly position: number
}): O.Option<Mobile> => {
  const swap = HashSet.has(options.state.leftward, options.element) ? options.position - 1 : options.position + 1
  return pipe(
    A.get(options.state.current, swap),
    O.filter((neighbour) => options.element > neighbour),
    O.map((neighbour) => Mobile.make({ element: options.element, position: options.position, swap, neighbour }))
  )
}

const largestMobile = (state: Permutations): O.Option<Mobile> =>
  A.reduce(state.current, O.none<Mobile>(), (best, element, position) =>
    O.match(mobileAt({ state, element, position }), {
      onNone: () => best,
      onSome: (mobile) => (O.exists(best, (largest) => element <= largest.element) ? best : O.some(mobile))
    })
  )

const flipDirection = (options: {
  readonly directions: HashSet.HashSet<string>
  readonly element: string
  readonly pivot: string
}): HashSet.HashSet<string> =>
  options.element <= options.pivot
    ? options.directions
    : HashSet.has(options.directions, options.element)
      ? HashSet.remove(options.directions, options.element)
      : HashSet.add(options.directions, options.element)

const advance = (state: Permutations): Permutations =>
  O.match(largestMobile(state), {
    onNone: () => Permutations.make({ current: state.current, leftward: state.leftward, done: true }),
    onSome: (mobile) => {
      const current = A.map(state.current, (element, index) =>
        index === mobile.position ? mobile.neighbour : index === mobile.swap ? mobile.element : element
      )
      const leftward = A.reduce(current, state.leftward, (directions, element) =>
        flipDirection({ directions, element, pivot: mobile.element })
      )
      return Permutations.make({ current, leftward, done: false })
    }
  })

const blankLabelOf = (term: Subject | ObjectTerm | GraphTerm): O.Option<string> =>
  BlankNode.is(term) ? O.some(term.value) : O.none()

const blankLabelsOf = (quad: Quad): HashSet.HashSet<string> =>
  HashSet.fromIterable(A.getSomes([blankLabelOf(quad.subject), blankLabelOf(quad.object), blankLabelOf(quad.graph)]))

const groupBy = <K, V>(entries: ReadonlyArray<readonly [K, V]>): HashMap.HashMap<K, ReadonlyArray<V>> =>
  A.reduce(entries, HashMap.empty<K, ReadonlyArray<V>>(), (groups, [key, value]) => {
    const next: ReadonlyArray<V> = groups.pipe(
      HashMap.get(key),
      O.match({ onNone: () => A.of(value), onSome: A.append(value) })
    )
    return groups.pipe(HashMap.set(key, next))
  })

const quadsByBlankLabel = (quads: ReadonlyArray<Quad>): HashMap.HashMap<string, ReadonlyArray<Quad>> =>
  groupBy(
    A.flatMap(quads, (quad) =>
      blankLabelsOf(quad).pipe(
        A.fromIterable,
        A.map((label) => [label, quad] as const)
      )
    )
  )

const relabelBlank =
  (label: (value: string) => string) =>
  (node: BlankNode): BlankNode =>
    BlankNode.make({ termType: "BlankNode", value: label(node.value) })

const relabelSubject =
  (label: (value: string) => string) =>
  (term: Subject): Subject =>
    BlankNode.is(term) ? relabelBlank(label)(term) : term

const relabelObject =
  (label: (value: string) => string) =>
  (term: ObjectTerm): ObjectTerm =>
    BlankNode.is(term) ? relabelBlank(label)(term) : term

const relabelGraph =
  (label: (value: string) => string) =>
  (term: GraphTerm): GraphTerm =>
    BlankNode.is(term) ? relabelBlank(label)(term) : term

/**
 * Rename every blank node of a quad through a label function.
 *
 * @category converting
 */
export const relabelQuad: {
  /**
   * Data-last: label function first, returning a relabeller over a quad.
   *
   * **Example** (Relabel blank nodes in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { makeBlankNode, makeNamedNode, makeQuad } from "../../Rdf.ts"
   * import { relabelQuad } from "./rdfc10.ts"
   *
   * const quad = makeQuad(makeBlankNode("b0"), makeNamedNode("https://example.org/p"), makeBlankNode("b1"))
   * const relabelled = pipe(quad, relabelQuad((label) => `c14n_${label}`))
   * void relabelled
   * ```
   */
  (label: (value: string) => string): (quad: Quad) => Quad
  /**
   * Data-first: quad and label function in one call.
   *
   * **Example** (Relabel blank nodes directly)
   *
   * ```ts
   * import { makeBlankNode, makeNamedNode, makeQuad } from "../../Rdf.ts"
   * import { relabelQuad } from "./rdfc10.ts"
   *
   * const quad = makeQuad(makeBlankNode("b0"), makeNamedNode("https://example.org/p"), makeBlankNode("b1"))
   * const relabelled = relabelQuad(quad, (label) => `c14n_${label}`)
   * void relabelled
   * ```
   */
  (quad: Quad, label: (value: string) => string): Quad
} = dual(2, (quad: Quad, label: (value: string) => string): Quad =>
  Quad.make({
    subject: relabelSubject(label)(quad.subject),
    predicate: quad.predicate,
    object: relabelObject(label)(quad.object),
    graph: relabelGraph(label)(quad.graph)
  })
)

const sha256Hex = Effect.fnUntraced(function* (input: string): Effect.fn.Return<string, never, Digest.Digest> {
  const digest = yield* Digest.Digest
  return yield* digest.digestHex(Digest.sha256, encoder.encode(input))
})

const nquadLine = (quad: Quad): string => `${serializeQuad(quad)}\n`

class HashPath extends S.Opaque<HashPath, { readonly brand: unique symbol }>()(
  S.Struct({
    hash: S.String,
    issuer: Issuer
  }).pipe(
    $I.annotate("HashPath", {
      description: "A Hash N-Degree Quads result: the hash and the issuer that produced its chosen path."
    })
  )
) {}

class PathAttempt extends S.Opaque<PathAttempt, { readonly brand: unique symbol }>()(
  S.Struct({
    path: S.String,
    issuer: Issuer,
    pruned: S.Boolean
  }).pipe(
    $I.annotate("PathAttempt", {
      description: "One permutation's path, the issuer copy that built it and whether it was pruned."
    })
  )
) {}

class PermutationWalk extends S.Opaque<PermutationWalk, { readonly brand: unique symbol }>()(
  S.Struct({
    path: S.String,
    issuer: Issuer,
    recursion: S.Array(S.String)
  }).pipe(
    $I.annotate("PermutationWalk", {
      description:
        "A permutation walk so far: the path, the issuer copy and the related labels still to hash recursively."
    })
  )
) {}

const walkRelated = (options: {
  readonly canonicalIssued: HashMap.HashMap<string, string>
  readonly walk: PermutationWalk
  readonly related: string
}): PermutationWalk =>
  options.canonicalIssued.pipe(
    HashMap.get(options.related),
    O.match({
      onSome: (id) =>
        PermutationWalk.make({
          path: `${options.walk.path}_:${id}`,
          issuer: options.walk.issuer,
          recursion: options.walk.recursion
        }),
      onNone: () => {
        const [id, issuer] = issue({ issuer: options.walk.issuer, old: options.related })
        return PermutationWalk.make({
          path: `${options.walk.path}_:${id}`,
          issuer,
          recursion: HashMap.has(options.walk.issuer.issued, options.related)
            ? options.walk.recursion
            : A.append(options.walk.recursion, options.related)
        })
      }
    })
  )

const exceedsBound = (options: { readonly path: string; readonly bound: O.Option<string> }): boolean =>
  O.exists(options.bound, (chosen) => options.path > chosen)

const relatedPositionsOf = (options: {
  readonly quads: ReadonlyArray<Quad>
  readonly label: string
}): ReadonlyArray<readonly [string, Quad, "s" | "o" | "g"]> =>
  A.flatMap(options.quads, (quad) =>
    A.getSomes(
      A.map(
        [
          [quad.subject, "s"],
          [quad.object, "o"],
          [quad.graph, "g"]
        ] as const,
        ([term, position]) =>
          pipe(
            blankLabelOf(term),
            O.filter((related) => related !== options.label),
            O.map((related) => [related, quad, position] as const)
          )
      )
    )
  )

interface CanonState<E> {
  readonly byLabel: HashMap.HashMap<string, ReadonlyArray<Quad>>
  readonly firstDegree: HashMap.HashMap<string, string>
  readonly remaining: Ref.Ref<number>
  readonly canonical: Ref.Ref<Issuer>
  readonly bound: number
  readonly refuse: (reached: number) => E
}

const firstDegreeHashFor = Effect.fnUntraced(function* (options: {
  readonly byLabel: HashMap.HashMap<string, ReadonlyArray<Quad>>
  readonly label: string
}): Effect.fn.Return<string, never, Digest.Digest> {
  const lines = options.byLabel.pipe(
    HashMap.get(options.label),
    O.match({
      onNone: A.empty<string>,
      onSome: A.map((quad) => nquadLine(relabelQuad(quad, (value) => (value === options.label ? "a" : "z"))))
    })
  )
  return yield* sha256Hex(A.join(sortByCodePoint(lines), ""))
})

const hashRelated = Effect.fnUntraced(function* <E>(options: {
  readonly state: CanonState<E>
  readonly related: string
  readonly quad: Quad
  readonly issuer: Issuer
  readonly position: string
}): Effect.fn.Return<string, never, Digest.Digest> {
  const issuedCanonical = yield* Ref.get(options.state.canonical)
  const identifier = issuedCanonical.issued.pipe(
    HashMap.get(options.related),
    O.orElse(() => HashMap.get(options.issuer.issued, options.related)),
    O.match({ onSome: (id) => `_:${id}`, onNone: () => HashMap.getUnsafe(options.state.firstDegree, options.related) })
  )
  const predicate = options.position === "g" ? "" : `<${options.quad.predicate.value}>`
  return yield* sha256Hex(`${options.position}${predicate}${identifier}`)
})

const hashToRelated = Effect.fnUntraced(function* <E>(options: {
  readonly state: CanonState<E>
  readonly label: string
  readonly issuer: Issuer
}): Effect.fn.Return<HashMap.HashMap<string, ReadonlyArray<string>>, never, Digest.Digest> {
  const positioned = options.state.byLabel.pipe(
    HashMap.get(options.label),
    O.match({
      onNone: () => A.empty<readonly [string, Quad, "s" | "o" | "g"]>(),
      onSome: (quads) => relatedPositionsOf({ quads, label: options.label })
    })
  )
  const hashed = yield* Effect.forEach(
    positioned,
    ([related, quad, position]) =>
      Effect.map(
        hashRelated({ state: options.state, related, quad, issuer: options.issuer, position }),
        (hash) => [hash, related] as const
      ),
    { concurrency: 1 }
  )
  return groupBy(hashed)
})

const walkPermutation = (options: {
  readonly canonicalIssued: HashMap.HashMap<string, string>
  readonly permutation: ReadonlyArray<string>
  readonly issuer: Issuer
  readonly bound: O.Option<string>
}): readonly [PermutationWalk, boolean] => {
  let walk = PermutationWalk.make({ path: "", issuer: options.issuer, recursion: A.empty() })
  for (const related of options.permutation) {
    walk = walkRelated({ canonicalIssued: options.canonicalIssued, walk, related })
    if (exceedsBound({ path: walk.path, bound: options.bound })) {
      return [walk, true]
    }
  }
  return [walk, false]
}

const tryPermutation = Effect.fnUntraced(function* <E>(options: {
  readonly state: CanonState<E>
  readonly permutation: ReadonlyArray<string>
  readonly issuer: Issuer
  readonly bound: O.Option<string>
}): Effect.fn.Return<PathAttempt, E, Digest.Digest> {
  const issuedCanonical = yield* Ref.get(options.state.canonical)
  const [walk, earlyPruned] = walkPermutation({
    canonicalIssued: issuedCanonical.issued,
    permutation: options.permutation,
    issuer: options.issuer,
    bound: options.bound
  })
  if (earlyPruned) {
    return PathAttempt.make({ path: walk.path, issuer: walk.issuer, pruned: true })
  }
  let copy = walk.issuer
  let path = walk.path
  for (const related of walk.recursion) {
    const result = yield* hashNDegree({ state: options.state, label: related, start: copy })
    const [id] = issue({ issuer: copy, old: related })
    path += `_:${id}<${result.hash}>`
    copy = result.issuer
    if (exceedsBound({ path, bound: options.bound })) {
      return PathAttempt.make({ path, issuer: copy, pruned: true })
    }
  }
  return PathAttempt.make({ path, issuer: copy, pruned: false })
})

const bestPermutation = Effect.fnUntraced(function* <E>(options: {
  readonly state: CanonState<E>
  readonly list: ReadonlyArray<string>
  readonly issuer: Issuer
}): Effect.fn.Return<PathAttempt, E, Digest.Digest> {
  let permutations = startPermutations(options.list)
  let chosen = yield* tryPermutation({
    state: options.state,
    permutation: permutations.current,
    issuer: options.issuer,
    bound: O.none()
  })
  permutations = advance(permutations)
  while (!permutations.done) {
    const attempt = yield* tryPermutation({
      state: options.state,
      permutation: permutations.current,
      issuer: options.issuer,
      bound: O.some(chosen.path)
    })
    permutations = advance(permutations)
    if (!attempt.pruned && attempt.path < chosen.path) {
      chosen = attempt
    }
  }
  return chosen
})

const hashNDegree = Effect.fnUntraced(function* <E>(options: {
  readonly state: CanonState<E>
  readonly label: string
  readonly start: Issuer
}): Effect.fn.Return<HashPath, E, Digest.Digest> {
  const allowed = yield* Ref.modify(options.state.remaining, (left) => (left === 0 ? [false, 0] : [true, left - 1]))
  if (!allowed) {
    return yield* Effect.fail(options.state.refuse(options.state.bound + 1))
  }
  const related = yield* hashToRelated({ state: options.state, label: options.label, issuer: options.start })
  const groups = related.pipe(
    A.fromIterable,
    A.sort(Order.mapInput(Order.String, ([hash]: readonly [string, ReadonlyArray<string>]) => hash))
  )
  let issuer = options.start
  let data = ""
  for (const [hash, list] of groups) {
    data += hash
    const chosen = yield* bestPermutation({ state: options.state, list, issuer })
    data += chosen.path
    issuer = chosen.issuer
  }
  return HashPath.make({ hash: yield* sha256Hex(data), issuer })
})

const resolveSharedGroup = Effect.fnUntraced(function* <E>(options: {
  readonly state: CanonState<E>
  readonly group: ReadonlyArray<string>
}): Effect.fn.Return<void, E, Digest.Digest> {
  const issuedCanonical = yield* Ref.get(options.state.canonical)
  const pending = A.filter(options.group, (label) => !HashMap.has(issuedCanonical.issued, label))
  const paths = yield* Effect.forEach(
    pending,
    (label) =>
      hashNDegree({
        state: options.state,
        label,
        start: issue({ issuer: makeIssuer("b"), old: label })[1]
      }),
    { concurrency: 1 }
  )
  const ordered = A.sort(
    paths,
    Order.mapInput(Order.String, (path: HashPath) => path.hash)
  )
  yield* Ref.update(options.state.canonical, (issuer) =>
    A.reduce(ordered, issuer, (next, path) =>
      A.reduce(path.issuer.order, next, (inner, old) => issue({ issuer: inner, old })[1])
    )
  )
})

/**
 * Issue the RDFC-1.0 canonical label of every blank node in a quad list.
 *
 * **Details**
 *
 * Returns the map from each input blank label to its `c14n` label. Fails with
 * `refuse(reached)` when Hash N-Degree Quads would run more than `bound`
 * times; `reached` is `bound + 1`.
 *
 * @category programs
 */
export const issueCanonicalLabels = Effect.fnUntraced(function* <E>(options: {
  readonly quads: ReadonlyArray<Quad>
  readonly bound: number
  readonly refuse: (reached: number) => E
}): Effect.fn.Return<HashMap.HashMap<string, string>, E, Digest.Digest> {
  const byLabel = quadsByBlankLabel(options.quads)
  const remaining = yield* Ref.make(options.bound)
  const canonical = yield* Ref.make(makeIssuer("c14n"))

  const labels = byLabel.pipe(HashMap.keys, sortByCodePoint)
  const firstDegreeEntries = yield* Effect.forEach(
    labels,
    (label) => Effect.map(firstDegreeHashFor({ byLabel, label }), (hash) => [label, hash] as const),
    { concurrency: 1 }
  )
  const firstDegree = HashMap.fromIterable(firstDegreeEntries)
  const state: CanonState<E> = {
    byLabel,
    firstDegree,
    remaining,
    canonical,
    bound: options.bound,
    refuse: options.refuse
  }

  const byFirstDegree = groupBy(A.map(labels, (label) => [HashMap.getUnsafe(firstDegree, label), label] as const))
  const firstDegreeHashes = byFirstDegree.pipe(HashMap.keys, A.sort(Order.String))
  const groups = A.getSomes(A.map(firstDegreeHashes, (hash) => HashMap.get(byFirstDegree, hash)))
  const unique = A.filter(groups, (group) => group.length === 1)
  const shared = A.filter(groups, (group) => group.length > 1)

  yield* Ref.update(canonical, (issuer) =>
    A.reduce(A.flatten(unique), issuer, (next, label) => issue({ issuer: next, old: label })[1])
  )

  for (const group of shared) {
    yield* resolveSharedGroup({ state, group })
  }

  return (yield* Ref.get(canonical)).issued
})
