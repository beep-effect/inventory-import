/**
 * Compile-only: `FileType` and effect's `FileSystem.File.Type` are each assignable to the other, so an `info.type`
 * goes to the kit's guards as it is and a kit member goes back wherever effect asks for a kind. Not a `*.test.ts`
 * file, so Vitest never collects it; `tsconfig.test.json` compiles it.
 *
 * @packageDocumentation
 */

import { FileType } from "@beep/schema/FileType"
import * as A from "effect/Array"
import type * as FileSystem from "effect/FileSystem"

const fromEffect = (type: FileSystem.File.Type): FileType => type
const toEffect = (type: FileType): FileSystem.File.Type => type
const fromEncoded = (type: FileType.Encoded): FileSystem.File.Type => type
const toEncoded = (type: FileSystem.File.Type): FileType.Encoded => type

// every member goes to effect's kind and back, by both the decoded and the encoded name
A.map(A.map(FileType.literals, toEffect), fromEffect)
A.map(A.map(FileType.literals, toEncoded), fromEncoded)
