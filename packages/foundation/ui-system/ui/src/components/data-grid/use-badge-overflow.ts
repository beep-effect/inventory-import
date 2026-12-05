/**
 * Local change: moved from React's hooks to atoms (goals/atoms, "The kit on atoms", batch 2); no longer as its registry has it.
 * Its native Map moved to Effect's collections (collections:check, 2026-11-29): the badge widths are a `MutableHashMap`,
 * which keeps the order of insertion as upstream's least recently used eviction needs.
 * `useBadgeOverflow` keeps its name and its answer, without the memo: both of its callers hand it a new list and a new
 * `getLabel` in each draw, so the memo never kept anything, and each badge's width is cached below by its label.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { getRootFontScale } from "@inventory/ui/components/data-grid/data-grid-utils"

const MAX_CACHED_BADGE_WIDTHS = 1000
const badgeWidthCache = MutableHashMap.empty<string, number>()

const DEFAULT_CONTAINER_PADDING = 16 // px-2 on both sides.
const DEFAULT_BADGE_GAP = 4 // gap-1.
const DEFAULT_OVERFLOW_BADGE_WIDTH = 40 // Approx. "+N" badge width.
const BADGE_CHROME_WIDTH = 12 + 2 // px-1.5 + 1px border, each side.
const BADGE_ICON_GAP = 4 // gap-1 between icon and text.
const BADGE_FONT_SIZE = 12 // text-xs.
const BADGE_FONT_WEIGHT = 500 // font-medium.

interface GetBadgeListWidthProps<T> {
  items: T[]
  getLabel: (item: T) => string
  cacheKeyPrefix?: string | undefined
  iconSize?: number | undefined
  maxWidth?: number | undefined
  containerPadding?: number | undefined
  badgeGap?: number | undefined
}

/**
 * Measure the space occupied by a sequence of badges.
 *
 * @category getters
 */
export function getBadgeListWidth<T>({
  items,
  getLabel,
  cacheKeyPrefix = "",
  iconSize,
  maxWidth,
  containerPadding = DEFAULT_CONTAINER_PADDING,
  badgeGap = DEFAULT_BADGE_GAP
}: GetBadgeListWidthProps<T>): number {
  if (A.isReadonlyArrayEmpty(items)) return 0

  let width = containerPadding
  for (const item of items) {
    const label = getLabel(item)
    width +=
      measureBadgeWidth({
        label,
        cacheKey: Str.isNonEmpty(cacheKeyPrefix) ? `${cacheKeyPrefix}:${label}` : label,
        iconSize,
        maxWidth
      }) + badgeGap
  }

  return width * getRootFontScale()
}

interface UseBadgeOverflowProps<T> extends GetBadgeListWidthProps<T> {
  containerWidth: number
  lineCount: number
  overflowBadgeWidth?: number | undefined
}

interface UseBadgeOverflowReturn<T> {
  visibleItems: T[]
  hiddenCount: number
  containerWidth: number
}

/**
 * Determine how many badges fit and how many must be represented by an overflow count.
 *
 * @category getters
 */
