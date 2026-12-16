/**
 * How the generator lays out the models it writes: every declaration, payload and answer as one entry; a run of fields
 * several structs write alike declared once and spread into each; and the entries split into files small enough to
 * read, each importing only from the files before it.
 *
 * **Details**
 *
 * Two structs share a run when the fields agree on key, optionality and schema, whatever the SDK's words for each.
 * The run becomes its own struct, or is the struct that is the whole run; a struct whose words for a field differ from
 * the run's writes that field again after the spread. A run is shared only when it is long enough to be written
 * twice: shorter ones cost more to name than to repeat.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { GeneratedField, LiteralValue, Rendered } from "./sdkSchema.ts"
import { encodedMember, fieldText, schemaText } from "./sdkSchema.ts"
import type { ManagerMethod } from "./sdkSurface.ts"
import { GeneratedDeclaration, reachedThrough } from "./sdkSurface.ts"

export type StructItem = Data.TaggedEnum<{
  readonly Field: { readonly field: GeneratedField }
  readonly Spread: { readonly name: string; readonly overrides: ReadonlyArray<GeneratedField> }
}>

/**
 * One item of a generated struct: a field written out, or the fields of another struct spread in, followed by the
 * fields whose words differ from that struct's; with its constructors and matcher.
 *
 * @category models
 */
export const StructItem = Data.taggedEnum<StructItem>()

export type ModelEntry = Data.TaggedEnum<{
  readonly Struct: {
    readonly name: string
    readonly description: string
    readonly items: ReadonlyArray<StructItem>
  }
  readonly Alias: { readonly name: string; readonly description: string; readonly rendered: Rendered }
  readonly Kit: {
    readonly name: string
    readonly description: string
    readonly values: A.NonEmptyReadonlyArray<LiteralValue>
  }
}>

/**
 * One generated model as it is written: a struct, a list of literal values, or a named schema; with its constructors
 * and matcher.
 *
 * @category models
 */
export const ModelEntry = Data.taggedEnum<ModelEntry>()

/**
 * The fewest tokens a run of fields carries before it is declared once and spread: a duplicate finder's fifty, less
 * the tokens of the class around the run that two copies may also share.
 *
 * @category constants
 */
export const sharedRunTokens = 20

/**
 * The most characters one generated models file is given before the next one starts.
 *
 * @category constants
 */
export const modelFileBudget = 350_000

/**
 * Every declaration, payload and answer as an entry, after the entries every generated file may refer to.
 *
 * @category constructors
 */
export const entriesOf = (generated: {
  readonly prelude: ReadonlyArray<ModelEntry>
  readonly declarations: ReadonlyArray<GeneratedDeclaration>
  readonly methods: ReadonlyArray<ManagerMethod>
}): ReadonlyArray<ModelEntry> =>
  A.flatten([
    generated.prelude,
    A.map(generated.declarations, (declaration) =>
      GeneratedDeclaration.$match(declaration, {
        Struct: (struct) =>
          ModelEntry.Struct({
            name: struct.name,
            description: `The Box API's ${struct.name} record, as box-node-sdk declares it.`,
            items: A.map(struct.fields, (field) => StructItem.Field({ field }))
          }),
        Alias: (alias) =>
          ModelEntry.Alias({
            name: alias.name,
            description: `The Box API's ${alias.name} values, as box-node-sdk declares them.`,
            rendered: alias.rendered
          }),
        Kit: (kit) =>
          ModelEntry.Kit({
            name: kit.name,
            description: O.match(kit.owner, {
              onNone: () => `The Box API's ${kit.name} values, as box-node-sdk declares them.`,
              onSome: (owner) => `The values a literal list of box-node-sdk's ${owner} takes, declared once.`
            }),
            values: kit.values
          })
      })
    ),
    A.map(generated.methods, (method) =>
      ModelEntry.Struct({
        name: method.payloadName,
        description: `What a caller gives box-node-sdk's ${method.fullMethodName} operation.`,
        items: A.map(method.parameters, (parameter) =>
          StructItem.Field({
            field: {
              key: parameter.name,
              optional: parameter.optional,
              rendered: parameter.rendered,
              description: O.none()
            }
          })
        )
      })
    ),
    A.map(generated.methods, (method) =>
      ModelEntry.Alias({
        name: method.successName,
        description: `What box-node-sdk's ${method.fullMethodName} operation answers.`,
        rendered: method.success
      })
    )
  ])

