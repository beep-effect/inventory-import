---
type: Research
title: Effect temporal API inventory
description: Source-indexed reference for the canonical time audit.
---

# Effect temporal API inventory

Reference commit `fcf6af9b603cecf2fda13917e5f697b754bb9824`. Both manifests report Effect 4.2.0. Locations below refer to the reference checkout. The installed name column was checked independently in the application dependency.

## How to audit a boundary

- Start from its physical unit. Milliseconds since the Unix epoch decode with `S.DateTimeUtcFromMillis`. The installed schema has no `DateTimeUtcFromNumber`. Epoch seconds and calendar-day ordinals require explicit unit conversion. An ordinal of 1 represents January 2, 1970.
- Choose a codec for the actual transport, then operate on its decoded type. An already constructed UTC value uses `S.DateTimeUtc`. ISO text, native dates and HTTP dates have distinct codecs. Validate the protocol grammar and precision separately where the input contract is stricter than the codec.
- Model elapsed time with `Duration.Duration`. Check finiteness, sign and precision required by the protocol. Bigint nanos cannot go directly into JSON. Encode only at the consumer that requires primitives.
- Use `DateTime.now` for an injectable clock. Compare instants with the DateTime order, use `distance` for differences, and add or subtract durations explicitly. Calendar arithmetic has zone and DST semantics. Record where a timezone or a civil date owns the meaning.
- For each finding, identify path, symbol, semantic kind, encoded unit, decoded type, caller, writer, existing data and regression test. Include the prover and generated contracts when a model schema changes.

## Declarations

Distinct rows identify the schema interface and runtime codec. Entries marked private are implementation details and cannot be imported. Namespace entries include nested types. Line numbers lead to overloads and full member definitions. The Schema table includes the requested ranges and the additional public duration codecs used by the audit.

### DateTime

