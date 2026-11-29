// What a version is and how one is read and written: out of a tag or a file's text, as text and as its release
// branch. Release.task.ts makes and judges a release with these.
import * as O from "effect/Option"
import * as Str from "effect/String"

/**
 * A version, `<major>.<minor>.<patch>`.
 *
 * @category models
 */
export interface Version {
  readonly major: number
  readonly minor: number
  readonly patch: number
}

/**
 * A version from its text, with or without the tag's `v`.
 *
 * @example versionOf("v0.7.1") // O.some({ major: 0, minor: 7, patch: 1 })
 * @example versionOf("0.7") // O.none()
 */
export const versionOf = (text: string): O.Option<Version> =>
  O.map(Str.match(/^v?(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/)(Str.trim(text)), (found) => ({
    major: Number(found[1]),
    minor: Number(found[2]),
    patch: Number(found[3])
  }))

/** A version as it is written, without the `v`. */
export const written = (version: Version) => `${version.major}.${version.minor}.${version.patch}`

/** The branch a version is released from. */
export const branchOf = (version: Version) => `release/${version.major}.${version.minor}`

/**
 * The major and minor a release branch is for, when the branch is one.
 *
 * @example releaseLineOf("release/0.7") // O.some({ major: 0, minor: 7 })
 * @example releaseLineOf("main") // O.none()
 */
export const releaseLineOf = (branch: string): O.Option<{ readonly major: number; readonly minor: number }> =>
  O.map(Str.match(/^release\/(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/)(branch), (found) => ({
    major: Number(found[1]),
    minor: Number(found[2])
  }))

/** The version the app's file says, if it says one. */
export const versionInFile = (text: string): O.Option<Version> =>
  O.flatMap(Str.match(/"version"\s*:\s*"([^"]*)"/)(text), (found) => versionOf(`${found[1]}`))
