/**
 * `auth-table-writes:check`: refuses Drizzle and raw SQL writes to Better Auth's seven tables inside the access
 * host's source outside the named exceptions, and passes reads, application-owned tables, Better Auth adapter calls,
 * shadowed names and prose messages.
 *
 * decision: account-recovery-user-write-stays-ours
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"

import type { RepoError } from "../src/Cli.errors.ts"
import { render } from "../src/Report.schema.ts"
import {
  authTableWrites,
  authTableWritesSentence,
  authTableWritesSpec
} from "../src/commands/Laws/AuthTableWrites.check.ts"
import { authTableWritePlaces } from "../src/commands/Laws/internal/authTableWritesCode.ts"
import { foundIn } from "../src/commands/Laws/internal/budget.ts"
import { readListed } from "../src/commands/Laws/internal/listed.ts"
import { inTree, onMain, printed } from "./support/tree.ts"

const header = "/**\n * What the module is for.\n *\n * @packageDocumentation\n */\n"

/** The lines of each place in `source`, its header taking lines 1 to 5. */
const places = (source: string) =>
  foundIn(
    readListed(
      { file: "packages/access/host/src/Example.adapter.ts", source: `${header}${source}` },
      authTableWritePlaces
    )
  )

describe("laws auth-table-writes", () => {
  it("refuses Drizzle insert, update and delete across all seven Better Auth tables", () => {
    const source = `import { user } from "./User.table.ts"
import { member } from "./Member.table.ts"
import { organization } from "./Organization.table.ts"
import { team } from "./Team.table.ts"
import { teamMember } from "./TeamMember.table.ts"
import { organizationRole } from "./OrganizationRole.table.ts"
import { apikey } from "./Apikey.table.ts"
db.insert(user)
db.update(member)
db.delete(organization)
db.insert(team)
db.update(teamMember)
db.delete(organizationRole)
db["update"](apikey)
`
    expect(places(source)).toEqual([13, 14, 15, 16, 17, 18, 19])
  })

  it("refuses aliased, namespaced, destructured, schema-option and local Drizzle table writes", () => {
    const source = `import { alias, sqliteTable } from "drizzle-orm/sqlite-core"
import { pgTable } from "drizzle-orm/pg-core"
import { member as m } from "./Member.table.ts"
import * as tables from "./TrialSchema.config.ts"
import { trialAdapterOptions } from "./TrialSchema.config.ts"
const aliased = alias(m, "aliased")
const { organizationRole: orgRole } = tables
const { user } = trialAdapterOptions.schema
const localMember = sqliteTable("member", {})
const localUser = pgTable("user", {})
db.update(m)
db.delete(tables.team)
db.insert(aliased)
db.update(orgRole)
db.delete(user)
db.insert(localMember)
db.update(localUser)
`
    expect(places(source)).toEqual([16, 17, 18, 19, 20, 21, 22])
  })

  it("refuses raw SQL DML across literals, templates, tagged sql and static concatenations", () => {
    const source = `import { member } from "./Member.table.ts"
const verb = "UPDATE"
db.run("INSERT INTO organization (id) VALUES (?1)")
db.run(\`INSERT OR IGNORE INTO teamMember (id) VALUES ($1)\`)
db.run("REPLACE INTO \`apikey\` (id) VALUES ($1)")
db.run(\`UPDATE public."user" AS u SET "name" = $1\`)
db.run(\`DELETE FROM [team] WHERE id = $1\`)
db.run("TRUNCATE TABLE organization_role")
db.run(\`UPDATE /* comment */ member SET removedAt = NULL\`)
db.execute(sql\`DELETE FROM \${member} WHERE id = 1\`)
db.run("UPDATE " + "member SET role = 'viewer'")
db.run(verb + " user SET name = 'x'")
db.run(\`DELETE FROM member; UPDATE "user" SET name = 'x'\`)
`
    expect(places(source)).toEqual([8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 18])
  })

  it("passes reads, application tables, Better Auth adapter calls, non-matching names, shadowed bindings and prose", () => {
    const source = `import { activity } from "./Activity.table.ts"
import { member } from "./Member.table.ts"
const read = db.select().from(member)
const audit = db.insert(activity).select(db.select().from(member))
const adapted = auth.adapter.delete({ model: "apikey", where: [] })
const sqlReadsAndApp = [
  "SELECT id FROM member",
  'INSERT INTO activity (id) VALUES ($1)',
  'UPDATE "directoryLink" SET applied = revision WHERE id = $1',
  'DELETE FROM "twoFactor" WHERE id = $1',
  'UPDATE "user_extra" SET x = 1',
  "DELETE FROM members WHERE id = $1",
  "Cannot update member role after removal",
  "Failed to delete user"
]
const shadowed = (member: string) => db.update(member)
`
    expect(places(source)).toEqual([])
  })

  it.effect(
    "scopes to packages/access/host/src, enforces exact exception place counts, and ignores tests and apps",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const exceptions = A.map(authTableWritesSpec.exceptions, ({ file, places }) => ({ file, places }))
      expect(exceptions).toEqual([
        { file: "packages/access/host/src/AccessDeparture.adapter.ts", places: 3 },
        { file: "packages/access/host/src/TrialDeparture.adapter.ts", places: 3 },
        { file: "packages/access/host/src/PeopleStore.adapter.ts", places: 1 },
        { file: "packages/access/host/src/GroupStore.adapter.ts", places: 1 },
        { file: "packages/access/host/src/internal/recoveryActivity.ts", places: 1 },
        { file: "packages/access/host/src/internal/demoAccount.ts", places: 1 },
        { file: "packages/access/host/src/MemberRowStore.adapter.ts", places: 5 }
      ])
      const oneWrite = `${header}import { member } from "./Member.table.ts"\ndb.update(member)\n`
      const insertUser = `${header}import { user } from "../User.table.ts"\ndb.insert(user)\n`
      const departure = `${header}const statements = ["DELETE FROM apikey", "DELETE FROM member", "DELETE FROM organization"]\n`
      const passingSaid = yield* inTree(
        {
          "packages/access/host/src/AccessDeparture.adapter.ts": departure,
          "packages/access/host/src/TrialDeparture.adapter.ts": departure,
          "packages/access/host/src/PeopleStore.adapter.ts": oneWrite,
          "packages/access/host/src/internal/demoAccount.ts": insertUser,
          "packages/access/host/src/GroupStore.adapter.ts": oneWrite,
          "packages/access/host/src/internal/recoveryActivity.ts": `${header}const q = 'UPDATE "user" SET "twoFactorEnabled" = false'\n`,
          "packages/access/host/src/Clean.adapter.ts": `${header}export const ok = "SELECT id FROM member"\n`,
          "packages/access/host/test/Fixture.test.ts": oneWrite,
          "apps/inventory/src/server/Workaround.ts": oneWrite
        },
        Effect.gen(function* () {
          yield* onMain()
          const found = yield* authTableWrites([])
          return pipe(found, render(authTableWritesSentence), printed, (lines) => A.join(lines, "\n"))
        })
      )
      expect(passingSaid).toContain("auth-table-writes:check OK")

      const brokenSaid = yield* inTree(
        {
          "packages/access/host/src/PeopleStore.adapter.ts": `${oneWrite}db.delete(member)\n`,
          "packages/access/host/src/internal/demoAccount.ts": `${insertUser}db.update(user)\n`,
          "packages/access/host/src/AccessDeparture.adapter.ts": `${header}import { member, organization } from "./AuthDatabase.config.ts"\ndb.delete(member)\ndb.delete(member)\ndb.delete(organization)\n`,
          "packages/access/host/src/TrialDeparture.adapter.ts": `${header}const bad = ["DELETE FROM member","DELETE FROM member","DELETE FROM organization"]\n`,
          "packages/access/host/src/Rogue.adapter.ts": oneWrite
        },
        Effect.gen(function* () {
          yield* onMain()
          const found = yield* authTableWrites([])
          return pipe(found, render(authTableWritesSentence), printed, (lines) => A.join(lines, "\n"))
        })
      )
      expect(brokenSaid).toContain("err: packages/access/host/src/PeopleStore.adapter.ts:7")
      expect(brokenSaid).toContain("err: packages/access/host/src/internal/demoAccount.ts:7")
      expect(brokenSaid).toContain("err: packages/access/host/src/AccessDeparture.adapter.ts:")
      expect(brokenSaid).toContain("err: packages/access/host/src/TrialDeparture.adapter.ts:")
      expect(brokenSaid).toContain("err: packages/access/host/src/Rogue.adapter.ts:7")
    })
  )
})
