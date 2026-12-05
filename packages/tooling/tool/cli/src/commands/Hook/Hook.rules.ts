/**
 * What Claude Code's hooks decide before they read anything: whether a Bash payload can hold a command the guard
 * refuses, which file endings each edit hook reads, and the name of the schema-idiom hint's state file. The one thing
 * not to break: the state file's name is POSIX `cksum` of the checkout's path, as the shell hook that came before
 * named it, so a state file it wrote is still the one read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

/**
 * Whether a Bash payload names `gh` and then `pr`, `git` and then `push`, or `bun run` and then a script name that
 * is not `beep` nor a flag, anywhere in its text: only such a payload can hold a command the guard refuses, so any
 * other is let through before the guard is loaded.
 *
 * @category predicates
 */
export const bashMayRefuse = (payload: string): boolean =>
  O.isSome(Str.match(/gh[\s\S]*pr|git[\s\S]*push|bun\s+run\s+(?!beep\b|-)[a-z]/)(payload))

/**
 * The files `hook defaults` and `hook shapes` read: `.ts` and `.tsx`.
 *
 * @category constants
 */
export const typeScriptFile = /\.tsx?$/

/**
 * The files `hook idioms` reads: every TypeScript and JavaScript ending the idiom laws read.
 *
 * @category constants
 */
export const codeFile = /\.(?:[cm]?ts|tsx|[cm]?js|jsx)$/

/**
 * The files `hook schema-idiom` reads: `.ts`, `.tsx`, `.mts` and `.cts`.
 *
 * @category constants
 */
export const schemaFile = /\.(?:[cm]?ts|tsx)$/

/** One step of the CRC of POSIX `cksum`: the polynomial 0x04C11DB7, highest bit first. */
const crcStep = (crc: number): number => ((crc & 0x80000000) === 0 ? crc << 1 : (crc << 1) ^ 0x04c11db7) >>> 0

const bitsOfAByte = A.makeBy(8, identity)

/** The CRC of some bytes, read on from `start`. */
const crcOf =
  (start: number) =>
  (bytes: Iterable<number>): number =>
    A.reduce(bytes, start, (crc, byte) => A.reduce(bitsOfAByte, (crc ^ (byte << 24)) >>> 0, crcStep))

/** A length as `cksum` appends it: its bytes, lowest first, as many as it needs. */
const lengthBytes = (length: number): ReadonlyArray<number> =>
  length === 0 ? A.empty<number>() : A.prepend(lengthBytes(Math.floor(length / 256)), length % 256)

/**
 * The checksum POSIX `cksum` prints for these bytes (`printf '%s' "$root" | cksum`, its first field).
 *
 * @category converting
 */
export const posixCksum = (bytes: Uint8Array): number => ~crcOf(crcOf(0)(bytes))(lengthBytes(bytes.length)) >>> 0