const tokenPattern = /"(?:[^"\\]|\\.)*"|[A-Za-z_$][\w$]*|\d+(?:\.\d+)?|=>|\.\.\.|[^\s\w]/g

/** How many tokens a text holds, counted as a duplicate finder counts them: names, strings, numbers and marks. */
const tokenCount = (text: string): number =>
  pipe(text, Str.match(tokenPattern), O.match({ onNone: () => 0, onSome: (matches) => matches.length }))

/** What makes two items the same for a shared run: the field's encoded member and schema, never its words. */
const itemKey = (item: StructItem): string =>
  StructItem.$match(item, {
    Field: ({ field }) => `F${encodedMember(field)}\u0000${schemaText(field.rendered)}`,
    Spread: ({ name, overrides }) => `S${name}\u0000${A.join(A.map(overrides, fieldText), "\u0000")}`
  })

/** The tokens an item writes, in its struct or in its encoded interface, whichever is more. */
const itemWeight = (item: StructItem): number =>
  StructItem.$match(item, {
    Field: ({ field }) => Math.max(tokenCount(encodedMember(field)), tokenCount(fieldText(field))),
    Spread: ({ overrides }) => A.reduce(overrides, 3, (total, field) => total + tokenCount(fieldText(field)))
  })

/** A struct while its runs are shared: its items, and each item's key and weight. */
interface Sequence {
  readonly name: string
  readonly description: string
  readonly items: ReadonlyArray<StructItem>
  readonly keys: ReadonlyArray<string>
  readonly weights: ReadonlyArray<number>
}

const sequenceOf = (struct: {
  readonly name: string
  readonly description: string
  readonly items: ReadonlyArray<StructItem>
}): Sequence => ({
  ...struct,
  keys: A.map(struct.items, itemKey),
  weights: A.map(struct.items, itemWeight)
})

/** Where a run starts: the sequence and the item. */
interface Occurrence {
  readonly sequence: number
  readonly start: number
}

/** A run worth sharing: where one copy starts, its length, and how much sharing it saves. */
interface Candidate {
  readonly anchor: Occurrence
  readonly length: number
  readonly score: number
}

const keyAt = (reading: {
  readonly sequences: ReadonlyArray<Sequence>
  readonly at: Occurrence
  readonly offset: number
}): O.Option<string> =>
  pipe(
    A.get(reading.sequences, reading.at.sequence),
    O.flatMap((sequence) => A.get(sequence.keys, reading.at.start + reading.offset))
  )

/** How many items two runs share from their starts. */
const commonLength = (reading: {
  readonly sequences: ReadonlyArray<Sequence>
  readonly left: Occurrence
  readonly right: Occurrence
  readonly offset: number
}): number => {
  const left = keyAt({ sequences: reading.sequences, at: reading.left, offset: reading.offset })
  const right = keyAt({ sequences: reading.sequences, at: reading.right, offset: reading.offset })
  return O.isSome(left) && O.isSome(right) && left.value === right.value
    ? commonLength({ ...reading, offset: reading.offset + 1 })
    : reading.offset
}

/** The weight of a run of a sequence. */
const runWeight = (reading: { readonly sequence: Sequence; readonly start: number; readonly length: number }): number =>
  A.reduce(
    A.take(A.drop(reading.sequence.weights, reading.start), reading.length),
    0,
    (total, weight) => total + weight
  )

/** Every start of an item, grouped by the key a reading gives it; a start it gives none is left out. */
const occurrencesBy = (reading: {
  readonly sequences: ReadonlyArray<Sequence>
  readonly keyAt: (at: { readonly sequence: Sequence; readonly start: number }) => O.Option<string>
}): ReadonlyArray<ReadonlyArray<Occurrence>> => {
  const index = MutableHashMap.empty<string, ReadonlyArray<Occurrence>>()
  A.forEach(reading.sequences, (sequence, sequenceIndex) =>
    A.forEach(sequence.keys, (_key, start) =>
      O.map(reading.keyAt({ sequence, start }), (key) => {
        const occurrence: Occurrence = { sequence: sequenceIndex, start }
        MutableHashMap.set(
          index,
          key,
          MutableHashMap.get(index, key).pipe(
            O.match({ onNone: () => [occurrence], onSome: (occurrences) => A.append(occurrences, occurrence) })
          )
        )
      })
    )
  )
  return A.fromIterable(MutableHashMap.values(index))
}