| Reference line | Declaration | Kind | Role | Installed |
| ---: | --- | --- | --- | --- |
| 28 | `TypeId` | private value | Internal type identifier | yes |
| 29 | `TimeZoneTypeId` | private value | Internal type identifier | yes |
| 39 | `DateTime` | typealias | A `DateTime` represents a point in time. It can optionally have a time zone associated with it. | yes |
| 53 | `Utc` | interface | Represents a `DateTime` stored as an absolute UTC instant with no associated time zone. Members: `_tag`, `epochMilliseconds`, `partsUtc`. | yes |
| 72 | `Zoned` | interface | Represents a `DateTime` with an associated `TimeZone`. Members: `_tag`, `epochMilliseconds`, `zone`, `adjustedEpochMilliseconds`, `partsAdjusted`, `partsUtc`. | yes |
| 88 | `DateTime` | module | Companion namespace containing the public helper types used by `DateTime` constructors, parts APIs, formatting, and date/time arithmetic. | yes |
| 102 | `DateTime.Input` | typealias | Input accepted by `DateTime.make`, `DateTime.makeUnsafe`, and the zoned constructors. | yes |
| 115 | `DateTime.PreserveZone` | typealias | Type-level helper used by constructors to preserve a zoned input. | yes |
| 129 | `DateTime.Unit` | typealias | Date and time unit name accepted by `DateTime` rounding and arithmetic APIs. | yes |
| 138 | `DateTime.UnitSingular` | typealias | Singular date and time unit names used by rounding APIs such as `DateTime.startOf`, `DateTime.endOf`, and `DateTime.nearest`. | yes |
| 155 | `DateTime.UnitPlural` | typealias | Plural date and time unit names used by `DateTime.PartsForMath` for amount-based arithmetic. | yes |
| 177 | `DateTime.PartsWithWeekday` | interface | Calendar and time components of a `DateTime`, including the weekday. Members: `millisecond`, `second`, `minute`, `hour`, `day`, `weekDay`, `month`, `year`. | yes |
| 198 | `DateTime.Parts` | interface | Calendar and time components of a `DateTime`, without weekday information. Members: `millisecond`, `second`, `minute`, `hour`, `day`, `month`, `year`. | yes |
| 218 | `DateTime.PartsForMath` | interface | Plural amount fields accepted by `DateTime.add` and `DateTime.subtract`. Members: `milliseconds`, `seconds`, `minutes`, `hours`, `days`, `weeks`, `months`, `years`. | yes |
| 236 | `DateTime.Instant` | interface | Object input representing an absolute instant as milliseconds since the Unix epoch. Members: `epochMilliseconds`. | yes |
| 251 | `DateTime.InstantWithZone` | interface | Object input representing an absolute instant plus a time zone identifier. Members: `timeZoneId`, `epochMilliseconds`. | yes |
| 267 | `DateTime.Proto` | interface | Shared protocol implemented by all `DateTime` values. Members: `[TypeId]`. | yes |
| 283 | `TimeZone` | typealias | Represents a time zone used by `DateTime.Zoned`. | yes |
| 292 | `TimeZone` | module | Companion namespace containing the public variant and protocol types for `TimeZone`. | yes |
| 303 | `TimeZone.Proto` | interface | Shared protocol implemented by all `TimeZone` values. Members: `[TimeZoneTypeId]`. | yes |
| 318 | `TimeZone.Offset` | interface | Fixed-offset time zone. Members: `_tag`, `offset`. | yes |
| 349 | `TimeZone.Named` | interface | Named IANA time zone. Members: `_tag`, `id`, `resolvedId`, `format`. | yes |
| 428 | `Disambiguation` | typealias | A `Disambiguation` is used to resolve ambiguities when a `DateTime` is ambiguous, such as during a daylight saving time transition. | yes |
| 448 | `isDateTime` | value | Checks whether a value is a `DateTime`. | yes |
| 465 | `isTimeZone` | value | Checks whether a value is a `TimeZone`. | yes |
| 482 | `isTimeZoneOffset` | value | Checks whether a value is an offset-based `TimeZone`. | yes |
| 499 | `isTimeZoneNamed` | value | Checks whether a value is a named `TimeZone` (IANA time zone). | yes |
| 516 | `isUtc` | value | Checks whether a `DateTime` is a UTC `DateTime` (no time zone information). | yes |
| 533 | `isZoned` | value | Checks whether a `DateTime` is a zoned `DateTime` (has time zone information). | yes |
| 564 | `Equivalence` | value | Provides an `Equivalence` for comparing two `DateTime` values for equality. | yes |
| 592 | `Order` | value | Provides an `Order` for comparing and sorting `DateTime` values. | yes |
| 619 | `clamp` | value | Returns a `DateTime` constrained between a minimum and maximum value. | yes |
| 652 | `fromDateUnsafe` | value | Create a `DateTime` from a `Date`. | yes |
| 689 | `makeUnsafe` | value | Create a `DateTime` from supported input values. | yes |
| 706 | `fromEpochSeconds` | value | Creates a `DateTime.Utc` from the number of seconds since the Unix epoch. | yes |
| 745 | `makeZonedUnsafe` | value | Create a `DateTime.Zoned` using `DateTime.makeUnsafe` and a time zone. | yes |
| 788 | `makeZoned` | value | Creates a `DateTime.Zoned` safely from an input and a time zone. | yes |
| 833 | `make` | value | Creates a `DateTime` safely from supported input values. | yes |
| 862 | `makeZonedFromString` | value | Parses an ISO zoned date-time string into a `DateTime.Zoned` safely. | yes |
| 880 | `now` | value | Gets the current time using the `Clock` service and converts it to a `DateTime`. | yes |
| 899 | `nowAsDate` | value | Gets the current time from the `Clock` service and returns it as a JavaScript `Date`. | yes |
| 926 | `nowUnsafe` | value | Gets the current time using `Date.now`. | yes |
| 962 | `toUtc` | value | Converts a `DateTime` to a UTC `DateTime`. | yes |
| 982 | `setZone` | value | Sets the time zone of a `DateTime`, returning a new `DateTime.Zoned`. | yes |
| 1015 | `setZoneOffset` | value | Adds a fixed offset time zone to a `DateTime`. | yes |
| 1056 | `zoneMakeNamedUnsafe` | value | Attempts to create a named time zone from an IANA time zone identifier. | yes |
| 1084 | `zoneMakeOffset` | value | Create a fixed offset time zone. | yes |
| 1108 | `zoneMakeNamed` | value | Creates a named time zone safely from an IANA time zone identifier. | yes |
| 1141 | `zoneMakeNamedEffect` | value | Creates a named time zone effectfully from an IANA time zone identifier. | yes |
| 1164 | `zoneMakeLocal` | value | Create a named time zone from the system's local time zone. | yes |
| 1187 | `zoneFromString` | value | Tries to parse a `TimeZone` from a string safely. | yes |
| 1210 | `zoneToString` | value | Formats a `TimeZone` as a string. | yes |
| 1231 | `setZoneNamed` | value | Sets the time zone of a `DateTime` safely from an IANA time zone identifier. If the time zone is invalid, `None` will be returned. | yes |
| 1261 | `setZoneNamedUnsafe` | value | Sets the time zone of a `DateTime` from an IANA time zone identifier. If the time zone is invalid, an `IllegalArgumentError` will be thrown. | yes |
| 1301 | `distance` | value | Computes the difference between two `DateTime` values, returning a `Duration` representing the amount of time between them. | yes |
| 1324 | `min` | value | Returns the earlier of two `DateTime` values. | yes |
| 1347 | `max` | value | Returns the later of two `DateTime` values. | yes |
| 1371 | `isGreaterThan` | value | Checks whether the first `DateTime` is after the second `DateTime`. | yes |
| 1397 | `isGreaterThanOrEqualTo` | value | Checks whether the first `DateTime` is after or equal to the second `DateTime`. | yes |
| 1421 | `isLessThan` | value | Checks whether the first `DateTime` is before the second `DateTime`. | yes |
| 1447 | `isLessThanOrEqualTo` | value | Checks whether the first `DateTime` is before or equal to the second `DateTime`. | yes |
| 1471 | `between` | value | Checks whether a `DateTime` is between two other `DateTime` values (inclusive). | yes |
| 1497 | `isFuture` | value | Checks effectfully if a `DateTime` is in the future compared to the current time. | yes |
| 1524 | `isFutureUnsafe` | value | Checks synchronously if a `DateTime` is in the future compared to the current time. | yes |
| 1547 | `isPast` | value | Checks effectfully if a `DateTime` is in the past compared to the current time. | yes |
| 1574 | `isPastUnsafe` | value | Checks synchronously if a `DateTime` is in the past compared to the current time. | yes |
| 1603 | `toDateUtc` | value | Gets the UTC `Date` of a `DateTime`. | yes |
| 1634 | `toDate` | value | Converts a `DateTime` to a `Date`, applying the time zone first. | yes |
| 1660 | `zonedOffset` | value | Computes the time zone offset of a `DateTime.Zoned` in milliseconds. | yes |
| 1685 | `zonedOffsetIso` | value | Formats the time zone offset of a `DateTime.Zoned` as an ISO string. | yes |
| 1707 | `toEpochMillis` | value | Gets the milliseconds since the Unix epoch of a `DateTime`. | yes |
| 1730 | `toEpochSeconds` | value | Converts a `DateTime` to the number of seconds since the Unix epoch. | yes |
| 1755 | `removeTime` | value | Removes the time aspect of a `DateTime`, first adjusting for the time zone. It will return a `DateTime.Utc` only containing the date. | yes |
| 1783 | `toParts` | value | Gets the time-zone-adjusted parts of a `DateTime` as an object. | yes |
| 1809 | `toPartsUtc` | value | Gets the UTC parts of a `DateTime` as an object. | yes |
| 1831 | `getPartUtc` | value | Gets one UTC part of a `DateTime` as a number. | yes |
| 1858 | `getPart` | value | Gets one time-zone-adjusted part of a `DateTime` as a number. | yes |
| 1889 | `setParts` | value | Sets time-zone-adjusted parts on a `DateTime`. | yes |
| 1919 | `setPartsUtc` | value | Sets UTC parts on a `DateTime`. | yes |
| 1956 | `CurrentTimeZone` | class | Context service that supplies the ambient `TimeZone` for APIs that work in the current zone, such as `DateTime.setZoneCurrent` and `DateTime.nowInCurrentZone`. | yes |
| 1979 | `setZoneCurrent` | value | Sets the time zone of a `DateTime` to the current time zone, which is determined by the `CurrentTimeZone` service. | yes |
| 2002 | `withCurrentZone` | value | Provides the `CurrentTimeZone` to an effect. | yes |
| 2025 | `withCurrentZoneLocal` | value | Provides the `CurrentTimeZone` to an effect, using the system's local time zone. | yes |
| 2049 | `withCurrentZoneOffset` | value | Provides the `CurrentTimeZone` to an effect, using an offset. | yes |
| 2083 | `withCurrentZoneNamed` | value | Provides the `CurrentTimeZone` to an effect using an IANA time zone identifier. | yes |
| 2117 | `nowInCurrentZone` | value | Gets the current time as a `DateTime.Zoned`, using the `CurrentTimeZone`. | yes |
| 2155 | `mutate` | value | Modifies a `DateTime` with a mutable local `Date` copy. | yes |
| 2199 | `mutateUtc` | value | Modifies a `DateTime` with a mutable UTC `Date` copy. | yes |
| 2224 | `mapEpochMillis` | value | Transforms a `DateTime` by applying a function to the number of milliseconds since the Unix epoch. | yes |
| 2254 | `withDate` | value | Applies a function to a JavaScript `Date` representing the `DateTime` and returns the function's result. | yes |
| 2283 | `withDateUtc` | value | Applies a function to a JavaScript `Date` representing the `DateTime`'s UTC instant and returns the function's result. | yes |
| 2319 | `match` | value | Pattern match on a `DateTime` to handle `Utc` and `Zoned` cases differently. | yes |
| 2371 | `addDuration` | value | Adds the given `Duration` to a `DateTime`. | yes |
| 2394 | `subtractDuration` | value | Subtracts the given `Duration` from a `DateTime`. | yes |
| 2422 | `add` | value | Adds the given `amount` of `unit` to a `DateTime`. | yes |
| 2445 | `subtract` | value | Subtracts the given `amount` of `unit` from a `DateTime`. | yes |
| 2473 | `startOf` | value | Converts a `DateTime` to the start of the given `part`. | yes |
| 2508 | `endOf` | value | Converts a `DateTime` to the end of the given `part`. | yes |
| 2543 | `nearest` | value | Converts a `DateTime` to the nearest given `part`. | yes |
| 2591 | `format` | value | Formats a `DateTime` with `Intl.DateTimeFormat`. | yes |
| 2634 | `formatLocal` | value | Formats a `DateTime` with `Intl.DateTimeFormat` using the system local time zone and locale. | yes |
| 2683 | `formatUtc` | value | Formats a `DateTime` with `Intl.DateTimeFormat` using the UTC time zone. | yes |
| 2741 | `formatIntl` | value | Formats a `DateTime` as a string using the `Intl.DateTimeFormat` API. | yes |
| 2770 | `formatIso` | value | Formats a `DateTime` as a UTC ISO string. | yes |
| 2797 | `formatIsoDate` | value | Formats a `DateTime` as a time zone adjusted ISO date string. | yes |
| 2824 | `formatIsoDateUtc` | value | Formats a `DateTime` as a UTC ISO date string. | yes |
| 2852 | `formatIsoOffset` | value | Formats a `DateTime.Zoned` as an ISO string with an offset. | yes |
| 2885 | `formatIsoZoned` | value | Formats a `DateTime.Zoned` as a string. | yes |
| 2915 | `layerCurrentZone` | value | Create a Layer from the given time zone. | yes |
| 2946 | `layerCurrentZoneOffset` | value | Create a Layer from the given time zone offset. | yes |
| 2976 | `layerCurrentZoneNamed` | value | Create a Layer from the given IANA time zone identifier. | yes |
| 3007 | `layerCurrentZoneLocal` | value | Create a Layer from the system's local time zone. | yes |

