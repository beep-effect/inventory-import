/**
 * The keys the ontology pointers put on a schema (`aboutClass`, `aboutProperty` and `aboutScheme` give `term`), named to Effect's annotations; `aboutPath`'s `path`
 * is declared the same way where a path is spread into a composer's record. The composer checks a record's keys against the ones
 * Effect knows, so a key a package adds is declared where its maker lives: in the package this stands in
 * `@beep/vocabulary`'s `Pointer.ts`, beside `TermMark`.
 *
 * @packageDocumentation
 */
declare module "effect/Schema" {
  namespace Annotations {
    interface Annotations {
      readonly term?: string
    }
  }
}

export {}
