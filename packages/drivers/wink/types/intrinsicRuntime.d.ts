/**
 * The private cache module of `wink-nlp` that intrinsic membership activates. Its export is decoded before use, so it
 * is declared as unknown; the membership cache it builds is typed by the two methods the runtime reads, in the order
 * the library sets.
 *
 * @packageDocumentation
 */

declare module "wink-nlp/src/cache.js" {
  export interface MembershipCache {
    readonly hasSamePOS: (form: string, pos: "NOUN") => unknown
    readonly isOOV: (form: string) => unknown
  }

  const factory: unknown
  export default factory
}
