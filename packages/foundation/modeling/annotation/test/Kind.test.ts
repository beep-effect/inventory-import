import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as S from "effect/Schema"
import * as Digest from "effect/crypto/Digest"

import { AnnotationPreimage } from "@beep/annotation/AnnotationId"
import { defineKind, mintAnnotationId } from "@beep/annotation/Kind"
import type { PreimageMintError } from "@beep/jsonc/Mint"
import { TermIri } from "@beep/rdf/Term"
import { OccurrenceId, OccurrencePreimage } from "@beep/text/Occurrence"

const Mention = defineKind({
  name: "Mention",
  iri: TermIri.make("https://beep-effect.com/ns/annotation/Mention"),
  body: S.Struct({ class: TermIri }),
  references: [],
  referencedIds: () => A.empty()
})

it.layer(Digest.layerWebCrypto)("annotation kind identity", (it) => {
  it.effect(
    "mints the upstream Mention identifier from its kind, body and target",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PreimageMintError, Digest.Digest> {
      const annotation = Mention.case.make({
        targets: HashSet.make(OccurrenceId.make(OccurrencePreimage.golden.hash)),
        body: { class: TermIri.make("https://beep-effect.com/ns/office-action/distinction") }
      })
      const id = yield* mintAnnotationId({ Mention })(annotation)
      expect(id).toBe(AnnotationPreimage.golden.hash)
    })
  )
})
