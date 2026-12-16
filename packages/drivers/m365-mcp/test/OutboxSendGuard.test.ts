import { assert, describe, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Struct from "effect/Struct"

import { OutboxAttachmentDigest } from "@beep/m365-mcp/OutboxAttachmentSource"
import type { OutboxSendMismatch, OutboxSendMismatchField } from "@beep/m365-mcp/OutboxSendGuard"
import {
  OutboxSendCheck,
  OutboxSendExpectation,
  checkSendExpectation,
  sameAttachments
} from "@beep/m365-mcp/OutboxSendGuard"
import { GraphEmailAddress, GraphMessage, GraphRecipient } from "@beep/m365/M365Graph"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../src/internal/identity.ts"
import { digestOf, recipients } from "./support/OutboxWorld.ts"
import { fcRuns } from "./support/fcRuns.ts"

const FILE_NAMES: ReadonlyArray<string> = ["one.pdf", "two.pdf", "notes.txt"]

const SendGuardLocal = S.Literals(["Ada", "Ben", "Cy", "Dee"]).pipe(
  $I.annotate("SendGuardLocal", { description: "The local part of a generated address." })
)

const SendGuardAddresses = S.Array(SendGuardLocal).check(S.isMaxLength(4))

class SendGuardFile extends S.Opaque<SendGuardFile, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.Literals([0, 1, 2]),
    seed: S.Literals([1, 2, 3]),
    size: S.Literals([16, 32])
  }).pipe($I.annotate("SendGuardFile", { description: "One stored attachment of a generated send case." }))
) {}

class SendGuardCase extends S.Opaque<SendGuardCase, { readonly brand: unique symbol }>()(
  S.Struct({
    bcc: SendGuardAddresses,
    cc: SendGuardAddresses,
    files: S.Array(SendGuardFile).check(S.isMaxLength(5)),
    subject: S.String,
    to: SendGuardAddresses
  }).pipe($I.annotate("SendGuardCase", { description: "A generated draft and its restatement, prone to duplicates." }))
) {}