### Duration

| Reference line | Declaration | Kind | Role | Installed |
| ---: | --- | --- | --- | --- |
| 27 | `TypeId` | private value | Duration parsing, representation or arithmetic implementation | yes |
| 29 | `bigint0` | private value | Exact arithmetic constant | yes |
| 30 | `bigint1` | private value | Exact arithmetic constant | yes |
| 31 | `bigint2` | private value | Exact arithmetic constant | yes |
| 32 | `bigint10` | private value | Exact arithmetic constant | yes |
| 33 | `bigint24` | private value | Exact arithmetic constant | yes |
| 34 | `bigint60` | private value | Exact arithmetic constant | yes |
| 35 | `bigint1e3` | private value | Exact arithmetic constant | yes |
| 36 | `bigint1e6` | private value | Exact arithmetic constant | yes |
| 37 | `bigint1e9` | private value | Exact arithmetic constant | yes |
| 38 | `bigintNanosPerMinute` | private value | Exact arithmetic constant | yes |
| 39 | `bigintNanosPerHour` | private value | Exact arithmetic constant | yes |
| 40 | `bigintNanosPerDay` | private value | Exact arithmetic constant | yes |
| 41 | `bigintNanosPerWeek` | private value | Exact arithmetic constant | yes |
| 43 | `roundTiesAwayFromZero` | private value | Duration parsing, representation or arithmetic implementation | yes |
| 45 | `roundMillisToNanos` | private value | Duration parsing, representation or arithmetic implementation | yes |
| 48 | `fromNanosNumber` | private value | Duration parsing, representation or arithmetic implementation | yes |
| 50 | `nanosToUnit` | private value | Duration parsing, representation or arithmetic implementation | yes |
| 58 | `parseNanos` | private value | Duration parsing, representation or arithmetic implementation | yes |
| 71 | `divideTiesAwayFromZero` | private value | Duration parsing, representation or arithmetic implementation | yes |
| 77 | `fromMillisString` | private value | Duration parsing, representation or arithmetic implementation | yes |
| 85 | `nanosToHrTime` | private value | Duration parsing, representation or arithmetic implementation | yes |
| 112 | `Duration` | interface | Represents a span of time with high precision, supporting operations from nanoseconds to weeks. Members: `[TypeId]`, `value`. | yes |
| 139 | `DurationValue` | typealias | Tagged representation of a `Duration` value. | yes |
| 159 | `Unit` | typealias | Valid time units that can be used in duration string representations. | yes |
| 203 | `Input` | typealias | Valid input types that can be converted to a Duration. | yes |
| 235 | `DurationObject` | interface | An object with optional duration components that can be combined to create a Duration. All fields are optional and additive. Members: `weeks`, `days`, `hours`, `minutes`, `seconds`, `milliseconds`, `microseconds`, `nanoseconds`. | yes |
| 246 | `DURATION_REGEXP` | private value | Duration parsing, representation or arithmetic implementation | yes |
| 275 | `fromInputUnsafe` | value | Decodes a `Duration.Input` into a `Duration`. | yes |
| 363 | `isIntegerOrUnset` | private value | Duration parsing, representation or arithmetic implementation | yes |
| 366 | `sumObjectNanos` | private value | Duration parsing, representation or arithmetic implementation | yes |
| 384 | `invalid` | private value | Duration parsing, representation or arithmetic implementation | yes |
| 405 | `fromInput` | value | Decodes a `Input` value into a `Duration` safely, returning `Option.none()` if decoding fails. | yes |
| 409 | `zeroDurationValue` | private value | DurationValue | yes |
| 410 | `infinityDurationValue` | private value | DurationValue | yes |
| 411 | `negativeInfinityDurationValue` | private value | DurationValue | yes |
| 413 | `DurationProto` | private value | Omit<Duration, "value"> | yes |
| 462 | `make` | private value | Duration parsing, representation or arithmetic implementation | yes |
| 498 | `isDuration` | value | Checks whether a value is a Duration. | yes |
| 516 | `isFinite` | value | Checks whether a Duration is finite (not infinite). | yes |
| 535 | `isZero` | value | Checks whether a Duration is zero. | yes |
| 564 | `isNegative` | value | Returns `true` if the duration is negative (strictly less than zero). | yes |
| 594 | `isPositive` | value | Returns `true` if the duration is positive (strictly greater than zero). | yes |
| 623 | `abs` | value | Returns the absolute value of the duration. | yes |
| 651 | `negate` | value | Returns the negated duration. | yes |
| 679 | `zero` | value | A Duration representing zero time. | yes |
| 696 | `infinity` | value | A Duration representing infinite time. | yes |
| 713 | `negativeInfinity` | value | A Duration representing negative infinite time. | yes |
| 730 | `nanos` | value | Creates a Duration from nanoseconds. | yes |
| 747 | `micros` | value | Creates a Duration from microseconds. | yes |
| 764 | `millis` | value | Creates a Duration from milliseconds. | yes |
| 781 | `seconds` | value | Creates a Duration from seconds. | yes |
| 798 | `minutes` | value | Creates a Duration from minutes. | yes |
| 815 | `hours` | value | Creates a Duration from hours. | yes |
| 832 | `days` | value | Creates a Duration from days. | yes |
| 849 | `weeks` | value | Creates a Duration from weeks. | yes |
| 867 | `toMicros` | value | Converts a Duration to microseconds. | yes |
| 891 | `toMillis` | value | Converts a Duration to milliseconds. | yes |
| 915 | `toSeconds` | value | Converts a Duration to seconds. | yes |
| 939 | `toMinutes` | value | Converts a Duration to minutes. | yes |
| 963 | `toHours` | value | Converts a Duration to hours. | yes |
| 987 | `toDays` | value | Converts a Duration to days. | yes |
| 1011 | `toWeeks` | value | Converts a Duration to weeks. | yes |
| 1051 | `toNanosUnsafe` | value | Gets the duration in nanoseconds as a bigint. | yes |
| 1084 | `toNanos` | value | Gets the duration in nanoseconds safely as an `Option<bigint>`. | yes |
| 1101 | `toHrTime` | value | Converts a Duration to high-resolution time format [seconds, nanoseconds]. | yes |
| 1140 | `match` | value | Pattern matches on the representation of a `Duration`. | yes |
| 1198 | `matchPair` | value | Pattern matches on two `Duration`s, providing handlers that receive both values. | yes |
| 1262 | `Order` | value | Provides an `Order` instance for comparing `Duration` values. | yes |
| 1314 | `between` | value | Returns `true` if a `Duration` is greater than or equal to `minimum` and less than or equal to `maximum`, according to `Duration.Order`. | yes |
| 1334 | `Equivalence` | value | Provides an `Equivalence` instance for comparing `Duration` values. | yes |
| 1356 | `min` | value | Returns the smaller of two Durations. | yes |
| 1376 | `max` | value | Returns the larger of two Durations. | yes |
| 1399 | `clamp` | value | Returns a `Duration` constrained between a minimum and maximum value. | yes |
| 1426 | `divide` | value | Divides a `Duration` by a finite, non-zero number safely. | yes |
| 1479 | `divideUnsafe` | value | Divides a `Duration` by a number using fallback rules instead of returning an `Option`. | yes |
| 1530 | `times` | value | Returns a `Duration` multiplied by a number. | yes |
| 1585 | `subtract` | value | Subtracts one Duration from another. The result can be negative. | yes |
| 1629 | `sum` | value | Adds two Durations together. | yes |
| 1666 | `isLessThan` | value | Checks whether the first Duration is less than the second. | yes |
| 1689 | `isLessThanOrEqualTo` | value | Checks whether the first Duration is less than or equal to the second. | yes |
| 1709 | `isGreaterThan` | value | Checks whether the first Duration is greater than the second. | yes |
| 1732 | `isGreaterThanOrEqualTo` | value | Checks whether the first Duration is greater than or equal to the second. | yes |
| 1752 | `equals` | value | Checks whether two Durations are equal. | yes |
| 1789 | `parts` | value | Decomposes a `Duration` into normalized signed components. | yes |
| 1854 | `format` | value | Converts a `Duration` to a human readable string. | yes |
| 1924 | `formatIso` | value | Formats a `Duration` as an ISO 8601 duration string. | yes |
| 1951 | `DURATION_ISO_REGEXP` | private value | Duration parsing, representation or arithmetic implementation | yes |
| 1955 | `parseIsoComponent` | private value | Duration parsing, representation or arithmetic implementation | yes |
| 1991 | `fromIso` | value | Parses an ISO 8601 duration string into a `Duration`. | yes |
| 2033 | `ReducerSum` | value | Reducer for summing `Duration`s. | yes |
| 2049 | `CombinerMax` | value | Combiner that returns the maximum `Duration`. | yes |
| 2065 | `CombinerMin` | value | Combiner that returns the minimum `Duration`. | yes |

