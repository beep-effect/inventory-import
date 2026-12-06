/**
 * A parked helix experiment, kept as comments to read, not to run: the file exports nothing, so nothing may import it.
 *
 * @packageDocumentation
 */

// import * as A from "effect/Array"
// import { dual, pipe } from "effect/Function"
// import * as P from "effect/Predicate"
// import * as R from "effect/Record"
// import * as Str from "effect/String"
//
// export type JsonPrimitive = null | boolean | number | string | bigint
// export type JsonValue = unknown
//
// type Encodable = { toJSON(): JsonValue }
//
// function hasToJSON(value: unknown): value is Encodable {
//   return (
//     typeof value === "object" &&
//     P.isNotNull(value) &&
//     "toJSON" in value &&
//     typeof (value as { toJSON: unknown }).toJSON === "function"
//   )
// }
//
// function encode(value: unknown): JsonValue {
//   if (hasToJSON(value)) return encode(value.toJSON())
//   if (A.isArray(value)) return A.map(value, (entry) => encode(entry))
//   if (P.isUndefined(value)) return undefined as unknown as JsonValue
//   if (
//     P.isNull(value) ||
//     typeof value === "boolean" ||
//     typeof value === "string" ||
//     typeof value === "number" ||
//     typeof value === "bigint"
//   )
//     return value
//   if (typeof value === "object") {
//     const out: { [key: string]: JsonValue } = {}
//     for (const [key, entry] of R.toEntries(value)) {
//       if (P.isNotUndefined(entry)) out[key] = encode(entry)
//     }
//     return out
//   }
//   throw new TypeError(`unsupported JSON value: ${String(value)}`)
// }
//
// function unit(name: string): JsonValue {
//   return name
// }
//
// function newtype(helixSpec: { readonly name: string; readonly value: unknown }): JsonValue {
//   const name = helixSpec.name
//   const value = helixSpec.value
//   return { [name]: encode(value) }
// }
//
// function struct(helixSpec: { readonly name: string; readonly fields: Record<string, unknown> }): JsonValue {
//   const name = helixSpec.name
//   const fields = helixSpec.fields
//   const out: Record<string, JsonValue> = {}
//   for (const [key, value] of R.toEntries(fields)) {
//     if (P.isNotUndefined(value)) out[key] = encode(value)
//   }
//   return { [name]: out }
// }
//
// function snakeCase(name: string): string {
//   return pipe(
//     name,
//     Str.replace(/([a-z0-9])([A-Z])/g, "$1_$2"),
//     Str.replace(/([A-Z]+)([A-Z][a-z])/g, "$1_$2"),
//     Str.toLowerCase
//   )
// }
//
// function astTag(helixSpec: { readonly name: string; readonly fields: Record<string, unknown> }): JsonValue {
//   const name = helixSpec.name
//   const fields = helixSpec.fields
//   return struct({ name: snakeCase(name), fields })
// }
//
// function astNewtype(helixSpec: { readonly name: string; readonly value: unknown }): JsonValue {
//   const name = helixSpec.name
//   const value = helixSpec.value
//   return newtype({ name: snakeCase(name), value })
// }
//
// function astUnit(name: string): JsonValue {
//   return unit(snakeCase(name))
// }
//
// function astBoundLiteral(value: unknown): JsonValue {
//   return astNewtype({ name: "Literal", value })
// }
//
// function astBoundExpr(value: unknown): JsonValue {
//   return astNewtype({ name: "Expr", value })
// }
//
// export const stringifyJson: {
//   (value: unknown, pretty?: boolean): string
//   (pretty?: boolean): (value: unknown) => string
// } = dual(2, (value: unknown, pretty?): string => {
//     if (P.isUndefined(pretty)) pretty = false
//   const encoded = encode(value)
//   return stringifyEncoded({ value: encoded, indent: P.isBoolean(pretty) && pretty ? 0 : undefined })
// })
//
// export function parseJsonStructural(json: string): unknown {
//   return JSON.parse(quoteUnsafeIntegerTokens(json))
// }
//
// /** Parse server JSON while preserving integers outside JavaScript's safe range as `bigint`. */
// export function parseJson(json: string): unknown {
//   return reviveUnsafeIntegers(parseJsonStructural(json))
// }
//
// export const structuralJsonEqual: {
//   (left: string, right: string): boolean
//   (right: string): (left: string) => boolean
// } = dual(
//   2,
//   (left: string, right: string): boolean =>
//     JSON.stringify(canonicalizeJson(parseJsonStructural(left))) ===
//     JSON.stringify(canonicalizeJson(parseJsonStructural(right)))
// )
//
// export function canonicalizeJson(value: unknown): unknown {
//   if (A.isArray(value)) return A.map(value, canonicalizeJson)
//   if (P.isNull(value) || typeof value !== "object") return value
//   return R.fromEntries(
//     pipe(
//       A.sort(R.toEntries(value), Ord.mapInput(Ord.String, (helixEntry) => helixEntry[0])),
//       A.map(([key, entry]) => [key, canonicalizeJson(entry)])
//     )
//   )
// }
//
// function quoteUnsafeIntegerTokens(json: string): string {
//   let out = ""
//   let i = 0
//   let inString = false
//   let escaped = false
//
//   while (i < json.length) {
//     const ch = json[i]
//     if (inString) {
//       out += ch
//       if (escaped) {
//         escaped = false
//       } else if (ch === "\\") {
//         escaped = true
//       } else if (ch === '"') {
//         inString = false
//       }
//       i += 1
//       continue
//     }
//
//     if (ch === '"') {
//       inString = true
//       out += ch
//       i += 1
//       continue
//     }
//
//     if (P.isNotUndefined(ch) && (ch === "-" || (ch >= "0" && ch <= "9"))) {
//       const start = i
//       i += 1
//       while (i < json.length && /[0-9.eE+-]/.test(((helixHeld) => P.isNullish(helixHeld) ? "" : helixHeld)(json[i]))) i += 1
//       const token = Str.slice(start, i)(json)
//       if (/^-?\d+$/.test(token)) {
//         const numeric = BigInt(token)
//         if (numeric > BigInt(Number.MAX_SAFE_INTEGER) || numeric < BigInt(Number.MIN_SAFE_INTEGER)) {
//           out += `{${JSON.stringify("\u0000helixUnsafeInteger")}:${JSON.stringify(token)}}`
//         } else {
//           out += token
//         }
//       } else {
//         out += token
//       }
//       continue
//     }
//
//     out += ch
//     i += 1
//   }
//
//   return out
// }
//
// function reviveUnsafeIntegers(value: unknown): unknown {
//   if (A.isArray(value)) return A.map(value, reviveUnsafeIntegers)
//   if (P.isNull(value) || typeof value !== "object") return value
//   const entries = R.toEntries(value)
//   if (entries.length === 1 && entries[0]?.[0] === "\u0000helixUnsafeInteger") {
//     return BigInt(entries[0][1] as string)
//   }
//   return R.fromEntries(A.map(entries, ([key, entry]) => [key, reviveUnsafeIntegers(entry)]))
// }
//
// function stringifyEncoded(helixSpec: { readonly value: JsonValue; readonly indent: number | undefined }): string {
//   const value = helixSpec.value
//   const indent = helixSpec.indent
//   const space = P.isUndefined(indent) ? "" : Str.repeat(indent)("  ")
//   const next = P.isUndefined(indent) ? undefined : indent + 1
//   const nextSpace = P.isUndefined(next) ? "" : Str.repeat(next)("  ")
//
//   if (P.isNull(value)) return "null"
//   if (typeof value === "string") return JSON.stringify(value)
//   if (typeof value === "boolean") return value ? "true" : "false"
//   if (typeof value === "number") {
//     if (!Number.isFinite(value)) throw new TypeError("non-finite numbers cannot be serialized as JSON")
//     return String(value)
//   }
//   if (typeof value === "bigint") return value.toString()
//   if (A.isArray(value)) {
//     if (A.isReadonlyArrayEmpty(value)) return "[]"
//     if (P.isUndefined(indent))
//       return `[${A.join(A.map(value, (entry) => stringifyEncoded({ value: entry, indent: undefined })), ",")}]`
//     return `[
// ${nextSpace}${A.join(A.map(value, (entry) => stringifyEncoded({ value: entry, indent: next })), `,\n${nextSpace}`)}
// ${space}]`
//   }
//
//   const entries = A.filter(
//     R.toEntries(value as Record<string, JsonValue | undefined>),
//     ([, entry]) => P.isNotUndefined(entry)
//   ) as [string, JsonValue][]
//   if (A.isReadonlyArrayEmpty(entries)) return "{}"
//   if (P.isUndefined(indent)) {
//     return `{${A.join(A.map(entries, ([key, entry]) => `${JSON.stringify(key)}:${stringifyEncoded({ value: entry, indent: undefined })}`), ",")}}`
//   }
//   return `{
// ${nextSpace}${A.join(A.map(entries, ([key, entry]) => `${JSON.stringify(key)}: ${stringifyEncoded({ value: entry, indent: next })}`), `,\n${nextSpace}`)}
// ${space}}`
// }
//
// export class QueryError extends Error {
//   readonly kind: "Serialize" | "Utf8" | "UnsupportedBytesParameter" | "InvalidDateTimeParameter"
//   readonly path?: undefined | string
//   readonly millis?: undefined | bigint
//
//   private constructor(kind: QueryError["kind"], message: string, path?: string, millis?: bigint) {
//     super(message)
//     this.name = "QueryError"
//     this.kind = kind
//     this.path = path
//     this.millis = millis
//   }
//
//   static serialize(message: string): QueryError {
//     return new QueryError("Serialize", `json serialization error: ${message}`)
//   }
//
//   static utf8(message: string): QueryError {
//     return new QueryError("Utf8", `utf8 conversion error: ${message}`)
//   }
//
//   static unsupportedBytes(path: string): QueryError {
//     return new QueryError(
//       "UnsupportedBytesParameter",
//       `parameter '${path}' uses bytes, which the query JSON route cannot represent`,
//       path
//     )
//   }
//
//   static invalidDatetime(helixSpec: { readonly path: string; readonly millis: bigint }): QueryError {
//     const path = helixSpec.path
//     const millis = helixSpec.millis
//     return new QueryError(
//       "InvalidDateTimeParameter",
//       `parameter '${path}' uses datetime millis '${millis}', which cannot be rendered as RFC3339`,
//       path,
//       millis
//     )
//   }
// }
//
// export type NodeId = number | bigint
// export type EdgeId = number | bigint
// export type ParamValue = PropertyValue
// export type ParamObject = Record<string, PropertyValue | PropertyValueInput>
//
// const rfc3339Pattern = /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:[Zz]|[+-]\d{2}:\d{2})$/
//
// function intToJson(value: number | bigint): number | bigint {
//   if (typeof value === "bigint") return value
//   if (!Number.isInteger(value)) throw new TypeError(`expected integer, got ${value}`)
//   if (!Number.isSafeInteger(value)) throw new TypeError(`unsafe integer number: ${value}`)
//   return value
// }
//
// const I64_MIN = -(1n << 63n)
// const I64_MAX = (1n << 63n) - 1n
//
// function i64ToJson(value: number | bigint): number | bigint {
//   const integer = intToJson(value)
//   const exact = typeof integer === "bigint" ? integer : BigInt(integer)
//   if (exact < I64_MIN || exact > I64_MAX) {
//     throw new RangeError("integer outside signed 64-bit range")
//   }
//   return integer
// }
//
// export class DateTime {
//   private readonly value: bigint
//
//   private constructor(millis: bigint) {
//     this.value = millis
//   }
//
//   static fromMillis(millis: number | bigint): DateTime {
//     return new DateTime(BigInt(intToJson(millis)))
//   }
//
//   static parseRfc3339(input: string): DateTime {
//     const match = rfc3339Pattern.exec(input)
//     if (P.isNull(match)) throw new TypeError(`invalid RFC3339 datetime: ${input}`)
//     const [year, month, day, hour, minute, second] = A.map(A.drop(A.fromIterable(match), 1), Number)
//     const date = new Date(0)
//     date.setUTCFullYear(year, month - 1, day)
//     date.setUTCHours(hour, minute, second, 0)
//     if (
//       date.getUTCFullYear() !== year ||
//       date.getUTCMonth() !== month - 1 ||
//       date.getUTCDate() !== day ||
//       date.getUTCHours() !== hour ||
//       date.getUTCMinutes() !== minute ||
//       date.getUTCSeconds() !== second
//     ) {
//       throw new TypeError(`invalid RFC3339 datetime: ${input}`)
//     }
//     const parsed = Date.parse(input)
//     if (Number.isNaN(parsed)) throw new TypeError(`invalid RFC3339 datetime: ${input}`)
//     return DateTime.fromMillis(parsed)
//   }
//
//   millis(): bigint {
//     return this.value
//   }
//
//   toRfc3339(): string {
//     return dateTimeToRfc3339({ value: this, path: "datetime" })
//   }
// }
//
// function dateTimeToRfc3339(helixSpec: { readonly value: DateTime; readonly path: string }): string {
//   const value = helixSpec.value
//   const path = helixSpec.path
//   const millis = value.millis()
//   const asNumber = Number(millis)
//   if (!Number.isSafeInteger(asNumber)) throw QueryError.invalidDatetime({ path, millis })
//   const date = new Date(asNumber)
//   if (Number.isNaN(date.getTime())) throw QueryError.invalidDatetime({ path, millis })
//   return date.toISOString()
// }
//
// function dateTimeParamToRfc3339(helixSpec: { readonly value: unknown; readonly path: string }): string {
//   const value = helixSpec.value
//   const path = helixSpec.path
//   if (value instanceof DateTime) return dateTimeToRfc3339({ value, path })
//   if (typeof value === "string") return dateTimeToRfc3339({ value: DateTime.parseRfc3339(value), path })
//   if (typeof value === "number" || typeof value === "bigint")
//     return dateTimeToRfc3339({ value: DateTime.fromMillis(value), path })
//   throw new TypeError(`parameter '${path}' must be an RFC3339 string, DateTime, or millisecond timestamp`)
// }
//
// class I64Literal {
//   value: number | bigint
//   constructor(value: number | bigint) {
//     this.value = value
//   }
// }
// class F32Literal {
//   value: number
//   constructor(value: number) {
//     this.value = value
//   }
// }
// class F64Literal {
//   value: number
//   constructor(value: number) {
//     this.value = value
//   }
// }
// class BytesLiteral {
//   value: Uint8Array | number[]
//   constructor(value: Uint8Array | number[]) {
//     this.value = value
//   }
// }
// class DateTimeLiteral {
//   value: DateTime
//   constructor(value: DateTime) {
//     this.value = value
//   }
// }
//
// export function i64(value: number | bigint): I64Literal {
//   return new I64Literal(i64ToJson(value))
// }
// export function f32(value: number): F32Literal {
//   return new F32Literal(value)
// }
// export function f64(value: number): F64Literal {
//   return new F64Literal(value)
// }
// export function bytes(value: Uint8Array | number[]): BytesLiteral {
//   return new BytesLiteral(value)
// }
// export function dateTime(value: DateTime): DateTimeLiteral {
//   return new DateTimeLiteral(value)
// }
//
// export interface PropertyValueInputObject {
//   [key: string]: PropertyValueInput
// }
// export type PropertyValueInput =
//   | null
//   | boolean
//   | number
//   | bigint
//   | string
//   | DateTime
//   | I64Literal
//   | F32Literal
//   | F64Literal
//   | BytesLiteral
//   | DateTimeLiteral
//   | Uint8Array
//   | number[]
//   | string[]
//   | PropertyValue
//   | PropertyValueInput[]
//   | PropertyValueInputObject
//
// export class PropertyValue implements Encodable {
//   readonly variant: string
//   readonly payload?: unknown
//   private constructor(variant: string, payload?: unknown) {
//     this.variant = variant
//     this.payload = payload
//   }
//
//   static null(): PropertyValue {
//     return new PropertyValue("Null")
//   }
//   static bool(value: boolean): PropertyValue {
//     return new PropertyValue("Bool", value)
//   }
//   static i64(value: number | bigint): PropertyValue {
//     return new PropertyValue("I64", i64ToJson(value))
//   }
//   static dateTime(value: DateTime | number | bigint): PropertyValue {
//     return new PropertyValue("DateTime", value instanceof DateTime ? value.millis() : intToJson(value))
//   }
//   static f64(value: number): PropertyValue {
//     return new PropertyValue("F64", value)
//   }
//   static f32(value: number): PropertyValue {
//     return new PropertyValue("F32", value)
//   }
//   static string(value: string): PropertyValue {
//     return new PropertyValue("String", value)
//   }
//   static bytes(value: Uint8Array | number[]): PropertyValue {
//     const normalized = A.fromIterable(value)
//     for (const [index, byte] of normalized.entries()) {
//       if (!Number.isInteger(byte) || byte < 0 || byte > 255) {
//         throw new TypeError(`byte at index ${index} must be an integer from 0 to 255: ${byte}`)
//       }
//     }
//     return new PropertyValue("Bytes", normalized)
//   }
//   static i64Array(values: (number | bigint)[]): PropertyValue {
//     return new PropertyValue("I64Array", A.map(values, i64ToJson))
//   }
//   static f64Array(values: number[]): PropertyValue {
//     return new PropertyValue("F64Array", values)
//   }
//   static f32Array(values: number[]): PropertyValue {
//     return new PropertyValue("F32Array", values)
//   }
//   static stringArray(values: string[]): PropertyValue {
//     return new PropertyValue("StringArray", values)
//   }
//   static array(values: PropertyValueInput[]): PropertyValue {
//     return new PropertyValue("Array", A.map(values, PropertyValue.from))
//   }
//   static object(values: Record<string, PropertyValueInput>): PropertyValue {
//     const out: Record<string, PropertyValue> = {}
//     for (const [key, value] of R.toEntries(values)) out[key] = PropertyValue.from(value)
//     return new PropertyValue("Object", out)
//   }
//
//   static from(value: PropertyValueInput): PropertyValue {
//     if (value instanceof PropertyValue) return value
//     if (value instanceof I64Literal) return PropertyValue.i64(value.value)
//     if (value instanceof F32Literal) return PropertyValue.f32(value.value)
//     if (value instanceof F64Literal) return PropertyValue.f64(value.value)
//     if (value instanceof BytesLiteral) return PropertyValue.bytes(value.value)
//     if (value instanceof DateTimeLiteral) return PropertyValue.dateTime(value.value)
//     if (value instanceof DateTime) return PropertyValue.dateTime(value)
//     if (P.isNull(value)) return PropertyValue.null()
//     if (typeof value === "boolean") return PropertyValue.bool(value)
//     if (typeof value === "string") return PropertyValue.string(value)
//     if (typeof value === "bigint") return PropertyValue.i64(value)
//     if (typeof value === "number") return Number.isInteger(value) ? PropertyValue.i64(value) : PropertyValue.f64(value)
//     if (value instanceof Uint8Array) return PropertyValue.bytes(value)
//     if (A.isArray(value)) {
//       if (A.every(value, (entry) => typeof entry === "string")) return PropertyValue.stringArray(value as string[])
//       if (A.every(value, (entry) => typeof entry === "number" && Number.isInteger(entry)))
//         return PropertyValue.i64Array(value as number[])
//       if (A.every(value, (entry) => typeof entry === "number")) return PropertyValue.f64Array(value as number[])
//       return PropertyValue.array(value as PropertyValueInput[])
//     }
//     return PropertyValue.object(value as Record<string, PropertyValueInput>)
//   }
//
//   static datetimeMillis(millis: number | bigint): PropertyValue {
//     return PropertyValue.dateTime(millis)
//   }
//
//   asStr(): string | undefined {
//     return sameWord(this.variant, "String") ? (this.payload as string) : undefined
//   }
//
//   asI64(): number | bigint | undefined {
//     return sameWord(this.variant, "I64") ? (this.payload as number | bigint) : undefined
//   }
//
//   asDatetimeMillis(): number | bigint | undefined {
//     return sameWord(this.variant, "DateTime") ? (this.payload as number | bigint) : undefined
//   }
//   asF64(): number | undefined {
//     return sameWord(this.variant, "F64") || sameWord(this.variant, "F32") ? (this.payload as number) : undefined
//   }
//   asBool(): boolean | undefined {
//     return sameWord(this.variant, "Bool") ? (this.payload as boolean) : undefined
//   }
//   asArray(): PropertyValue[] | undefined {
//     return sameWord(this.variant, "Array") ? (this.payload as PropertyValue[]) : undefined
//   }
//   asObject(): Record<string, PropertyValue> | undefined {
//     return sameWord(this.variant, "Object") ? (this.payload as Record<string, PropertyValue>) : undefined
//   }
//
//   toJSON(): JsonValue {
//     if (sameWord(this.variant, "Null")) return astUnit("Null")
//     return astNewtype({ name: this.variant, value: this.payload })
//   }
// }
//
// export class PropertyInput implements Encodable {
//   variant: "Value" | "Expr"
//   payload: PropertyValue | Expr
//   private constructor(variant: "Value" | "Expr", payload: PropertyValue | Expr) {
//     this.variant = variant
//     this.payload = payload
//   }
//   static value(value: PropertyValueInput): PropertyInput {
//     return new PropertyInput("Value", PropertyValue.from(value))
//   }
//   static expr(expr: Expr | ParamRef): PropertyInput {
//     return new PropertyInput("Expr", expr instanceof ParamRef ? Expr.param(expr.name) : expr)
//   }
//   static param(name: string): PropertyInput {
//     return PropertyInput.expr(Expr.param(name))
//   }
//   static from(value: PropertyValueInput | Expr | ParamRef | PropertyInput): PropertyInput {
//     if (value instanceof PropertyInput) return value
//     if (value instanceof Expr || value instanceof ParamRef) return PropertyInput.expr(value)
//     return PropertyInput.value(value as PropertyValueInput)
//   }
//   // Convert into an Expr, promoting a literal value to Expr::Constant (mirrors Rust PropertyInput::into_expr).
//   toExpr(): Expr {
//     return sameWord(this.variant, "Expr") ? (this.payload as Expr) : Expr.val(this.payload as PropertyValue)
//   }
//   toJSON(): JsonValue {
//     return astNewtype({ name: this.variant, value: this.payload })
//   }
// }
//
// export class NodeRef implements Encodable {
//   variant: "All" | "Ids" | "Var" | "Param"
//   payload?: unknown
//   private constructor(variant: "All" | "Ids" | "Var" | "Param", payload?: unknown) {
//     this.variant = variant
//     this.payload = payload
//   }
//   static all(): NodeRef {
//     return new NodeRef("All")
//   }
//   static id(id: NodeId): NodeRef {
//     return new NodeRef("Ids", [intToJson(id)])
//   }
//   static ids(ids: Iterable<NodeId>): NodeRef {
//     return new NodeRef("Ids", A.map(A.fromIterable(ids), intToJson))
//   }
//   static var(name: string): NodeRef {
//     return new NodeRef("Var", name)
//   }
//   static param(name: string): NodeRef {
//     return new NodeRef("Param", name)
//   }
//   static from(value: NodeRef | NodeId | NodeId[] | string): NodeRef {
//     if (value instanceof NodeRef) return value
//     if (typeof value === "string") return NodeRef.var(value)
//     if (A.isArray(value)) return NodeRef.ids(value)
//     return NodeRef.id(value)
//   }
//   toJSON(): JsonValue {
//     return sameWord(this.variant, "All") ? astUnit("All") : astNewtype({ name: this.variant, value: this.payload })
//   }
// }
//
// export class EdgeRef implements Encodable {
//   variant: "All" | "Ids" | "Var" | "Param"
//   payload?: unknown
//   private constructor(variant: "All" | "Ids" | "Var" | "Param", payload?: unknown) {
//     this.variant = variant
//     this.payload = payload
//   }
//   static all(): EdgeRef {
//     return new EdgeRef("All")
//   }
//   static id(id: EdgeId): EdgeRef {
//     return new EdgeRef("Ids", [intToJson(id)])
//   }
//   static ids(ids: Iterable<EdgeId>): EdgeRef {
//     return new EdgeRef("Ids", A.map(A.fromIterable(ids), intToJson))
//   }
//   static var(name: string): EdgeRef {
//     return new EdgeRef("Var", name)
//   }
//   static param(name: string): EdgeRef {
//     return new EdgeRef("Param", name)
//   }
//   static from(value: EdgeRef | EdgeId | EdgeId[]): EdgeRef {
//     if (value instanceof EdgeRef) return value
//     if (A.isArray(value)) return EdgeRef.ids(value)
//     return EdgeRef.id(value)
//   }
//   toJSON(): JsonValue {
//     return sameWord(this.variant, "All") ? astUnit("All") : astNewtype({ name: this.variant, value: this.payload })
//   }
// }
// export const CompareOp = {
//   Eq: "eq",
//   Neq: "neq",
//   Gt: "gt",
//   Gte: "gte",
//   Lt: "lt",
//   Lte: "lte"
// } as const
//
// export type CompareOp = (typeof CompareOp)[keyof typeof CompareOp]
//
// export const Order = {
//   Asc: "asc",
//   Desc: "desc"
// } as const
// export type Order = (typeof Order)[keyof typeof Order]
//
// export const ShortestPathDirection = {
//   Out: "out",
//   In: "in",
//   Both: "both"
// } as const
//
// export type ShortestPathDirection = (typeof ShortestPathDirection)[keyof typeof ShortestPathDirection]
//
// export const RangeIndexDirection = {
//   Asc: "asc",
//   Desc: "desc"
// } as const
//
// export type RangeIndexDirection = (typeof RangeIndexDirection)[keyof typeof RangeIndexDirection]
//
// export const VectorDistanceMetric = {
//   Cosine: "cosine",
//   Euclidean: "euclidean",
//   Manhattan: "manhattan"
// } as const
//
// export type VectorDistanceMetric = (typeof VectorDistanceMetric)[keyof typeof VectorDistanceMetric]
//
// function rangeIndexFields(helixSpec: {
//   readonly label: string
//   readonly property: string
//   readonly direction: RangeIndexDirection
// }): Record<string, unknown> {
//   const label = helixSpec.label
//   const property = helixSpec.property
//   const direction = helixSpec.direction
//   return { label, property, direction }
// }
// export const EmitBehavior = {
//   None: "none",
//   Before: "before",
//   After: "after",
//   All: "all"
// } as const
//
// export type EmitBehavior = (typeof EmitBehavior)[keyof typeof EmitBehavior]
//
// export const AggregateFunction = {
//   Count: "count",
//   Sum: "sum",
//   Min: "min",
//   Max: "max",
//   Mean: "mean"
// } as const
//
// export type AggregateFunction = (typeof AggregateFunction)[keyof typeof AggregateFunction]
//
// export interface WhenThen {
//   when: Predicate
//   then: Expr
// }
//
// export const WhenThen: {
//   (when: Predicate, then: Expr): WhenThen
//   (then: Expr): (when: Predicate) => WhenThen
// } = dual(2, (when: Predicate, then: Expr): WhenThen => ({ when, then }))
//
// type WhenThenInput = WhenThen | readonly [Predicate, Expr]
//
// export class Expr implements Encodable {
//   variant: string
//   payload?: unknown
//   private constructor(variant: string, payload?: unknown) {
//     this.variant = variant
//     this.payload = payload
//   }
//   static prop(name: string): Expr {
//     return new Expr("Property", name)
//   }
//   static val(value: PropertyValueInput): Expr {
//     return new Expr("Constant", PropertyValue.from(value))
//   }
//   static id(): Expr {
//     return new Expr("Id")
//   }
//   static timestamp(): Expr {
//     return new Expr("Timestamp")
//   }
//   static datetime(): Expr {
//     return new Expr("DateTimeNow")
//   }
//   static param(name: string): Expr {
//     return new Expr("Param", name)
//   }
//
//   static case(helixSpec: { readonly whenThen: readonly WhenThenInput[]; readonly elseExpr?: Expr | null }): Expr {
//     const whenThen = helixSpec.whenThen
//     const elseExpr = helixSpec.elseExpr
//     return new Expr("Case", {
//       when_then: A.map(whenThen, (branch) => (A.isArray(branch) ? { when: branch[0], then: branch[1] } : branch)),
//       else_expr: P.isNullish(elseExpr) ? null : elseExpr
//     })
//   }
//
//   add(other: Expr): Expr {
//     return new Expr("Add", [this, other])
//   }
//
//   sub(other: Expr): Expr {
//     return new Expr("Sub", [this, other])
//   }
//
//   mul(other: Expr): Expr {
//     return new Expr("Mul", [this, other])
//   }
//
//   div(other: Expr): Expr {
//     return new Expr("Div", [this, other])
//   }
//
//   modulo(other: Expr): Expr {
//     return new Expr("Mod", [this, other])
//   }
//
//   neg(): Expr {
//     return new Expr("Neg", this)
//   }
//
//   toJSON(): JsonValue {
//     if (A.contains(["Id", "Timestamp", "DateTimeNow"], this.variant)) return astUnit(this.variant)
//     if (A.contains(["Add", "Sub", "Mul", "Div", "Mod"], this.variant)) {
//       const [left, right] = this.payload as [Expr, Expr]
//       return astTag({ name: this.variant, fields: { left, right } })
//     }
//     if (sameWord(this.variant, "Neg")) return astTag({ name: "Neg", fields: { expr: this.payload } })
//     if (sameWord(this.variant, "Case")) {
//       const payload = this.payload as { when_then: WhenThen[]; else_expr: Expr | null }
//       return astTag({
//         name: "Case",
//         fields: {
//           when_then: payload.when_then,
//           else_expr: payload.else_expr
//         }
//       })
//     }
//     return astNewtype({ name: this.variant, value: this.payload })
//   }
// }
//
// export class StreamBound implements Encodable {
//   variant: "Literal" | "Expr"
//   payload: unknown
//   private constructor(variant: "Literal" | "Expr", payload: unknown) {
//     this.variant = variant
//     this.payload = payload
//   }
//   static literal(value: number | bigint): StreamBound {
//     if ((typeof value === "number" && value < 0) || (typeof value === "bigint" && value < 0n)) {
//       throw new TypeError("stream bound literal must be non-negative")
//     }
//     const safe = intToJson(value)
//     if (typeof safe === "bigint") {
//       if (safe > BigInt(Number.MAX_SAFE_INTEGER))
//         throw new TypeError(`stream bound exceeds JavaScript safe integer range: ${safe}`)
//       return new StreamBound("Literal", Number(safe))
//     }
//     return new StreamBound("Literal", safe)
//   }
//   static expr(expr: Expr | ParamRef): StreamBound {
//     return new StreamBound("Expr", expr instanceof ParamRef ? Expr.param(expr.name) : expr)
//   }
//   static from(value: StreamBound | number | bigint | Expr | ParamRef): StreamBound {
//     if (value instanceof StreamBound) return value
//     if (value instanceof Expr || value instanceof ParamRef) return StreamBound.expr(value)
//     if (typeof value === "number" && value < 0) return StreamBound.expr(Expr.val(value))
//     if (typeof value === "bigint" && value < 0n) return StreamBound.expr(Expr.val(value))
//     return StreamBound.literal(value)
//   }
//   toJSON(): JsonValue {
//     return astNewtype({ name: this.variant, value: this.payload })
//   }
// }
//
// /**
//  * A pattern matched against one String property by `grep` and `Predicate.matches`.
//  *
//  * Rust regex syntax, searched unanchored. A literal has no metacharacters,
//  * case-insensitive matching is Unicode simple case folding, and the server
//  * rejects patterns that can match the empty string with `invalid_grep_pattern`.
//  */
// export class GrepPattern implements Encodable {
//   kind: "Literal" | "Regex"
//   text: PropertyInput
//   caseInsensitiveValue: boolean
//   private constructor(kind: "Literal" | "Regex", text: PropertyInput, caseInsensitiveValue: boolean) {
//     this.kind = kind
//     this.text = text
//     this.caseInsensitiveValue = caseInsensitiveValue
//   }
//   /** An exact-substring pattern. */
//   static literal(text: string): GrepPattern {
//     return new GrepPattern("Literal", PropertyInput.value(PropertyValue.string(text)), false)
//   }
//   /** A regex pattern. */
//   static regex(text: string): GrepPattern {
//     return new GrepPattern("Regex", PropertyInput.value(PropertyValue.string(text)), false)
//   }
//   /** An exact-substring pattern read from a request parameter. */
//   static literalParam(name: string): GrepPattern {
//     return new GrepPattern("Literal", PropertyInput.param(name), false)
//   }
//   /** A regex pattern read from a request parameter. */
//   static regexParam(name: string): GrepPattern {
//     return new GrepPattern("Regex", PropertyInput.param(name), false)
//   }
//   /** The same pattern with Unicode simple case folding. */
//   caseInsensitive(): GrepPattern {
//     return new GrepPattern(this.kind, this.text, true)
//   }
//   toJSON(): JsonValue {
//     return astTag({ name: this.kind, fields: { text: this.text, case_insensitive: this.caseInsensitiveValue } })
//   }
// }
//
// export class Predicate implements Encodable {
//   variant: string
//   payload?: unknown
//   private constructor(variant: string, payload?: unknown) {
//     this.variant = variant
//     this.payload = payload
//   }
//   static eq(helixSpec: { readonly property: string; readonly value: PropertyValueInput | Expr | ParamRef }): Predicate {
//     const property = helixSpec.property
//     const value = helixSpec.value
//     const input = PropertyInput.from(value)
//     return sameWord(input.variant, "Value")
//       ? new Predicate("Eq", [property, input.payload])
//       : new Predicate("EqExpr", [property, input.payload])
//   }
//   static neq(helixSpec: {
//     readonly property: string
//     readonly value: PropertyValueInput | Expr | ParamRef
//   }): Predicate {
//     const property = helixSpec.property
//     const value = helixSpec.value
//     const input = PropertyInput.from(value)
//     return sameWord(input.variant, "Value")
//       ? new Predicate("Neq", [property, input.payload])
//       : new Predicate("NeqExpr", [property, input.payload])
//   }
//   static gt(helixSpec: { readonly property: string; readonly value: PropertyValueInput | Expr | ParamRef }): Predicate {
//     const property = helixSpec.property
//     const value = helixSpec.value
//     const input = PropertyInput.from(value)
//     return sameWord(input.variant, "Value")
//       ? new Predicate("Gt", [property, input.payload])
//       : new Predicate("GtExpr", [property, input.payload])
//   }
//   static gte(helixSpec: {
//     readonly property: string
//     readonly value: PropertyValueInput | Expr | ParamRef
//   }): Predicate {
//     const property = helixSpec.property
//     const value = helixSpec.value
//     const input = PropertyInput.from(value)
//     return sameWord(input.variant, "Value")
//       ? new Predicate("Gte", [property, input.payload])
//       : new Predicate("GteExpr", [property, input.payload])
//   }
//   static lt(helixSpec: { readonly property: string; readonly value: PropertyValueInput | Expr | ParamRef }): Predicate {
//     const property = helixSpec.property
//     const value = helixSpec.value
//     const input = PropertyInput.from(value)
//     return sameWord(input.variant, "Value")
//       ? new Predicate("Lt", [property, input.payload])
//       : new Predicate("LtExpr", [property, input.payload])
//   }
//   static lte(helixSpec: {
//     readonly property: string
//     readonly value: PropertyValueInput | Expr | ParamRef
//   }): Predicate {
//     const property = helixSpec.property
//     const value = helixSpec.value
//     const input = PropertyInput.from(value)
//     return sameWord(input.variant, "Value")
//       ? new Predicate("Lte", [property, input.payload])
//       : new Predicate("LteExpr", [property, input.payload])
//   }
//   static between(helixSpec: {
//     readonly property: string
//     readonly min: PropertyValueInput | Expr | ParamRef
//     readonly max: PropertyValueInput | Expr | ParamRef
//   }): Predicate {
//     const property = helixSpec.property
//     const min = helixSpec.min
//     const max = helixSpec.max
//     const lo = PropertyInput.from(min)
//     const hi = PropertyInput.from(max)
//     if (sameWord(lo.variant, "Value") && sameWord(hi.variant, "Value")) {
//       return new Predicate("Between", [property, lo.payload, hi.payload])
//     }
//     return new Predicate("BetweenExpr", [property, lo.toExpr(), hi.toExpr()])
//   }
//   static hasKey(property: string): Predicate {
//     return new Predicate("HasKey", property)
//   }
//   static isNull(property: string): Predicate {
//     return new Predicate("IsNull", property)
//   }
//   static isNotNull(property: string): Predicate {
//     return new Predicate("IsNotNull", property)
//   }
//   static startsWith(helixSpec: { readonly property: string; readonly prefix: string }): Predicate {
//     const property = helixSpec.property
//     const prefix = helixSpec.prefix
//     return new Predicate("StartsWith", [property, prefix])
//   }
//   static endsWith(helixSpec: { readonly property: string; readonly suffix: string }): Predicate {
//     const property = helixSpec.property
//     const suffix = helixSpec.suffix
//     return new Predicate("EndsWith", [property, suffix])
//   }
//   static contains(helixSpec: { readonly property: string; readonly substring: string }): Predicate {
//     const property = helixSpec.property
//     const substring = helixSpec.substring
//     return new Predicate("Contains", [property, substring])
//   }
//   static containsParam(helixSpec: { readonly property: string; readonly paramName: string }): Predicate {
//     const property = helixSpec.property
//     const paramName = helixSpec.paramName
//     return new Predicate("ContainsExpr", [property, Expr.param(paramName)])
//   }
//   /** The property's String value has at least one match of `pattern`; missing, null and non-string values do not match. */
//   static matches(helixSpec: { readonly property: string; readonly pattern: GrepPattern }): Predicate {
//     const property = helixSpec.property
//     const pattern = helixSpec.pattern
//     return new Predicate("Matches", [property, pattern])
//   }
//   static isIn(helixSpec: { readonly property: string; readonly values: PropertyValueInput }): Predicate {
//     const property = helixSpec.property
//     const values = helixSpec.values
//     return new Predicate("IsIn", [property, PropertyValue.from(values)])
//   }
//   static isInExpr(helixSpec: { readonly property: string; readonly values: Expr | ParamRef }): Predicate {
//     const property = helixSpec.property
//     const values = helixSpec.values
//     return new Predicate("IsInExpr", [property, values instanceof ParamRef ? Expr.param(values.name) : values])
//   }
//   static isInParam(helixSpec: { readonly property: string; readonly paramName: string }): Predicate {
//     const property = helixSpec.property
//     const paramName = helixSpec.paramName
//     return Predicate.isInExpr({ property, values: Expr.param(paramName) })
//   }
//   static and(predicates: Predicate[]): Predicate {
//     return new Predicate("And", predicates)
//   }
//   static or(predicates: Predicate[]): Predicate {
//     return new Predicate("Or", predicates)
//   }
//   static not(predicate: Predicate): Predicate {
//     return new Predicate("Not", predicate)
//   }
//   static compare(helixSpec: { readonly left: Expr; readonly op: CompareOp; readonly right: Expr }): Predicate {
//     const left = helixSpec.left
//     const op = helixSpec.op
//     const right = helixSpec.right
//     return new Predicate("Compare", { left, op, right })
//   }
//   static eqParam(helixSpec: { readonly property: string; readonly paramName: string }): Predicate {
//     const property = helixSpec.property
//     const paramName = helixSpec.paramName
//     return new Predicate("EqExpr", [property, Expr.param(paramName)])
//   }
//   static neqParam(helixSpec: { readonly property: string; readonly paramName: string }): Predicate {
//     const property = helixSpec.property
//     const paramName = helixSpec.paramName
//     return new Predicate("NeqExpr", [property, Expr.param(paramName)])
//   }
//   static gtParam(helixSpec: { readonly property: string; readonly paramName: string }): Predicate {
//     const property = helixSpec.property
//     const paramName = helixSpec.paramName
//     return new Predicate("GtExpr", [property, Expr.param(paramName)])
//   }
//   static gteParam(helixSpec: { readonly property: string; readonly paramName: string }): Predicate {
//     const property = helixSpec.property
//     const paramName = helixSpec.paramName
//     return new Predicate("GteExpr", [property, Expr.param(paramName)])
//   }
//   static ltParam(helixSpec: { readonly property: string; readonly paramName: string }): Predicate {
//     const property = helixSpec.property
//     const paramName = helixSpec.paramName
//     return new Predicate("LtExpr", [property, Expr.param(paramName)])
//   }
//   static lteParam(helixSpec: { readonly property: string; readonly paramName: string }): Predicate {
//     const property = helixSpec.property
//     const paramName = helixSpec.paramName
//     return new Predicate("LteExpr", [property, Expr.param(paramName)])
//   }
//   static fromSource(predicate: SourcePredicate): Predicate {
//     return predicate
//   }
//   toJSON(): JsonValue {
//     const propExpr = (property: string) => Expr.prop(property)
//     const asExpr = (value: unknown) => (value instanceof Expr ? value : Expr.val(value as PropertyValue))
//     const binary = (helixSpec: { readonly name: string; readonly payload: unknown[] }) => {
//       const name = helixSpec.name
//       const payload = helixSpec.payload
//       return astTag({ name, fields: { left: propExpr(payload[0] as string), right: asExpr(payload[1]) } })
//     }
//     switch (this.variant) {
//       case "Eq":
//       case "EqExpr":
//         return binary({ name: "Eq", payload: this.payload as unknown[] })
//       case "Neq":
//       case "NeqExpr":
//         return binary({ name: "Neq", payload: this.payload as unknown[] })
//       case "Gt":
//       case "GtExpr":
//         return binary({ name: "Gt", payload: this.payload as unknown[] })
//       case "Gte":
//       case "GteExpr":
//         return binary({ name: "Gte", payload: this.payload as unknown[] })
//       case "Lt":
//       case "LtExpr":
//         return binary({ name: "Lt", payload: this.payload as unknown[] })
//       case "Lte":
//       case "LteExpr":
//         return binary({ name: "Lte", payload: this.payload as unknown[] })
//       case "Between": {
//         const [property, min, max] = this.payload as unknown[]
//         return astTag({
//           name: "Between",
//           fields: { value: propExpr(property as string), min: asExpr(min), max: asExpr(max) }
//         })
//       }
//       case "BetweenExpr": {
//         const [property, min, max] = this.payload as unknown[]
//         return astTag({ name: "Between", fields: { value: propExpr(property as string), min, max } })
//       }
//       case "HasKey":
//       case "IsNull":
//       case "IsNotNull":
//         return astTag({ name: this.variant, fields: { property: this.payload } })
//       case "StartsWith": {
//         const [property, prefix] = this.payload as [string, string]
//         return astTag({ name: "StartsWith", fields: { value: propExpr(property), prefix: Expr.val(prefix) } })
//       }
//       case "EndsWith": {
//         const [property, suffix] = this.payload as [string, string]
//         return astTag({ name: "EndsWith", fields: { value: propExpr(property), suffix: Expr.val(suffix) } })
//       }
//       case "Contains": {
//         const [property, substring] = this.payload as [string, string]
//         return astTag({ name: "Contains", fields: { value: propExpr(property), substring: Expr.val(substring) } })
//       }
//       case "ContainsExpr": {
//         const [property, substring] = this.payload as [string, Expr]
//         return astTag({ name: "Contains", fields: { value: propExpr(property), substring } })
//       }
//       case "Matches": {
//         const [property, pattern] = this.payload as [string, GrepPattern]
//         return astTag({ name: "Matches", fields: { value: propExpr(property), pattern } })
//       }
//       case "IsIn": {
//         const [property, values] = this.payload as unknown[]
//         return astTag({
//           name: "IsIn",
//           fields: { value: propExpr(property as string), values: Expr.val(values as PropertyValue) }
//         })
//       }
//       case "IsInExpr": {
//         const [property, values] = this.payload as [string, Expr]
//         return astTag({ name: "IsIn", fields: { value: propExpr(property), values } })
//       }
//       case "And":
//       case "Or":
//         return astTag({ name: this.variant, fields: { predicates: this.payload } })
//       case "Not":
//         return astTag({ name: "Not", fields: { predicate: this.payload } })
//       case "Compare":
//         return astTag({ name: "Compare", fields: this.payload as Record<string, unknown> })
//       default:
//         throw new Error(`unknown predicate: ${this.variant}`)
//     }
//   }
// }
//
// export type SourcePredicate = Predicate
// export const SourcePredicate = Predicate
//
// export class PropertyProjection implements Encodable {
//   source: string
//   alias: string
//   constructor(source: string, alias: string) {
//     this.source = source
//     this.alias = alias
//   }
//   static new(name: string): PropertyProjection {
//     return new PropertyProjection(name, name)
//   }
//   static renamed(helixSpec: { readonly source: string; readonly alias: string }): PropertyProjection {
//     const source = helixSpec.source
//     const alias = helixSpec.alias
//     return new PropertyProjection(source, alias)
//   }
//   toJSON(): JsonValue {
//     return { source: this.source, alias: this.alias }
//   }
// }
//
// export class ExprProjection implements Encodable {
//   alias: string
//   expr: Expr
//   constructor(alias: string, expr: Expr) {
//     this.alias = alias
//     this.expr = expr
//   }
//   static new(helixSpec: { readonly alias: string; readonly expr: Expr }): ExprProjection {
//     const alias = helixSpec.alias
//     const expr = helixSpec.expr
//     return new ExprProjection(alias, expr)
//   }
//   toJSON(): JsonValue {
//     return { alias: this.alias, expr: encode(this.expr) }
//   }
// }
//
// export type ProjectionInput = Projection | PropertyProjection | ExprProjection
//
// export class Projection implements Encodable {
//   inner: PropertyProjection | ExprProjection
//   private constructor(inner: PropertyProjection | ExprProjection) {
//     this.inner = inner
//   }
//   static property(helixSpec: { readonly source: string; readonly alias: string }): Projection {
//     const source = helixSpec.source
//     const alias = helixSpec.alias
//     return new Projection(PropertyProjection.renamed({ source, alias }))
//   }
//   static fromEndpoint(helixSpec: { readonly source: string; readonly alias: string }): Projection {
//     const source = helixSpec.source
//     const alias = helixSpec.alias
//     return Projection.property({ source: `$from.${source}`, alias })
//   }
//   static toEndpoint(helixSpec: { readonly source: string; readonly alias: string }): Projection {
//     const source = helixSpec.source
//     const alias = helixSpec.alias
//     return Projection.property({ source: `$to.${source}`, alias })
//   }
//   static expr(helixSpec: { readonly alias: string; readonly expr: Expr }): Projection {
//     const alias = helixSpec.alias
//     const expr = helixSpec.expr
//     return new Projection(ExprProjection.new({ alias, expr }))
//   }
//   static from(value: ProjectionInput): Projection {
//     return value instanceof Projection ? value : new Projection(value)
//   }
//   toJSON(): JsonValue {
//     return this.inner instanceof ExprProjection
//       ? astNewtype({ name: "Expr", value: this.inner })
//       : astNewtype({ name: "Property", value: this.inner })
//   }
// }
//
// export type BindingTarget = "current" | { binding: string }
//
// export const BindingTarget = {
//   current(): BindingTarget {
//     return "current"
//   },
//   binding(name: string): BindingTarget {
//     return { binding: name }
//   }
// }
//
// export type BindingValueRef = {
//   target: BindingTarget
//   source: string
// }
//
// export type BindingProjection =
//   | { property: { target: BindingTarget; source: string; alias: string } }
//   | { coalesce: { refs: BindingValueRef[]; alias: string } }
//
// export const BindingProjection = {
//   property(helixSpec: {
//     readonly target: BindingTarget
//     readonly source: string
//     readonly alias: string
//   }): BindingProjection {
//     const target = helixSpec.target
//     const source = helixSpec.source
//     const alias = helixSpec.alias
//     return { property: { target, source, alias } }
//   },
//   current(helixSpec: { readonly source: string; readonly alias: string }): BindingProjection {
//     const source = helixSpec.source
//     const alias = helixSpec.alias
//     return BindingProjection.property({ target: BindingTarget.current(), source, alias })
//   },
//   binding(helixSpec: { readonly name: string; readonly source: string; readonly alias: string }): BindingProjection {
//     const name = helixSpec.name
//     const source = helixSpec.source
//     const alias = helixSpec.alias
//     return BindingProjection.property({ target: BindingTarget.binding(name), source, alias })
//   },
//   valueRef(helixSpec: { readonly target: BindingTarget; readonly source: string }): BindingValueRef {
//     const target = helixSpec.target
//     const source = helixSpec.source
//     return { target, source }
//   },
//   currentRef(source: string): BindingValueRef {
//     return BindingProjection.valueRef({ target: BindingTarget.current(), source })
//   },
//   bindingRef(helixSpec: { readonly name: string; readonly source: string }): BindingValueRef {
//     const name = helixSpec.name
//     const source = helixSpec.source
//     return BindingProjection.valueRef({ target: BindingTarget.binding(name), source })
//   },
//   coalesce(helixSpec: { readonly refs: BindingValueRef[]; readonly alias: string }): BindingProjection {
//     const refs = helixSpec.refs
//     const alias = helixSpec.alias
//     return { coalesce: { refs, alias } }
//   }
// }
//
// function validateBindingName(name: string): string {
//   if (Str.isEmpty(name)) throw new TypeError("binding name must not be empty")
//   return name
// }
//
// export class RepeatConfig implements Encodable {
//   traversal: SubTraversal
//   emitPredicate: Predicate | null
//
//   readonly timesValue: number | null
//   readonly untilValue: Predicate | null
//   readonly emitValue: EmitBehavior
//   readonly emitPredicateValue: Predicate | null
//   readonly maxDepthValue: number
//
//   private constructor(
//     traversal: SubTraversal,
//     times: number | null,
//     until: Predicate | null,
//     emit: EmitBehavior,
//     emitPredicate: Predicate | null,
//     maxDepth: number
//   ) {
//     this.traversal = traversal
//     this.emitPredicate = emitPredicate
//     this.timesValue = times
//     this.untilValue = until
//     this.emitValue = emit
//     this.emitPredicateValue = emitPredicate
//     this.maxDepthValue = maxDepth
//   }
//
//   static new(traversal: SubTraversal): RepeatConfig {
//     return new RepeatConfig(traversal, null, null, EmitBehavior.None, null, 100)
//   }
//   times(n: number): RepeatConfig {
//     return new RepeatConfig(
//       this.traversal,
//       n,
//       this.untilValue,
//       this.emitValue,
//       this.emitPredicateValue,
//       this.maxDepthValue
//     )
//   }
//   until(predicate: Predicate): RepeatConfig {
//     return new RepeatConfig(
//       this.traversal,
//       this.timesValue,
//       predicate,
//       this.emitValue,
//       this.emitPredicateValue,
//       this.maxDepthValue
//     )
//   }
//   emitAll(): RepeatConfig {
//     return new RepeatConfig(
//       this.traversal,
//       this.timesValue,
//       this.untilValue,
//       EmitBehavior.All,
//       this.emitPredicateValue,
//       this.maxDepthValue
//     )
//   }
//   emitBefore(): RepeatConfig {
//     return new RepeatConfig(
//       this.traversal,
//       this.timesValue,
//       this.untilValue,
//       EmitBehavior.Before,
//       this.emitPredicateValue,
//       this.maxDepthValue
//     )
//   }
//   emitAfter(): RepeatConfig {
//     return new RepeatConfig(
//       this.traversal,
//       this.timesValue,
//       this.untilValue,
//       EmitBehavior.After,
//       this.emitPredicateValue,
//       this.maxDepthValue
//     )
//   }
//   emitIf(predicate: Predicate): RepeatConfig {
//     return new RepeatConfig(
//       this.traversal,
//       this.timesValue,
//       this.untilValue,
//       EmitBehavior.After,
//       predicate,
//       this.maxDepthValue
//     )
//   }
//   maxDepth(depth: number): RepeatConfig {
//     return new RepeatConfig(
//       this.traversal,
//       this.timesValue,
//       this.untilValue,
//       this.emitValue,
//       this.emitPredicateValue,
//       depth
//     )
//   }
//   toJSON(): JsonValue {
//     return encode({
//       traversal: this.traversal,
//       times: this.timesValue,
//       until: this.untilValue,
//       emit: this.emitValue,
//       emit_predicate: this.emitPredicateValue,
//       max_depth: this.maxDepthValue
//     })
//   }
// }
//
// export class IndexSpec implements Encodable {
//   variant: string
//   fields: Record<string, unknown>
//   private constructor(variant: string, fields: Record<string, unknown>) {
//     this.variant = variant
//     this.fields = fields
//   }
//   static nodeEquality(helixSpec: { readonly label: string; readonly property: string }): IndexSpec {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     return new IndexSpec("NodeEquality", { label, property, unique: false })
//   }
//   static nodeUniqueEquality(helixSpec: { readonly label: string; readonly property: string }): IndexSpec {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     return new IndexSpec("NodeEquality", { label, property, unique: true })
//   }
//   static nodeRange(helixSpec: { readonly label: string; readonly property: string }): IndexSpec {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     return IndexSpec.nodeRangeWithDirection({ label, property, direction: RangeIndexDirection.Asc })
//   }
//   static nodeRangeDesc(helixSpec: { readonly label: string; readonly property: string }): IndexSpec {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     return IndexSpec.nodeRangeWithDirection({ label, property, direction: RangeIndexDirection.Desc })
//   }
//   static nodeRangeWithDirection(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly direction: RangeIndexDirection
//   }): IndexSpec {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const direction = helixSpec.direction
//     return new IndexSpec("NodeRange", rangeIndexFields({ label, property, direction }))
//   }
//   static edgeEquality(helixSpec: { readonly label: string; readonly property: string }): IndexSpec {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     return new IndexSpec("EdgeEquality", { label, property })
//   }
//   static edgeRange(helixSpec: { readonly label: string; readonly property: string }): IndexSpec {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     return IndexSpec.edgeRangeWithDirection({ label, property, direction: RangeIndexDirection.Asc })
//   }
//   static edgeRangeDesc(helixSpec: { readonly label: string; readonly property: string }): IndexSpec {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     return IndexSpec.edgeRangeWithDirection({ label, property, direction: RangeIndexDirection.Desc })
//   }
//   static edgeRangeWithDirection(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly direction: RangeIndexDirection
//   }): IndexSpec {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const direction = helixSpec.direction
//     return new IndexSpec("EdgeRange", rangeIndexFields({ label, property, direction }))
//   }
//   static nodeVector(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly dimension: number
//     readonly metric: VectorDistanceMetric
//     readonly tenantProperty?: string | null
//   }): IndexSpec {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const dimension = helixSpec.dimension
//     const metric = helixSpec.metric
//     const tenantProperty = helixSpec.tenantProperty
//     if (!Number.isSafeInteger(dimension) || dimension <= 0)
//       throw new TypeError(`vector dimension must be a positive safe integer: ${dimension}`)
//     if (!A.contains(R.values(VectorDistanceMetric), metric))
//       throw new TypeError(`unsupported vector distance metric: ${String(metric)}`)
//     return new IndexSpec("NodeVector", {
//       label,
//       property,
//       dimension,
//       metric,
//       tenant_property: tenantProperty
//     })
//   }
//   static nodeText(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly tenantProperty?: string | null
//   }): IndexSpec {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const tenantProperty = helixSpec.tenantProperty
//     return new IndexSpec("NodeText", { label, property, tenant_property: tenantProperty })
//   }
//   static edgeVector(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly dimension: number
//     readonly metric: VectorDistanceMetric
//     readonly tenantProperty?: string | null
//   }): IndexSpec {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const dimension = helixSpec.dimension
//     const metric = helixSpec.metric
//     const tenantProperty = helixSpec.tenantProperty
//     if (!Number.isSafeInteger(dimension) || dimension <= 0)
//       throw new TypeError(`vector dimension must be a positive safe integer: ${dimension}`)
//     if (!A.contains(R.values(VectorDistanceMetric), metric))
//       throw new TypeError(`unsupported vector distance metric: ${String(metric)}`)
//     return new IndexSpec("EdgeVector", {
//       label,
//       property,
//       dimension,
//       metric,
//       tenant_property: tenantProperty
//     })
//   }
//   static edgeText(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly tenantProperty?: string | null
//   }): IndexSpec {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const tenantProperty = helixSpec.tenantProperty
//     return new IndexSpec("EdgeText", { label, property, tenant_property: tenantProperty })
//   }
//   /** Substring index over one String property of a node label: candidates for contains, grep and regex filters. */
//   static nodeSubstring(helixSpec: { readonly label: string; readonly property: string }): IndexSpec {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     return new IndexSpec("NodeSubstring", { label, source: { property } })
//   }
//   /** Substring index over one String property of an edge label: candidates for contains, grep and regex filters. */
//   static edgeSubstring(helixSpec: { readonly label: string; readonly property: string }): IndexSpec {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     return new IndexSpec("EdgeSubstring", { label, source: { property } })
//   }
//   /** Substring index over every String property of a node label: candidates for filters on any of them. */
//   static nodeSubstringAllStrings(label: string): IndexSpec {
//     return new IndexSpec("NodeSubstring", { label, source: "all_strings" })
//   }
//   /** Substring index over every String property of an edge label: candidates for filters on any of them. */
//   static edgeSubstringAllStrings(label: string): IndexSpec {
//     return new IndexSpec("EdgeSubstring", { label, source: "all_strings" })
//   }
//   toJSON(): JsonValue {
//     return astTag({ name: this.variant, fields: this.fields })
//   }
// }
//
// /** Canonical lowercase non-nil UUID used by index lifecycle controls. */
// export type IndexOperationId = string
//
// /** CREATE/DROP receipt with decimal-string u64 fields. */
// export type IndexDdlReceipt =
//   | { kind: "accepted"; operation_id: IndexOperationId; index_id: string; generation: string; [key: string]: unknown }
//   | { kind: "existing_operation"; operation_id: IndexOperationId; [key: string]: unknown }
//   | { kind: "already_active"; index_id: string; generation: string; [key: string]: unknown }
//
// /** Durable operation kind returned by lifecycle status. */
// export type IndexOperationKind = "build" | "drop"
// /** Physical family lane returned by lifecycle status. */
// export type IndexFamily = "secondary" | "vector" | "text" | "substring"
// /** Frozen stage returned by lifecycle status. */
// export type IndexOperationStage =
//   | "scan"
//   | "scan_partitions"
//   | "catch_up"
//   | "validate"
//   | "validate_descriptor"
//   | "validate_legacy_physical"
//   | "compact"
//   | "prepare_manifests"
//   | "validate_manifests"
//   | "activate"
//   | "delete_entries"
//   | "retire_cache"
//   | "delete_physical"
//   | "delete_deltas"
//   | "delete_metadata"
//   | "finalize"
//   | "aborting_delete_entries"
//   | "aborting_retire_cache"
//   | "aborting_delete_physical"
//   | "aborting_delete_deltas"
//   | "aborting_delete_metadata"
//   | "aborting_finalize"
// /** Stable reason a blocked operation requires explicit control. */
// export type IndexOperationBlockerCode =
//   | "invalid_source_data"
//   | "uniqueness_violation"
//   | "oversized_entity"
//   | "manifest_limit"
//   | "object_store_configuration_unavailable"
//   | "invariant_violation"
//
// /** Stable machine-readable lifecycle API error. */
// export type IndexErrorCode =
//   | "index_lifecycle_unavailable"
//   | "index_already_exists"
//   | "index_definition_conflict"
//   | "index_busy"
//   | "index_not_found"
//   | "index_operation_not_found"
//   | "index_operation_not_abortable"
//   | "index_id_exhausted"
//   | "vector_physical_id_exhausted"
//   | "index_generation_exhausted"
//   | "index_revision_exhausted"
//   | "index_operation_revision_exhausted"
//   | "stale_index_generation"
//
// /** Decimal-string bounded-work counters. */
// export interface IndexOperationProgress {
//   entities: string
//   input_bytes: string
//   output_operations: string
//   output_bytes: string
//   [key: string]: unknown
// }
//
// /** Fields present in every lifecycle status variant. */
// export interface IndexOperationStatusCommon {
//   operation_id: IndexOperationId
//   index_id: string
//   generation: string
//   operation_kind: IndexOperationKind
//   family: IndexFamily
//   stage: IndexOperationStage
//   attempt: number
//   progress: IndexOperationProgress
//   [key: string]: unknown
// }
//
// /** Status union. Additive response fields remain forward-compatible. */
// export type IndexOperationStatus =
//   | (IndexOperationStatusCommon & { status: "queued" })
//   | (IndexOperationStatusCommon & { status: "running" })
//   | (IndexOperationStatusCommon & {
//       status: "blocked"
//       blocker_code: IndexOperationBlockerCode
//       message?: undefined | string | null
//     })
//   | (IndexOperationStatusCommon & { status: "succeeded" })
//   | (IndexOperationStatusCommon & { status: "aborted" })
//
// /** Validate the frozen lowercase non-nil UUID control identifier. */
// function indexOperationId(value: string): IndexOperationId {
//   if (
//     !/^(?!00000000-0000-0000-0000-000000000000$)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
//       value
//     )
//   )
//     throw new TypeError(`index operation ID must be a canonical lowercase non-nil UUID: ${value}`)
//   return value
// }
//
// const INDEX_OPERATION_KINDS: readonly IndexOperationKind[] = ["build", "drop"]
// const INDEX_FAMILIES: readonly IndexFamily[] = ["secondary", "vector", "text", "substring"]
// const INDEX_OPERATION_BLOCKERS: readonly IndexOperationBlockerCode[] = [
//   "invalid_source_data",
//   "uniqueness_violation",
//   "oversized_entity",
//   "manifest_limit",
//   "object_store_configuration_unavailable",
//   "invariant_violation"
// ]
// const INDEX_OPERATION_STAGES: readonly IndexOperationStage[] = [
//   "scan",
//   "scan_partitions",
//   "catch_up",
//   "validate",
//   "validate_descriptor",
//   "validate_legacy_physical",
//   "compact",
//   "prepare_manifests",
//   "validate_manifests",
//   "activate",
//   "delete_entries",
//   "retire_cache",
//   "delete_physical",
//   "delete_deltas",
//   "delete_metadata",
//   "finalize",
//   "aborting_delete_entries",
//   "aborting_retire_cache",
//   "aborting_delete_physical",
//   "aborting_delete_deltas",
//   "aborting_delete_metadata",
//   "aborting_finalize"
// ]
//
// /** Require the object shape shared by tagged lifecycle responses. */
// function lifecycleRecord(helixSpec: { readonly value: unknown; readonly contract: string }): Record<string, unknown> {
//   const value = helixSpec.value
//   const contract = helixSpec.contract
//   if (typeof value !== "object" || P.isNull(value) || A.isArray(value))
//     throw new TypeError(`${contract} must be a JSON object`)
//   return value as Record<string, unknown>
// }
//
// /** Read one required string field without coercing caller data. */
// function lifecycleString(helixSpec: { readonly record: Record<string, unknown>; readonly field: string }): string {
//   const record = helixSpec.record
//   const field = helixSpec.field
//   const value = record[field]
//   if (typeof value !== "string") throw new TypeError(`${field} must be a string`)
//   return value
// }
//
// /** Validate a canonical decimal-string u64 and preserve its wire form. */
// function lifecycleU64(helixSpec: {
//   readonly value: unknown
//   readonly field: string
//   readonly allowZero: boolean
// }): string {
//   const value = helixSpec.value
//   const field = helixSpec.field
//   const allowZero = helixSpec.allowZero
//   if (typeof value !== "string" || !/^(?:0|[1-9][0-9]*)$/.test(value))
//     throw new TypeError(`${field} must be a canonical unsigned decimal string`)
//   const parsed = BigInt(value)
//   if ((!allowZero && parsed === 0n) || parsed > 18_446_744_073_709_551_615n)
//     throw new TypeError(`${field} is outside the u64 range`)
//   return value
// }
//
// /** Decode and validate one CREATE/DROP receipt while ignoring additive fields. */
// export function parseIndexDdlReceipt(value: unknown): IndexDdlReceipt {
//   const receipt = lifecycleRecord({ value, contract: "index DDL receipt" })
//   const kind = lifecycleString({ record: receipt, field: "kind" })
//   if (sameWord(kind, "accepted")) {
//     indexOperationId(lifecycleString({ record: receipt, field: "operation_id" }))
//     lifecycleU64({ value: receipt.index_id, field: "index_id", allowZero: false })
//     lifecycleU64({ value: receipt.generation, field: "generation", allowZero: false })
//   } else if (sameWord(kind, "existing_operation")) {
//     indexOperationId(lifecycleString({ record: receipt, field: "operation_id" }))
//   } else if (sameWord(kind, "already_active")) {
//     lifecycleU64({ value: receipt.index_id, field: "index_id", allowZero: false })
//     lifecycleU64({ value: receipt.generation, field: "generation", allowZero: false })
//   } else {
//     throw new TypeError(`unknown index DDL receipt kind: ${kind}`)
//   }
//   return receipt as IndexDdlReceipt
// }
//
// /** Decode and validate one lifecycle status while ignoring additive fields. */
// export function parseIndexOperationStatus(value: unknown): IndexOperationStatus {
//   const status = lifecycleRecord({ value, contract: "index operation status" })
//   const tag = lifecycleString({ record: status, field: "status" })
//   if (!["queued", "running", "blocked", "succeeded", "aborted"].has(tag))
//     throw new TypeError(`unknown index operation status: ${tag}`)
//   indexOperationId(lifecycleString({ record: status, field: "operation_id" }))
//   lifecycleU64({ value: status.index_id, field: "index_id", allowZero: false })
//   lifecycleU64({ value: status.generation, field: "generation", allowZero: false })
//   const operationKind = lifecycleString({ record: status, field: "operation_kind" }) as IndexOperationKind
//   if (!A.contains(INDEX_OPERATION_KINDS, operationKind)) throw new TypeError(`unknown index operation kind: ${operationKind}`)
//   const family = lifecycleString({ record: status, field: "family" }) as IndexFamily
//   if (!A.contains(INDEX_FAMILIES, family)) throw new TypeError(`unknown index family: ${family}`)
//   const stage = lifecycleString({ record: status, field: "stage" }) as IndexOperationStage
//   if (!A.contains(INDEX_OPERATION_STAGES, stage)) throw new TypeError(`unknown index operation stage: ${stage}`)
//   if (!Number.isInteger(status.attempt) || (status.attempt as number) < 0 || (status.attempt as number) > 4_294_967_295)
//     throw new TypeError("attempt must be a u32 JSON number")
//   const progress = lifecycleRecord({ value: status.progress, contract: "index operation progress" })
//   lifecycleU64({ value: progress.entities, field: "progress.entities", allowZero: true })
//   lifecycleU64({ value: progress.input_bytes, field: "progress.input_bytes", allowZero: true })
//   lifecycleU64({ value: progress.output_operations, field: "progress.output_operations", allowZero: true })
//   lifecycleU64({ value: progress.output_bytes, field: "progress.output_bytes", allowZero: true })
//   if (tag === "blocked") {
//     const blocker = lifecycleString({ record: status, field: "blocker_code" }) as IndexOperationBlockerCode
//     if (!A.contains(INDEX_OPERATION_BLOCKERS, blocker)) throw new TypeError(`unknown index operation blocker: ${blocker}`)
//     if (P.isNotUndefined(status.message) && P.isNotNull(status.message) && typeof status.message !== "string")
//       throw new TypeError("message must be a string or null when present")
//   }
//   if (tag === "aborted" && (operationKind !== "build" || !Str.startsWith("aborting_")(stage)))
//     throw new TypeError("aborted status must describe build cleanup")
//   return status as IndexOperationStatus
// }
//
// type StepStyle = "unit" | "newtype" | "tuple" | "struct"
//
// export class Step implements Encodable {
//   variant: string
//   style: StepStyle
//   payload?: unknown
//   private constructor(variant: string, style: StepStyle, payload?: unknown) {
//     this.variant = variant
//     this.style = style
//     this.payload = payload
//   }
//
//   static n(nodes: NodeRef): Step {
//     return Step.newtype({ name: "N", value: nodes })
//   }
//
//   static nWhere(predicate: SourcePredicate): Step {
//     return Step.newtype({ name: "NWhere", value: predicate })
//   }
//
//   static shortestPath(helixSpec: {
//     readonly source: NodeRef
//     readonly target: NodeRef
//     readonly maxDepth: number
//     readonly options?: { label?: undefined | string | null; direction?: undefined | ShortestPathDirection }
//   }): Step {
//     const source = helixSpec.source
//     const target = helixSpec.target
//     const maxDepth = helixSpec.maxDepth
//     const options = P.isUndefined(helixSpec.options) ? {} : helixSpec.options
//     return Step.struct({
//       name: "ShortestPath",
//       fields: {
//         source,
//         target,
//         label: options.label,
//         direction: ((helixHeld) => P.isNullish(helixHeld) ? ShortestPathDirection.Out : helixHeld)(options.direction),
//         max_depth: maxDepth
//       }
//     })
//   }
//
//   static e(edges: EdgeRef): Step {
//     return Step.newtype({ name: "E", value: edges })
//   }
//
//   static eWhere(predicate: SourcePredicate): Step {
//     return Step.newtype({ name: "EWhere", value: predicate })
//   }
//
//   static vectorSearchNodes(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly queryVector: PropertyInput
//     readonly k: StreamBound
//     readonly tenantValue?: PropertyInput | null
//   }): Step {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const queryVector = helixSpec.queryVector
//     const k = helixSpec.k
//     const tenantValue = helixSpec.tenantValue
//     return Step.struct({
//       name: "VectorSearchNodes",
//       fields: {
//         label,
//         property,
//         tenant_value: tenantValue,
//         query_vector: queryVector,
//         k
//       }
//     })
//   }
//
//   static textSearchNodes(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly queryText: PropertyInput
//     readonly k: StreamBound
//     readonly tenantValue?: PropertyInput | null
//   }): Step {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const queryText = helixSpec.queryText
//     const k = helixSpec.k
//     const tenantValue = helixSpec.tenantValue
//     return Step.struct({
//       name: "TextSearchNodes",
//       fields: {
//         label,
//         property,
//         tenant_value: tenantValue,
//         query_text: queryText,
//         k
//       }
//     })
//   }
//
//   static vectorSearchEdges(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly queryVector: PropertyInput
//     readonly k: StreamBound
//     readonly tenantValue?: PropertyInput | null
//   }): Step {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const queryVector = helixSpec.queryVector
//     const k = helixSpec.k
//     const tenantValue = helixSpec.tenantValue
//     return Step.struct({
//       name: "VectorSearchEdges",
//       fields: {
//         label,
//         property,
//         tenant_value: tenantValue,
//         query_vector: queryVector,
//         k
//       }
//     })
//   }
//
//   static vectorSearchNodesWithin(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly queryVector: PropertyInput
//     readonly k: StreamBound
//     readonly tenantValue?: PropertyInput | null
//   }): Step {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const queryVector = helixSpec.queryVector
//     const k = helixSpec.k
//     const tenantValue = helixSpec.tenantValue
//     return Step.struct({
//       name: "VectorSearchNodesWithin",
//       fields: {
//         label,
//         property,
//         tenant_value: tenantValue,
//         query_vector: queryVector,
//         k
//       }
//     })
//   }
//
//   static vectorSearchEdgesWithin(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly queryVector: PropertyInput
//     readonly k: StreamBound
//     readonly tenantValue?: PropertyInput | null
//   }): Step {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const queryVector = helixSpec.queryVector
//     const k = helixSpec.k
//     const tenantValue = helixSpec.tenantValue
//     return Step.struct({
//       name: "VectorSearchEdgesWithin",
//       fields: {
//         label,
//         property,
//         tenant_value: tenantValue,
//         query_vector: queryVector,
//         k
//       }
//     })
//   }
//
//   static textSearchNodesWithin(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly queryText: PropertyInput
//     readonly k: StreamBound
//     readonly tenantValue?: PropertyInput | null
//   }): Step {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const queryText = helixSpec.queryText
//     const k = helixSpec.k
//     const tenantValue = helixSpec.tenantValue
//     return Step.struct({
//       name: "TextSearchNodesWithin",
//       fields: {
//         label,
//         property,
//         tenant_value: tenantValue,
//         query_text: queryText,
//         k
//       }
//     })
//   }
//
//   static textSearchEdgesWithin(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly queryText: PropertyInput
//     readonly k: StreamBound
//     readonly tenantValue?: PropertyInput | null
//   }): Step {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const queryText = helixSpec.queryText
//     const k = helixSpec.k
//     const tenantValue = helixSpec.tenantValue
//     return Step.struct({
//       name: "TextSearchEdgesWithin",
//       fields: {
//         label,
//         property,
//         tenant_value: tenantValue,
//         query_text: queryText,
//         k
//       }
//     })
//   }
//
//   static textSearchEdges(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly queryText: PropertyInput
//     readonly k: StreamBound
//     readonly tenantValue?: PropertyInput | null
//   }): Step {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const queryText = helixSpec.queryText
//     const k = helixSpec.k
//     const tenantValue = helixSpec.tenantValue
//     return Step.struct({
//       name: "TextSearchEdges",
//       fields: {
//         label,
//         property,
//         tenant_value: tenantValue,
//         query_text: queryText,
//         k
//       }
//     })
//   }
//
//   static grepNodesWithin(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly pattern: GrepPattern
//   }): Step {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const pattern = helixSpec.pattern
//     return Step.struct({ name: "GrepNodesWithin", fields: { label, property, pattern } })
//   }
//
//   static grepEdgesWithin(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly pattern: GrepPattern
//   }): Step {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const pattern = helixSpec.pattern
//     return Step.struct({ name: "GrepEdgesWithin", fields: { label, property, pattern } })
//   }
//
//   static out(label?: string | null): Step {
//     return Step.newtype({ name: "Out", value: P.isNullish(label) ? null : label })
//   }
//
//   static in(label?: string | null): Step {
//     return Step.newtype({ name: "In", value: P.isNullish(label) ? null : label })
//   }
//
//   static both(label?: string | null): Step {
//     return Step.newtype({ name: "Both", value: P.isNullish(label) ? null : label })
//   }
//
//   static outE(label?: string | null): Step {
//     return Step.newtype({ name: "OutE", value: P.isNullish(label) ? null : label })
//   }
//
//   static inE(label?: string | null): Step {
//     return Step.newtype({ name: "InE", value: P.isNullish(label) ? null : label })
//   }
//
//   static bothE(label?: string | null): Step {
//     return Step.newtype({ name: "BothE", value: P.isNullish(label) ? null : label })
//   }
//
//   static outN(): Step {
//     return Step.unit("OutN")
//   }
//
//   static inN(): Step {
//     return Step.unit("InN")
//   }
//
//   static otherN(): Step {
//     return Step.unit("OtherN")
//   }
//
//   static has(helixSpec: { readonly property: string; readonly value: PropertyValueInput }): Step {
//     const property = helixSpec.property
//     const value = helixSpec.value
//     return Step.tuple({ name: "Has", values: [property, PropertyValue.from(value)] })
//   }
//
//   static hasLabel(label: string): Step {
//     return Step.newtype({ name: "HasLabel", value: label })
//   }
//
//   static hasKey(property: string): Step {
//     return Step.newtype({ name: "HasKey", value: property })
//   }
//
//   static where(predicate: Predicate): Step {
//     return Step.newtype({ name: "Where", value: predicate })
//   }
//
//   static dedup(): Step {
//     return Step.unit("Dedup")
//   }
//
//   static within(name: string): Step {
//     return Step.newtype({ name: "Within", value: name })
//   }
//
//   static without(name: string): Step {
//     return Step.newtype({ name: "Without", value: name })
//   }
//
//   static edgeHas(helixSpec: { readonly property: string; readonly value: PropertyInput }): Step {
//     const property = helixSpec.property
//     const value = helixSpec.value
//     return Step.tuple({ name: "EdgeHas", values: [property, value] })
//   }
//
//   static edgeHasLabel(label: string): Step {
//     return Step.newtype({ name: "EdgeHasLabel", value: label })
//   }
//
//   static limit(bound: StreamBound): Step {
//     return sameWord(bound.variant, "Literal")
//       ? Step.newtype({ name: "Limit", value: bound.payload })
//       : Step.newtype({ name: "LimitBy", value: bound.payload })
//   }
//
//   static skip(bound: StreamBound): Step {
//     return sameWord(bound.variant, "Literal")
//       ? Step.newtype({ name: "Skip", value: bound.payload })
//       : Step.newtype({ name: "SkipBy", value: bound.payload })
//   }
//
//   static range(helixSpec: { readonly start: StreamBound; readonly end: StreamBound }): Step {
//     const start = helixSpec.start
//     const end = helixSpec.end
//     return sameWord(start.variant, "Literal") && sameWord(end.variant, "Literal")
//       ? Step.tuple({ name: "Range", values: [start.payload, end.payload] })
//       : Step.tuple({ name: "RangeBy", values: [start, end] })
//   }
//
//   static as(name: string): Step {
//     return Step.newtype({ name: "As", value: name })
//   }
//
//   static store(name: string): Step {
//     return Step.newtype({ name: "Store", value: name })
//   }
//
//   static select(name: string): Step {
//     return Step.newtype({ name: "Select", value: name })
//   }
//
//   static bind(name: string): Step {
//     return Step.newtype({ name: "Bind", value: validateBindingName(name) })
//   }
//
//   static count(): Step {
//     return Step.unit("Count")
//   }
//
//   static exists(): Step {
//     return Step.unit("Exists")
//   }
//
//   static id(): Step {
//     return Step.unit("Id")
//   }
//
//   static label(): Step {
//     return Step.unit("Label")
//   }
//
//   static values(properties: string[]): Step {
//     return Step.newtype({ name: "Values", value: properties })
//   }
//
//   static valueMap(properties?: string[] | null): Step {
//     return Step.newtype({ name: "ValueMap", value: P.isNullish(properties) ? null : properties })
//   }
//
//   static project(projections: ProjectionInput[]): Step {
//     return Step.newtype({ name: "Project", value: A.map(projections, Projection.from) })
//   }
//
//   static projectBindings(helixSpec: { readonly projections: BindingProjection[]; readonly distinct?: boolean }): Step {
//     const projections = helixSpec.projections
//     const distinct = P.isUndefined(helixSpec.distinct) ? false : helixSpec.distinct
//     return Step.struct({ name: "ProjectBindings", fields: { projections, distinct } })
//   }
//
//   static edgeProperties(): Step {
//     return Step.unit("EdgeProperties")
//   }
//
//   static createIndex(helixSpec: { readonly spec: IndexSpec; readonly ifNotExists: boolean }): Step {
//     const spec = helixSpec.spec
//     const ifNotExists = helixSpec.ifNotExists
//     return Step.struct({ name: "CreateIndex", fields: { spec, if_not_exists: ifNotExists } })
//   }
//
//   static dropIndex(spec: IndexSpec): Step {
//     return Step.struct({ name: "DropIndex", fields: { spec } })
//   }
//
//   /** Build the raw AST terminal for an exact-scope operation lookup. */
//   static getIndexOperation(operationId: string): Step {
//     return Step.struct({ name: "GetIndexOperation", fields: { operation_id: indexOperationId(operationId) } })
//   }
//
//   /** Build the raw AST terminal for a convergent blocked-operation retry. */
//   static retryIndexOperation(operationId: string): Step {
//     return Step.struct({ name: "RetryIndexOperation", fields: { operation_id: indexOperationId(operationId) } })
//   }
//
//   /** Build the raw AST terminal for build-abort cleanup. */
//   static abortIndexOperation(operationId: string): Step {
//     return Step.struct({ name: "AbortIndexOperation", fields: { operation_id: indexOperationId(operationId) } })
//   }
//
//   static createVectorIndexNodes(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly dimension: number
//     readonly metric: VectorDistanceMetric
//     readonly tenantProperty?: string | null
//   }): Step {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const dimension = helixSpec.dimension
//     const metric = helixSpec.metric
//     const tenantProperty = helixSpec.tenantProperty
//     return Step.createIndex({
//       spec: IndexSpec.nodeVector({ label, property, dimension, metric, tenantProperty }),
//       ifNotExists: true
//     })
//   }
//
//   static createVectorIndexEdges(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly dimension: number
//     readonly metric: VectorDistanceMetric
//     readonly tenantProperty?: string | null
//   }): Step {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const dimension = helixSpec.dimension
//     const metric = helixSpec.metric
//     const tenantProperty = helixSpec.tenantProperty
//     return Step.createIndex({
//       spec: IndexSpec.edgeVector({ label, property, dimension, metric, tenantProperty }),
//       ifNotExists: true
//     })
//   }
//
//   static createTextIndexNodes(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly tenantProperty?: string | null
//   }): Step {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const tenantProperty = helixSpec.tenantProperty
//     return Step.createIndex({ spec: IndexSpec.nodeText({ label, property, tenantProperty }), ifNotExists: true })
//   }
//
//   static createTextIndexEdges(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly tenantProperty?: string | null
//   }): Step {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const tenantProperty = helixSpec.tenantProperty
//     return Step.createIndex({ spec: IndexSpec.edgeText({ label, property, tenantProperty }), ifNotExists: true })
//   }
//
//   static addN(helixSpec: { readonly label: string; readonly properties: [string, PropertyInput][] }): Step {
//     const label = helixSpec.label
//     const properties = helixSpec.properties
//     return Step.struct({ name: "AddN", fields: { label, properties } })
//   }
//
//   static addE(helixSpec: {
//     readonly label: string
//     readonly to: NodeRef
//     readonly properties: [string, PropertyInput][]
//   }): Step {
//     const label = helixSpec.label
//     const to = helixSpec.to
//     const properties = helixSpec.properties
//     return Step.struct({ name: "AddE", fields: { label, to, properties } })
//   }
//
//   static setProperty(helixSpec: { readonly name: string; readonly value: PropertyInput }): Step {
//     const name = helixSpec.name
//     const value = helixSpec.value
//     return Step.tuple({ name: "SetProperty", values: [name, value] })
//   }
//
//   static removeProperty(name: string): Step {
//     return Step.newtype({ name: "RemoveProperty", value: name })
//   }
//
//   static drop(): Step {
//     return Step.unit("Drop")
//   }
//
//   static dropEdge(to: NodeRef): Step {
//     return Step.newtype({ name: "DropEdge", value: to })
//   }
//
//   static dropEdgeLabeled(helixSpec: { readonly to: NodeRef; readonly label: string }): Step {
//     const to = helixSpec.to
//     const label = helixSpec.label
//     return Step.struct({ name: "DropEdgeLabeled", fields: { to, label } })
//   }
//
//   static dropEdgeById(edges: EdgeRef): Step {
//     return Step.newtype({ name: "DropEdgeById", value: edges })
//   }
//
//   static orderBy(helixSpec: { readonly property: string; readonly order: Order }): Step {
//     const property = helixSpec.property
//     const order = helixSpec.order
//     return Step.tuple({ name: "OrderBy", values: [property, order] })
//   }
//
//   static orderByMultiple(orderings: [string, Order][]): Step {
//     return Step.newtype({ name: "OrderByMultiple", value: orderings })
//   }
//
//   static repeat(config: RepeatConfig): Step {
//     return Step.newtype({ name: "Repeat", value: config })
//   }
//
//   static union(traversals: SubTraversal[]): Step {
//     return Step.newtype({ name: "Union", value: traversals })
//   }
//
//   static choose(helixSpec: {
//     readonly condition: Predicate
//     readonly thenTraversal: SubTraversal
//     readonly elseTraversal?: SubTraversal | null
//   }): Step {
//     const condition = helixSpec.condition
//     const thenTraversal = helixSpec.thenTraversal
//     const elseTraversal = helixSpec.elseTraversal
//     return Step.struct({
//       name: "Choose",
//       fields: {
//         condition,
//         then_traversal: thenTraversal,
//         else_traversal: elseTraversal
//       }
//     })
//   }
//
//   static coalesce(traversals: SubTraversal[]): Step {
//     return Step.newtype({ name: "Coalesce", value: traversals })
//   }
//
//   static optional(traversal: SubTraversal): Step {
//     return Step.newtype({ name: "Optional", value: traversal })
//   }
//
//   static group(property: string): Step {
//     return Step.newtype({ name: "Group", value: property })
//   }
//
//   static groupCount(property: string): Step {
//     return Step.newtype({ name: "GroupCount", value: property })
//   }
//
//   static aggregateBy(helixSpec: { readonly fn: AggregateFunction; readonly property: string }): Step {
//     const fn = helixSpec.fn
//     const property = helixSpec.property
//     return Step.tuple({ name: "AggregateBy", values: [fn, property] })
//   }
//
//   static fold(): Step {
//     return Step.unit("Fold")
//   }
//
//   static unfold(): Step {
//     return Step.unit("Unfold")
//   }
//
//   static path(): Step {
//     return Step.unit("Path")
//   }
//
//   static simplePath(): Step {
//     return Step.unit("SimplePath")
//   }
//
//   static withSack(initial: PropertyValueInput): Step {
//     return Step.newtype({ name: "WithSack", value: PropertyValue.from(initial) })
//   }
//
//   static sackSet(property: string): Step {
//     return Step.newtype({ name: "SackSet", value: property })
//   }
//
//   static sackAdd(property: string): Step {
//     return Step.newtype({ name: "SackAdd", value: property })
//   }
//
//   static sackGet(): Step {
//     return Step.unit("SackGet")
//   }
//
//   static inject(name: string): Step {
//     return Step.newtype({ name: "Inject", value: name })
//   }
//
//   private static unit(name: string): Step {
//     return new Step(name, "unit")
//   }
//
//   private static newtype(helixSpec: { readonly name: string; readonly value: unknown }): Step {
//     const name = helixSpec.name
//     const value = helixSpec.value
//     return new Step(name, "newtype", value)
//   }
//
//   private static tuple(helixSpec: { readonly name: string; readonly values: unknown[] }): Step {
//     const name = helixSpec.name
//     const values = helixSpec.values
//     return new Step(name, "tuple", values)
//   }
//
//   private static struct(helixSpec: { readonly name: string; readonly fields: Record<string, unknown> }): Step {
//     const name = helixSpec.name
//     const fields = helixSpec.fields
//     return new Step(name, "struct", fields)
//   }
//
//   toAst(input?: JsonValue | null): JsonValue {
//     const hasExplicitInput = A.isReadonlyArrayNonEmpty(arguments)
//     const current = hasExplicitInput ? input : "context"
//     const requiredInput = (): JsonValue => {
//       if (P.isNullish(current)) throw new TypeError(`step ${this.variant} requires a source AST node`)
//       return current
//     }
//     const inputField = (): Record<string, unknown> => (P.isNullish(current) ? {} : { input: current })
//     const unary = (helixSpec: { readonly name: string; readonly fields?: Record<string, unknown> }) => {
//       const name = helixSpec.name
//       const fields = P.isUndefined(helixSpec.fields) ? {} : helixSpec.fields
//       return astTag({ name, fields: { input: requiredInput(), ...fields } })
//     }
//     switch (this.variant) {
//       case "N":
//         return astTag({ name: "Nodes", fields: { reference: this.payload } })
//       case "NWhere":
//         return astTag({ name: "NodesWhere", fields: { predicate: this.payload } })
//       case "ShortestPath":
//         return astTag({ name: "ShortestPath", fields: this.payload as Record<string, unknown> })
//       case "E":
//         return astTag({ name: "Edges", fields: { reference: this.payload } })
//       case "EWhere":
//         return astTag({ name: "EdgesWhere", fields: { predicate: this.payload } })
//       case "VectorSearchNodes":
//       case "TextSearchNodes":
//       case "VectorSearchEdges":
//       case "TextSearchEdges":
//         return astTag({ name: this.variant, fields: this.payload as Record<string, unknown> })
//       case "VectorSearchNodesWithin":
//       case "VectorSearchEdgesWithin":
//       case "TextSearchNodesWithin":
//       case "TextSearchEdgesWithin":
//       case "GrepNodesWithin":
//       case "GrepEdgesWithin":
//         return unary({ name: this.variant, fields: this.payload as Record<string, unknown> })
//       case "Out":
//       case "In":
//       case "Both":
//       case "OutE":
//       case "InE":
//       case "BothE":
//         return unary({ name: this.variant, fields: { label: this.payload } })
//       case "OutN":
//       case "InN":
//       case "OtherN":
//       case "Dedup":
//       case "Count":
//       case "Exists":
//       case "Id":
//       case "Label":
//       case "EdgeProperties":
//       case "Fold":
//       case "Unfold":
//       case "Path":
//       case "SimplePath":
//       case "SackGet":
//         return unary({ name: this.variant })
//       case "Has": {
//         const [property, value] = this.payload as [string, PropertyValue]
//         return unary({ name: "Has", fields: { property, value } })
//       }
//       case "HasLabel":
//         return unary({ name: "HasLabel", fields: { label: this.payload } })
//       case "HasKey":
//         return unary({ name: "HasKey", fields: { property: this.payload } })
//       case "Where":
//         return unary({ name: "Where", fields: { predicate: this.payload } })
//       case "Within":
//         return unary({ name: "Within", fields: { variable: this.payload } })
//       case "Without":
//         return unary({ name: "Without", fields: { variable: this.payload } })
//       case "EdgeHas": {
//         const [property, value] = this.payload as [string, PropertyInput]
//         return unary({ name: "EdgeHas", fields: { property, value } })
//       }
//       case "EdgeHasLabel":
//         return unary({ name: "EdgeHasLabel", fields: { label: this.payload } })
//       case "Limit":
//         return unary({ name: "Limit", fields: { count: astBoundLiteral(this.payload) } })
//       case "LimitBy":
//         return unary({ name: "Limit", fields: { count: astBoundExpr(this.payload) } })
//       case "Skip":
//         return unary({ name: "Skip", fields: { count: astBoundLiteral(this.payload) } })
//       case "SkipBy":
//         return unary({ name: "Skip", fields: { count: astBoundExpr(this.payload) } })
//       case "Range": {
//         const [start, end] = this.payload as unknown[]
//         return unary({ name: "Range", fields: { start: astBoundLiteral(start), end: astBoundLiteral(end) } })
//       }
//       case "RangeBy": {
//         const [start, end] = this.payload as [StreamBound, StreamBound]
//         return unary({ name: "Range", fields: { start, end } })
//       }
//       case "As":
//       case "Store":
//       case "Select":
//       case "Bind":
//         return unary({ name: this.variant, fields: { name: this.payload } })
//       case "Inject":
//         return astTag({ name: "Inject", fields: { ...inputField(), variable: this.payload } })
//       case "Values":
//         return unary({ name: "Values", fields: { properties: this.payload } })
//       case "ValueMap":
//         return unary({ name: "ValueMap", fields: { properties: this.payload } })
//       case "Project":
//         return unary({ name: "Project", fields: { projections: this.payload } })
//       case "ProjectBindings":
//         return unary({ name: "ProjectBindings", fields: this.payload as Record<string, unknown> })
//       case "CreateIndex":
//       case "DropIndex":
//       case "GetIndexOperation":
//       case "RetryIndexOperation":
//       case "AbortIndexOperation":
//         return astTag({ name: this.variant, fields: this.payload as Record<string, unknown> })
//       case "AddN":
//         return astTag({ name: "AddN", fields: { ...inputField(), ...(this.payload as Record<string, unknown>) } })
//       case "AddE":
//         return unary({ name: "AddE", fields: this.payload as Record<string, unknown> })
//       case "SetProperty": {
//         const [name, value] = this.payload as [string, PropertyInput]
//         return unary({ name: "SetProperty", fields: { name, value } })
//       }
//       case "RemoveProperty":
//         return unary({ name: "RemoveProperty", fields: { name: this.payload } })
//       case "Drop":
//         return unary({ name: "Drop" })
//       case "DropEdge":
//         return unary({ name: "DropEdge", fields: { to: this.payload } })
//       case "DropEdgeLabeled":
//         return unary({ name: "DropEdgeLabeled", fields: this.payload as Record<string, unknown> })
//       case "DropEdgeById":
//         return astTag({ name: "DropEdgeById", fields: { ...inputField(), edges: this.payload } })
//       case "OrderBy": {
//         const [property, order] = this.payload as [string, Order]
//         return unary({ name: "OrderBy", fields: { property, order } })
//       }
//       case "OrderByMultiple":
//         return unary({ name: "OrderByMultiple", fields: { orderings: this.payload } })
//       case "Repeat":
//         return unary({ name: "Repeat", fields: { config: this.payload } })
//       case "Union":
//         return unary({ name: "Union", fields: { traversals: this.payload } })
//       case "Choose":
//         return unary({ name: "Choose", fields: this.payload as Record<string, unknown> })
//       case "Coalesce":
//         return unary({ name: "Coalesce", fields: { traversals: this.payload } })
//       case "Optional":
//         return unary({ name: "Optional", fields: { traversal: this.payload } })
//       case "Group":
//         return unary({ name: "Group", fields: { property: this.payload } })
//       case "GroupCount":
//         return unary({ name: "GroupCount", fields: { property: this.payload } })
//       case "AggregateBy": {
//         const [fn, property] = this.payload as [AggregateFunction, string]
//         return unary({ name: "AggregateBy", fields: { function: fn, property } })
//       }
//       case "WithSack":
//         return unary({ name: "WithSack", fields: { initial: this.payload } })
//       case "SackSet":
//       case "SackAdd":
//         return unary({ name: this.variant, fields: { property: this.payload } })
//       default:
//         throw new Error(`unknown step: ${this.variant}`)
//     }
//   }
//   toJSON(): JsonValue {
//     return this.toAst()
//   }
// }
//
// function stepsToAst(helixSpec: { readonly steps: Step[]; readonly initial?: JsonValue | null }): JsonValue {
//   const steps = helixSpec.steps
//   const initial = P.isUndefined(helixSpec.initial) ? null : helixSpec.initial
//   let root = initial
//   for (const step of steps) root = step.toAst(root)
//   if (P.isNullish(root)) throw new TypeError("traversal must contain at least one AST node before execution")
//   return root
// }
//
// type PropEntries =
//   | [string, PropertyValueInput | PropertyInput | Expr | ParamRef][]
//   | Record<string, PropertyValueInput | PropertyInput | Expr | ParamRef>
// function propertyEntries(properties?: PropEntries): [string, PropertyInput][] {
//     if (P.isUndefined(properties)) properties = []
//   const entries = A.isArray(properties) ? properties : R.toEntries(properties)
//   return A.map(entries, ([key, value]) => [
//     key,
//     PropertyInput.from(value as PropertyValueInput | Expr | ParamRef | PropertyInput)
//   ])
// }
//
// export type TraversalState = "empty" | "nodes" | "edges" | "terminal"
// export type MutationMode = "read" | "write"
//
// export class Traversal<S extends TraversalState = "nodes", M extends MutationMode = "read"> {
//   steps: Step[] = []
//   state: S = "nodes" as S
//   mode: M = "read" as M
//   constructor(steps?: Step[], state?: S, mode?: M) {
//       if (P.isUndefined(steps)) steps = []
//       if (P.isUndefined(state)) state = "nodes" as S
//       if (P.isUndefined(mode)) mode = "read" as M
//     this.steps = steps
//     this.state = state
//     this.mode = mode
//   }
//   static new(): Traversal<"empty", "read"> {
//     return new Traversal([], "empty", "read")
//   }
//   static fromSteps<S extends TraversalState, M extends MutationMode>(helixSpec: {
//     readonly steps: Step[]
//     readonly state?: S
//     readonly mode?: M
//   }): Traversal<S, M> {
//     const steps = helixSpec.steps
//     const state = P.isUndefined(helixSpec.state) ? ("nodes" as S) : helixSpec.state
//     const mode = P.isUndefined(helixSpec.mode) ? ("read" as M) : helixSpec.mode
//     return new Traversal(steps, state, mode)
//   }
//   toJSON(): JsonValue {
//     return { root: this.intoAst() }
//   }
//   intoAst(): JsonValue {
//     return stepsToAst({ steps: this.steps })
//   }
//   intoSteps(): Step[] {
//     return this.steps
//   }
//   hasTerminal(): boolean {
//     return A.some(this.steps, (s) =>
//       A.contains([
//         "Count",
//         "Exists",
//         "Id",
//         "Label",
//         "Values",
//         "ValueMap",
//         "Project",
//         "ProjectBindings",
//         "EdgeProperties",
//         "CreateIndex",
//         "DropIndex",
//         "GetIndexOperation",
//         "RetryIndexOperation",
//         "AbortIndexOperation",
//         "ShortestPath"
//       ], s.variant)
//     )
//   }
//
//   n(nodes: NodeRef | NodeId | NodeId[] | string): Traversal<"nodes", M> {
//     return this.push({ step: Step.n(NodeRef.from(nodes)), state: "nodes", mode: this.mode }) as Traversal<"nodes", M>
//   }
//
//   nWhere(predicate: SourcePredicate): Traversal<"nodes", M> {
//     return this.push({ step: Step.nWhere(predicate), state: "nodes", mode: this.mode }) as Traversal<"nodes", M>
//   }
//
//   nWithLabel(label: string): Traversal<"nodes", M> {
//     return this.nWhere(SourcePredicate.eq({ property: "$label", value: label }))
//   }
//
//   nWithLabelWhere(helixSpec: { readonly label: string; readonly predicate: SourcePredicate }): Traversal<"nodes", M> {
//     const label = helixSpec.label
//     const predicate = helixSpec.predicate
//     return this.nWhere(SourcePredicate.and([SourcePredicate.eq({ property: "$label", value: label }), predicate]))
//   }
//
//   shortestPath(helixSpec: {
//     readonly source: NodeRef | NodeId | NodeId[] | string
//     readonly target: NodeRef | NodeId | NodeId[] | string
//     readonly maxDepth: number
//     readonly options?: { label?: undefined | string | null; direction?: undefined | ShortestPathDirection }
//   }): Traversal<"terminal", M> {
//     const source = helixSpec.source
//     const target = helixSpec.target
//     const maxDepth = helixSpec.maxDepth
//     const options = P.isUndefined(helixSpec.options) ? {} : helixSpec.options
//     return this.push({
//       step: Step.shortestPath({ source: NodeRef.from(source), target: NodeRef.from(target), maxDepth, options }),
//       state: "terminal",
//       mode: this.mode
//     }) as Traversal<"terminal", M>
//   }
//
//   e(edges: EdgeRef | EdgeId | EdgeId[]): Traversal<"edges", M> {
//     return this.push({ step: Step.e(EdgeRef.from(edges)), state: "edges", mode: this.mode }) as Traversal<"edges", M>
//   }
//
//   eWhere(predicate: SourcePredicate): Traversal<"edges", M> {
//     return this.push({ step: Step.eWhere(predicate), state: "edges", mode: this.mode }) as Traversal<"edges", M>
//   }
//
//   eWithLabel(label: string): Traversal<"edges", M> {
//     return this.eWhere(SourcePredicate.eq({ property: "$label", value: label }))
//   }
//
//   eWithLabelWhere(helixSpec: { readonly label: string; readonly predicate: SourcePredicate }): Traversal<"edges", M> {
//     const label = helixSpec.label
//     const predicate = helixSpec.predicate
//     return this.eWhere(SourcePredicate.and([SourcePredicate.eq({ property: "$label", value: label }), predicate]))
//   }
//
//   vectorSearchNodes(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly queryVector: number[]
//     readonly k: number
//     readonly tenantValue?: PropertyValueInput | null
//   }): Traversal<"nodes", M> {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const queryVector = helixSpec.queryVector
//     const k = helixSpec.k
//     const tenantValue = helixSpec.tenantValue
//     return this.vectorSearchNodesWith({
//       label,
//       property,
//       queryVector: PropertyInput.value(PropertyValue.f32Array(queryVector)),
//       k,
//       tenantValue: P.isNullish(tenantValue) ? null : PropertyInput.value(tenantValue)
//     })
//   }
//
//   vectorSearchNodesWith(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly queryVector: PropertyInput | Expr | ParamRef | PropertyValueInput
//     readonly k: StreamBound | Expr | ParamRef | number | bigint
//     readonly tenantValue?: PropertyInput | Expr | ParamRef | PropertyValueInput | null
//   }): Traversal<"nodes", M> {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const queryVector = helixSpec.queryVector
//     const k = helixSpec.k
//     const tenantValue = helixSpec.tenantValue
//     return this.push({
//       step: Step.vectorSearchNodes({
//         label,
//         property,
//         queryVector: PropertyInput.from(queryVector as never),
//         k: StreamBound.from(k),
//         tenantValue: P.isNullish(tenantValue) ? null : PropertyInput.from(tenantValue as never)
//       }),
//       state: "nodes",
//       mode: this.mode
//     }) as Traversal<"nodes", M>
//   }
//
//   textSearchNodes(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly queryText: string
//     readonly k: number
//     readonly tenantValue?: PropertyValueInput | null
//   }): Traversal<"nodes", M> {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const queryText = helixSpec.queryText
//     const k = helixSpec.k
//     const tenantValue = helixSpec.tenantValue
//     return this.textSearchNodesWith({
//       label,
//       property,
//       queryText,
//       k,
//       tenantValue: P.isNullish(tenantValue) ? null : PropertyInput.value(tenantValue)
//     })
//   }
//
//   textSearchNodesWith(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly queryText: PropertyInput | Expr | ParamRef | PropertyValueInput
//     readonly k: StreamBound | Expr | ParamRef | number | bigint
//     readonly tenantValue?: PropertyInput | Expr | ParamRef | PropertyValueInput | null
//   }): Traversal<"nodes", M> {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const queryText = helixSpec.queryText
//     const k = helixSpec.k
//     const tenantValue = helixSpec.tenantValue
//     return this.push({
//       step: Step.textSearchNodes({
//         label,
//         property,
//         queryText: PropertyInput.from(queryText as never),
//         k: StreamBound.from(k),
//         tenantValue: P.isNullish(tenantValue) ? null : PropertyInput.from(tenantValue as never)
//       }),
//       state: "nodes",
//       mode: this.mode
//     }) as Traversal<"nodes", M>
//   }
//
//   vectorSearchEdges(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly queryVector: number[]
//     readonly k: number
//     readonly tenantValue?: PropertyValueInput | null
//   }): Traversal<"edges", M> {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const queryVector = helixSpec.queryVector
//     const k = helixSpec.k
//     const tenantValue = helixSpec.tenantValue
//     return this.vectorSearchEdgesWith({
//       label,
//       property,
//       queryVector: PropertyInput.value(PropertyValue.f32Array(queryVector)),
//       k,
//       tenantValue: P.isNullish(tenantValue) ? null : PropertyInput.value(tenantValue)
//     })
//   }
//
//   vectorSearchEdgesWith(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly queryVector: PropertyInput | Expr | ParamRef | PropertyValueInput
//     readonly k: StreamBound | Expr | ParamRef | number | bigint
//     readonly tenantValue?: PropertyInput | Expr | ParamRef | PropertyValueInput | null
//   }): Traversal<"edges", M> {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const queryVector = helixSpec.queryVector
//     const k = helixSpec.k
//     const tenantValue = helixSpec.tenantValue
//     return this.push({
//       step: Step.vectorSearchEdges({
//         label,
//         property,
//         queryVector: PropertyInput.from(queryVector as never),
//         k: StreamBound.from(k),
//         tenantValue: P.isNullish(tenantValue) ? null : PropertyInput.from(tenantValue as never)
//       }),
//       state: "edges",
//       mode: this.mode
//     }) as Traversal<"edges", M>
//   }
//
//   /** Rank only the current node/edge stream using its exact IDs as the filter. */
//   vectorSearch<T extends "nodes" | "edges">(
//     this: Traversal<T, M>,
//     helixSpec: {
//       readonly label: string
//       readonly property: string
//       readonly queryVector: number[]
//       readonly k: number
//       readonly tenantValue?: PropertyValueInput | null
//     }
//   ): Traversal<T, M> {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const queryVector = helixSpec.queryVector
//     const k = helixSpec.k
//     const tenantValue = helixSpec.tenantValue
//     return this.vectorSearchWith({
//       label,
//       property,
//       queryVector: PropertyInput.value(PropertyValue.f32Array(queryVector)),
//       k,
//       tenantValue: P.isNullish(tenantValue) ? null : PropertyInput.value(tenantValue)
//     })
//   }
//
//   /** Runtime-input form of traversal-scoped vector ranking. */
//   vectorSearchWith<T extends "nodes" | "edges">(
//     this: Traversal<T, M>,
//     helixSpec: {
//       readonly label: string
//       readonly property: string
//       readonly queryVector: PropertyInput | Expr | ParamRef | PropertyValueInput
//       readonly k: StreamBound | Expr | ParamRef | number | bigint
//       readonly tenantValue?: PropertyInput | Expr | ParamRef | PropertyValueInput | null
//     }
//   ): Traversal<T, M> {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const queryVector = helixSpec.queryVector
//     const k = helixSpec.k
//     const tenantValue = helixSpec.tenantValue
//     const step =
//       sameWord(this.state, "nodes")
//         ? Step.vectorSearchNodesWithin({
//             label,
//             property,
//             queryVector: PropertyInput.from(queryVector as never),
//             k: StreamBound.from(k),
//             tenantValue: P.isNullish(tenantValue) ? null : PropertyInput.from(tenantValue as never)
//           })
//         : Step.vectorSearchEdgesWithin({
//             label,
//             property,
//             queryVector: PropertyInput.from(queryVector as never),
//             k: StreamBound.from(k),
//             tenantValue: P.isNullish(tenantValue) ? null : PropertyInput.from(tenantValue as never)
//           })
//     return this.push({ step, state: this.state, mode: this.mode }) as Traversal<T, M>
//   }
//
//   /** Rank only the current node/edge stream by BM25 score. */
//   textSearch<T extends "nodes" | "edges">(
//     this: Traversal<T, M>,
//     helixSpec: {
//       readonly label: string
//       readonly property: string
//       readonly queryText: string
//       readonly k: number
//       readonly tenantValue?: PropertyValueInput | null
//     }
//   ): Traversal<T, M> {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const queryText = helixSpec.queryText
//     const k = helixSpec.k
//     const tenantValue = helixSpec.tenantValue
//     return this.textSearchWith({
//       label,
//       property,
//       queryText,
//       k,
//       tenantValue: P.isNullish(tenantValue) ? null : PropertyInput.value(tenantValue)
//     })
//   }
//
//   /** Runtime-input form of traversal-scoped BM25 ranking. */
//   textSearchWith<T extends "nodes" | "edges">(
//     this: Traversal<T, M>,
//     helixSpec: {
//       readonly label: string
//       readonly property: string
//       readonly queryText: PropertyInput | Expr | ParamRef | PropertyValueInput
//       readonly k: StreamBound | Expr | ParamRef | number | bigint
//       readonly tenantValue?: PropertyInput | Expr | ParamRef | PropertyValueInput | null
//     }
//   ): Traversal<T, M> {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const queryText = helixSpec.queryText
//     const k = helixSpec.k
//     const tenantValue = helixSpec.tenantValue
//     const step =
//       sameWord(this.state, "nodes")
//         ? Step.textSearchNodesWithin({
//             label,
//             property,
//             queryText: PropertyInput.from(queryText as never),
//             k: StreamBound.from(k),
//             tenantValue: P.isNullish(tenantValue) ? null : PropertyInput.from(tenantValue as never)
//           })
//         : Step.textSearchEdgesWithin({
//             label,
//             property,
//             queryText: PropertyInput.from(queryText as never),
//             k: StreamBound.from(k),
//             tenantValue: P.isNullish(tenantValue) ? null : PropertyInput.from(tenantValue as never)
//           })
//     return this.push({ step, state: this.state, mode: this.mode }) as Traversal<T, M>
//   }
//
//   /**
//    * Keep the current node/edge rows of `label` whose String `property` matches `pattern`, in input order.
//    *
//    * Kept rows carry `$match_count` and `$matches` (the first 16 matches as code-point
//    * `{start, end, text}` spans). Bind after this step to keep them: a binding made
//    * before it snapshots the row without them.
//    */
//   grep<T extends "nodes" | "edges">(
//     this: Traversal<T, M>,
//     helixSpec: { readonly label: string; readonly property: string; readonly pattern: GrepPattern }
//   ): Traversal<T, M> {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const pattern = helixSpec.pattern
//     if (!sameWord(this.state, "nodes") && !sameWord(this.state, "edges")) throw new TypeError("grep requires a node or edge traversal")
//     const step =
//       sameWord(this.state, "nodes")
//         ? Step.grepNodesWithin({ label, property, pattern })
//         : Step.grepEdgesWithin({ label, property, pattern })
//     return this.push({ step, state: this.state, mode: this.mode }) as Traversal<T, M>
//   }
//
//   textSearchEdges(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly queryText: string
//     readonly k: number
//     readonly tenantValue?: PropertyValueInput | null
//   }): Traversal<"edges", M> {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const queryText = helixSpec.queryText
//     const k = helixSpec.k
//     const tenantValue = helixSpec.tenantValue
//     return this.textSearchEdgesWith({
//       label,
//       property,
//       queryText,
//       k,
//       tenantValue: P.isNullish(tenantValue) ? null : PropertyInput.value(tenantValue)
//     })
//   }
//
//   textSearchEdgesWith(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly queryText: PropertyInput | Expr | ParamRef | PropertyValueInput
//     readonly k: StreamBound | Expr | ParamRef | number | bigint
//     readonly tenantValue?: PropertyInput | Expr | ParamRef | PropertyValueInput | null
//   }): Traversal<"edges", M> {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const queryText = helixSpec.queryText
//     const k = helixSpec.k
//     const tenantValue = helixSpec.tenantValue
//     return this.push({
//       step: Step.textSearchEdges({
//         label,
//         property,
//         queryText: PropertyInput.from(queryText as never),
//         k: StreamBound.from(k),
//         tenantValue: P.isNullish(tenantValue) ? null : PropertyInput.from(tenantValue as never)
//       }),
//       state: "edges",
//       mode: this.mode
//     }) as Traversal<"edges", M>
//   }
//
//   createIndexIfNotExists(spec: IndexSpec): Traversal<"terminal", "write"> {
//     return this.push({
//       step: Step.createIndex({ spec, ifNotExists: true }),
//       state: "terminal",
//       mode: "write"
//     }) as Traversal<"terminal", "write">
//   }
//
//   dropIndex(spec: IndexSpec): Traversal<"terminal", "write"> {
//     return this.push({ step: Step.dropIndex(spec), state: "terminal", mode: "write" }) as Traversal<"terminal", "write">
//   }
//
//   /** Read one retained operation in the request's storage scope. */
//   getIndexOperation(operationId: string): Traversal<"terminal", M> {
//     return this.push({ step: Step.getIndexOperation(operationId), state: "terminal", mode: this.mode }) as Traversal<
//       "terminal",
//       M
//     >
//   }
//
//   /** Convergently requeue a blocked operation at its exact checkpoint. */
//   retryIndexOperation(operationId: string): Traversal<"terminal", "write"> {
//     return this.push({ step: Step.retryIndexOperation(operationId), state: "terminal", mode: "write" }) as Traversal<
//       "terminal",
//       "write"
//     >
//   }
//
//   /** Convert one constructing build into abort cleanup. */
//   abortIndexOperation(operationId: string): Traversal<"terminal", "write"> {
//     return this.push({ step: Step.abortIndexOperation(operationId), state: "terminal", mode: "write" }) as Traversal<
//       "terminal",
//       "write"
//     >
//   }
//
//   createVectorIndexNodes(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly dimension: number
//     readonly metric: VectorDistanceMetric
//     readonly tenantProperty?: string | null
//   }): Traversal<"terminal", "write"> {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const dimension = helixSpec.dimension
//     const metric = helixSpec.metric
//     const tenantProperty = helixSpec.tenantProperty
//     return this.createIndexIfNotExists(IndexSpec.nodeVector({ label, property, dimension, metric, tenantProperty }))
//   }
//
//   createVectorIndexEdges(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly dimension: number
//     readonly metric: VectorDistanceMetric
//     readonly tenantProperty?: string | null
//   }): Traversal<"terminal", "write"> {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const dimension = helixSpec.dimension
//     const metric = helixSpec.metric
//     const tenantProperty = helixSpec.tenantProperty
//     return this.createIndexIfNotExists(IndexSpec.edgeVector({ label, property, dimension, metric, tenantProperty }))
//   }
//
//   createTextIndexNodes(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly tenantProperty?: string | null
//   }): Traversal<"terminal", "write"> {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const tenantProperty = helixSpec.tenantProperty
//     return this.createIndexIfNotExists(IndexSpec.nodeText({ label, property, tenantProperty }))
//   }
//
//   createTextIndexEdges(helixSpec: {
//     readonly label: string
//     readonly property: string
//     readonly tenantProperty?: string | null
//   }): Traversal<"terminal", "write"> {
//     const label = helixSpec.label
//     const property = helixSpec.property
//     const tenantProperty = helixSpec.tenantProperty
//     return this.createIndexIfNotExists(IndexSpec.edgeText({ label, property, tenantProperty }))
//   }
//
//   out(label?: string | null): Traversal<"nodes", M> {
//     return this.push({ step: Step.out(label), state: "nodes", mode: this.mode }) as Traversal<"nodes", M>
//   }
//
//   in(label?: string | null): Traversal<"nodes", M> {
//     return this.push({ step: Step.in(label), state: "nodes", mode: this.mode }) as Traversal<"nodes", M>
//   }
//
//   both(label?: string | null): Traversal<"nodes", M> {
//     return this.push({ step: Step.both(label), state: "nodes", mode: this.mode }) as Traversal<"nodes", M>
//   }
//
//   outE(label?: string | null): Traversal<"edges", M> {
//     return this.push({ step: Step.outE(label), state: "edges", mode: this.mode }) as Traversal<"edges", M>
//   }
//
//   inE(label?: string | null): Traversal<"edges", M> {
//     return this.push({ step: Step.inE(label), state: "edges", mode: this.mode }) as Traversal<"edges", M>
//   }
//
//   bothE(label?: string | null): Traversal<"edges", M> {
//     return this.push({ step: Step.bothE(label), state: "edges", mode: this.mode }) as Traversal<"edges", M>
//   }
//
//   outN(): Traversal<"nodes", M> {
//     return this.push({ step: Step.outN(), state: "nodes", mode: this.mode }) as Traversal<"nodes", M>
//   }
//
//   inN(): Traversal<"nodes", M> {
//     return this.push({ step: Step.inN(), state: "nodes", mode: this.mode }) as Traversal<"nodes", M>
//   }
//
//   otherN(): Traversal<"nodes", M> {
//     return this.push({ step: Step.otherN(), state: "nodes", mode: this.mode }) as Traversal<"nodes", M>
//   }
//
//   has(helixSpec: { readonly property: string; readonly value: PropertyValueInput }): Traversal<S, M> {
//     const property = helixSpec.property
//     const value = helixSpec.value
//     return this.push({ step: Step.has({ property, value }), state: this.state, mode: this.mode }) as Traversal<S, M>
//   }
//
//   hasLabel(label: string): Traversal<S, M> {
//     return this.push({ step: Step.hasLabel(label), state: this.state, mode: this.mode }) as Traversal<S, M>
//   }
//
//   hasKey(property: string): Traversal<S, M> {
//     return this.push({ step: Step.hasKey(property), state: this.state, mode: this.mode }) as Traversal<S, M>
//   }
//
//   where(predicate: Predicate): Traversal<S, M> {
//     return this.push({ step: Step.where(predicate), state: this.state, mode: this.mode }) as Traversal<S, M>
//   }
//
//   dedup(): Traversal<S, M> {
//     return this.push({ step: Step.dedup(), state: this.state, mode: this.mode }) as Traversal<S, M>
//   }
//
//   within(name: string): Traversal<S, M> {
//     return this.push({ step: Step.within(name), state: this.state, mode: this.mode }) as Traversal<S, M>
//   }
//
//   without(name: string): Traversal<S, M> {
//     return this.push({ step: Step.without(name), state: this.state, mode: this.mode }) as Traversal<S, M>
//   }
//
//   edgeHas(helixSpec: {
//     readonly property: string
//     readonly value: PropertyInput | Expr | ParamRef | PropertyValueInput
//   }): Traversal<S, M> {
//     const property = helixSpec.property
//     const value = helixSpec.value
//     return this.push({
//       step: Step.edgeHas({ property, value: PropertyInput.from(value as never) }),
//       state: this.state,
//       mode: this.mode
//     }) as Traversal<S, M>
//   }
//
//   edgeHasLabel(label: string): Traversal<S, M> {
//     return this.push({ step: Step.edgeHasLabel(label), state: this.state, mode: this.mode }) as Traversal<S, M>
//   }
//
//   limit(n: StreamBound | Expr | ParamRef | number | bigint): Traversal<S, M> {
//     return this.push({ step: Step.limit(StreamBound.from(n)), state: this.state, mode: this.mode }) as Traversal<S, M>
//   }
//
//   skip(n: StreamBound | Expr | ParamRef | number | bigint): Traversal<S, M> {
//     return this.push({ step: Step.skip(StreamBound.from(n)), state: this.state, mode: this.mode }) as Traversal<S, M>
//   }
//
//   range(helixSpec: {
//     readonly start: StreamBound | Expr | ParamRef | number | bigint
//     readonly end: StreamBound | Expr | ParamRef | number | bigint
//   }): Traversal<S, M> {
//     const start = helixSpec.start
//     const end = helixSpec.end
//     return this.push({
//       step: Step.range({ start: StreamBound.from(start), end: StreamBound.from(end) }),
//       state: this.state,
//       mode: this.mode
//     }) as Traversal<S, M>
//   }
//
//   as(name: string): Traversal<S, M> {
//     return this.push({ step: Step.as(name), state: this.state, mode: this.mode }) as Traversal<S, M>
//   }
//
//   store(name: string): Traversal<S, M> {
//     return this.push({ step: Step.store(name), state: this.state, mode: this.mode }) as Traversal<S, M>
//   }
//
//   select(name: string): Traversal<S, M> {
//     return this.push({ step: Step.select(name), state: this.state, mode: this.mode }) as Traversal<S, M>
//   }
//
//   bind(name: string): Traversal<S, M> {
//     return this.push({ step: Step.bind(name), state: this.state, mode: this.mode }) as Traversal<S, M>
//   }
//
//   inject(name: string): Traversal<"nodes", M> {
//     return this.push({ step: Step.inject(name), state: "nodes", mode: this.mode }) as Traversal<"nodes", M>
//   }
//
//   count(): Traversal<"terminal", M> {
//     return this.push({ step: Step.count(), state: "terminal", mode: this.mode }) as Traversal<"terminal", M>
//   }
//
//   exists(): Traversal<"terminal", M> {
//     return this.push({ step: Step.exists(), state: "terminal", mode: this.mode }) as Traversal<"terminal", M>
//   }
//
//   id(): Traversal<"terminal", M> {
//     return this.push({ step: Step.id(), state: "terminal", mode: this.mode }) as Traversal<"terminal", M>
//   }
//
//   label(): Traversal<"terminal", M> {
//     return this.push({ step: Step.label(), state: "terminal", mode: this.mode }) as Traversal<"terminal", M>
//   }
//
//   values(properties: string[]): Traversal<"terminal", M> {
//     return this.push({ step: Step.values(properties), state: "terminal", mode: this.mode }) as Traversal<"terminal", M>
//   }
//
//   valueMap(properties?: string[] | null): Traversal<"terminal", M> {
//     return this.push({ step: Step.valueMap(properties), state: "terminal", mode: this.mode }) as Traversal<
//       "terminal",
//       M
//     >
//   }
//
//   project(projections: ProjectionInput[]): Traversal<"terminal", M> {
//     return this.push({ step: Step.project(projections), state: "terminal", mode: this.mode }) as Traversal<
//       "terminal",
//       M
//     >
//   }
//
//   projectBindings(projections: BindingProjection[]): Traversal<"terminal", M> {
//     return this.push({
//       step: Step.projectBindings({ projections, distinct: false }),
//       state: "terminal",
//       mode: this.mode
//     }) as Traversal<"terminal", M>
//   }
//
//   projectDistinctBindings(projections: BindingProjection[]): Traversal<"terminal", M> {
//     return this.push({
//       step: Step.projectBindings({ projections, distinct: true }),
//       state: "terminal",
//       mode: this.mode
//     }) as Traversal<"terminal", M>
//   }
//
//   edgeProperties(): Traversal<"terminal", M> {
//     return this.push({ step: Step.edgeProperties(), state: "terminal", mode: this.mode }) as Traversal<"terminal", M>
//   }
//
//   orderBy(helixSpec: { readonly property: string; readonly order: Order }): Traversal<S, M> {
//     const property = helixSpec.property
//     const order = helixSpec.order
//     return this.push({ step: Step.orderBy({ property, order }), state: this.state, mode: this.mode }) as Traversal<S, M>
//   }
//
//   orderByMultiple(orderings: [string, Order][]): Traversal<S, M> {
//     return this.push({ step: Step.orderByMultiple(orderings), state: this.state, mode: this.mode }) as Traversal<S, M>
//   }
//
//   repeat(config: RepeatConfig): Traversal<S, M> {
//     return this.push({ step: Step.repeat(config), state: this.state, mode: this.mode }) as Traversal<S, M>
//   }
//
//   union(traversals: SubTraversal[]): Traversal<S, M> {
//     return this.push({ step: Step.union(traversals), state: this.state, mode: this.mode }) as Traversal<S, M>
//   }
//
//   choose(helixSpec: {
//     readonly condition: Predicate
//     readonly thenTraversal: SubTraversal
//     readonly elseTraversal?: SubTraversal | null
//   }): Traversal<S, M> {
//     const condition = helixSpec.condition
//     const thenTraversal = helixSpec.thenTraversal
//     const elseTraversal = helixSpec.elseTraversal
//     return this.push({
//       step: Step.choose({ condition, thenTraversal, elseTraversal }),
//       state: this.state,
//       mode: this.mode
//     }) as Traversal<S, M>
//   }
//
//   coalesce(traversals: SubTraversal[]): Traversal<S, M> {
//     return this.push({ step: Step.coalesce(traversals), state: this.state, mode: this.mode }) as Traversal<S, M>
//   }
//
//   optional(traversal: SubTraversal): Traversal<S, M> {
//     return this.push({ step: Step.optional(traversal), state: this.state, mode: this.mode }) as Traversal<S, M>
//   }
//
//   group(property: string): Traversal<"terminal", M> {
//     return this.push({ step: Step.group(property), state: "terminal", mode: this.mode }) as Traversal<"terminal", M>
//   }
//
//   groupCount(property: string): Traversal<"terminal", M> {
//     return this.push({ step: Step.groupCount(property), state: "terminal", mode: this.mode }) as Traversal<
//       "terminal",
//       M
//     >
//   }
//
//   aggregateBy(helixSpec: { readonly fn: AggregateFunction; readonly property: string }): Traversal<"terminal", M> {
//     const fn = helixSpec.fn
//     const property = helixSpec.property
//     return this.push({ step: Step.aggregateBy({ fn, property }), state: "terminal", mode: this.mode }) as Traversal<
//       "terminal",
//       M
//     >
//   }
//
//   fold(): Traversal<S, M> {
//     return this.push({ step: Step.fold(), state: this.state, mode: this.mode }) as Traversal<S, M>
//   }
//
//   unfold(): Traversal<S, M> {
//     return this.push({ step: Step.unfold(), state: this.state, mode: this.mode }) as Traversal<S, M>
//   }
//
//   path(): Traversal<S, M> {
//     return this.push({ step: Step.path(), state: this.state, mode: this.mode }) as Traversal<S, M>
//   }
//
//   simplePath(): Traversal<S, M> {
//     return this.push({ step: Step.simplePath(), state: this.state, mode: this.mode }) as Traversal<S, M>
//   }
//
//   withSack(initial: PropertyValueInput): Traversal<S, M> {
//     return this.push({ step: Step.withSack(initial), state: this.state, mode: this.mode }) as Traversal<S, M>
//   }
//
//   sackSet(property: string): Traversal<S, M> {
//     return this.push({ step: Step.sackSet(property), state: this.state, mode: this.mode }) as Traversal<S, M>
//   }
//
//   sackAdd(property: string): Traversal<S, M> {
//     return this.push({ step: Step.sackAdd(property), state: this.state, mode: this.mode }) as Traversal<S, M>
//   }
//
//   sackGet(): Traversal<S, M> {
//     return this.push({ step: Step.sackGet(), state: this.state, mode: this.mode }) as Traversal<S, M>
//   }
//
//   addN(helixSpec: { readonly label: string; readonly properties?: PropEntries }): Traversal<"nodes", "write"> {
//     const label = helixSpec.label
//     const properties = P.isUndefined(helixSpec.properties) ? [] : helixSpec.properties
//     return this.push({
//       step: Step.addN({ label, properties: propertyEntries(properties) }),
//       state: "nodes",
//       mode: "write"
//     }) as Traversal<"nodes", "write">
//   }
//
//   /** Add one edge from every current node to every target node. Returns the new edges. */
//   addE(helixSpec: {
//     readonly label: string
//     readonly to: NodeRef | NodeId | NodeId[] | string
//     readonly properties?: PropEntries
//   }): Traversal<"edges", "write"> {
//     const label = helixSpec.label
//     const to = helixSpec.to
//     const properties = P.isUndefined(helixSpec.properties) ? [] : helixSpec.properties
//     return this.push({
//       step: Step.addE({ label, to: NodeRef.from(to), properties: propertyEntries(properties) }),
//       state: "edges",
//       mode: "write"
//     }) as Traversal<"edges", "write">
//   }
//
//   /** Set a property on the current nodes or edges. Returns the input rows. */
//   setProperty(helixSpec: {
//     readonly name: string
//     readonly value: PropertyInput | Expr | ParamRef | PropertyValueInput
//   }): Traversal<S, "write"> {
//     const name = helixSpec.name
//     const value = helixSpec.value
//     return this.push({
//       step: Step.setProperty({ name, value: PropertyInput.from(value as never) }),
//       state: this.state,
//       mode: "write"
//     }) as Traversal<S, "write">
//   }
//
//   /** Remove a property from the current nodes or edges. Returns the input rows. */
//   removeProperty(name: string): Traversal<S, "write"> {
//     return this.push({ step: Step.removeProperty(name), state: this.state, mode: "write" }) as Traversal<S, "write">
//   }
//
//   /** Delete current edges, or current nodes and their incident edges. Returns an empty stream. */
//   drop(): Traversal<S, "write"> {
//     return this.push({ step: Step.drop(), state: this.state, mode: "write" }) as Traversal<S, "write">
//   }
//
//   dropEdge(to: NodeRef | NodeId | NodeId[] | string): Traversal<"nodes", "write"> {
//     return this.push({ step: Step.dropEdge(NodeRef.from(to)), state: "nodes", mode: "write" }) as Traversal<
//       "nodes",
//       "write"
//     >
//   }
//
//   dropEdgeLabeled(helixSpec: {
//     readonly to: NodeRef | NodeId | NodeId[] | string
//     readonly label: string
//   }): Traversal<"nodes", "write"> {
//     const to = helixSpec.to
//     const label = helixSpec.label
//     return this.push({
//       step: Step.dropEdgeLabeled({ to: NodeRef.from(to), label }),
//       state: "nodes",
//       mode: "write"
//     }) as Traversal<"nodes", "write">
//   }
//
//   dropEdgeById(edges: EdgeRef | EdgeId | EdgeId[]): Traversal<"nodes", "write"> {
//     return this.push({ step: Step.dropEdgeById(EdgeRef.from(edges)), state: "nodes", mode: "write" }) as Traversal<
//       "nodes",
//       "write"
//     >
//   }
//
//   private push<T extends TraversalState>(helixSpec: {
//     readonly step: Step
//     readonly state: T
//     readonly mode?: MutationMode
//   }): Traversal<T, MutationMode> {
//     const step = helixSpec.step
//     const state = helixSpec.state
//     const mode = P.isUndefined(helixSpec.mode) ? this.mode : helixSpec.mode
//     return new Traversal([...this.steps, step], state, mode)
//   }
// }
//
// export function g(): Traversal<"empty", "read"> {
//   return Traversal.new()
// }
//
// export class SubTraversal implements Encodable {
//   steps: Step[] = []
//   constructor(steps?: Step[]) {
//       if (P.isUndefined(steps)) steps = []
//     this.steps = steps
//   }
//   static new(): SubTraversal {
//     return new SubTraversal()
//   }
//
//   out(label?: string | null): SubTraversal {
//     return this.push(Step.out(label))
//   }
//
//   in(label?: string | null): SubTraversal {
//     return this.push(Step.in(label))
//   }
//
//   both(label?: string | null): SubTraversal {
//     return this.push(Step.both(label))
//   }
//
//   outE(label?: string | null): SubTraversal {
//     return this.push(Step.outE(label))
//   }
//
//   inE(label?: string | null): SubTraversal {
//     return this.push(Step.inE(label))
//   }
//
//   bothE(label?: string | null): SubTraversal {
//     return this.push(Step.bothE(label))
//   }
//
//   outN(): SubTraversal {
//     return this.push(Step.outN())
//   }
//
//   inN(): SubTraversal {
//     return this.push(Step.inN())
//   }
//
//   otherN(): SubTraversal {
//     return this.push(Step.otherN())
//   }
//
//   has(helixSpec: { readonly property: string; readonly value: PropertyValueInput }): SubTraversal {
//     const property = helixSpec.property
//     const value = helixSpec.value
//     return this.push(Step.has({ property, value }))
//   }
//
//   hasLabel(label: string): SubTraversal {
//     return this.push(Step.hasLabel(label))
//   }
//
//   hasKey(property: string): SubTraversal {
//     return this.push(Step.hasKey(property))
//   }
//
//   where(predicate: Predicate): SubTraversal {
//     return this.push(Step.where(predicate))
//   }
//
//   dedup(): SubTraversal {
//     return this.push(Step.dedup())
//   }
//
//   within(name: string): SubTraversal {
//     return this.push(Step.within(name))
//   }
//
//   without(name: string): SubTraversal {
//     return this.push(Step.without(name))
//   }
//
//   edgeHas(helixSpec: {
//     readonly property: string
//     readonly value: PropertyInput | Expr | ParamRef | PropertyValueInput
//   }): SubTraversal {
//     const property = helixSpec.property
//     const value = helixSpec.value
//     return this.push(Step.edgeHas({ property, value: PropertyInput.from(value as never) }))
//   }
//
//   edgeHasLabel(label: string): SubTraversal {
//     return this.push(Step.edgeHasLabel(label))
//   }
//
//   limit(n: StreamBound | Expr | ParamRef | number | bigint): SubTraversal {
//     return this.push(Step.limit(StreamBound.from(n)))
//   }
//
//   skip(n: StreamBound | Expr | ParamRef | number | bigint): SubTraversal {
//     return this.push(Step.skip(StreamBound.from(n)))
//   }
//
//   range(helixSpec: {
//     readonly start: StreamBound | Expr | ParamRef | number | bigint
//     readonly end: StreamBound | Expr | ParamRef | number | bigint
//   }): SubTraversal {
//     const start = helixSpec.start
//     const end = helixSpec.end
//     return this.push(Step.range({ start: StreamBound.from(start), end: StreamBound.from(end) }))
//   }
//
//   as(name: string): SubTraversal {
//     return this.push(Step.as(name))
//   }
//
//   store(name: string): SubTraversal {
//     return this.push(Step.store(name))
//   }
//
//   select(name: string): SubTraversal {
//     return this.push(Step.select(name))
//   }
//
//   bind(name: string): SubTraversal {
//     return this.push(Step.bind(name))
//   }
//
//   orderBy(helixSpec: { readonly property: string; readonly order: Order }): SubTraversal {
//     const property = helixSpec.property
//     const order = helixSpec.order
//     return this.push(Step.orderBy({ property, order }))
//   }
//
//   orderByMultiple(orderings: [string, Order][]): SubTraversal {
//     return this.push(Step.orderByMultiple(orderings))
//   }
//
//   path(): SubTraversal {
//     return this.push(Step.path())
//   }
//
//   simplePath(): SubTraversal {
//     return this.push(Step.simplePath())
//   }
//
//   toJSON(): JsonValue {
//     return { root: stepsToAst({ steps: this.steps, initial: "context" }) }
//   }
//
//   private push(step: Step): SubTraversal {
//     return new SubTraversal([...this.steps, step])
//   }
// }
//
// export function sub(): SubTraversal {
//   return SubTraversal.new()
// }
//
// export class BatchCondition implements Encodable {
//   variant: string
//   payload?: unknown
//   private constructor(variant: string, payload?: unknown) {
//     this.variant = variant
//     this.payload = payload
//   }
//   static varNotEmpty(name: string): BatchCondition {
//     return new BatchCondition("VarNotEmpty", name)
//   }
//   static varEmpty(name: string): BatchCondition {
//     return new BatchCondition("VarEmpty", name)
//   }
//   static varMinSize(helixSpec: { readonly name: string; readonly size: number }): BatchCondition {
//     const name = helixSpec.name
//     const size = helixSpec.size
//     return new BatchCondition("VarMinSize", [name, size])
//   }
//   static prevNotEmpty(): BatchCondition {
//     return new BatchCondition("PrevNotEmpty")
//   }
//   toJSON(): JsonValue {
//     return sameWord(this.variant, "PrevNotEmpty")
//       ? astUnit("PrevNotEmpty")
//       : sameWord(this.variant, "VarMinSize")
//         ? astNewtype({ name: "VarMinSize", value: this.payload as unknown[] })
//         : astNewtype({ name: this.variant, value: this.payload })
//   }
// }
//
// export class NamedQuery implements Encodable {
//   name: string | null
//   root: JsonValue
//   condition: BatchCondition | null
//   constructor(name: string | null, root: JsonValue, condition: BatchCondition | null) {
//     this.name = name
//     this.root = root
//     this.condition = condition
//   }
//   toJSON(): JsonValue {
//     return { name: this.name, root: this.root, condition: this.condition }
//   }
// }
//
// export class BatchEntry implements Encodable {
//   variant: "Query" | "ForEach"
//   payload: unknown
//   private constructor(variant: "Query" | "ForEach", payload: unknown) {
//     this.variant = variant
//     this.payload = payload
//   }
//   static query(query: NamedQuery): BatchEntry {
//     return new BatchEntry("Query", query)
//   }
//   static forEach(helixSpec: { readonly paramName: string; readonly body: readonly BatchEntry[] }): BatchEntry {
//     const paramName = helixSpec.paramName
//     const body = helixSpec.body
//     return new BatchEntry("ForEach", { param: paramName, body })
//   }
//   toJSON(): JsonValue {
//     return sameWord(this.variant, "Query")
//       ? astNewtype({ name: "Query", value: this.payload })
//       : astTag({ name: "ForEach", fields: this.payload as Record<string, unknown> })
//   }
// }
//
// export class ReadBatch implements Encodable {
//   declare private readonly __readBatchBrand: void
//   readonly queries: readonly BatchEntry[]
//   readonly returns: readonly string[]
//   private constructor(queries?: readonly BatchEntry[], returns?: readonly string[]) {
//       if (P.isUndefined(queries)) queries = []
//       if (P.isUndefined(returns)) returns = []
//     this.queries = Object.freeze([...queries])
//     this.returns = Object.freeze([...returns])
//     Object.freeze(this)
//   }
//   static new(): ReadBatch {
//     return new ReadBatch()
//   }
//   varAs<S extends TraversalState>(helixSpec: {
//     readonly name: string
//     readonly traversal: Traversal<S, "read">
//   }): ReadBatch {
//     const name = helixSpec.name
//     const traversal = helixSpec.traversal
//     if (!sameWord(traversal.mode, "read")) throw new TypeError("ReadBatch.varAs only accepts read-only traversals")
//     return new ReadBatch(
//       [...this.queries, BatchEntry.query(new NamedQuery(name, traversal.intoAst(), null))],
//       this.returns
//     )
//   }
//   varAsIf<S extends TraversalState>(helixSpec: {
//     readonly name: string
//     readonly condition: BatchCondition
//     readonly traversal: Traversal<S, "read">
//   }): ReadBatch {
//     const name = helixSpec.name
//     const condition = helixSpec.condition
//     const traversal = helixSpec.traversal
//     if (!sameWord(traversal.mode, "read")) throw new TypeError("ReadBatch.varAsIf only accepts read-only traversals")
//     return new ReadBatch(
//       [...this.queries, BatchEntry.query(new NamedQuery(name, traversal.intoAst(), condition))],
//       this.returns
//     )
//   }
//   forEachParam(helixSpec: { readonly paramName: string; readonly body: ReadBatch }): ReadBatch {
//     const paramName = helixSpec.paramName
//     const body = helixSpec.body
//     return new ReadBatch([...this.queries, BatchEntry.forEach({ paramName, body: body.queries })], this.returns)
//   }
//   returning(vars: Iterable<string>): ReadBatch {
//     return new ReadBatch(this.queries, A.fromIterable(vars))
//   }
//   toJSON(): JsonValue {
//     return { entries: this.queries, returns: this.returns }
//   }
//   toJsonBytes(): Uint8Array {
//     return new TextEncoder().encode(this.toJsonString())
//   }
//   toJsonString(): string {
//     return stringifyJson(this)
//   }
//   toQueryRequest<T extends ParamShape>(helixSpec?: {
//     readonly paramsOrOptions?: DefinedParams<T> | QueryOptions
//     readonly values?: ParamInputs<T>
//     readonly options?: QueryOptions
//   }): QueryRequest {
//     const paramsOrOptions = P.isUndefined(helixSpec) ? undefined : helixSpec.paramsOrOptions
//     const values = P.isUndefined(helixSpec) ? undefined : helixSpec.values
//     const options = P.isUndefined(helixSpec) ? undefined : helixSpec.options
//     return buildQueryRequest({ request: QueryRequest.read({ query: this }), paramsOrOptions, values, options })
//   }
//   toQueryJson<T extends ParamShape>(helixSpec?: {
//     readonly paramsOrOptions?: DefinedParams<T> | QueryOptions
//     readonly values?: ParamInputs<T>
//     readonly options?: QueryOptions
//   }): string {
//     const paramsOrOptions = P.isUndefined(helixSpec) ? undefined : helixSpec.paramsOrOptions
//     const values = P.isUndefined(helixSpec) ? undefined : helixSpec.values
//     const options = P.isUndefined(helixSpec) ? undefined : helixSpec.options
//     return this.toQueryRequest({
//       paramsOrOptions: paramsOrOptions as DefinedParams<T>,
//       values: values as ParamInputs<T>,
//       options
//     }).toJsonString()
//   }
//   toQueryBytes<T extends ParamShape>(helixSpec?: {
//     readonly paramsOrOptions?: DefinedParams<T> | QueryOptions
//     readonly values?: ParamInputs<T>
//     readonly options?: QueryOptions
//   }): Uint8Array {
//     const paramsOrOptions = P.isUndefined(helixSpec) ? undefined : helixSpec.paramsOrOptions
//     const values = P.isUndefined(helixSpec) ? undefined : helixSpec.values
//     const options = P.isUndefined(helixSpec) ? undefined : helixSpec.options
//     return this.toQueryRequest({
//       paramsOrOptions: paramsOrOptions as DefinedParams<T>,
//       values: values as ParamInputs<T>,
//       options
//     }).toJsonBytes()
//   }
// }
//
// export class WriteBatch implements Encodable {
//   declare private readonly __writeBatchBrand: void
//   readonly queries: readonly BatchEntry[]
//   readonly returns: readonly string[]
//   private constructor(queries?: readonly BatchEntry[], returns?: readonly string[]) {
//       if (P.isUndefined(queries)) queries = []
//       if (P.isUndefined(returns)) returns = []
//     this.queries = Object.freeze([...queries])
//     this.returns = Object.freeze([...returns])
//     Object.freeze(this)
//   }
//   static new(): WriteBatch {
//     return new WriteBatch()
//   }
//   varAs<S extends TraversalState, M extends MutationMode>(helixSpec: {
//     readonly name: string
//     readonly traversal: Traversal<S, M>
//   }): WriteBatch {
//     const name = helixSpec.name
//     const traversal = helixSpec.traversal
//     return new WriteBatch(
//       [...this.queries, BatchEntry.query(new NamedQuery(name, traversal.intoAst(), null))],
//       this.returns
//     )
//   }
//   varAsIf<S extends TraversalState, M extends MutationMode>(helixSpec: {
//     readonly name: string
//     readonly condition: BatchCondition
//     readonly traversal: Traversal<S, M>
//   }): WriteBatch {
//     const name = helixSpec.name
//     const condition = helixSpec.condition
//     const traversal = helixSpec.traversal
//     return new WriteBatch(
//       [...this.queries, BatchEntry.query(new NamedQuery(name, traversal.intoAst(), condition))],
//       this.returns
//     )
//   }
//   forEachParam(helixSpec: { readonly paramName: string; readonly body: WriteBatch }): WriteBatch {
//     const paramName = helixSpec.paramName
//     const body = helixSpec.body
//     return new WriteBatch([...this.queries, BatchEntry.forEach({ paramName, body: body.queries })], this.returns)
//   }
//   returning(vars: Iterable<string>): WriteBatch {
//     return new WriteBatch(this.queries, A.fromIterable(vars))
//   }
//   toJSON(): JsonValue {
//     return { entries: this.queries, returns: this.returns }
//   }
//   toJsonBytes(): Uint8Array {
//     return new TextEncoder().encode(this.toJsonString())
//   }
//   toJsonString(): string {
//     return stringifyJson(this)
//   }
//   toQueryRequest<T extends ParamShape>(helixSpec?: {
//     readonly paramsOrOptions?: DefinedParams<T> | QueryOptions
//     readonly values?: ParamInputs<T>
//     readonly options?: QueryOptions
//   }): QueryRequest {
//     const paramsOrOptions = P.isUndefined(helixSpec) ? undefined : helixSpec.paramsOrOptions
//     const values = P.isUndefined(helixSpec) ? undefined : helixSpec.values
//     const options = P.isUndefined(helixSpec) ? undefined : helixSpec.options
//     return buildQueryRequest({ request: QueryRequest.write({ query: this }), paramsOrOptions, values, options })
//   }
//   toQueryJson<T extends ParamShape>(helixSpec?: {
//     readonly paramsOrOptions?: DefinedParams<T> | QueryOptions
//     readonly values?: ParamInputs<T>
//     readonly options?: QueryOptions
//   }): string {
//     const paramsOrOptions = P.isUndefined(helixSpec) ? undefined : helixSpec.paramsOrOptions
//     const values = P.isUndefined(helixSpec) ? undefined : helixSpec.values
//     const options = P.isUndefined(helixSpec) ? undefined : helixSpec.options
//     return this.toQueryRequest({
//       paramsOrOptions: paramsOrOptions as DefinedParams<T>,
//       values: values as ParamInputs<T>,
//       options
//     }).toJsonString()
//   }
//   toQueryBytes<T extends ParamShape>(helixSpec?: {
//     readonly paramsOrOptions?: DefinedParams<T> | QueryOptions
//     readonly values?: ParamInputs<T>
//     readonly options?: QueryOptions
//   }): Uint8Array {
//     const paramsOrOptions = P.isUndefined(helixSpec) ? undefined : helixSpec.paramsOrOptions
//     const values = P.isUndefined(helixSpec) ? undefined : helixSpec.values
//     const options = P.isUndefined(helixSpec) ? undefined : helixSpec.options
//     return this.toQueryRequest({
//       paramsOrOptions: paramsOrOptions as DefinedParams<T>,
//       values: values as ParamInputs<T>,
//       options
//     }).toJsonBytes()
//   }
// }
//
// export function readBatch(): ReadBatch {
//   return ReadBatch.new()
// }
// export function writeBatch(): WriteBatch {
//   return WriteBatch.new()
// }
//
// type QueryParamTypeState =
//   | { readonly variant: "Bool" | "I64" | "F64" | "F32" | "String" | "DateTime" | "Bytes" | "Value" | "Object" }
//   | { readonly variant: "Record"; readonly fields: Readonly<Record<string, QueryParamType>> }
//   | { readonly variant: "Array" | "Nullable"; readonly inner: QueryParamType }
//
// /** Copy declared fields, rejecting an empty declaration. */
// function declaredFields<T>(helixSpec: {
//   readonly fields: Record<string, T>
//   readonly isField: (field: unknown) => field is T
// }): Readonly<Record<string, T>> {
//   const fields = helixSpec.fields
//   const isField = helixSpec.isField
//   if (typeof fields !== "object" || P.isNull(fields) || A.isArray(fields))
//     throw new TypeError("object fields must be a plain object")
//   const entries = R.toEntries(fields)
//   if (A.isReadonlyArrayEmpty(entries)) throw new TypeError("an object parameter type must declare at least one field")
//   for (const [name, field] of entries)
//     if (!isField(field)) throw new TypeError(`object field '${name}' must be a parameter type`)
//   return Object.freeze(R.fromEntries(entries))
// }
//
// /** Whether `value` holds `name`; `undefined` counts as omitted, as JSON drops it. */
// function holdsField(helixSpec: { readonly value: Readonly<Record<string, unknown>>; readonly name: string }): boolean {
//   const value = helixSpec.value
//   const name = helixSpec.name
//   return R.has(value, name) && P.isNotUndefined(value[name])
// }
//
// /**
//  * Fail unless every field of `value` is declared and every declared field is
//  * present, except a nullable one (`nullable(field)`), which may be omitted
//  * and then stays absent.
//  */
// function checkDeclaredFields<T>(helixSpec: {
//   readonly declared: Readonly<Record<string, T>>
//   readonly nullable: (field: T) => boolean
//   readonly value: Record<string, unknown>
//   readonly path: string
// }): void {
//   const declared = helixSpec.declared
//   const nullable = helixSpec.nullable
//   const value = helixSpec.value
//   const path = helixSpec.path
//   const missing = pipe(
//     A.filter(R.toEntries(declared), ([name, field]) => !nullable(field) && !holdsField({ value, name })),
//     A.map(([name]) => name)
//   )
//
//   const extra = A.filter(R.keys(value), (name) => holdsField({ value, name }) && !R.has(declared, name))
//   if (A.isReadonlyArrayNonEmpty(missing) || A.isReadonlyArrayNonEmpty(extra))
//     throw new TypeError(
//       `parameter '${path}' fields do not match its declared fields (missing: ${JSON.stringify(A.sort(missing, Ord.String))}, undeclared: ${JSON.stringify(A.sort(extra, Ord.String))})`
//     )
// }
//
// export class QueryParamType implements Encodable {
//   private readonly state: QueryParamTypeState
//   private constructor(state: QueryParamTypeState) {
//     this.state = state
//     Object.freeze(state)
//     Object.freeze(this)
//   }
//   get variant(): QueryParamTypeState["variant"] {
//     return this.state.variant
//   }
//   get inner(): QueryParamType | undefined {
//     return sameWord(this.state.variant, "Array") || sameWord(this.state.variant, "Nullable") ? this.state.inner : undefined
//   }
//   /** Declared fields of an object type created with `object(fields)`. */
//   get fields(): Readonly<Record<string, QueryParamType>> | undefined {
//     return sameWord(this.state.variant, "Record") ? this.state.fields : undefined
//   }
//   static bool(): QueryParamType {
//     return new QueryParamType({ variant: "Bool" })
//   }
//   static i64(): QueryParamType {
//     return new QueryParamType({ variant: "I64" })
//   }
//   static f64(): QueryParamType {
//     return new QueryParamType({ variant: "F64" })
//   }
//   static f32(): QueryParamType {
//     return new QueryParamType({ variant: "F32" })
//   }
//   static string(): QueryParamType {
//     return new QueryParamType({ variant: "String" })
//   }
//   static dateTime(): QueryParamType {
//     return new QueryParamType({ variant: "DateTime" })
//   }
//   static bytes(): QueryParamType {
//     return new QueryParamType({ variant: "Bytes" })
//   }
//   static value(): QueryParamType {
//     return new QueryParamType({ variant: "Value" })
//   }
//   /**
//    * Any object with no argument, sent as `"object"`. With `fields`, an object
//    * with those fields, each normalized to its type and sent as
//    * `{ "object": { field: type } }`, so a `dateTime()` field binds as a
//    * datetime on the server. An undeclared field is rejected, and so is a
//    * missing one unless it is `nullable(...)`; `null` satisfies only a
//    * `value()` or `nullable(...)` field.
//    */
//   static object(fields?: Record<string, QueryParamType>): QueryParamType {
//     if (P.isUndefined(fields)) return new QueryParamType({ variant: "Object" })
//     return new QueryParamType({
//       variant: "Record",
//       fields: declaredFields({ fields, isField: (field): field is QueryParamType => field instanceof QueryParamType })
//     })
//   }
//   static array(inner: QueryParamType): QueryParamType {
//     return new QueryParamType({ variant: "Array", inner })
//   }
//   /**
//    * `null`, or a value of `inner`, sent as `{ "nullable": inner }`: an optional
//    * datetime column in bulk rows stays a datetime where it is set. As an
//    * object field it may also be omitted (or `undefined`), and then stays
//    * absent rather than becoming `null`.
//    */
//   static nullable(inner: QueryParamType): QueryParamType {
//     return new QueryParamType({ variant: "Nullable", inner })
//   }
//   toJSON(): JsonValue {
//     return Match.value(this.state.variant).pipe(
// Match.whenOr("Array", "Nullable", () => { return astNewtype({ name: this.state.variant, value: this.state.inner }) }),
// Match.when("Record", () => { return astNewtype({ name: "Object", value: this.state.fields }) }),
// Match.orElse(() => { return astUnit(this.state.variant) })
// )
//   }
// }
//
// type ParamKind =
//   | "Bool"
//   | "I64"
//   | "F64"
//   | "F32"
//   | "String"
//   | "DateTime"
//   | "Bytes"
//   | "Value"
//   | "Object"
//   | "Record"
//   | "Array"
//   | "Nullable"
//
// export type ParamSchemaInput<T> = T extends ParamSchema<infer Input> ? Input : never
// /** Declared object fields: each field's schema by name. */
// export type ParamFields = Record<string, ParamSchema>
// declare const NULLABLE: unique symbol
// /** A schema from `param.nullable(inner)`, whose object field may be omitted. */
// export type NullableParamSchema<Input> = ParamSchema<Input | null> & { readonly [NULLABLE]: true }
// /** The fields of `F` declared nullable. */
// type OmittableFields<F extends ParamFields> = {
//   [K in keyof F]: F[K] extends { readonly [NULLABLE]: true } ? K : never
// }[keyof F]
// /**
//  * The input an object with `F` fields accepts: those fields, where a nullable
//  * one may be omitted.
//  */
// export type ParamFieldsInput<F extends ParamFields> = {
//   [K in Exclude<keyof F, OmittableFields<F>>]: ParamSchemaInput<F[K]>
// } & { [K in OmittableFields<F>]?: undefined | ParamSchemaInput<F[K]> }
// const PARAMS_METADATA: unique symbol = Symbol("@helixdb/enterprise-ql/params-metadata")
//
// type ParamSchemaState =
//   | { readonly kind: "Bool" | "I64" | "F64" | "F32" | "String" | "DateTime" | "Bytes" | "Value" | "Object" }
//   | { readonly kind: "Record"; readonly fields: Readonly<ParamFields> }
//   | { readonly kind: "Array" | "Nullable"; readonly inner: ParamSchema }
//
// export class ParamSchema<Input = unknown> implements Encodable {
//   declare readonly __input?: undefined | Input
//   private readonly state: ParamSchemaState
//   private constructor(state: ParamSchemaState) {
//     this.state = state
//     Object.freeze(state)
//     Object.freeze(this)
//   }
//   get kind(): ParamKind {
//     return this.state.kind
//   }
//   get inner(): ParamSchema | undefined {
//     return sameWord(this.state.kind, "Array") || sameWord(this.state.kind, "Nullable") ? this.state.inner : undefined
//   }
//   /** Declared fields of an object schema created with `param.object(fields)`. */
//   get fields(): Readonly<ParamFields> | undefined {
//     return sameWord(this.state.kind, "Record") ? this.state.fields : undefined
//   }
//   static bool(): ParamSchema<boolean> {
//     return new ParamSchema({ kind: "Bool" })
//   }
//   static i64(): ParamSchema<number | bigint> {
//     return new ParamSchema({ kind: "I64" })
//   }
//   static f64(): ParamSchema<number> {
//     return new ParamSchema({ kind: "F64" })
//   }
//   static f32(): ParamSchema<number> {
//     return new ParamSchema({ kind: "F32" })
//   }
//   static string(): ParamSchema<string> {
//     return new ParamSchema({ kind: "String" })
//   }
//   static dateTime(): ParamSchema<DateTime | string | number | bigint> {
//     return new ParamSchema({ kind: "DateTime" })
//   }
//   static bytes(): ParamSchema<Uint8Array | number[]> {
//     return new ParamSchema({ kind: "Bytes" })
//   }
//   static value(): ParamSchema<PropertyValueInput> {
//     return new ParamSchema({ kind: "Value" })
//   }
//   static object(): ParamSchema<Record<string, PropertyValueInput>>
//   static object<F extends ParamFields>(fields: F): ParamSchema<ParamFieldsInput<F>>
//   static object(fields?: ParamFields): ParamSchema {
//     if (P.isUndefined(fields)) return new ParamSchema({ kind: "Object" })
//     return new ParamSchema({
//       kind: "Record",
//       fields: declaredFields({ fields, isField: (field): field is ParamSchema => field instanceof ParamSchema })
//     })
//   }
//   static array<Inner extends ParamSchema>(inner: Inner): ParamSchema<ParamSchemaInput<Inner>[]> {
//     return new ParamSchema({ kind: "Array", inner })
//   }
//   static nullable<Inner extends ParamSchema>(inner: Inner): NullableParamSchema<ParamSchemaInput<Inner>> {
//     // The brand is type-only: it marks the field omittable in `ParamFieldsInput`.
//     return new ParamSchema({ kind: "Nullable", inner }) as NullableParamSchema<ParamSchemaInput<Inner>>
//   }
//   toParamType(): QueryParamType {
//     return Match.value(this.state.kind).pipe(
// Match.when("Bool", () => { return QueryParamType.bool() }),
// Match.when("I64", () => { return QueryParamType.i64() }),
// Match.when("F64", () => { return QueryParamType.f64() }),
// Match.when("F32", () => { return QueryParamType.f32() }),
// Match.when("String", () => { return QueryParamType.string() }),
// Match.when("DateTime", () => { return QueryParamType.dateTime() }),
// Match.when("Bytes", () => { return QueryParamType.bytes() }),
// Match.when("Value", () => { return QueryParamType.value() }),
// Match.when("Object", () => { return QueryParamType.object() }),
// Match.when("Record", () => { return QueryParamType.object(
//           R.fromEntries(
//             pipe(
//               R.toEntries(this.state.fields),
//               A.map(([name, field]) => [name, field.toParamType()])
//             )
//           )
//         ) }),
// Match.when("Array", () => { return QueryParamType.array(this.state.inner.toParamType()) }),
// Match.when("Nullable", () => { return QueryParamType.nullable(this.state.inner.toParamType()) })
// )
//   }
//   toJSON(): JsonValue {
//     return this.toParamType().toJSON()
//   }
// }
//
// export const param = {
//   bool: ParamSchema.bool,
//   i64: ParamSchema.i64,
//   f64: ParamSchema.f64,
//   f32: ParamSchema.f32,
//   string: ParamSchema.string,
//   dateTime: ParamSchema.dateTime,
//   bytes: ParamSchema.bytes,
//   value: ParamSchema.value,
//   /**
//    * Any object with no argument. With `fields`, an object with exactly those
//    * fields, each converted by its schema: `param.object({ at: param.dateTime() })`
//    * sends `at` as a datetime the server stores, compares and indexes as one.
//    */
//   object: ParamSchema.object,
//   array: ParamSchema.array,
//   /**
//    * `null`, or a value of `inner`: `param.object({ deletedAt: param.nullable(param.dateTime()) })`
//    * keeps a set `deletedAt` a datetime and accepts `null` or an omitted
//    * `deletedAt` where it is unset; an omitted one stays absent.
//    */
//   nullable: ParamSchema.nullable
// }
//
// export class ParamRef<Input = unknown> implements Encodable {
//   declare readonly __input?: undefined | Input
//   name: string
//   schema: ParamSchema<Input>
//   constructor(name: string, schema: ParamSchema<Input>) {
//     this.name = name
//     this.schema = schema
//   }
//   toExpr(): Expr {
//     return Expr.param(this.name)
//   }
//   toJSON(): JsonValue {
//     return Expr.param(this.name).toJSON()
//   }
// }
//
// export type ParamShape = Record<string, ParamSchema>
// export type ParamRefs<T extends ParamShape> = { readonly [K in keyof T]: ParamRef<ParamSchemaInput<T[K]>> }
// export type ParamInputs<T extends ParamShape> = { readonly [K in keyof T]: ParamSchemaInput<T[K]> }
// type ParamsMetadata<T extends ParamShape> = { readonly schema: T }
// export type DefinedParams<T extends ParamShape> = ParamRefs<T> & { readonly [PARAMS_METADATA]: ParamsMetadata<T> }
//
// export function defineParams<T extends ParamShape>(schema: T): DefinedParams<T> {
//   const refs: Record<string, ParamRef> = Object.create(null)
//   for (const [name, paramSchema] of R.toEntries(schema)) refs[name] = new ParamRef(name, paramSchema)
//   Object.defineProperty(refs, PARAMS_METADATA, { value: { schema }, enumerable: false })
//   return refs as DefinedParams<T>
// }
//
// function schemaForParams<T extends ParamShape>(params: DefinedParams<T>): T {
//   const metadata = params[PARAMS_METADATA]
//   if (P.isUndefined(metadata)) throw new TypeError("invalid parameter definition; use defineParams(...)")
//   return metadata.schema
// }
//
// function convertInputFromSchema<T extends ParamShape>(helixSpec: {
//   readonly schema: T
//   readonly input: ParamInputs<T>
// }): Record<string, JsonValue> {
//   const schema = helixSpec.schema
//   const input = helixSpec.input
//   const out: Record<string, JsonValue> = {}
//   for (const [name, paramSchema] of R.toEntries(schema)) {
//     if (!(name in input)) throw new TypeError(`missing required parameter: ${name}`)
//     out[name] = convertParamValue({ schema: paramSchema, value: input[name], path: name })
//   }
//   return out
// }
//
// function convertParamValue(helixSpec: {
//   readonly schema: ParamSchema
//   readonly value: unknown
//   readonly path: string
// }): JsonValue {
//   const schema = helixSpec.schema
//   const value = helixSpec.value
//   const path = helixSpec.path
//   switch (schema.kind) {
//     case "Bool":
//       if (typeof value !== "boolean") throw new TypeError(`parameter '${path}' must be boolean`)
//       return value
//     case "I64":
//       return i64ToJson(value as number | bigint)
//     case "F64":
//       if (typeof value !== "number") throw new TypeError(`parameter '${path}' must be number`)
//       return finiteNumber({ value, path })
//     case "F32":
//       if (typeof value !== "number") throw new TypeError(`parameter '${path}' must be number`)
//       return normalizeF32({ value, path })
//     case "String":
//       if (typeof value !== "string") throw new TypeError(`parameter '${path}' must be string`)
//       return value
//     case "DateTime":
//       return dateTimeParamToRfc3339({ value, path })
//     case "Bytes":
//       throw QueryError.unsupportedBytes(path)
//     case "Value":
//       return queryValueFromPropertyValue({ value: PropertyValue.from(value as PropertyValueInput), path })
//     case "Object": {
//       if (typeof value !== "object" || P.isNull(value) || A.isArray(value))
//         throw new TypeError(`parameter '${path}' must be object`)
//       return R.fromEntries(
//         A.map(R.toEntries(value as Record<string, unknown>), ([key, entry]) => [
//           key,
//           convertParamValue({ schema: param.value(), value: entry, path: `${path}.${key}` })
//         ])
//       )
//     }
//     case "Record": {
//       if (typeof value !== "object" || P.isNull(value) || A.isArray(value))
//         throw new TypeError(`parameter '${path}' must be object`)
//       const fields = schema.fields!
//       const row = value as Record<string, unknown>
//       checkDeclaredFields({ declared: fields, nullable: (field) => sameWord(field.kind, "Nullable"), value: row, path })
//       // Name order, as the server and every other SDK check fields, so the
//       // first bad field reported is the same everywhere.
//       return R.fromEntries(
//         pipe(
//           A.sort(R.toEntries(fields), Ord.mapInput(Ord.String, (helixEntry) => helixEntry[0])),
//           A.filter(([key]) => holdsField({ value: row, name: key })),
//           A.map(([key, field]) => [key, convertParamValue({ schema: field, value: row[key], path: `${path}.${key}` })])
//         )
//       )
//     }
//     case "Array": {
//       if (!A.isArray(value)) throw new TypeError(`parameter '${path}' must be array`)
//       return A.map(value, (entry, index) =>
//         convertParamValue({ schema: schema.inner!, value: entry, path: `${path}[${index}]` })
//       )
//     }
//     case "Nullable":
//       return P.isNull(value) ? null : convertParamValue({ schema: schema.inner!, value, path })
//   }
// }
//
// function finiteNumber(helixSpec: { readonly value: number; readonly path: string }): number {
//   const value = helixSpec.value
//   const path = helixSpec.path
//   if (!Number.isFinite(value)) throw new TypeError(`parameter '${path}' must be finite`)
//   return value
// }
//
// function normalizeF32(helixSpec: { readonly value: number; readonly path: string }): number {
//   const value = helixSpec.value
//   const path = helixSpec.path
//   const normalized = Math.fround(finiteNumber({ value, path }))
//   if (!Number.isFinite(normalized)) throw new TypeError(`parameter '${path}' is outside the f32 range`)
//   return normalized
// }
//
// function validateJsonValue(helixSpec: { readonly value: JsonValue; readonly path: string }): JsonValue {
//   const value = helixSpec.value
//   const path = helixSpec.path
//   if (P.isNull(value) || typeof value === "string" || typeof value === "boolean") return value
//   if (typeof value === "bigint") return i64ToJson(value)
//   if (typeof value === "number") return finiteNumber({ value, path })
//   if (A.isArray(value))
//     return A.map(value, (entry, index) => validateJsonValue({ value: entry, path: `${path}[${index}]` }))
//   if (value instanceof Uint8Array) throw QueryError.unsupportedBytes(path)
//   // Only plain objects: a class instance (DateTime, PropertyValue, Map, a typed array) would be sent as its own fields.
//   const prototype = typeof value === "object" ? Object.getPrototypeOf(value) : undefined
//   if (prototype !== Object.prototype && P.isNotNull(prototype))
//     throw new TypeError(`parameter '${path}' must be JSON-compatible`)
//   const out: Record<string, JsonValue> = {}
//   for (const [name, entry] of R.toEntries(value as Record<string, JsonValue>))
//     out[name] = validateJsonValue({ value: entry, path: `${path}.${name}` })
//   return out
// }
//
// function normalizeTypedQueryValue(helixSpec: {
//   readonly type: QueryParamType
//   readonly value: JsonValue
//   readonly path: string
// }): JsonValue {
//   const type = helixSpec.type
//   const value = helixSpec.value
//   const path = helixSpec.path
//   switch (type.variant) {
//     case "Bool":
//       if (typeof value !== "boolean") throw new TypeError(`parameter '${path}' must be boolean`)
//       return value
//     case "I64":
//       if (typeof value !== "number" && typeof value !== "bigint")
//         throw new TypeError(`parameter '${path}' must be an integer`)
//       return i64ToJson(value)
//     case "F64":
//       if (typeof value !== "number") throw new TypeError(`parameter '${path}' must be number`)
//       return finiteNumber({ value, path })
//     case "F32":
//       if (typeof value !== "number") throw new TypeError(`parameter '${path}' must be number`)
//       return normalizeF32({ value, path })
//     case "String":
//       if (typeof value !== "string") throw new TypeError(`parameter '${path}' must be string`)
//       return value
//     case "DateTime":
//       return dateTimeParamToRfc3339({ value, path })
//     case "Bytes":
//       throw QueryError.unsupportedBytes(path)
//     case "Value":
//       return validateJsonValue({ value, path })
//     case "Object": {
//       if (typeof value !== "object" || P.isNull(value) || A.isArray(value))
//         throw new TypeError(`parameter '${path}' must be object`)
//       return validateJsonValue({ value, path })
//     }
//     case "Record": {
//       if (typeof value !== "object" || P.isNull(value) || A.isArray(value))
//         throw new TypeError(`parameter '${path}' must be object`)
//       const fields = type.fields!
//       const row = value as Record<string, JsonValue>
//       checkDeclaredFields({ declared: fields, nullable: (field) => sameWord(field.variant, "Nullable"), value: row, path })
//       // Name order, as the server and every other SDK check fields, so the
//       // first bad field reported is the same everywhere.
//       return R.fromEntries(
//         pipe(
//           A.sort(R.toEntries(fields), Ord.mapInput(Ord.String, (helixEntry) => helixEntry[0])),
//           A.filter(([key]) => holdsField({ value: row, name: key })),
//           A.map(([key, field]) => [
//             key,
//             normalizeTypedQueryValue({ type: field, value: row[key], path: `${path}.${key}` })
//           ])
//         )
//       )
//     }
//     case "Array":
//       if (!A.isArray(value)) throw new TypeError(`parameter '${path}' must be array`)
//       return A.map(value, (entry, index) =>
//         normalizeTypedQueryValue({ type: type.inner!, value: entry, path: `${path}[${index}]` })
//       )
//     case "Nullable":
//       return P.isNull(value) ? null : normalizeTypedQueryValue({ type: type.inner!, value, path })
//   }
// }
//
// function queryValueFromPropertyValue(helixSpec: { readonly value: PropertyValue; readonly path: string }): JsonValue {
//   const value = helixSpec.value
//   const path = helixSpec.path
//   switch (value.variant) {
//     case "Null":
//       return null
//     case "Bool":
//       return value.payload as boolean
//     case "I64":
//       return value.payload as number | bigint
//     case "DateTime":
//       return dateTimeToRfc3339({ value: DateTime.fromMillis(value.payload as number | bigint), path })
//     case "F64":
//     case "F32":
//       return value.payload as number
//     case "String":
//       return value.payload as string
//     case "Bytes":
//       throw QueryError.unsupportedBytes(path)
//     case "I64Array":
//     case "F64Array":
//     case "F32Array":
//     case "StringArray":
//       return value.payload as JsonValue
//     case "Array":
//       return A.map(value.payload as PropertyValue[], (entry, index) =>
//         queryValueFromPropertyValue({ value: entry, path: `${path}[${index}]` })
//       )
//     case "Object": {
//       const out: Record<string, JsonValue> = {}
//       for (const [key, entry] of R.toEntries(value.payload as Record<string, PropertyValue>))
//         out[key] = queryValueFromPropertyValue({ value: entry, path: `${path}.${key}` })
//       return out
//     }
//     default:
//       throw new TypeError(`unsupported property value variant: ${value.variant}`)
//   }
// }
//
// export const QueryRequestType = {
//   Read: "read",
//   Write: "write"
// } as const
// export type QueryRequestType = (typeof QueryRequestType)[keyof typeof QueryRequestType]
// /**
//  * Request-level visibility of committed but not yet indexed vector/text data.
//  *
//  * `Strong` (the default) searches every committed graph change. `Eventual`
//  * overlays a bounded budget of unpublished changes and is valid only for read
//  * requests; write batches always search strongly.
//  */
// export const SearchConsistency = {
//   Strong: "strong",
//   Eventual: "eventual"
// } as const
//
// export type SearchConsistency = (typeof SearchConsistency)[keyof typeof SearchConsistency]
// export type QueryValue = JsonValue
// export const QueryValue = {
//   null: (): JsonValue => null,
//   bool: (value: boolean): JsonValue => value,
//   i64: (value: number | bigint): JsonValue => i64ToJson(value),
//   f64: (value: number): JsonValue => finiteNumber({ value, path: "value" }),
//   f32: (value: number): JsonValue => normalizeF32({ value, path: "value" }),
//   string: (value: string): JsonValue => value,
//   array: (values: JsonValue[]): JsonValue => values,
//   object: (values: Record<string, JsonValue>): JsonValue => values
// }
// export type BatchQuery = ReadBatch | WriteBatch
// export type QueryOptions = { queryName?: undefined | string | null; searchConsistency?: undefined | SearchConsistency }
//
// type QueryRequestState =
//   | { readonly requestType: "read"; readonly query: ReadBatch }
//   | { readonly requestType: "write"; readonly query: WriteBatch }
// type QueryParameterState =
//   | { readonly mode: "untyped"; readonly values: Record<string, JsonValue> }
//   | {
//       readonly mode: "typed"
//       readonly values: Record<string, JsonValue>
//       readonly types: Record<string, QueryParamType>
//     }
//
// export class QueryRequest implements Encodable {
//   private queryName: string | null = null
//   private parameterState?: undefined | QueryParameterState
//   private consistency: SearchConsistency = SearchConsistency.Strong
//   private readonly state: QueryRequestState
//   private constructor(state: QueryRequestState, queryName?: string | null) {
//       if (P.isUndefined(queryName)) queryName = null
//     this.state = state
//     this.queryName = queryName
//   }
//   get requestType(): QueryRequestType {
//     return this.state.requestType
//   }
//   get query(): BatchQuery {
//     return this.state.query
//   }
//
//   get searchConsistency(): SearchConsistency {
//     return this.consistency
//   }
//
//   static read(helixSpec: { readonly query: ReadBatch; readonly queryName?: string | null }): QueryRequest {
//     const query = helixSpec.query
//     const queryName = P.isUndefined(helixSpec.queryName) ? null : helixSpec.queryName
//     return new QueryRequest({ requestType: QueryRequestType.Read, query }, queryName)
//   }
//
//   static write(helixSpec: { readonly query: WriteBatch; readonly queryName?: string | null }): QueryRequest {
//     const query = helixSpec.query
//     const queryName = P.isUndefined(helixSpec.queryName) ? null : helixSpec.queryName
//     return new QueryRequest({ requestType: QueryRequestType.Write, query }, queryName)
//   }
//
//   insertUntypedParameter(helixSpec: { readonly name: string; readonly value: JsonValue }): void {
//     const name = helixSpec.name
//     const value = helixSpec.value
//     validateParameterName(name)
//     if (sameWord(this.parameterState?.mode, "typed")) throw new TypeError("typed and untyped query parameters cannot be mixed")
//     const values = ((helixHeld) => P.isNullish(helixHeld) ? {} : helixHeld)(this.parameterState?.values)
//     if (R.has(values, name)) throw new TypeError(`duplicate parameter: ${name}`)
//     values[name] = validateJsonValue({ value, path: name })
//     this.parameterState = { mode: "untyped", values }
//   }
//
//   insertTypedParameter(helixSpec: {
//     readonly name: string
//     readonly type: QueryParamType
//     readonly value: JsonValue
//   }): void {
//     const name = helixSpec.name
//     const type = helixSpec.type
//     const value = helixSpec.value
//     validateParameterName(name)
//     if (sameWord(this.parameterState?.mode, "untyped"))
//       throw new TypeError("typed and untyped query parameters cannot be mixed")
//     const values = ((helixHeld) => P.isNullish(helixHeld) ? {} : helixHeld)(this.parameterState?.values)
//     const types = ((helixHeld) => P.isNullish(helixHeld) ? {} : helixHeld)(this.parameterState?.types)
//     if (R.has(values, name)) throw new TypeError(`duplicate parameter: ${name}`)
//     values[name] = normalizeTypedQueryValue({ type, value, path: name })
//     types[name] = type
//     this.parameterState = { mode: "typed", values, types }
//   }
//
//   withUntypedParameter(helixSpec: { readonly name: string; readonly value: JsonValue }): QueryRequest {
//     const name = helixSpec.name
//     const value = helixSpec.value
//     this.insertUntypedParameter({ name, value })
//     return this
//   }
//
//   withTypedParameter(helixSpec: {
//     readonly name: string
//     readonly type: QueryParamType
//     readonly value: JsonValue
//   }): QueryRequest {
//     const name = helixSpec.name
//     const type = helixSpec.type
//     const value = helixSpec.value
//     this.insertTypedParameter({ name, type, value })
//     return this
//   }
//
//   setQueryName(name: string): void {
//     this.queryName = name
//   }
//
//   clearQueryName(): void {
//     this.queryName = null
//   }
//
//   withQueryName(name: string): QueryRequest {
//     this.setQueryName(name)
//     return this
//   }
//
//   /** Selects search visibility; eventual search is rejected for write requests. */
//   setSearchConsistency(consistency: SearchConsistency): void {
//     if (consistency !== SearchConsistency.Strong && consistency !== SearchConsistency.Eventual) {
//       throw new TypeError(`unknown search consistency: ${String(consistency)}`)
//     }
//     if (consistency === SearchConsistency.Eventual && this.state.requestType === QueryRequestType.Write) {
//       throw new TypeError(
//         'search consistency "eventual" is only valid for read requests; write batches always search strongly'
//       )
//     }
//     this.consistency = consistency
//   }
//   withSearchConsistency(consistency: SearchConsistency): QueryRequest {
//     this.setSearchConsistency(consistency)
//     return this
//   }
//   toJSON(): JsonValue {
//     const parameters = this.parameterState?.values
//     const parameterTypes = sameWord(this.parameterState?.mode, "typed") ? this.parameterState.types : undefined
//     return {
//       request_type: this.state.requestType,
//       query_name: ((helixHeld) => P.isNullish(helixHeld) ? null : helixHeld)(this.queryName),
//       query:
//         this.state.requestType === QueryRequestType.Read ? { read: this.state.query } : { write: this.state.query },
//       parameters,
//       parameter_types: parameterTypes,
//       // Omitted for the strong default so existing request bytes are unchanged.
//       search_consistency: this.consistency === SearchConsistency.Eventual ? this.consistency : undefined
//     }
//   }
//   toJsonBytes(): Uint8Array {
//     return new TextEncoder().encode(this.toJsonString())
//   }
//   toJsonString(): string {
//     return stringifyJson(this)
//   }
// }
//
// function validateParameterName(name: string): void {
//   if (Str.isEmpty(name)) throw new TypeError("parameter name must not be empty")
// }
//
// function rejectUnknownParameters(helixSpec: {
//   readonly input: Record<string, unknown>
//   readonly expected: string[]
// }): void {
//   const input = helixSpec.input
//   const expected = helixSpec.expected
//   const allowed = A.fromIterable(expected)
//   for (const key of R.keys(input)) {
//     if (!A.contains(allowed, key)) throw new TypeError(`unknown parameter: ${key}`)
//   }
// }
//
// function addQueryParameters<T extends ParamShape>(helixSpec: {
//   readonly request: QueryRequest
//   readonly params?: DefinedParams<T>
//   readonly values?: ParamInputs<T>
// }): QueryRequest {
//   const request = helixSpec.request
//   const params = helixSpec.params
//   const values = helixSpec.values
//   if (P.isUndefined(params)) return request
//   if (P.isUndefined(values))
//     throw new TypeError("query parameter values are required when a parameter schema is provided")
//
//   const schema = schemaForParams(params)
//   rejectUnknownParameters({ input: values as Record<string, unknown>, expected: R.keys(schema) })
//   const converted = convertInputFromSchema({ schema, input: values })
//   for (const [name, paramSchema] of R.toEntries(schema)) {
//     request.insertTypedParameter({ name, type: paramSchema.toParamType(), value: converted[name]! })
//   }
//   return request
// }
//
// function isDefinedParams(value: unknown): value is DefinedParams<ParamShape> {
//   return typeof value === "object" && P.isNotNull(value) && PARAMS_METADATA in value
// }
//
// function applyQueryOptions(helixSpec: {
//   readonly request: QueryRequest
//   readonly options?: QueryOptions
// }): QueryRequest {
//   const request = helixSpec.request
//   const options = helixSpec.options
//   if (P.isUndefined(options)) return request
//   if (P.isNotUndefined(options.searchConsistency)) request.setSearchConsistency(options.searchConsistency)
//   if (!("queryName" in options)) return request
//   if (P.isNull(options.queryName) || P.isUndefined(options.queryName)) {
//     request.clearQueryName()
//   } else {
//     request.setQueryName(options.queryName)
//   }
//   return request
// }
//
// function buildQueryRequest<T extends ParamShape>(helixSpec: {
//   readonly request: QueryRequest
//   readonly paramsOrOptions?: DefinedParams<T> | QueryOptions
//   readonly values?: ParamInputs<T>
//   readonly options?: QueryOptions
// }): QueryRequest {
//   const request = helixSpec.request
//   const paramsOrOptions = helixSpec.paramsOrOptions
//   const values = helixSpec.values
//   const options = helixSpec.options
//   if (isDefinedParams(paramsOrOptions)) {
//     return applyQueryOptions({ request: addQueryParameters({ request, params: paramsOrOptions, values }), options })
//   }
//   if (P.isNotUndefined(values)) throw new TypeError("query parameter values require a parameter schema")
//   return applyQueryOptions({ request, options: paramsOrOptions })
// }
//
// export const prelude = {
//   g,
//   sub,
//   readBatch,
//   writeBatch,
//   defineParams,
//   param,
//   DateTime,
//   QueryError,
//   QueryRequest,
//   QueryRequestType,
//   SearchConsistency,
//   QueryValue,
//   PropertyValue,
//   PropertyInput,
//   NodeRef,
//   EdgeRef,
//   Expr,
//   WhenThen,
//   StreamBound,
//   CompareOp,
//   Predicate,
//   SourcePredicate,
//   PropertyProjection,
//   ExprProjection,
//   Projection,
//   BindingProjection,
//   BindingTarget,
//   Order,
//   ShortestPathDirection,
//   EmitBehavior,
//   AggregateFunction,
//   RepeatConfig,
//   IndexSpec,
//   RangeIndexDirection,
//   VectorDistanceMetric,
//   Traversal,
//   SubTraversal,
//   ReadBatch,
//   WriteBatch,
//   BatchCondition,
//   NamedQuery,
//   BatchEntry,
//   QueryParamType
// }

// The port above is set aside while it is reworked; the module exports nothing until it returns.
export {}