export function getBadgeOverflow<T>({
  items,
  getLabel,
  containerWidth: outerWidth,
  lineCount,
  cacheKeyPrefix = "",
  containerPadding = DEFAULT_CONTAINER_PADDING,
  badgeGap = DEFAULT_BADGE_GAP,
  overflowBadgeWidth = DEFAULT_OVERFLOW_BADGE_WIDTH,
  iconSize,
  maxWidth
}: UseBadgeOverflowProps<T>): UseBadgeOverflowReturn<T> {
  const containerWidth = Math.max(0, outerWidth / getRootFontScale() - containerPadding)

  if (containerWidth === 0 || Number.isNaN(containerWidth) || A.isReadonlyArrayEmpty(items)) {
    return { visibleItems: items, hiddenCount: 0, containerWidth }
  }

  let currentLineWidth = 0
  let currentLine = 1
  const visible: T[] = []

  for (const item of items) {
    const label = getLabel(item)
    const cacheKey = Str.isNonEmpty(cacheKeyPrefix) ? `${cacheKeyPrefix}:${label}` : label
    const badgeWidth = Math.min(containerWidth - badgeGap, measureBadgeWidth({ label, cacheKey, iconSize, maxWidth }))
    const widthWithGap = badgeWidth + badgeGap

    if (currentLineWidth + widthWithGap <= containerWidth) {
      currentLineWidth += widthWithGap
      visible.push(item)
    } else if (currentLine < lineCount) {
      currentLine++
      currentLineWidth = widthWithGap
      visible.push(item)
    } else {
      if (currentLineWidth + overflowBadgeWidth > containerWidth && visible.length > 1) {
        visible.pop()
      }

      break
    }
  }

  return {
    visibleItems: visible,
    hiddenCount: Math.max(0, items.length - visible.length),
    containerWidth
  }
}

/**
 * Track which badges fit as the available width changes.
 *
 * @category getters
 */
export function useBadgeOverflow<T>({
  items,
  getLabel,
  containerWidth,
  lineCount,
  cacheKeyPrefix,
  containerPadding,
  badgeGap,
  overflowBadgeWidth,
  iconSize,
  maxWidth
}: UseBadgeOverflowProps<T>): UseBadgeOverflowReturn<T> {
  return getBadgeOverflow({
    items,
    getLabel,
    containerWidth,
    lineCount,
    cacheKeyPrefix,
    containerPadding,
    badgeGap,
    overflowBadgeWidth,
    iconSize,
    maxWidth
  })
}

/**
 * Discard the cached badge measurements before measuring again.
 *
 * @category programs
 */
export function clearBadgeWidthCache(): void {
  MutableHashMap.clear(badgeWidthCache)
}

interface MeasureBadgeWidthProps {
  label: string
  cacheKey: string
  iconSize?: number | undefined
  maxWidth?: number | undefined
}

function measureBadgeWidth({ label, cacheKey, iconSize, maxWidth }: MeasureBadgeWidthProps): number {
  const cached = MutableHashMap.get(badgeWidthCache, cacheKey)
  if (O.isSome(cached)) {
    MutableHashMap.remove(badgeWidthCache, cacheKey)
    MutableHashMap.set(badgeWidthCache, cacheKey, cached.value)
    return cached.value
  }

  const textWidth = measureTextWidth(label)
  const width = Math.ceil(
    BADGE_CHROME_WIDTH +
      (iconSize !== undefined && iconSize !== 0 && !Number.isNaN(iconSize) ? iconSize + BADGE_ICON_GAP : 0) +
      (maxWidth !== undefined && maxWidth !== 0 && !Number.isNaN(maxWidth) ? Math.min(textWidth, maxWidth) : textWidth)
  )

  if (document.fonts?.status !== "loading") {
    if (MutableHashMap.size(badgeWidthCache) >= MAX_CACHED_BADGE_WIDTHS) {
      for (const oldestKey of MutableHashMap.keys(badgeWidthCache)) {
        MutableHashMap.remove(badgeWidthCache, oldestKey)
        break
      }
    }
    MutableHashMap.set(badgeWidthCache, cacheKey, width)
  }
  return width
}

let measureContext: CanvasRenderingContext2D | null = null
let measureFont: string | null = null

function measureTextWidth(text: string): number {
  if (measureContext === null) {
    measureContext = document.createElement("canvas").getContext("2d")
  }
  if (measureContext === null) return text.length * 7

  if (measureFont === null || Str.isEmpty(measureFont)) {
    const fontFamily = getComputedStyle(document.body).fontFamily
    measureFont = `${BADGE_FONT_WEIGHT} ${BADGE_FONT_SIZE}px ${fontFamily}`
  }
  measureContext.font = measureFont
  return measureContext.measureText(text).width
}
