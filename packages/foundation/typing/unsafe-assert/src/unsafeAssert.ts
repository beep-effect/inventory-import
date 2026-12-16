/**
 * Bridges library typing gaps with an unchecked assertion. The one thing a reader must not break:
 * every call must give a literal reason recorded in the unsafe-asserts ledger.
 *
 * @packageDocumentation
 */

/**
 * Makes a claim the compiler cannot check, solely to bridge a documented library typing gap.
 * Prove ordinary application values by decoding or narrowing them. Every call must supply a string-literal reason
 * approved in the unsafe-asserts ledger; this function performs no runtime validation.
 *
 * **Details**
 *
 * Vite's preview server accepts compression middleware through Connect. The middleware only calls the Node
 * request and response operations that Connect supplies, although its declarations ask for Express extensions.
 * The reason at that call records which operations make the conversion valid.
 *
 * @category converting
 */
export function unsafeAssert<T>(...[value, reason]: [value: unknown, reason: string]): T {
  void reason
  return value as T
}
