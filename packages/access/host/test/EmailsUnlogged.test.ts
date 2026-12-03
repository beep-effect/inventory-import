/**
 * An email never reaches a log line as text: a session, a person and a lookup that failed, each logged as JSON, show the
 * email as `<redacted:Email>` and nothing of the address, in the case it was typed or lower-cased. The one thing not to
 * break: the planted address is checked absent and the redacted marker present, so a log that dropped the field
 * altogether would fail too.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as S from "effect/Schema"

import { EmailToFind } from "@inventory/access-contract/People/values/EmailToFind.value"
import { Person } from "@inventory/access-contract/People/values/Person.value"
import { SessionState } from "@inventory/access-contract/Session/SessionState.read"
import { PeopleStore } from "@inventory/access-domain/People/PeopleStore.port"
import { PeopleStoreD1 } from "@inventory/access-host/PeopleStoreD1"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { failingD1, failingSql } from "./support/down.ts"

/** An address no other test or fixture uses, so finding any part of it in a log line can only be this leak. */
const planted = "Zelda.Quill-7731@Example-Works.test"
const lowered = "zelda.quill-7731@example-works.test"

/** Every JSON line logged while the test runs. */
const lines: Array<string> = []
const capture = Logger.map(Logger.formatJson, (line) => {
  lines.push(line)
})

const stores = PeopleStoreD1.pipe(
  Layer.provide(Layer.merge(failingSql, failingD1)),
  Layer.merge(Logger.layer([capture, Logger.tracerLogger]))
)

layer(stores)("emails in the server's log", (it) => {
  it.effect(
    "a session, a person and a failed lookup log the email as <redacted:Email>, never as its text",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, PeopleStore> {
      const session = yield* S.decodeEffect(SessionState)({
        status: "no-organization",
        email: planted,
        organizations: [],
        features: { testAccounts: null, pwnedPasswordCheck: false, signUp: "closed" }
      })
      yield* Effect.log("The session", session)

      const person = yield* S.decodeEffect(Person)({
        memberId: "mem_zelda",
        name: "Zelda Quill",
        email: planted,
        role: "viewer",
        joinedAt: null
      })
      yield* Effect.log("The person", person).pipe(Effect.annotateLogs({ person }))

      const people = yield* PeopleStore
      const typed = yield* S.decodeEffect(EmailToFind)(` ${planted} `)
      const refused = yield* people.accountByEmail(typed).pipe(Effect.annotateLogs({ email: typed }), Effect.result)
      yield* Effect.logError("The lookup failed", { email: typed, refused })

      assertFailure(refused, StorageUnavailable.make({ during: "read" }))
      const text = A.join(lines, "\n")
      // Each of the four lines was written, the store's own warning among them.
      expect(A.length(lines)).toBeGreaterThanOrEqual(4)
      expect(text).toContain("The records could not be reached")
      expect(text).toContain("<redacted:Email>")
      expect(text).not.toContain(planted)
      expect(text).not.toContain(lowered)
      expect(text).not.toMatch(/zelda\.quill-7731/i)
    })
  )
})