const byScore: Order.Order<Candidate> = Order.combine(
  Order.mapInput(Order.flip(Order.Number), (candidate: Candidate) => candidate.score),
  Order.combine(
    Order.mapInput(Order.Number, (candidate: Candidate) => candidate.anchor.sequence),
    Order.mapInput(Order.Number, (candidate: Candidate) => candidate.anchor.start)
  )
)

/** The best runs one anchor shares with the other starts of its first two items. */
const anchorCandidates = (reading: {
  readonly sequences: ReadonlyArray<Sequence>
  readonly anchor: Occurrence
  readonly others: ReadonlyArray<Occurrence>
}): ReadonlyArray<Candidate> => {
  const lengths = A.map(
    A.filter(reading.others, (other) => other.sequence !== reading.anchor.sequence),
    (other) => commonLength({ sequences: reading.sequences, left: reading.anchor, right: other, offset: 0 })
  )
  return pipe(
    A.dedupe(lengths),
    A.filter((length) => length >= 2),
    A.flatMap((length) =>
      O.match(A.get(reading.sequences, reading.anchor.sequence), {
        onNone: () => A.empty<Candidate>(),
        onSome: (sequence) => {
          const weight = runWeight({ sequence, start: reading.anchor.start, length })
          const copies = A.length(A.filter(lengths, (other) => other >= length))
          return weight >= sharedRunTokens ? [{ anchor: reading.anchor, length, score: weight * copies }] : []
        }
      })
    )
  )
}

/** The single fields heavy enough to share alone, each with the starts of its copies. */
const heavyItems = (sequences: ReadonlyArray<Sequence>): ReadonlyArray<Candidate> => {
  const groups = occurrencesBy({
    sequences,
    keyAt: ({ sequence, start }) =>
      pipe(
        A.get(sequence.keys, start),
        O.filter(() => O.exists(A.get(sequence.weights, start), (weight) => weight >= sharedRunTokens))
      )
  })
  return A.getSomes(
    A.map(groups, (occurrences) =>
      pipe(
        A.head(occurrences),
        O.filter(() => occurrences.length >= 2),
        O.flatMap((anchor) =>
          O.map(A.get(sequences, anchor.sequence), (sequence) => ({
            anchor,
            length: 1,
            score: runWeight({ sequence, start: anchor.start, length: 1 }) * (occurrences.length - 1)
          }))
        )
      )
    )
  )
}

/** The run whose sharing saves the most, when one is long enough. */
const bestCandidate = (sequences: ReadonlyArray<Sequence>): O.Option<Candidate> =>
  pipe(
    occurrencesBy({
      sequences,
      keyAt: ({ sequence, start }) =>
        O.map(
          O.all([A.get(sequence.keys, start), A.get(sequence.keys, start + 1)]),
          ([first, second]) => `${first}\u0001${second}`
        )
    }),
    A.filter((occurrences) => occurrences.length >= 2),
    A.flatMap((occurrences) =>
      A.flatMap(A.take(occurrences, 200), (anchor) => anchorCandidates({ sequences, anchor, others: occurrences }))
    ),
    A.appendAll(heavyItems(sequences)),
    A.sort(byScore),
    A.head
  )

/** Whether a sequence holds a run's keys from a start. */
const holdsAt = (reading: {
  readonly sequence: Sequence
  readonly start: number
  readonly keys: ReadonlyArray<string>
}): boolean =>
  reading.start + reading.keys.length <= reading.sequence.keys.length &&
  A.every(reading.keys, (key, offset) => O.contains(A.get(reading.sequence.keys, reading.start + offset), key))

/** The starts of every copy of a run in a sequence, left to right, no two overlapping. */
const startsIn = (reading: {
  readonly sequence: Sequence
  readonly keys: ReadonlyArray<string>
  readonly from: number
}): ReadonlyArray<number> =>
  reading.from + reading.keys.length > reading.sequence.keys.length
    ? []
    : holdsAt({ sequence: reading.sequence, start: reading.from, keys: reading.keys })
      ? A.prepend(startsIn({ ...reading, from: reading.from + reading.keys.length }), reading.from)
      : startsIn({ ...reading, from: reading.from + 1 })

