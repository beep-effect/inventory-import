/**
 * Property checks for schema-derived Effect module index values.
 *
 * @packageDocumentation
 */

import { expect, prop } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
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

const generates = (name: string, schema: S.Constraint) =>
  prop(`${name} generates only valid values`, [Arbitrary.schema(schema)], ([value]) => {
    expect(S.is(schema)(value)).toBe(true)
  })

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
