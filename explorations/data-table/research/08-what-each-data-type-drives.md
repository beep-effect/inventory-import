---
type: Research
title: "What each data type drives"
description: "For each of the thirteen kept data types: the filter operators, order, metrics, groupings, value formats and decoded value the port's policy gives it, against what the experiment wires today, with the gaps, the per-column format choice, the aggregation shapes and what the prune cut."
---

# What each data type drives

Read on 2026-12-04 from the experiment in `scratchpad/experiments/data-table` (branch `data-table/slice-2-asked`) and
from the unpruned port in commit `50e733a00`. All paths below are under `scratchpad/experiments/data-table/` unless
they start with `packages/`. Nothing was run; every claim is read from the source at the line given.

The decision this serves is [thirteen types, every format and metric](../decisions/2026-12-04-thirteen-types-every-format-and-metric.md):
each kept type gets its own filter operators, its own cell, every value format that applies, choosable per column, and
its metrics from the port's policy.

## Where the port says what a type admits

| Question | Where | Shape |
| --- | --- | --- |
| Which operators | `core/Filter/Filter.policy.ts:327-342` `allowedOperators` | a row per type tag, `as const` |
| Which operand on the wire | `core/Filter/Filter.policy.ts:463-478` `allowedOperands` | Text, Number or Boolean per tag |
| Array's operators | `core/Filter/Filter.policy.ts:378-381` `operatorsOf` | the array row joined with its element's row |
| Sortable | `core/Ordering/Ordering.policy.ts:37-52` `orderable` | marked PROVISIONAL at line 21: "the port has no ordering policy" |
| Which metrics | `core/Aggregation/Aggregation.policy.ts:50-63` `allowedMetrics`, `metricsFor` at 93 | an array is read by its element |
| Which groupings | `core/Aggregation/Aggregation.policy.ts:114-127` `allowedGroupings`, `groupingsFor` at 155 | an array is read by its element |
| What a metric returns | `core/Aggregation/Aggregation.policy.ts:232-238` `metricResultKind` | Integer, Numeric or SameAsProperty |
| The decoded value | `core/Value/Value.behavior.ts:44-60` `sharedCodec`, `isValue` at 110-123 | one codec per scalar tag |
| Which formats | nowhere | the port has no table from a type to its formats; see section 3 |

## 1. The thirteen types, as the port's policy has them

Count is a metric of the rows, not of a property (`core/Aggregation/Aggregation.model.ts:81`, `PropertyMetricKind`
omits it at 128), so every type's group and totals row can show a count. The metric result kinds are Count and
ExactDistinct "Integer", Sum and Avg "Numeric", Min and Max "SameAsProperty" (`Aggregation.policy.ts:232-238`).

| Type | Operators allowed | Operand | Sorts | Property metrics (result) | Groupings | Value format kind that applies | Decoded JS value |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Boolean | Eq, In, IsNull | Boolean | yes | ExactDistinct (integer) | Exact | `Boolean` | `boolean` (also reads "true"/"false", `Value.model.ts:58`) |
| Byte | Eq, In, IsNull, Lt, Gt, Lte, Gte | Number | yes | Sum, Avg (numeric); Min, Max (Byte); ExactDistinct (integer) | Exact | `Number` | `number`, -128 to 127 |
| Short | as Byte | Number | yes | as Byte | Exact | `Number` | `number`, 16-bit |
| Integer | as Byte | Number | yes | as Byte | Exact | `Number` | `number`, any safe integer (P2, `Value.model.ts:217`) |
| Long | as Byte | Text or Number | yes | as Byte | Exact | `Number` | `bigint` (`Value.model.ts:293`) |
| Float | as Byte | Number | yes | as Byte | Exact | `Number` | `number`, 32-bit range |
| Double | as Byte | Number | yes | as Byte | Exact | `Number` | `number`, finite |
| Decimal | as Byte | Text or Number | yes | as Byte | Exact | `Number` | `BigDecimal` (`Value.model.ts:516`) |
| String | as Byte, plus ContainsText, StartsWith, EndsWith | Text | yes | ExactDistinct (integer) | Exact | `KnownType` only | `string` |
| Date | as Byte | Text | yes | Min, Max (Day); ExactDistinct (integer) | Exact | `Date` | `Day`, a branded `YYYY-MM-DD` string (`Value.model.ts:613`, P1) |
| Timestamp | as Byte | Text | yes | Min, Max (instant); ExactDistinct (integer) | Exact | `Timestamp` | `DateTime.Utc` (`Value.model.ts:726`) |
| Array | Contains, IsNull, plus the element's row | none of its own; the element's | no | the element's row (`metricsFor`) | the element's row (`groupingsFor`) | none (no element format in the port) | `ReadonlyArray` of the element's value |
| Struct | IsNull | none | no | ExactDistinct (integer) | none | none | a record of field values, each an `Option` when not required |