/** The SDK's words for each field of a run, kept where every copy agrees. */
const agreedItems = (copies: A.NonEmptyReadonlyArray<ReadonlyArray<StructItem>>): ReadonlyArray<StructItem> =>
  A.map(A.headNonEmpty(copies), (item, position) =>
    StructItem.$match(item, {
      Spread: () => item,
      Field: ({ field }) => {
        const words = A.map(A.tailNonEmpty(copies), (copy) =>
          pipe(
            A.get(copy, position),
            O.flatMap((other) => (StructItem.$is("Field")(other) ? O.some(other.field.description) : O.none()))
          )
        )
        const agreed = A.every(
          words,
          (other) => O.isSome(other) && O.makeEquivalence(Str.Equivalence)(other.value, field.description)
        )
        return agreed ? item : StructItem.Field({ field: { ...field, description: O.none() } })
      }
    })
  )

/** The fields of a copy whose words differ from the shared run's. */
const overridesOf = (reading: {
  readonly copy: ReadonlyArray<StructItem>
  readonly shared: ReadonlyArray<StructItem>
}): ReadonlyArray<GeneratedField> =>
  A.getSomes(
    A.map(reading.copy, (item, position) =>
      pipe(
        O.liftPredicate(StructItem.$is("Field"))(item),
        O.filter((own) =>
          O.exists(
            A.get(reading.shared, position),
            (shared) =>
              StructItem.$is("Field")(shared) &&
              !O.makeEquivalence(Str.Equivalence)(shared.field.description, own.field.description)
          )
        ),
        O.map((own) => own.field)
      )
    )
  )

/** A sequence with every copy of a run replaced by a spread of the struct that holds it. */
const replaced = (reading: {
  readonly sequence: Sequence
  readonly keys: ReadonlyArray<string>
  readonly shared: { readonly name: string; readonly items: ReadonlyArray<StructItem> }
}): Sequence => {
  const starts = startsIn({ sequence: reading.sequence, keys: reading.keys, from: 0 })
  const length = reading.keys.length
  const items = A.flatMap(reading.sequence.items, (item, position) =>
    A.contains(starts, position)
      ? [
          StructItem.Spread({
            name: reading.shared.name,
            overrides: overridesOf({
              copy: A.take(A.drop(reading.sequence.items, position), length),
              shared: reading.shared.items
            })
          })
        ]
      : A.some(starts, (start) => position > start && position < start + length)
        ? []
        : [item]
  )
  return A.isReadonlyArrayEmpty(starts) ? reading.sequence : sequenceOf({ ...reading.sequence, items })
}

/** A name no entry holds yet: the base, or it with a number. */
const freshName = (wanted: {
  readonly base: string
  readonly taken: HashSet.HashSet<string>
  readonly attempt: number
}): string => {
  const name = wanted.attempt === 1 ? wanted.base : `${wanted.base}${wanted.attempt}`
  return HashSet.has(wanted.taken, name) ? freshName({ ...wanted, attempt: wanted.attempt + 1 }) : name
}

/** The structs while their runs are shared: the names taken, and those the SDK or an operation declares. */
interface Sharing {
  readonly sequences: ReadonlyArray<Sequence>
  readonly taken: HashSet.HashSet<string>
  readonly declared: HashSet.HashSet<string>
}

