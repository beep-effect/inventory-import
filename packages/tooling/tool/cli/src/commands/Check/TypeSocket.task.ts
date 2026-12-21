/**
 * A single request per local connection. Only the server's random identifier enters the edit record.
 *
 * @packageDocumentation
 */

import * as Net from "node:net"
import * as Process from "node:process"

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { Repo } from "../../Repo.service.ts"
import { TypeCheckQuestion, TypeReply } from "./TypeCheck.schema.ts"

/**
 * The user manager creates the private parent directory for the lifetime of its single unit.
 *
 * @category constants
 */
export const typeSocket = `/run/user/${Process.getuid?.()}/inventory-type-check/server.sock`

const send = (body: string) =>
  Effect.callback<O.Option<TypeReply>>((resume) => {
    const client = Net.createConnection(typeSocket)
    let text = ""
    client.setEncoding("utf8")
    client.on("connect", () => client.write(`${body}\n`))
    client.on("data", (chunk: string) => {
      text += chunk
      if (text.length > 262144) client.destroy()
    })
    client.on("end", () => resume(Effect.succeed(TypeReply.FromJson.decodeUnknownOption(text))))
    client.on("error", () => resume(Effect.succeedNone))
    client.on("close", () => resume(Effect.succeedNone))
    return Effect.sync(() => {
      client.destroy()
    })
  })

/**
 * Ask only for post-fix bytes. A failed connection or a change during the wait leaves the laws alone.
 *
 * @category programs
 */
export const askTypes = Effect.fn("TypeSocket.ask")(
  function* (edited: {
    readonly root: string
    readonly file: string
  }): Effect.fn.Return<O.Option<TypeReply>, unknown, Repo> {
    const repo = yield* Repo
    if (!/\.tsx?$/.test(edited.file) || !(yield* repo.exists(typeSocket))) return O.none()
    const digest = Effect.flatMap(repo.bytes(edited.file), repo.sha256)
    const sha256 = yield* digest
    const question = yield* TypeCheckQuestion.decodeUnknownEffect({
      root: edited.root,
      file: repo.relative(edited.file, edited.root),
      sha256
    })
    const body = yield* TypeCheckQuestion.FromJson.encodeEffect(question)
    const reply = yield* send(body)
    return O.isSome(reply) && (yield* digest) === sha256 ? reply : O.none()
  },
  Effect.catchCause(() => Effect.succeedNone)
)