Three readings of the table that matter for building:

- **An array is read by its element, but only half the time.** `operatorsOf`, `metricsFor` and `groupingsFor` read an
  array by its element, so an array of text admits `Eq`, `ContainsText`, ExactDistinct and an exact grouping. The tag
  rows say otherwise: `allowedGroupings.Array` is `[]` (`Aggregation.policy.ts:126`) and `allowedOperators.Array` is
  `Contains, IsNull`. The experiment's `filterInputsFor` (`table/Offers.ts:93-98`) and `withinPolicy`
  (`table/Kit.ts:115-134`) read the tag rows, so the tags column gets less than `checkFilter` and `checkAggregation`
  would accept. One of the two readings has to be chosen.
- **No "is not" leaf.** The port has no not-equal; "is not" and "is none of" are `Not` over `Eq` or `In`. The
  [negation decision](../../../decisions/2026-12-04-is-not-keeps-a-row-with-a-blank.md) keeps blank rows under them.
- **Ordering keys by property name only.** `PropertyOrdering.property` is a `PropertyApiName`
  (`core/Ordering/Ordering.model.ts:66-78`), so a struct field cannot be a sort key even though the filter and
  aggregation selectors can name one (`PropertySelector` `StructField`, `core/Property/Property.model.ts:425`).

## 2. The same rows against the experiment today

Filters are the conditions the popup offers (`table/QueryEdit.rules.ts:446-458` `offered`, over the kit's filter
inputs in `kit/ExperimentKit.data.ts:11-43`). Cells are in `primitives/Cell.component.tsx`. Metrics: the kit lists
them per type, `Resolve` carries them to `ResolvedColumn.metrics` (`table/Resolve.ts:135-146`), and nothing reads them
(`rg '\.metrics'` outside tests finds only `Resolve.ts:252` and `Kit.ts`). `TableQuery` has `where`, `orderBy` and
`search` only (`table/TableQuery.ts:48-62`). **No metric is computed anywhere and no grouping exists.**