### Schema

| Reference line | Declaration | Kind | Role | Installed |
| ---: | --- | --- | --- | --- |
| 9659 | `Date` | interface | Type-level representation of Date. Members: `"Rebuild"`. | yes |
| 9663 | `DateString` | private value | Internal codec construction | yes |
| 9693 | `Date` | value | Schema for valid JavaScript `Date` objects. | yes |
| 9715 | `DateFromString` | interface | Type-level representation of DateFromString. Members: `"Rebuild"`. | yes |
| 9744 | `DateFromString` | value | Schema that decodes a string into a JavaScript `Date`. | yes |
| 9752 | `DateFromMillis` | interface | Type-level representation of DateFromMillis. Members: `"Rebuild"`. | yes |
| 9784 | `DateFromMillis` | value | Schema that decodes epoch milliseconds into a JavaScript `Date`. | yes |
| 11488 | `dateTimeUtcFromInput` | private function | SchemaGetter.Getter<DateTime.Utc, E> | yes |
| 11499 | `timeZoneOffsetFromNumber` | private value | SchemaTransformation.Transformation<DateTime.TimeZone.Offset, number> | yes |
| 11504 | `timeZoneNamedFromString` | private value | SchemaTransformation.Transformation<DateTime.TimeZone.Named, string> | yes |
| 11521 | `timeZoneFromString` | private value | SchemaTransformation.Transformation<DateTime.TimeZone, string> | yes |
| 11538 | `dateTimeUtcFromString` | private value | SchemaTransformation.Transformation<DateTime.Utc, string> | yes |
| 11555 | `dateTimeZonedFromString` | private value | SchemaTransformation.Transformation<DateTime.Zoned, string> | yes |
| 11572 | `arbitraryMinimumDateTimestamp` | private value | Internal codec construction | yes |
| 11573 | `arbitraryMaximumDateTimestamp` | private value | Internal codec construction | yes |
| 11574 | `arbitraryMinimumZonedDateTimeTimestamp` | private value | Internal codec construction | yes |
| 11575 | `arbitraryMaximumZonedDateTimeTimestamp` | private value | Internal codec construction | yes |
| 11576 | `arbitraryMinimumTimeZoneOffset` | private value | Internal codec construction | yes |
| 11577 | `arbitraryMaximumTimeZoneOffset` | private value | Internal codec construction | yes |
| 11578 | `arbitraryNamedTimeZones` | private value | Internal codec construction | yes |
| 11585 | `dateTimeArbitraryBounds` | private function | readonly [minimum: number, maximum: number] | yes |
| 11604 | `dateTimeArbitraryInteger` | private function | Codec<number> | yes |
| 11607 | `timeZoneArbitrarySchema` | private function | Codec<number ∣ string> | yes |
| 11620 | `DateTimeUtc` | interface | Type-level representation of DateTimeUtc. Members: `"Rebuild"`. | yes |
| 11645 | `DateTimeUtc` | value | Schema for `DateTime.Utc` values. | yes |
| 11679 | `DateTimeUtcFromDate` | interface | Type-level representation of DateTimeUtcFromDate. Members: `"Rebuild"`. | yes |
| 11707 | `DateTimeUtcFromDate` | value | Schema that decodes a `Date` into a `DateTime.Utc`. | yes |
| 11720 | `DateTimeUtcFromString` | interface | Type-level representation of DateTimeUtcFromString. Members: `"Rebuild"`. | yes |
| 11745 | `DateTimeUtcFromString` | value | Schema that decodes a date-time string into a `DateTime.Utc`. | yes |
| 11753 | `dateTimeUtcFromHttpDate` | private value | SchemaTransformation.Transformation<DateTime.Utc, string> | yes |
| 11776 | `DateTimeUtcFromHttpDate` | interface | Type-level representation of DateTimeUtcFromHttpDate. Members: `"Rebuild"`. | yes |
| 11804 | `DateTimeUtcFromHttpDate` | value | Schema for HTTP date header values, such as `Date`, `Last-Modified` and `Expires`, decoded as `DateTime.Utc`. | yes |
| 11819 | `DateTimeUtcFromMillis` | interface | Type-level representation of DateTimeUtcFromMillis. Members: `"Rebuild"`. | yes |
| 11841 | `DateTimeUtcFromMillis` | value | Schema that decodes a number into a `DateTime.Utc`. | yes |
| 11854 | `TimeZoneOffset` | interface | Type-level representation of TimeZoneOffset. Members: `"Rebuild"`. | yes |
| 11870 | `TimeZoneOffset` | value | Schema for `DateTime.TimeZone.Offset` values. | yes |
| 11893 | `TimeZoneNamed` | interface | Type-level representation of TimeZoneNamed. Members: `"Rebuild"`. | yes |
| 11896 | `TimeZoneNamedString` | private value | Internal codec construction | yes |
| 11910 | `TimeZoneNamed` | value | Schema for `DateTime.TimeZone.Named` values. | yes |
| 11938 | `TimeZoneNamedFromString` | interface | Type-level representation of TimeZoneNamedFromString. Members: `"Rebuild"`. | yes |
| 11956 | `TimeZoneNamedFromString` | value | Schema that parses an IANA time zone identifier string into a `DateTime.TimeZone.Named`. | yes |
| 11966 | `TimeZone` | interface | Type-level representation of TimeZone. Members: `"Rebuild"`. | yes |
| 11969 | `TimeZoneString` | private value | Internal codec construction | yes |
| 11986 | `TimeZone` | value | Schema for `DateTime.TimeZone` values. | yes |
| 12016 | `TimeZoneFromString` | interface | Type-level representation of TimeZoneFromString. Members: `"Rebuild"`. | yes |
| 12034 | `TimeZoneFromString` | value | Schema that parses a time zone string into a `DateTime.TimeZone`. | yes |
| 12044 | `DateTimeZoned` | interface | Type-level representation of DateTimeZoned. Members: `"Rebuild"`. | yes |
| 12047 | `DateTimeZonedString` | private value | Internal codec construction | yes |
| 12066 | `DateTimeZoned` | value | Schema for `DateTime.Zoned` values. | yes |
| 12106 | `DateTimeZonedFromString` | interface | Type-level representation of DateTimeZonedFromString. Members: `"Rebuild"`. | yes |
| 12124 | `DateTimeZonedFromString` | value | Schema that parses a zoned DateTime string into a `DateTime.Zoned`. | yes |
| 12128 | `netAddressFromString` | private value | Internal codec construction | yes |
| 13780 | `Duration` | interface | Type-level representation of Duration. Members: `"Rebuild"`. | yes |
| 13804 | `Duration` | value | Schema for `Duration` values. | yes |
| 13857 | `DurationFromString` | interface | Type-level representation of DurationFromString. Members: `"Rebuild"`. | yes |
| 13876 | `DurationFromString` | value | Schema that parses a string into a `Duration`. | yes |
| 13886 | `DurationFromNanos` | interface | Type-level representation of DurationFromNanos. Members: `"Rebuild"`. | yes |
| 13907 | `DurationFromNanos` | value | Schema that decodes a `bigint` into a `Duration`, treating the bigint as nanoseconds. | yes |
| 13917 | `DurationFromMillis` | interface | Type-level representation of DurationFromMillis. Members: `"Rebuild"`. | yes |
| 13940 | `DurationFromMillis` | value | Schema that decodes a number into a `Duration`, treating the number as milliseconds. | yes |
| 13950 | `DurationFromIsoString` | interface | Type-level representation of DurationFromIsoString. Members: `"Rebuild"`. | yes |
| 13974 | `DurationFromIsoString` | value | Schema that decodes an ISO 8601 duration string into a `Duration`. | yes |

