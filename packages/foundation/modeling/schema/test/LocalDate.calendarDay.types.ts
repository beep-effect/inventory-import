/**
 * Compile-only: `CalendarDay` is branded, so a plain string is refused where a day is asked, and a day made through the
 * schema is accepted. Each call under a directive must stay a type error, or the unused directive fails the
 * type-check. Not a `*.test.ts` file, so Vitest never collects it; `tsconfig.test.json` compiles it.
 *
 * @packageDocumentation
 */

import { CalendarDay } from "@beep/schema/LocalDate"
import * as O from "effect/Option"
import * as S from "effect/Schema"

const takesDay = (day: CalendarDay): string => day

// @ts-expect-error a plain string where a CalendarDay is asked
takesDay("2024-02-29")
// @ts-expect-error a string typed as string, not as a day
takesDay(String("2024-02-29"))

// the same day made through the schema compiles, so the directives above answer to the brand alone
O.map(CalendarDay.makeOption("2024-02-29"), takesDay)
O.map(S.decodeOption(CalendarDay)("2024-02-29"), takesDay)

// the encoded side stays a plain string
const written: CalendarDay.Encoded = "2024-02-29"
O.map(S.decodeOption(CalendarDay)(written), takesDay)