| Type | Popup offers | Gaps in filters | Cell drawn | Formats drawn | Kit lists metrics / groupings | Gaps in aggregation |
| --- | --- | --- | --- | --- | --- | --- |
| Boolean | "is" Yes/No toggle; "is not set", "is set" when not required | none of substance | `BooleanCell`: "Yes"/"No" (`cellWords`), line 37 | none; `BooleanValueFormat` not read | ExactDistinct / Exact | nothing computed; no count of true |
| Byte to Double | "is between", "is at least", "is at most"; blank ones when not required. "is any of" only if the property lists options, which numbers never do | GAP: no "is", "is not", "is less than", "is more than"; no value list from the rows; no slider | `NumberCell`: `formatWhole`, `en-US`, up to 20 decimals, line 28 | none of the 9 number formats | Sum, Avg, Min, Max / Exact | GAP: ExactDistinct missing; nothing computed |
| Long | as above | as above | `NumberCell` (bigint) | none | as above | as above; a bigint sum needs its own adder |
| Decimal | as above; unit cost (value type) offers the range only, no blank | as above | `DecimalCell`: exact digits, `en-US`, line 30; unit cost: `MoneyCell`, `en-US` USD 2 to 4 decimals (`CellFormat.rules.ts:20-25`) | currency by hand, fixed to USD and `en-US`; no format rule read | Sum, Avg, Min, Max / Exact; unit cost: Sum, Avg, Min, Max / none | GAP: ExactDistinct; nothing computed |
| String | "contains", "starts with", "ends with" unless the property lists options; "is any of", "is none of" when it does; blank ones | GAP: no "is" or "is not" on free text; no value list from the rows (R20, slice 3); no "does not contain"; no text range | `TextCell` plain; overrides: `Code` for SKU, `categoryWords` for category | none; `KnownType` not read | ExactDistinct / Exact | nothing computed |
| Date | "is on or after", "is on or before", "is between" (typed `type="date"` inputs); blank ones | GAP: no "is" (a day), no strict before/after, no relative range ("last 30 days"), no calendar | `DateCell`: as written, line 33 (decided: [a day reads as written](../../../decisions/2026-12-04-a-day-in-a-table-reads-as-written.md)) | none of the date formats | Min, Max / Exact | GAP: ExactDistinct; nothing computed |
| Timestamp | as Date | as Date, plus: a day bound against an instant needs a zone | `TimestampCell`: `when` from `packages/foundation/ui-system/ui/src/Dates.rules.ts:14`, browser locale and browser zone, medium date and short time | none; the reader's zone is not used | Min, Max / none | GAP: ExactDistinct; policy allows Exact, kit offers none (sensible without duration buckets) |
| Array | "has" one value; blank ones | GAP: no "has any of", "has all of", "has none of" (the tags facet); element operators not offered | `TagCell`: outline badges for text elements, a count of others, line 40 | none | none / none | GAP: ExactDistinct (and the element's metrics) not listed |
| Struct | blank ones | GAP: no filter on a field, though the port's selector can name one | `FieldsCell`: "Label: value · ..." muted, line 71; a day, an instant or a nested value reads "not shown" | none | none / none | GAP: ExactDistinct not listed |

Further gaps that cut across every row:

- **No cell reads a value format.** The format travels: `ValueTypeOptions.format` (`table/ValueType.ts:45`) to
  `Classified.format` (`table/Classify.rules.ts:41`, `156`) to `PropertyDefinition.valueFormatting`
  (`table/Metadata.ts:159`). No value type sets one (`kit/CatalogValueTypes.data.ts:19`, `32`), the kit's `Entry` has
  no format slot (`table/Kit.ts:52-57`), and no cell takes one.
- **The formatters ignore the person's locale.** `CellFormat.rules.ts:20` and `28` fix `en-US`; `when` uses the
  browser's. `@beep/locale`'s `Formatters` reads the reader's language and zone and is not used.
- **The quantity's unit is an override that reads the row** (`DataTable.data.ts:61`, `"3,911 BX"`). The port says the
  same thing as data: a `CustomUnit` number format whose unit is `PropertyType` `uom` (section 3).
- **Facet counts** exist nowhere; the "is any of" list is the property's declared options, unticked counts absent.

## 3. Rendering options choosable per column

### The stored choice

The port's `ValueFormat` (`core/ValueFormat/ValueFormat.model.ts:1512`) is already the right shape to store: a tagged
union, pure display, "never changes the stored value" (its doc block, line 1483). A per-column choice is
`format: Option<ValueFormat>` in the view's schema (the [core of our own](../decisions/2026-12-04-a-core-of-our-own-in-atoms.md)
holds the view in atoms and derives the URL codec from it). The order of precedence follows the three levels of
`Resolve`: the person's choice for the column, then the screen's override, then the property's `valueFormatting`
(from its value type), then the kit's default for the data type.

What is net-new is a policy the port lacks: which format kinds a type admits. Read from the rules' own descriptions,
it would be (proposed, `core/ValueFormat/ValueFormat.policy.ts`):

