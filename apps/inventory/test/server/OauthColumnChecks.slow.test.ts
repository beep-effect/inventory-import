/**
 * The OAuth column-check migration keeps rows that a parent rebuild would cascade away, and a team member with no
 * creation time takes the team's.
 *
 * @packageDocumentation
 */

import { DatabaseSync } from "node:sqlite"

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

const migration = "20261205222405_oauth_column_checks"
const at = "2026-06-01T00:00:00.000Z"
const teamAt = "2026-05-01T00:00:00.000Z"
const memberAt = "2026-04-01T00:00:00.000Z"

const seed = `
INSERT INTO "user" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
VALUES ('usr_keep', 'Ada Keep', 'ada@example.test', 1, '${at}', '${at}'),
       ('usr_other', 'Bea Keep', 'bea@example.test', 1, '${at}', '${at}');
INSERT INTO "organization" ("id", "name", "slug", "createdAt")
VALUES ('org_keep', 'Keep', 'keep', '${at}');
INSERT INTO "oauthClient" ("id", "clientId", "redirectUris")
VALUES ('cli_keep', 'client_keep', '["https://app.example/callback"]');
INSERT INTO "oauthResource" ("id", "identifier", "name")
VALUES ('res_keep', 'resource_keep', 'Items');
INSERT INTO "oauthRefreshToken" ("id", "token", "clientId", "userId", "expiresAt", "createdAt", "scopes")
VALUES ('rft_keep', 'refresh_keep', 'client_keep', 'usr_keep', '${at}', '${at}', 'items:read');
INSERT INTO "oauthAccessToken" ("id", "token", "clientId", "userId", "refreshId", "expiresAt", "createdAt", "scopes")
VALUES ('act_keep', 'access_keep', 'client_keep', 'usr_keep', 'rft_keep', '${at}', '${at}', 'items:read');
INSERT INTO "oauthClientResource" ("id", "clientId", "resourceId")
VALUES ('crs_keep', 'client_keep', 'resource_keep');
INSERT INTO "oauthConsent" ("id", "clientId", "userId", "scopes", "createdAt", "updatedAt")
VALUES ('con_keep', 'client_keep', 'usr_keep', 'items:read', '${at}', '${at}');
INSERT INTO "team" ("id", "name", "organizationId", "createdAt")
VALUES ('team_keep', 'Keepers', 'org_keep', '${teamAt}');
INSERT INTO "teamMember" ("id", "teamId", "userId", "createdAt")
VALUES ('tmem_kept', 'team_keep', 'usr_keep', '${memberAt}'),
       ('tmem_filled', 'team_keep', 'usr_other', NULL);
INSERT INTO "organizationRole" ("id", "organizationId", "role", "permission", "base")
VALUES ('role_keep', 'org_keep', 'clerk', '{}', 'viewer');
`

layer(NodeServices.layer, { timeout: "60 seconds" })("oauth column checks", (it) => {
  it.effect(
    "keeps child rows when a parent table is rebuilt",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const directory = yield* path
        .fromFileUrl(new URL("../../migrations/", import.meta.url))
        .pipe(Effect.mapError((cause) => PlatformError.badArgument({ module: "Path", method: "fromFileUrl", cause })))
      const listed = yield* fs.readDirectory(directory)
      const names = A.sort(listed, Str.Order)
      const earlier = A.filter(names, (name) => name < migration)
      const temporary = yield* fs.makeTempDirectoryScoped({ prefix: "oauth-rebuild-" })
      const file = path.join(temporary, "rebuild.sqlite")
      {
        using db = new DatabaseSync(file)
        for (const folder of earlier) {
          const earlierSql = yield* fs.readFileString(path.join(directory, folder, "migration.sql"))
          db.exec(earlierSql)
        }
        db.exec("PRAGMA foreign_keys = ON")
        expect(db.prepare("PRAGMA foreign_keys").get()).toEqual({ foreign_keys: 1 })
        db.exec(seed)
        const rebuild = yield* fs.readFileString(path.join(directory, migration, "migration.sql"))
        db.exec(rebuild)
        expect(db.prepare("SELECT count(*) AS n FROM oauthClient").get()).toEqual({ n: 1 })
        expect(db.prepare("SELECT count(*) AS n FROM oauthResource").get()).toEqual({ n: 1 })
        expect(db.prepare("SELECT count(*) AS n FROM oauthRefreshToken").get()).toEqual({ n: 1 })
        expect(db.prepare("SELECT count(*) AS n FROM oauthAccessToken").get()).toEqual({ n: 1 })
        expect(db.prepare("SELECT count(*) AS n FROM oauthClientResource").get()).toEqual({ n: 1 })
        expect(db.prepare("SELECT count(*) AS n FROM oauthConsent").get()).toEqual({ n: 1 })
        expect(db.prepare("SELECT count(*) AS n FROM team").get()).toEqual({ n: 1 })
        expect(db.prepare("SELECT count(*) AS n FROM teamMember").get()).toEqual({ n: 2 })
        expect(db.prepare("SELECT count(*) AS n FROM organizationRole").get()).toEqual({ n: 1 })
        expect(db.prepare("SELECT id, token, clientId, refreshId, scopes FROM oauthAccessToken").get()).toEqual({
          id: "act_keep",
          token: "access_keep",
          clientId: "client_keep",
          refreshId: "rft_keep",
          scopes: "items:read"
        })
        expect(db.prepare("SELECT id, createdAt FROM teamMember ORDER BY id").all()).toEqual([
          { id: "tmem_filled", createdAt: teamAt },
          { id: "tmem_kept", createdAt: memberAt }
        ])
        expect(db.prepare("SELECT id, role, base FROM organizationRole").get()).toEqual({
          id: "role_keep",
          role: "clerk",
          base: "viewer"
        })
        expect(db.prepare("SELECT name FROM sqlite_master WHERE name LIKE '__keep_%'").all()).toEqual([])
      }
    })
  )
})