const SendGuardUpper = S.String.pipe(
  S.decode(SchemaTransformation.toUpperCase()),
  $I.annotate("SendGuardUpper", { description: "A text in upper case." }),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

const upper = (text: string): string => A.join(A.getSomes([SendGuardUpper.decodeOption(text)]), "")

const address = (local: string): string => `${local}@example.test`
const addresses = A.map(address)

const fileName = (index: number): string => A.get(FILE_NAMES, index).pipe(O.toArray, A.join(""))

const worldOf = (input: SendGuardCase): OutboxSendCheck => {
  const stored = A.map(input.files, (file) =>
    OutboxAttachmentDigest.make({ name: fileName(file.name), sha256: digestOf(file.seed), size: file.size })
  )
  const draft = GraphMessage.make({
    bccRecipients: O.some(recipients(A.reverse(A.map(addresses(input.bcc), upper)))),
    ccRecipients: O.some(recipients(A.reverse(addresses(input.cc)))),
    id: "draft-1",
    isDraft: O.some(true),
    subject: O.some(`  ${input.subject} `),
    toRecipients: O.some(recipients(A.map(addresses(input.to), (value) => ` ${value}`)))
  })
  const expect = OutboxSendExpectation.make({
    attachments: A.reverse(stored),
    bcc: addresses(input.bcc),
    cc: addresses(input.cc),
    subject: input.subject,
    to: A.appendAll(addresses(input.to), A.take(addresses(input.to), 1))
  })
  return OutboxSendCheck.make({ draft, expect, stored })
}

const withStored: {
  (stored: ReadonlyArray<OutboxAttachmentDigest>): (world: OutboxSendCheck) => OutboxSendCheck
  (world: OutboxSendCheck, stored: ReadonlyArray<OutboxAttachmentDigest>): OutboxSendCheck
} = dual(2, (world: OutboxSendCheck, stored: ReadonlyArray<OutboxAttachmentDigest>): OutboxSendCheck =>
  OutboxSendCheck.make(Struct.assign(world, { stored }))
)

const withDraft: {
  (draft: GraphMessage): (world: OutboxSendCheck) => OutboxSendCheck
  (world: OutboxSendCheck, draft: GraphMessage): OutboxSendCheck
} = dual(2, (world: OutboxSendCheck, draft: GraphMessage): OutboxSendCheck =>
  OutboxSendCheck.make(Struct.assign(world, { draft }))
)

// How a test changes an expectation: the stored one in, the changed one out.
type ExpectationPatch = (expect: OutboxSendCheck["expect"]) => OutboxSendCheck["expect"]

const withExpect: {
  (patch: ExpectationPatch): (world: OutboxSendCheck) => OutboxSendCheck
  (world: OutboxSendCheck, patch: ExpectationPatch): OutboxSendCheck
} = dual(2, (world: OutboxSendCheck, patch: ExpectationPatch): OutboxSendCheck =>
  OutboxSendCheck.make(Struct.assign(world, { expect: OutboxSendExpectation.make(patch(world.expect)) }))
)

const fieldsOf = (mismatch: O.Option<OutboxSendMismatch>): ReadonlyArray<OutboxSendMismatchField> =>
  mismatch.pipe(
    O.map((found): ReadonlyArray<OutboxSendMismatchField> => found.fields),
    O.toArray,
    A.flatten
  )

const otherDigest = (attachment: OutboxAttachmentDigest): OutboxAttachmentDigest =>
  OutboxAttachmentDigest.make({
    name: attachment.name,
    sha256: attachment.sha256 === digestOf(9) ? digestOf(8) : digestOf(9),
    size: attachment.size
  })

const only = (field: OutboxSendMismatchField) => (): ReadonlyArray<OutboxSendMismatchField> => [field]

const options = { arbitrary: fcRuns(200) }

describe("@beep/m365-mcp outbox send guard", () => {
  it.prop(
    "accepts a faithful restatement regardless of attachment order, address case, order, repeats or subject padding",
    [Arbitrary.schema(SendGuardCase)],
    ([input]) => {
      const world = worldOf(input)

      assertNone(checkSendExpectation(world))
      assert.isTrue(sameAttachments(world.stored, world.expect.attachments))
    },
    options
  )

  it.prop(
    "names exactly the field that was perturbed",
    [Arbitrary.schema(SendGuardCase)],
    ([input]) => {
      const world = worldOf(input)
      const extra = "zed@example.test"
      const extraFile = OutboxAttachmentDigest.make({ name: "extra.pdf", sha256: digestOf(4), size: 64 })

      assert.deepStrictEqual(
        fieldsOf(checkSendExpectation(withExpect(world, Struct.assign({ to: A.append(world.expect.to, extra) })))),
        ["To"]
      )
      assert.deepStrictEqual(
        fieldsOf(checkSendExpectation(withExpect(world, Struct.assign({ cc: A.append(world.expect.cc, extra) })))),
        ["Cc"]
      )
      assert.deepStrictEqual(
        fieldsOf(checkSendExpectation(withExpect(world, Struct.assign({ bcc: A.append(world.expect.bcc, extra) })))),
        ["Bcc"]
      )
      assert.deepStrictEqual(
        fieldsOf(checkSendExpectation(withExpect(world, Struct.assign({ subject: `${world.expect.subject}!` })))),
        ["Subject"]
      )
      assert.deepStrictEqual(
        fieldsOf(checkSendExpectation(withStored(world, A.append(world.stored, extraFile)))),
        ["Attachments"],
        "an attachment the draft holds but the caller did not restate"
      )
      assert.deepStrictEqual(
        fieldsOf(
          checkSendExpectation(
            withExpect(world, Struct.assign({ attachments: A.append(world.expect.attachments, extraFile) }))
          )
        ),
        ["Attachments"],
        "a restated attachment the draft does not hold"
      )
      assert.deepStrictEqual(
        fieldsOf(
          checkSendExpectation(
            withDraft(world, GraphMessage.make(Struct.assign(world.draft, { isDraft: O.some(false) })))
          )
        ),
        ["NotADraft"]
      )
      assert.deepStrictEqual(
        fieldsOf(
          checkSendExpectation(withDraft(world, GraphMessage.make(Struct.assign(world.draft, { isDraft: O.none() }))))
        ),
        ["NotADraft"]
      )
    },
    options
  )

  it.prop(
    "reports a stored attachment whose bytes changed as a digest mismatch, and a changed size as an attachment mismatch",
    [Arbitrary.schema(SendGuardCase)],
    ([input]) => {
      const world = worldOf(input)
      const swapFirst = (
        swap: (attachment: OutboxAttachmentDigest) => OutboxAttachmentDigest
      ): O.Option<ReadonlyArray<OutboxAttachmentDigest>> =>
        pipe(
          A.head(world.stored),
          O.map((first) => A.prepend(A.drop(world.stored, 1), swap(first)))
        )
      const sameSize = swapFirst(otherDigest)
      const otherSize = swapFirst((attachment) =>
        OutboxAttachmentDigest.make({ name: attachment.name, sha256: attachment.sha256, size: attachment.size + 1 })
      )

      assert.deepStrictEqual(
        O.map(sameSize, (stored) => fieldsOf(checkSendExpectation(withStored(world, stored)))),
        O.map(sameSize, only("AttachmentDigest"))
      )
      assert.deepStrictEqual(
        O.map(otherSize, (stored) => fieldsOf(checkSendExpectation(withStored(world, stored)))),
        O.map(otherSize, only("Attachments"))
      )
    },
    options
  )

  it("counts duplicates: two identical stored attachments are not one", () => {
    const world = worldOf(
      SendGuardCase.make({
        bcc: [],
        cc: [],
        files: [SendGuardFile.make({ name: 0, seed: 1, size: 16 }), SendGuardFile.make({ name: 0, seed: 1, size: 16 })],
        subject: "Fixture subject",
        to: ["Ada"]
      })
    )

    assertNone(checkSendExpectation(world))
    assert.deepStrictEqual(
      fieldsOf(checkSendExpectation(withExpect(world, Struct.assign({ attachments: A.take(world.stored, 1) })))),
      ["Attachments"]
    )
    assert.deepStrictEqual(
      fieldsOf(
        checkSendExpectation(
          withExpect(
            world,
            Struct.assign({
              attachments: A.appendAll(A.take(world.stored, 1), A.map(A.take(world.stored, 1), otherDigest))
            })
          )
        )
      ),
      ["AttachmentDigest"],
      "same names and sizes, but only one of the two digests restated correctly"
    )
  })

  it("treats a recipient without an address as a mismatch, never as absent", () => {
    const world = worldOf(SendGuardCase.make({ bcc: [], cc: [], files: [], subject: "Fixture subject", to: ["Ada"] }))
    const nameless = GraphMessage.make(
      Struct.assign(world.draft, {
        toRecipients: O.map(world.draft.toRecipients, (stored) => A.appendAll(stored, recipients([""])))
      })
    )

    assert.deepStrictEqual(fieldsOf(checkSendExpectation(withDraft(world, nameless))), ["To"])
  })

  it("reads a draft with no recipient lists and no subject as empty, not as a match for anything", () => {
    const world = worldOf(SendGuardCase.make({ bcc: [], cc: [], files: [], subject: "", to: [] }))
    const bare = GraphMessage.make({ id: "draft-1", isDraft: O.some(true) })

    assertNone(checkSendExpectation(withDraft(world, bare)))
    assert.deepStrictEqual(
      fieldsOf(
        checkSendExpectation(
          withDraft(
            withExpect(
              world,
              Struct.assign({
                bcc: ["dee@example.test"],
                cc: ["ben@example.test"],
                subject: "Fixture subject",
                to: ["ada@example.test"]
              })
            ),
            bare
          )
        )
      ),
      ["To", "Cc", "Bcc", "Subject"]
    )
  })

  it("treats a recipient whose address field is absent as a mismatch", () => {
    const world = worldOf(SendGuardCase.make({ bcc: [], cc: [], files: [], subject: "Fixture subject", to: ["Ada"] }))
    const addressless = GraphMessage.make(
      Struct.assign(world.draft, {
        toRecipients: O.map(world.draft.toRecipients, (stored) =>
          A.append(stored, GraphRecipient.make({ emailAddress: O.some(GraphEmailAddress.make({})) }))
        )
      })
    )

    assert.deepStrictEqual(fieldsOf(checkSendExpectation(withDraft(world, addressless))), ["To"])
  })

  it("reports several differing fields in a fixed order", () => {
    const world = worldOf(
      SendGuardCase.make({ bcc: [], cc: ["Ben"], files: [], subject: "Fixture subject", to: ["Ada"] })
    )

    assert.deepStrictEqual(
      fieldsOf(
        checkSendExpectation(withExpect(world, Struct.assign({ cc: [], subject: "Other", to: ["cy@example.test"] })))
      ),
      ["To", "Cc", "Subject"]
    )
  })
})
