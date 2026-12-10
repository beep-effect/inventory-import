/**
 * Pure document reconciliation for declared managed sections.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import { dual } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { PlacedSection, Section } from "../Section.schema.ts"
import { Eol, SectionDialect, SectionRenderError } from "../SectionDialect.ts"
import { SectionReconciliation, SyncOutcome } from "../SectionOutcome.ts"
import { $I } from "./identity.ts"
import { identityOf } from "./scan.ts"

/**
 * The complete input to managed-section reconciliation.
 *
 * **Example** (Validate complete reconciliation input)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { SectionDialect } from "@beep/managed-section/SectionDialect"
 * import { ReconcileInput } from "@beep/managed-section/internal/reconcile"
 *
 * const input = { text: "Notes\n", placed: [], declared: [], dialect: SectionDialect.default, eol: "\n" }
 * console.log(S.is(ReconcileInput)(input)) // true
 * ```
 *
 * @category models
 */
export class ReconcileInput extends S.Opaque<ReconcileInput, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.pipe(S.annotateKey({ description: "The exact source document." })),
    placed: S.Array(S.suspend(() => PlacedSection)).pipe(
      S.annotateKey({ description: "Sections with their source spans." })
    ),
    declared: S.Array(S.suspend(() => Section)).pipe(
      S.annotateKey({ description: "Declared sections, already line-ending normalized." })
    ),
    dialect: S.suspend(() => SectionDialect).pipe(
      S.annotateKey({ description: "The marker vocabulary to render with." })
    ),
    eol: Eol.pipe(S.annotateKey({ description: "The document line ending." }))
  }).pipe($I.annotate("ReconcileInput", { description: "The complete input to managed-section reconciliation." }))
) {}

