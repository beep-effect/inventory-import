/**
 * Property checks for schema-derived Effect module index values.
 *
 * @packageDocumentation
 */

import { prop } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import { EffectIdiomsError } from "../src/commands/EffectIdioms/EffectIdioms.errors.ts"
import {
  EffectInstalledModule,
  EffectInstalledModules,
  EffectModuleEntry,
  EffectModuleExclusion,
  EffectModuleIndex,
  EffectModuleTables,
  EffectNeed,
  EffectPackageManifest,
  EffectRootManifest
} from "../src/commands/EffectIdioms/EffectIdioms.schema.ts"

const generates: {
  (schema: S.Constraint): (name: string) => void
  (name: string, schema: S.Constraint): void
} = dual(2, (name: string, schema: S.Constraint): void =>
  prop(`${name} generates only valid values`, [Arbitrary.schema(schema)], ([value]) => {
    assertTrue(S.is(schema)(value))
  })
)

generates("EffectNeed", EffectNeed)
generates("EffectRootManifest", EffectRootManifest)
generates("EffectPackageManifest", EffectPackageManifest)
generates("EffectInstalledModule", EffectInstalledModule)
generates("EffectInstalledModules", EffectInstalledModules)
generates("EffectModuleEntry", EffectModuleEntry)
generates("EffectModuleExclusion", EffectModuleExclusion)
generates("EffectModuleIndex", EffectModuleIndex)
generates("EffectModuleTables", EffectModuleTables)
generates("EffectIdiomsError", EffectIdiomsError)
