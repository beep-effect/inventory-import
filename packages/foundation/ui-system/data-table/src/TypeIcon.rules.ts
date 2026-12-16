/**
 * The icon a heading shows beside its label for its column's data type, while the View list's "Type icons" is on
 * (decision type-icons-are-off-until-switched-on-from-view): one family of types, one icon.
 *
 * @packageDocumentation
 */

import type * as R from "effect/Record"

import type { LucideIcon } from "lucide-react"
import { Braces, Calendar, CalendarClock, CaseSensitive, Hash, List, ToggleLeft } from "lucide-react"

import type { PropertyTypeKind } from "@beep/table-schema/DataTypeValues"

// One entry for each data type, keyed by its tag: a data type added to the core with no icon here fails the
// type-check, so none is forgotten. A number of any width or precision is one family, as the menus offer it.
const icons: R.ReadonlyRecord<PropertyTypeKind, LucideIcon> = {
  Boolean: ToggleLeft,
  Byte: Hash,
  Short: Hash,
  Integer: Hash,
  Long: Hash,
  Float: Hash,
  Double: Hash,
  Decimal: Hash,
  String: CaseSensitive,
  Date: Calendar,
  Timestamp: CalendarClock,
  Array: List,
  Struct: Braces
}

/**
 * The icon for a column's data type: a yes or no a switch, a number a hash, text a pair of letters, a day a
 * calendar, a moment a calendar with a clock, a list a list, a group of fields braces.
 *
 * @category getters
 */
export const typeIcon = (type: PropertyTypeKind): LucideIcon => icons[type]