export declare namespace ReconcileInput {
  /**
   * `ReconcileInput` as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly text: string
    readonly placed: ReadonlyArray<PlacedSection.Encoded>
    readonly declared: ReadonlyArray<Section.Encoded>
    readonly dialect: SectionDialect.Encoded
    readonly eol: Eol.Encoded
  }
}

/**
 * Shared plain output authority for public and internal reconciliation results.
 *
 * **Example** (Validate an unchanged reconciliation result)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { ReconcileOutput } from "@beep/managed-section/internal/reconcile"
 *
 * console.log(S.is(ReconcileOutput)({ text: "Notes\n", outcomes: [], changed: false })) // true
 * ```
 *
 * @category models
 */
export const ReconcileOutput = SectionReconciliation

export type ReconcileOutput = SectionReconciliation

interface TextItem {
  readonly isSection: false
  readonly value: string
}

interface SectionItem {
  readonly isSection: true
  readonly identity: string
  readonly raw: string
}

type DocumentItem = TextItem | SectionItem

type BlocksByAnchorItemIndex = MutableHashMap.MutableHashMap<number, ReadonlyArray<string>>

const identityOfSection = (section: Section): string => identityOf(section.key, section.commentStyle)

const renderDeclared = (options: {
  readonly declared: ReadonlyArray<Section>
  readonly dialect: SectionDialect
  readonly eol: Eol
}): Result.Result<MutableHashMap.MutableHashMap<string, string>, SectionRenderError> => {
  const rendered = MutableHashMap.empty<string, string>()
  for (const section of options.declared) {
    const identity = identityOfSection(section)
    if (MutableHashMap.has(rendered, identity)) {
      return Result.fail(SectionRenderError.make({ reason: "DuplicateDeclaration", key: section.key }))
    }
    const result = options.dialect.render(section, options.eol)
    if (Result.isFailure(result)) {
      return Result.fail(result.failure)
    }
    MutableHashMap.set(rendered, identity, result.success)
  }
  return Result.succeed(rendered)
}

const outcomeFor: {
  (onDisk: MutableHashMap.MutableHashMap<string, PlacedSection>, section: Section): SyncOutcome
  (section: Section): (onDisk: MutableHashMap.MutableHashMap<string, PlacedSection>) => SyncOutcome
} = dual(2, (onDisk: MutableHashMap.MutableHashMap<string, PlacedSection>, section: Section): SyncOutcome => {
  const current = MutableHashMap.get(onDisk, identityOfSection(section))
  if (O.isNone(current)) {
    return SyncOutcome.Created({ section })
  }
  return Eq.equals(current.value.section, section)
    ? SyncOutcome.Unchanged({ section })
    : SyncOutcome.Updated({ before: current.value.section, after: section })
})

const splitDocument: {
  (text: string, placed: ReadonlyArray<PlacedSection>): ReadonlyArray<DocumentItem>
  (placed: ReadonlyArray<PlacedSection>): (text: string) => ReadonlyArray<DocumentItem>
} = dual(2, (text: string, placed: ReadonlyArray<PlacedSection>): ReadonlyArray<DocumentItem> => {
  const items: Array<DocumentItem> = []
  let cursor = 0
  for (const entry of placed) {
    items.push({ isSection: false, value: Str.slice(cursor, entry.start)(text) })
    items.push({
      isSection: true,
      identity: identityOfSection(entry.section),
      raw: Str.slice(entry.start, entry.end)(text)
    })
    cursor = entry.end
  }
  items.push({ isSection: false, value: Str.slice(cursor)(text) })
  return items
})

interface SlotAssignments {
  readonly itemIndexByDeclared: MutableHashMap.MutableHashMap<number, number>
  readonly renderedByItemIndex: MutableHashMap.MutableHashMap<number, string>
}

const assignSlots = (options: {
  readonly items: ReadonlyArray<DocumentItem>
  readonly declared: ReadonlyArray<Section>
  readonly onDisk: MutableHashMap.MutableHashMap<string, PlacedSection>
  readonly rendered: MutableHashMap.MutableHashMap<string, string>
}): SlotAssignments => {
  const targets = MutableHashSet.fromIterable(A.map(options.declared, identityOfSection))
  const slots: Array<number> = []
  A.forEach(options.items, (item, index) => {
    if (item.isSection && MutableHashSet.has(targets, item.identity)) {
      slots.push(index)
    }
  })
  const itemIndexByDeclared = MutableHashMap.empty<number, number>()
  const renderedByItemIndex = MutableHashMap.empty<number, string>()
  let slotCursor = 0
  A.forEach(options.declared, (section, declaredIndex) => {
    const identity = identityOfSection(section)
    if (!MutableHashMap.has(options.onDisk, identity) || slotCursor >= slots.length) {
      return
    }
    const itemIndex = A.getUnsafe(slots, slotCursor)
    const renderedBlock = MutableHashMap.get(options.rendered, identity)
    if (O.isSome(renderedBlock)) {
      MutableHashMap.set(renderedByItemIndex, itemIndex, renderedBlock.value)
    }
    MutableHashMap.set(itemIndexByDeclared, declaredIndex, itemIndex)
    slotCursor += 1
  })
  return { itemIndexByDeclared, renderedByItemIndex }
}

const nearestAnchors = (options: {
  readonly count: number
  readonly itemIndexByDeclared: MutableHashMap.MutableHashMap<number, number>
  readonly step: 1 | -1
}): ReadonlyArray<number | undefined> => {
  const anchors: Array<number | undefined> = []
  let anchor: number | undefined
  for (
    let index = options.step === 1 ? 0 : options.count - 1;
    index >= 0 && index < options.count;
    index += options.step
  ) {
    anchors[index] = anchor
    anchor = O.getOrUndefined(MutableHashMap.get(options.itemIndexByDeclared, index)) ?? anchor
  }
  return anchors
}

const pushInto: {
  (map: BlocksByAnchorItemIndex, anchor: number, value: string): void
  (anchor: number, value: string): (map: BlocksByAnchorItemIndex) => void
} = dual(3, (map: BlocksByAnchorItemIndex, anchor: number, value: string): void => {
  const list = O.getOrElse(MutableHashMap.get(map, anchor), (): ReadonlyArray<string> => [])
  MutableHashMap.set(map, anchor, A.append(list, value))
})

interface Placement {
  readonly afterAnchor: BlocksByAnchorItemIndex
  readonly appended: ReadonlyArray<string>
  readonly beforeAnchor: BlocksByAnchorItemIndex
}

const placeMissing = (options: {
  readonly declared: ReadonlyArray<Section>
  readonly onDisk: MutableHashMap.MutableHashMap<string, PlacedSection>
  readonly rendered: MutableHashMap.MutableHashMap<string, string>
  readonly itemIndexByDeclared: MutableHashMap.MutableHashMap<number, number>
}): Placement => {
  const predecessor = nearestAnchors({
    count: options.declared.length,
    itemIndexByDeclared: options.itemIndexByDeclared,
    step: 1
  })
  const successor = nearestAnchors({
    count: options.declared.length,
    itemIndexByDeclared: options.itemIndexByDeclared,
    step: -1
  })
  const beforeAnchor = MutableHashMap.empty<number, ReadonlyArray<string>>()
  const afterAnchor = MutableHashMap.empty<number, ReadonlyArray<string>>()
  const appended: Array<string> = []
  A.forEach(options.declared, (section, declaredIndex) => {
    const identity = identityOfSection(section)
    if (MutableHashMap.has(options.onDisk, identity)) {
      return
    }
    const block = O.getOrThrow(MutableHashMap.get(options.rendered, identity))
    const next = successor[declaredIndex]
    const previous = predecessor[declaredIndex]
    if (next !== undefined) {
      pushInto(beforeAnchor, next, block)
    } else if (previous !== undefined) {
      pushInto(afterAnchor, previous, block)
    } else {
      appended.push(block)
    }
  })
  return { beforeAnchor, afterAnchor, appended }
}

const blocksAt: {
  (map: BlocksByAnchorItemIndex, index: number): ReadonlyArray<string>
  (index: number): (map: BlocksByAnchorItemIndex) => ReadonlyArray<string>
} = dual(2, (map: BlocksByAnchorItemIndex, index: number): ReadonlyArray<string> =>
  O.getOrElse(MutableHashMap.get(map, index), (): ReadonlyArray<string> => [])
)

const assemble = (options: {
  readonly items: ReadonlyArray<DocumentItem>
  readonly renderedByItemIndex: MutableHashMap.MutableHashMap<number, string>
  readonly placement: Placement
  readonly eol: Eol
}): string => {
  const parts: Array<string> = []
  A.forEach(options.items, (item, index) => {
    if (!item.isSection) {
      parts.push(item.value)
      return
    }
    for (const block of blocksAt(options.placement.beforeAnchor, index)) {
      parts.push(block, options.eol, options.eol)
    }
    parts.push(O.getOrElse(MutableHashMap.get(options.renderedByItemIndex, index), () => item.raw))
    for (const block of blocksAt(options.placement.afterAnchor, index)) {
      parts.push(options.eol, options.eol, block)
    }
  })
  return A.join(parts, "")
}

const missingTwoBreakSeparator: {
  (output: string, eol: Eol): string
  (eol: Eol): (output: string) => string
} = dual(2, (output: string, eol: Eol): string => {
  if (O.isSome(Str.match(/(?:\r?\n){2}$/)(output))) {
    return ""
  }
  return Str.endsWith("\n")(output) ? eol : eol + eol
})

const appendBlocks = (options: {
  readonly output: string
  readonly appended: ReadonlyArray<string>
  readonly eol: Eol
}): string =>
  A.reduce(options.appended, options.output, (text, block) =>
    text === ""
      ? `${block}${options.eol}`
      : `${text}${missingTwoBreakSeparator(text, options.eol)}${block}${options.eol}`
  )

/**
 * Fits declared sections into existing document slots while preserving surrounding text and foreign sections.
 *
 * **Details**
 *
 * All declarations are rendered before output is assembled. Duplicate declarations and
 * rendering refusals return a typed failure rather than a partial result. Existing
 * declared sections are assigned to their existing slots in declaration order. Missing
 * sections go before the nearest present successor, otherwise after the nearest present
 * predecessor, otherwise at the end. Outcomes follow declaration order; `changed`
 * compares output bytes with the source, so reordering can change text even when
 * section contents are unchanged.
 *
 * **Example** (Keep a document unchanged without declarations)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { SectionDialect } from "@beep/managed-section/SectionDialect"
 * import { ReconcileInput, reconcile } from "@beep/managed-section/internal/reconcile"
 *
 * const result = reconcile(
 *   ReconcileInput.make({ text: "Notes\n", placed: [], declared: [], dialect: SectionDialect.default, eol: "\n" })
 * )
 * console.log(Result.isSuccess(result) && result.success.text === "Notes\n") // true
 * ```
 *
 * @category combinators
 */
export const reconcile = (input: ReconcileInput): Result.Result<ReconcileOutput, SectionRenderError> => {
  const { text, placed, declared, dialect, eol } = input
  const renderedResult = renderDeclared({ declared, dialect, eol })
  if (Result.isFailure(renderedResult)) {
    return Result.fail(renderedResult.failure)
  }
  const rendered = renderedResult.success

  const onDisk = MutableHashMap.empty<string, PlacedSection>()
  for (const entry of placed) {
    MutableHashMap.set(onDisk, identityOfSection(entry.section), entry)
  }

  const outcomes = A.map(declared, (section) => outcomeFor(onDisk, section))
  const items = splitDocument(text, placed)
  const { itemIndexByDeclared, renderedByItemIndex } = assignSlots({ items, declared, onDisk, rendered })
  const placement = placeMissing({ declared, onDisk, rendered, itemIndexByDeclared })
  const output = appendBlocks({
    output: assemble({ items, renderedByItemIndex, placement, eol }),
    appended: placement.appended,
    eol
  })

  return Result.succeed(ReconcileOutput.make({ text: output, outcomes, changed: output !== text }))
}
