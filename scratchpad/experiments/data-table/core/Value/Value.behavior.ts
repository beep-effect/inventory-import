/** The scalar value codec for each leaf type. */
import * as Struct from "effect/Struct"

import { SharedValueKind } from "../DataType/DataType.values.ts"
import {
  BooleanValue,
  ByteValue,
  DateValue,
  DecimalValue,
  DoubleValue,
  FloatValue,
  IntegerValue,
  LongValue,
  ShortValue,
  StringValue,
  TimestampValue
} from "./Value.model.ts"

/**
 * The codec of one value of each shared tag: wire JSON on the encoded side, domain value on the type side.
 *
 * **Example** (Read a row and keep its type)
 *
 * ```ts import.meta.vitest name="Read a row and keep its type"
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { sharedCodec } from "./index.ts"
 *
 * const badge = await Effect.runPromise(S.decodeEffect(sharedCodec.Long)("9007199254740993"))
 * const wire = await Effect.runPromise(S.encodeEffect(sharedCodec.Long)(badge + BigInt(1)))
 * wire // => "9007199254740994"
 * ```
 *
 * @category projections
 * @since 0.0.0
 */
export const sharedCodec = Struct.pick(
  {
    Boolean: BooleanValue,
    Byte: ByteValue,
    Short: ShortValue,
    Integer: IntegerValue,
    Long: LongValue,
    Float: FloatValue,
    Double: DoubleValue,
    // crispen: precision and scale are not yet enforced on values; BigDecimal carries its own scale,
    // so a scale check can be added here once the platform's rounding rule is pinned down.
    Decimal: DecimalValue,
    String: StringValue,
    Date: DateValue,
    Timestamp: TimestampValue
  },
  SharedValueKind.literals
)