/** The sequences with one more run shared, or as they are when no run is worth it. */
const shareOne = (reading: Sharing): O.Option<Sharing> =>
  O.flatMap(bestCandidate(reading.sequences), (candidate) =>
    O.map(A.get(reading.sequences, candidate.anchor.sequence), (anchorSequence) => {
      const keys = A.take(A.drop(anchorSequence.keys, candidate.anchor.start), candidate.length)
      const copies = A.flatMap(reading.sequences, (sequence) =>
        A.map(startsIn({ sequence, keys, from: 0 }), (start) => ({
          sequence,
          items: A.take(A.drop(sequence.items, start), keys.length)
        }))
      )
      const whole = A.findFirst(reading.sequences, (sequence) =>
        A.makeEquivalence(Str.Equivalence)(sequence.keys, keys)
      )
      const owner = Str.replace(
        /Fields\d*$/,
        ""
      )(
        A.match(
          A.filter(copies, (copy) => HashSet.has(reading.declared, copy.sequence.name)),
          { onEmpty: () => anchorSequence.name, onNonEmpty: (found) => A.headNonEmpty(found).sequence.name }
        )
      )
      const shared = O.match(whole, {
        onSome: (sequence) => ({ name: sequence.name, items: sequence.items, made: O.none<Sequence>() }),
        onNone: () => {
          const name = freshName({
            base: `${owner}Fields`,
            taken: reading.taken,
            attempt: 1
          })
          const items = A.match(
            A.map(copies, (copy) => copy.items),
            {
              onEmpty: () => A.empty<StructItem>(),
              onNonEmpty: agreedItems
            }
          )
          return {
            name,
            items,
            made: O.some(
              sequenceOf({
                name,
                description: `The fields ${owner} writes as other Box models do, declared once and spread into each.`,
                items
              })
            )
          }
        }
      })
      const rest = A.map(reading.sequences, (sequence) =>
        sequence.name === shared.name ? sequence : replaced({ sequence, keys, shared })
      )
      return {
        ...reading,
        sequences: A.appendAll(rest, O.toArray(shared.made)),
        taken: HashSet.add(reading.taken, shared.name)
      }
    })
  )

/** Whether a sequence is only a spread of another struct, with no field of its own. */
const isLoneSpread = (sequence: Sequence): boolean =>
  A.match(sequence.items, {
    onEmpty: () => false,
    onNonEmpty: (items) =>
      A.isReadonlyArrayEmpty(A.tailNonEmpty(items)) &&
      StructItem.$match(A.headNonEmpty(items), {
        Field: () => false,
        Spread: (spread) => A.isReadonlyArrayEmpty(spread.overrides)
      })
  })

/** The sequences with every struct that writes its fields as an earlier struct does made a spread of that struct. */
const identicalOne = (reading: Sharing): O.Option<Sharing> =>
  pipe(
    A.filter(reading.sequences, (sequence) => !A.isReadonlyArrayEmpty(sequence.keys) && !isLoneSpread(sequence)),
    A.groupBy((sequence) => A.join(sequence.keys, "\u0002")),
    R.values,
    A.findFirst((group) => !A.isReadonlyArrayEmpty(A.tailNonEmpty(group))),
    O.map((group) => {
      const first = A.headNonEmpty(group)
      const copies = A.map(A.tailNonEmpty(group), (sequence) => sequence.name)
      return {
        sequences: A.map(reading.sequences, (sequence) =>
          A.contains(copies, sequence.name)
            ? sequenceOf({
                ...sequence,
                items: [
                  StructItem.Spread({
                    name: first.name,
                    overrides: overridesOf({ copy: sequence.items, shared: first.items })
                  })
                ]
              })
            : sequence
        ),
        taken: reading.taken,
        declared: reading.declared
      }
    })
  )

const shareAll = (reading: Sharing): ReadonlyArray<Sequence> =>
  O.match(
    O.orElse(identicalOne(reading), () => shareOne(reading)),
    { onNone: () => reading.sequences, onSome: shareAll }
  )

/**
 * The entries with every run of fields that several structs write alike declared once and spread into each.
 *
 * @category transformations
 */
export const sharedRuns = (entries: ReadonlyArray<ModelEntry>): ReadonlyArray<ModelEntry> => {
  const structs = A.getSomes(
    A.map(entries, (entry) => (ModelEntry.$is("Struct")(entry) ? O.some(sequenceOf(entry)) : O.none<Sequence>()))
  )
  const declared = HashSet.fromIterable(A.map(entries, (entry) => entry.name))
  const shared = shareAll({ sequences: structs, taken: declared, declared })
  return A.appendAll(
    A.filter(entries, (entry) => !ModelEntry.$is("Struct")(entry)),
    A.map(shared, (sequence) =>
      ModelEntry.Struct({ name: sequence.name, description: sequence.description, items: sequence.items })
    )
  )
}

/**
 * The names an entry refers to: those its schemas suspend, and the structs it spreads.
 *
 * @category reading
 */