## Boundary behavior checked against the installed implementation

| Input | Behavior the auditor should verify |
| --- | --- |
| Signed epoch-day ordinal | Decode with `DateTime.addDuration(epoch, Duration.days(n))`. At UTC midnight, `Duration.toDays(DateTime.distance(epoch, day))` recovers the ordinal. Check representable instants and exact integer inputs. The values −1, 0, 1 and 20,783 round-tripped in the worktree. |
| Calendar or zoned input | Apply `DateTime.toUtc` before taking the start of the UTC day for a quota. A reader's local calendar filter has a zone of its own. For an imported date validate the original components before constructing a UTC midnight. Parsing may normalize invalid dates. |
| String instant | `S.DateTimeUtcFromString` parses using DateTime and encodes ISO UTC. Apply a grammar check when the contract requires a specific spelling. The HTTP-date codec uses HTTP date syntax and its second precision. |
| Millisecond interval | `S.DurationFromMillis` uses `Duration.millis` and `Duration.toMillis`. Check finite, sign and wire precision for an elapsed-time contract. The built-in maps NaN to zero. |
| Text interval | `S.DurationFromString` accepts Effect inputs. `S.DurationFromIsoString` uses the separate ISO parser, which rejects calendar years and months. |
| Wall time vs. measured work | `DateTime.distance(start, end)` computes end minus start. `Effect.timed` uses `Clock.monotonicTimeNanos`. Monotonic samples have a process-local origin and an elapsed delta becomes `Duration.nanos`. |
