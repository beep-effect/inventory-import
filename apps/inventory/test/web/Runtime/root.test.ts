/**
 * The page is drawn in one atom registry, and it is the root's: what `rootRegistry` holds to its rules (the tests of
 * session.test.ts) is what the page has. `web.main.tsx` makes no registry of its own.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import { vi } from "vitest"

import { testTime } from "@inventory/client/TestWorld"
import { MemberKey } from "@inventory/kernel/Member"

import mainSource from "../../../src/web/web.main.tsx?raw"
import { answerAt, openPage, pageStart, signedInAs } from "../support/page.ts"
import { disposeRoot, settle } from "../support/root.ts"

describe("the page's registry", () => {
  it.effect(
    "is the root's, the one the page is drawn in, and the only one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const page = openPage({ ...pageStart() })
      vi.resetModules()
      const time = yield* testTime
      const api = yield* Effect.promise(() => import("../../../src/web/Runtime/Api.runtime.ts"))
      vi.doMock("../../../src/web/Runtime/Api.runtime.ts", () => ({
        ...api,
        appLayer: Layer.merge(api.appLayer, time)
      }))
      yield* Effect.addFinalizer(() => Effect.sync(() => vi.doUnmock("../../../src/web/Runtime/Api.runtime.ts")))
      const [root, member, session] = yield* Effect.all(
        [
          Effect.promise(() => import("../../../src/web/Shell/Root.component.tsx")),
          Effect.promise(() => import("@inventory/client/Member.atoms")),
          Effect.promise(() => import("@inventory/access-web/Session/Session.atoms"))
        ],
        { concurrency: "unbounded" }
      )
      const { pageRegistry } = yield* Effect.promise(() => import("../../../src/web/Runtime/Inventory.runtime.ts"))
      yield* Effect.addFinalizer(() => disposeRoot(pageRegistry))
      yield* settle
      answerAt(page, 0, signedInAs({ who: "Dana", organization: "Prairie" }), 200)
      yield* AtomRegistry.getResult(pageRegistry, session.session, { suspendOnWaiting: true }).pipe(Effect.orDie)
      const drawn = root.Root()
      // Made by `rootRegistry`: its member is the session's, and this tab's lock was taken as it was made.
      expect([
        React.isValidElement<{ readonly value?: unknown }>(drawn) && drawn.props.value === pageRegistry,
        pageRegistry.get(member.memberKey),
        A.isReadonlyArrayNonEmpty(page.locks)
      ]).toEqual([true, O.some(MemberKey.make("mem_dana/org_prairie")), true])
      expect([/Registry/.test(mainSource), Str.includes("<Root />")(mainSource)]).toEqual([false, true])
      // The first screen's code, which the answer started, has loaded before the test ends.
      yield* Effect.all(
        [
          Effect.promise(() => import("../../../src/web/Shell/Workspace.component.tsx")),
          Effect.promise(() => import("@inventory/catalog-web/Import/ImportPage.screen"))
        ],
        { concurrency: "unbounded" }
      )
    })
  )
})