export const dependenciesOf = (entry: ModelEntry): ReadonlyArray<string> =>
  ModelEntry.$match(entry, {
    Struct: (struct) =>
      A.flatMap(struct.items, (item) =>
        StructItem.$match(item, {
          Field: ({ field }) => field.rendered.refs,
          Spread: (spread) =>
            A.prepend(
              A.flatMap(spread.overrides, (field) => field.rendered.refs),
              spread.name
            )
        })
      ),
    Alias: (alias) => alias.rendered.refs,
    Kit: () => A.empty<string>()
  })

/**
 * One generated models file: its module name and its entries, in the order they are written.
 *
 * @category models
 */
export interface ModelFile {
  /** The file's module name, without its `.schema.ts`. */
  readonly name: string
  /** The entries, each after everything it refers to in the same file. */
  readonly entries: ReadonlyArray<ModelEntry>
}

/**
 * Each entry with how deep it sits: a round of a topological sort, where an entry comes in the round after the last
 * of what it refers to; an entry in a cycle comes after every other.
 */
const levelsOf = (reading: {
  readonly pending: ReadonlyArray<ModelEntry>
  readonly placed: HashSet.HashSet<string>
  readonly names: HashSet.HashSet<string>
  readonly level: number
}): ReadonlyArray<readonly [ModelEntry, number]> => {
  const isReady = (entry: ModelEntry): boolean =>
    A.every(
      dependenciesOf(entry),
      (name) => name === entry.name || HashSet.has(reading.placed, name) || !HashSet.has(reading.names, name)
    )
  const ready = A.filter(reading.pending, isReady)
  const waiting = A.filter(reading.pending, (entry) => !isReady(entry))
  return A.match(ready, {
    onEmpty: () => A.map(waiting, (entry) => [entry, reading.level] as const),
    onNonEmpty: (placedNow) =>
      A.appendAll(
        A.map(placedNow, (entry) => [entry, reading.level] as const),
        levelsOf({
          pending: waiting,
          placed: A.reduce(placedNow, reading.placed, (placed, entry) => HashSet.add(placed, entry.name)),
          names: reading.names,
          level: reading.level + 1
        })
      )
  })
}

/**
 * The entries split into files: first everything the roots reach, then the rest, each part ordered so an entry comes
 * after what it refers to, and a new file started when the next entry would pass the budget.
 *
 * @category transformations
 */
export const modelFiles = (plan: {
  readonly entries: ReadonlyArray<ModelEntry>
  readonly roots: ReadonlyArray<string>
  readonly sizeOf: (entry: ModelEntry) => number
}): ReadonlyArray<ModelFile> => {
  const byName = HashMap.fromIterable(A.map(plan.entries, (entry) => [entry.name, entry] as const))
  const reached = reachedThrough({
    roots: plan.roots,
    next: (name) => HashMap.get(byName, name).pipe(O.match({ onNone: A.empty<string>, onSome: dependenciesOf }))
  })
  const leveled = levelsOf({
    pending: plan.entries,
    placed: HashSet.empty(),
    names: HashSet.fromIterable(HashMap.keys(byName)),
    level: 0
  })
  const ordered = A.map(
    A.sort(
      leveled,
      Order.combine(
        Order.mapInput(Order.Boolean, ([entry]: readonly [ModelEntry, number]) => !HashSet.has(reached, entry.name)),
        Order.combine(
          Order.mapInput(Order.Number, ([, level]: readonly [ModelEntry, number]) => level),
          Order.mapInput(Order.String, ([entry]: readonly [ModelEntry, number]) => entry.name)
        )
      )
    ),
    ([entry]) => entry
  )
  const none: ReadonlyArray<{ readonly entries: ReadonlyArray<ModelEntry>; readonly size: number }> = []
  const packed = A.reduce(ordered, none, (files, entry) => {
    const size = plan.sizeOf(entry)
    return O.match(A.last(files), {
      onNone: () => [{ entries: [entry], size }],
      onSome: (current) =>
        current.size + size > modelFileBudget
          ? A.append(files, { entries: [entry], size })
          : A.append(A.dropRight(files, 1), { entries: A.append(current.entries, entry), size: current.size + size })
    })
  })
  return A.map(packed, (file, index) => ({
    name: index === 0 ? "BoxModels" : `BoxModels${index + 1}`,
    entries: file.entries
  }))
}