| Type | Format kind | Number formats | Date presets that make sense |
| --- | --- | --- | --- |
| Byte, Short, Integer, Long | `Number` | all 9 (FixedValues keys are integers, `ValueFormat.model.ts:602-626`) | |
| Float, Double, Decimal | `Number` | all but FixedValues | |
| Date | `Date` | | Date, YearAndMonth, RelativeToNow, a pattern (the time presets and IsoInstant would print a time a day lacks) |
| Timestamp | `Timestamp` | | all 7, plus a time zone |
| Boolean | `Boolean` | | |
| String | `KnownType` | | |
| Array, Struct | none in the port | | |

The policy also has to check a `PropertyType` reference: the named sibling exists in the object type and holds
String. An array's element has no format in the port; the column's format would apply to each element, which is a
choice to make.

### The 22 rules

"Locale" means the output depends on the person's language; "sibling" means a field is `PropertyOrConstant`
(`ValueFormat.model.ts:147`) and may read another property of the same row. Examples are `en-US` and the zone
America/Chicago unless said.

| Rule | Where | Fields | Locale | Sibling | Example | In `@beep/locale` today |
| --- | --- | --- | --- | --- | --- | --- |
| `Number` | 1300 | `format: NumberFormat` | via its format | via its format | wrapper | |
| `Standard` | 572 | `baseFormatOptions` (grouping, parentheses for negatives, min integer digits, min/max fraction and significant digits, notation Standard/Scientific/Engineering/Compact, rounding Ceil/Floor/RoundClosest; bounds at 319) | yes | no | 3911.25 with max 1 decimal: "3,911.3"; -42 with parentheses: "(42)"; 1234567 compact: "1.2M" | `count` is Standard with fixed options only |
| `FixedValues` | 640 | `values`: label per integer key | no (labels are fixed text) | no | 2 with `{"1": "Low", "2": "High"}`: "High" | no |
| `Currency` | 679 | `baseFormatOptions`, `style` Standard/Compact, `currencyCode` | yes | yes (`currencyCode`) | 4.58 USD: "$4.58"; 73,900,000 NOK compact: "NOK 73.9M" | `money`, USD only (`Currency` LiteralKit `["USD"]`, `Formatters.ts:28`), Standard style only, exact from `BigDecimal` |
| `StandardUnit` | 721 | `baseFormatOptions`, `unit` (an Intl unit) | yes | yes (`unit`) | 12.5 kilogram: "12.5 kg" | no |
| `CustomUnit` | 761 | `baseFormatOptions`, `unit` (free text) | number part | yes (`unit`) | 3911 with unit read from `uom` = BX: "3,911 BX" | no (today's override does it by hand) |
| `Affix` | 806 | `baseFormatOptions`, `decoration: Affix` | number part | yes (both) | 42 with prefix "#": "#42" | no |
| `Affix` (decoration) | 397 | `prefix`, `postfix`, each optional | no | yes | as above | no |
| `Duration` | 848 | `formatStyle`, `precision` Days/Hours/Minutes/Seconds/Auto, `inputUnit` Seconds/Milliseconds | HumanReadable: yes | no | 3661 seconds: see the two styles | no |
| `HumanReadable` | 445 | `showFullUnits` | yes | no | "1h 1m 1s"; full: "1 hour, 1 minute, 1 second"; precision Minutes: "1h 1m" | no |
| `Timecode` | 484 | none | no | no | "01:01:01" | no |
| `Scale` | 891 | `scaleType` Thousands/Millions/Billions, `baseFormatOptions` | yes (the suffix) | no | 3911 in thousands, 1 decimal: "3.9K" | no |
| `Ratio` | 929 | `ratioType` Percentage/PerMille/BasisPoints, `baseFormatOptions` | yes | no | 0.125: "12.5%", "125‰", "1,250 bp" | no |
| `Date` | 1374 | `format: DatetimeFormat` | via its format | no | wrapper | |
| `Timestamp` | 1336 | `format`, `displayTimezone` | via its format | via the zone | wrapper | |
| `StringFormat` | 1054 | `pattern` | month and day names: yes | no | "yyyy-MM-dd" on 2024-01-03: "2024-01-03" (the port does not say which pattern language) | no |
| `LocalizedFormat` | 1095 | `preset`, one of 7 (`ValueFormat.values.ts:528`) | yes (and a clock for RelativeToNow) | no | 2024-01-03T15:04Z: Date "Jan 3, 2024"; YearAndMonth "January 2024"; DateTime "Jan 3, 2024, 9:04 AM"; DateTimeShort "1/3/24, 9:04 AM"; Time "9:04 AM"; IsoInstant "2024-01-03T15:04:00Z"; RelativeToNow "11 months ago" | `day` (dateStyle medium, takes an instant, not a `Day`) and `moment` (medium date, short time), both in the reader's zone |
| `Static` | 1172 | `zoneId` | no | yes (`zoneId`) | zone "UTC": "Jan 3, 2024, 3:04 PM" | no |
| `User` | 1210 | none | no | no | the reader's zone: what `moment` does | `Reader.zone` (`packages/foundation/primitive/locale/src/Reader.schema.ts:24`) |
| `Boolean` | 1410 | `valueIfTrue`, `valueIfFalse` | no (fixed text) | no | true with "Lot tracked"/"No lot": "Lot tracked" | no; the experiment's "Yes"/"No" are `cellWords` |
| `KnownType` | 1448 | `knownType` UserOrGroupId/ResourceRid/ArtifactGid | no | no | a user id: that person's name | no; needs a lookup service, not a formatter |
| `Constant` | 43 | `value` | no | no | "USD" | |
| `PropertyType` | 81 | `propertyApiName` | no | is the sibling | `uom` | |

What `@beep/locale` has (`packages/foundation/primitive/locale/src/Formatters.ts:55-77`): `count`, `money` (USD,
exact), `day`, `moment`, `list`, `pluralCategory` and `order` (a collator with default options; the experiment's own
sort collator adds `sensitivity: "base"` and `numeric: true`, `table/Order.rules.ts:40`). Everything else in the table
is net-new: the digit options, notation, rounding and parentheses; FixedValues; currency beyond USD, compact or read
from a sibling; both units; affixes; durations; scale; per-mille and basis points; patterns; YearAndMonth, Time,
DateTimeShort, IsoInstant and RelativeToNow; a fixed zone; a boolean's words; known types.

Two engineering notes, neither checked by running anything:

- A `BigDecimal` keeps its exactness only through Intl's decimal-string input, as `money` and `CellFormat.rules.ts:36`
  already do. Scale and the ratios must shift the decimal point on the `BigDecimal` itself, never through a float.
- `Intl.DurationFormat` and `roundingMode` are recent additions to JavaScript; whether the Node and browsers the app
  targets have both is **not verified**.

## 4. Aggregation: totals, group rows and facets

### What the port gives

- A request: `AggregateRequest { aggregations, where, groupBy }` (`Aggregation.model.ts:800-818`), `groupBy`
  outermost first, empty for one row over everything. The [decision on groups](../decisions/2026-12-04-exact-groups-nested-with-subtotals.md)
  maps onto it directly: the totals row is `groupBy: []` over the filtered rows; group rows are `Exact` groupings.
- An exact grouping: `property`, `maxGroupCount`, and either `defaultValue` (a text label for blanks) or
  `includeNullValues` (a blank group), never both (`Aggregation.model.ts:637-650`).
- Ordering by a metric: only with at most one grouping and no blank group (`AggregationOrderingChecks`, 764-790).
  Nested groups sorted by a subtotal are therefore outside the port's request; the interpreter would sort its tree.
- A result: `AggregateResponse.data` is one flat `AggregationRow` per combination of group keys, `group` a record of
  JSON keyed by grouping, `metrics` a list of `MetricResult { name, value: Option<Json> }` (852-937), with
  `regroupMetrics` (`Aggregation.behavior.ts:239`) turning names like `quantityOnHand.Sum` into a lookup. A value is
  absent "when there was nothing to compute it from".

### What an interpreter has to add

The result is untyped JSON. A typed table needs the result type per metric and type, which the port only sketches as
Integer, Numeric and SameAsProperty:

| Type | Count, ExactDistinct | Sum | Avg | Min, Max |
| --- | --- | --- | --- | --- |
| Byte, Short, Integer | safe integer | exact: a `bigint` or `BigDecimal` (a sum of safe integers can leave the safe range) | `BigDecimal` at a stated scale, or a double: to decide | the type's own `number` |
| Long | safe integer | `bigint` | `BigDecimal` | `bigint` |
| Float, Double | safe integer | `number` (float error accepted) | `number` | `number` |
| Decimal | safe integer | `BigDecimal`, exact (`BigDecimal.sum`) | `BigDecimal`, with a rounding rule for the division | `BigDecimal` |
| Date | safe integer | not allowed | not allowed | `Day` |
| Timestamp | safe integer | not allowed | not allowed | `DateTime.Utc` |
| Boolean, String, Struct | safe integer | not allowed | not allowed | not allowed |
| Array | safe integer (of elements) | the element's | the element's | the element's |

Rules the interpreter must state, each a small product question:

- **Blanks.** Count counts rows; a property metric skips blanks (the interpreter already treats a wrong-typed value as
  blank, R30). Is a sum over only blanks "nothing" or 0? Is a blank a distinct value? The port's absent value says
  "nothing"; OSDK counts distinct non-null values.
- **Equality for distinct and exact groups** is the interpreter's `equals` per type (`table/Order.rules.ts:55-82`):
  1.5 and 1.50 are one decimal; text is exact, so "Steel" and "steel" are two values; a code groups by its stored
  value and is labelled in its owner's words.
- **An array grouped by its element** puts one row in several groups (a row tagged "fragile" and "hazmat" counts under
  both), so group counts add up to more than the rows. That clashes with "the outcomes add up" unless the screen says
  so; it is a question for Benjamin before tags are groupable.
- **Subtotals per level.** The port returns leaf combinations only. Either the interpreter builds the tree and totals
  each level itself, or it issues one request per prefix of `groupBy`. Building the tree over held rows is simpler.
- **A totals row per column** holds one chosen metric per column (the decision says "the calculation chosen for that
  column in the totals row"). That choice is view state, like the format; its menu is `metricsFor(type)` plus Count.

### Facet shapes

| Facet | From the port | For |
| --- | --- | --- |
| Values with counts | an `Exact` grouping of the column with `Count`, over `where` minus the facet's own leaf ([a facet counts the rows the other filters leave](../../../decisions/2026-12-04-a-facet-counts-the-rows-the-other-filters-leave.md)), `includeNullValues` for a "Not set" entry | Boolean, String (listed options or values found), a code, numbers with few values, Array by element (the tags facet) |
| Bounds | `Min` and `Max` over the same `where` | the slider (numbers) and the calendar's range (Date, Timestamp); today's slider reads declared `meta.min`/`meta.max` first, then the rows (`packages/foundation/ui-system/ui/src/components/data-table/data-table-slider-filter.tsx:78-85`); the port's declared counterpart is a value type's `Range` constraint (`core/ValueType/ValueType.model.ts:710`) |
| Declared values | a value type's `Enum` constraint (`core/ValueType/ValueType.model.ts:802`) or the property's `options` | the facet list before any row is counted |
| Histogram | `FixedWidth` or `Ranges` (numbers), `Ranges` or `Duration` (dates) with `Count` | a distribution under the slider or the calendar. **All three groupings were cut**, and the groups decision defers bucketed grouping |
| Distinct count | `ExactDistinct` | "12 values" beside a facet's heading |

## 5. What the prune cut that this needs back

All from commit `50e733a00`, under `scratchpad/experiments/data-table/core/`.

| Cut | File in `50e733a00` | Why it is needed |
| --- | --- | --- |
| `approximatePercentile` metric (`percentile: Finite`, result numeric) and `approximateDistinct` | `Aggregation/Aggregation.model.ts` (lines 223-240, 650, 741-770); `Aggregation/Aggregation.policy.ts` lines 39-51, 336-345 | "aggregation and more": a median or 90th percentile in a totals row is the one numeric metric the kept set lacks. Over held rows the interpreter computes it exactly; the name "approximate" is the platform's |
| `fixedWidth` (`width > 0`), `ranges` (`[start, end)` buckets), `duration` (`value`, `unit`, whole calendar steps) groupings | `Aggregation/Aggregation.model.ts` lines 906-912, 1070-1200 | histograms for facets, a date grouped by month, a number by range. Held back by the groups decision until a screen needs it |
| `allowedGroupings` rows `numericGroupings` = exact, fixedWidth, ranges and `temporalGroupings` = exact, ranges, duration; `durationUnits` per type (Date: days to quarters; Timestamp: milliseconds to quarters); `DurationUnitNotAllowed` | `Aggregation/Aggregation.policy.ts` lines 138-249, 351-356 | the policy half of the groupings above |
| `TimeUnit` | `TimeSeries/TimeSeries.model.ts` lines 228-240 | the unit of a duration grouping; also a relative date range |
| `AccuracyRequirement`, `AggregationAccuracy` | `Aggregation/Aggregation.model.ts` lines 125-190, 1416, 1566 | only if a server ever answers approximately; not needed over held rows |
| `relativeDateRange` (`RelativeDateRange`, `RelativePoint` with `value` and `timeUnit`, a zone for midnight) for Date and Timestamp | `Filter/Filter.model.ts` lines 513-640, 1515-1560; `Filter/Filter.policy.ts` lines 310, 446 | "in the last 30 days", "this month": a date filter today's calendar lacks and Signalt-style tables offer |
| Text leaves `containsAnyTerm`, `containsAllTerms`, `containsAllTermsInOrder`, `wildcard`, `regex`, `interval` | `Filter/Filter.model.ts` lines 1237-1510; `Filter/Filter.policy.ts` line 257 | not needed now: the three leaves added in slice 2 cover the popup; "any of these words" is the one a person might ask for |
| `Visibility` (Normal, Prominent, Hidden) on a property | `Metadata/Metadata.values.ts` line 128; `Property/Property.model.ts` line 810 | the default of view options: which columns start hidden |
| `typeClasses` (`TypeClass { kind, name }`, free rendering hints) | `Property/Property.model.ts` lines 285-295, 822 | a place for a hint such as a monospaced code or a pill, as data instead of an override |
| `ArrayReducer` (pick one element by ascending or descending order, nulls last, optionally by a struct field) | `Property/Property.model.ts` lines 90-140, 179 | makes a list sortable and gives it a Min/Max-like representative; today `orderable.Array` is false |
| `StructMainValue` (`mainValueType`, `fields`) | `Property/Property.model.ts` lines 260-320 | the value that stands for a group of fields: makes a struct sortable, filterable and printable as one value |

Nothing in `ValueFormat` was cut: the 22 rules and their literal domains match `50e733a00` except that the wire
spellings (`"DATE_FORMAT_DATE"` to `"dateFormatDate"` through a `MappedLiteralKit`) became the plain PascalCase
literals. If the stored choice is ever read from a server that speaks the platform's spelling, that mapping returns.

## Not checked

- Nothing was run: no test, no type-check, no browser. Every example output in section 3 is what Intl is expected to
  print in `en-US`, not a printed result.
- Today's `data-table` components were read only for their filter variants, operators and slider bounds, not
  compared feature by feature with this matrix.
- The original port's `Query`, `ObjectSet` and `DerivedProperty` folders were not read; derived properties may hold
  more aggregation (a property computed from linked objects) that this report does not cover.
