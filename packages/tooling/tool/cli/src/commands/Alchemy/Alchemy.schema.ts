/**
 * The Alchemy packages this repository keeps as files (`vendor/alchemy`), as `beep vendor alchemy` reads and writes
 * them: `sources.json`, the pin (the commit and one entry for each file kept); the part of a package's manifest a move
 * reads; one member of a package's tarball as Python's `tarfile` read it; and the hosts an install asked the refusing
 * proxy for.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaIssue from "effect/SchemaIssue"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { CivilDay } from "../../internal/time.ts"

const text = (description: string) => S.String.pipe(S.annotateKey({ description }))
const count = (description: string) => S.Int.pipe(S.annotateKey({ description }))

/**
 * One Alchemy package kept as a file, as sources.json lists it
 *
 * **Details**
 *
 * One file kept: the package, its version and licence, the file's name here, its size and SHA-256, the address the
 * registry served it from (which names the SHA-256 of those bytes), their size, and how many sibling addresses its
 * manifest had replaced (0: the file is the registry's own bytes).
 *
 * @see {@link PinnedPackage.Encoded} for fields such as `package` and `version`
 * @category models
 */
export class PinnedPackage extends S.Class<PinnedPackage, { readonly brand: unique symbol }>($I.id("PinnedPackage"))(
  {
    package: text("The package's name"),
    version: text("Its version, as its manifest states it"),
    license: S.NullOr(S.String).pipe(S.annotateKey({ description: "Its licence, as its manifest states it" })),
    file: text("The file kept in vendor/alchemy"),
    bytes: count("The size of the file kept"),
    sha256: text("The SHA-256 of the file kept, in hexadecimal"),
    registryAddress: text("The address the registry served the package from"),
    registryBytes: count("The size of what the registry served"),
    addressesRewritten: count("How many sibling addresses its manifest had replaced")
  },
  { description: "One Alchemy package kept as a file, as sources.json lists it" }
) {}

export declare namespace PinnedPackage {
  /**
   * `PinnedPackage` as it is written.
   *
   * @see {@link PinnedPackage} for the schema that checks fields such as `package` and `version`
   * @category models
   */
  export interface Encoded {
    readonly package: string
    readonly version: string
    readonly license: string | null
    readonly file: string
    readonly bytes: number
    readonly sha256: string
    readonly registryAddress: string
    readonly registryBytes: number
    readonly addressesRewritten: number
  }
}

/**
 * The number of one of the library's pull requests
 *
 * **Details**
 *
 * A positive whole number, as GitHub numbers a pull request (`3873` of `alchemy-run/alchemy#3873`).
 *
 * @see {@link PullRequestNumber.Encoded} for the pull request number supplied as a number
 * @category models
 */
export const PullRequestNumber = S.Int.check(S.isGreaterThan(0)).pipe(
  $I.annotate("PullRequestNumber", { description: "The number of one of the library's pull requests" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type PullRequestNumber = typeof PullRequestNumber.Type

export declare namespace PullRequestNumber {
  /**
   * The encoded value of `PullRequestNumber`, written out.
   *
   * @see {@link PullRequestNumber} for the schema that checks the pull request number supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * The commit the Alchemy packages are pinned to, and every file kept
 *
 * **Details**
 *
 * The pinned source manifest records the library's commit, the pull request it is the head of when it is not a commit
 * of `main` (left out of the file otherwise), the day it was pinned, and every file kept.
 *
 * {@link PullRequestNumber} identifies the pull request. {@link PinnedPackage} describes a package kept at this revision.
 *
 * @see {@link Pin.Encoded} for fields such as `commit` and `pullRequest`
 * @category models
 */
export class Pin extends S.Class<Pin, { readonly brand: unique symbol }>($I.id("Pin"))(
  {
    commit: text("The library's commit, its first seven characters"),
    pullRequest: PullRequestNumber.pipe(
      S.annotateKey({ description: "The library's pull request the commit was taken from, when it is not on main" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    pinnedOn: CivilDay.pipe(S.annotateKey({ description: "The local calendar day of the move" })),
    packages: S.Array(PinnedPackage).pipe(S.annotateKey({ description: "Every file kept, by package name" }))
  },
  { description: "The commit the Alchemy packages are pinned to, and every file kept" }
) {
  static readonly encodeEffect = S.encodeEffect(Pin)
  static readonly FromJson = S.fromJsonString(Pin).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec),
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}

export declare namespace Pin {
  /**
   * `Pin` as it is written.
   *
   * @see {@link Pin} for the schema that checks fields such as `commit` and `pullRequest`
   * @category models
   */
  export interface Encoded {
    readonly commit: string
    readonly pullRequest?: PullRequestNumber.Encoded
    readonly pinnedOn: string
    readonly packages: ReadonlyArray<PinnedPackage.Encoded>
  }
}

const dependencies = (description: string) =>
  S.Record(S.String, S.Unknown).pipe(S.annotateKey({ description }), S.optionalKey)

/**
 * A package's manifest, the parts a move of the pin reads
 *
 * **Details**
 *
 * The part of a package's manifest a move reads: its version and licence, and what it depends on.
 *
 * @see {@link PackageManifest.Encoded} for fields such as `version` and `license`
 * @category models
 */
export class PackageManifest extends S.Class<PackageManifest, { readonly brand: unique symbol }>(
  $I.id("PackageManifest")
)(
  {
    version: text("The package's version"),
    license: S.Unknown.pipe(S.annotateKey({ description: "Its licence, whatever the manifest holds" }), S.optionalKey),
    dependencies: dependencies("What it depends on"),
    devDependencies: dependencies("What it is developed with"),
    peerDependencies: dependencies("What it needs beside it"),
    optionalDependencies: dependencies("What it uses when it is there"),
    peerDependenciesMeta: S.Record(S.String, S.Unknown).pipe(
      S.annotateKey({ description: "Which of its peers are optional" }),
      S.optionalKey
    )
  },
  { description: "A package's manifest, the parts a move of the pin reads" }
) {}

export declare namespace PackageManifest {
  /**
   * `PackageManifest` as it is written.
   *
   * @see {@link PackageManifest} for the schema that checks fields such as `version` and `license`
   * @category models
   */
  export interface Encoded {
    readonly version: string
    readonly license?: unknown
    readonly dependencies?: { readonly [x: string]: unknown }
    readonly devDependencies?: { readonly [x: string]: unknown }
    readonly peerDependencies?: { readonly [x: string]: unknown }
    readonly optionalDependencies?: { readonly [x: string]: unknown }
    readonly peerDependenciesMeta?: { readonly [x: string]: unknown }
  }
}

/**
 * One member of a tarball, as Python's tarfile reads it
 *
 * **Details**
 *
 * One member of a tarball, as Python's `tarfile` reads it: the header's fields, the ustar prefix joined to the name,
 * and a regular file's bytes. Writing the members back out in order gives the archive a move keeps
 * (`AlchemyTar.rules.ts`).
 *
 * @see {@link TarMember.Encoded} for fields such as `name` and `mode`
 * @category models
 */
export class TarMember extends S.Class<TarMember, { readonly brand: unique symbol }>($I.id("TarMember"))(
  {
    name: text("Its path, a directory's without its trailing slash"),
    mode: count("Its mode, as the header states it"),
    uid: count("Its owner's number"),
    gid: count("Its group's number"),
    size: count("Its size, as the header states it"),
    mtime: count("When it was changed, in seconds since 1970"),
    type: count("Its type flag, one byte"),
    linkname: text("What a link points at"),
    uname: text("Its owner's name"),
    gname: text("Its group's name"),
    devmajor: count("A device's major number"),
    devminor: count("A device's minor number"),
    content: S.Option(S.Uint8Array).pipe(S.annotateKey({ description: "A regular file's bytes; none for the rest" }))
  },
  { description: "One member of a tarball, as Python's tarfile reads it" }
) {}

export declare namespace TarMember {
  /**
   * `TarMember` as it is written.
   *
   * @see {@link TarMember} for the schema that checks fields such as `name` and `mode`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly mode: number
    readonly uid: number
    readonly gid: number
    readonly size: number
    readonly mtime: number
    readonly type: number
    readonly linkname: string
    readonly uname: string
    readonly gname: string
    readonly devmajor: number
    readonly devminor: number
    readonly content: O.Option<Uint8Array>
  }
}

/**
 * What the refusing proxy did with one request
 *
 * **Details**
 *
 * The verdict the refusing proxy gave one request: a tunnel to the host, the registry refused, or plain HTTP refused.
 *
 * @see {@link ProxyVerdict.Encoded} for the input alternatives including `"Reached"` and `"Refused"`
 * @category models
 */
export const ProxyVerdict = LiteralKit(["Reached", "Refused", "RefusedPlainHttp"]).pipe(
  $I.annotate("ProxyVerdict", { description: "What the refusing proxy did with one request" }),
  withStatics((schema) => ({
    /**
     * What the run prints for each verdict.
     *
     * @category models
     */
    proxyVerdictWords: schema.match({
      Reached: () => "reached",
      Refused: () => "refused",
      RefusedPlainHttp: () => "refused, plain HTTP"
    })
  }))
)

export type ProxyVerdict = typeof ProxyVerdict.Type

export declare namespace ProxyVerdict {
  /**
   * `ProxyVerdict` as it is written.
   *
   * @see {@link ProxyVerdict} for the schema that distinguishes the cases including `"Reached"` and `"Refused"`
   * @category models
   */
  export type Encoded = "Reached" | "Refused" | "RefusedPlainHttp"
}

/**
 * One request the refusing proxy was sent
 *
 * **Details**
 *
 * Records what the proxy did and which host or plain HTTP target the request named.
 *
 * @see {@link ProxyAsked.Encoded} for the `verdict` and `host` fields
 * @see {@link ProxyVerdict} for the possible outcomes of the proxy request
 * @category models
 */
export class ProxyAsked extends S.Class<ProxyAsked, { readonly brand: unique symbol }>($I.id("ProxyAsked"))(
  {
    verdict: ProxyVerdict.pipe(S.annotateKey({ description: "What the proxy did" })),
    host: text("The host asked for, or a plain request's target")
  },
  { description: "One request the refusing proxy was sent" }
) {
  static readonly equivalence = S.toEquivalence(ProxyAsked)
}

export declare namespace ProxyAsked {
  /**
   * `ProxyAsked` as it is written.
   *
   * @see {@link ProxyAsked} for the schema that checks the `verdict` and `host` fields
   * @category models
   */
  export interface Encoded {
    readonly verdict: ProxyVerdict.Encoded
    readonly host: string
  }
}

/**
 * An installed package's version and notice
 *
 * **Details**
 *
 * The part of an installed package's manifest the install without the registry reads: its version, and the notice a
 * kept file's manifest carries.
 *
 * @see {@link InstalledManifest.Encoded} for the `version` and `"//"` notice fields
 * @category models
 */
export class InstalledManifest extends S.Class<InstalledManifest, { readonly brand: unique symbol }>(
  $I.id("InstalledManifest")
)(
  {
    version: S.Unknown.pipe(S.annotateKey({ description: "The version installed" }), S.optionalKey),
    "//": S.Unknown.pipe(S.annotateKey({ description: "The notice of a kept file, when it has one" }), S.optionalKey)
  },
  { description: "An installed package's version and notice" }
) {}

export declare namespace InstalledManifest {
  /**
   * `InstalledManifest` as it is written.
   *
   * @see {@link InstalledManifest} for the schema that checks the `version` and `"//"` notice fields
   * @category models
   */
  export interface Encoded {
    readonly version?: unknown
    readonly "//"?: unknown
  }
}

/**
 * A file the registry serves, by package and SHA-256
 *
 * **Details**
 *
 * A file the registry serves: the package, and the SHA-256 of its bytes, which its address names.
 *
 * @see {@link RegistryFile.Encoded} for the `package` and `sha256` fields
 * @see {@link RegistryAddress} for how a registry address names this package and digest
 * @category models
 */
export class RegistryFile extends S.Opaque<RegistryFile, { readonly brand: unique symbol }>()(
  S.Struct({
    package: text("The package's name, its scope included"),
    sha256: text("The SHA-256 of the file's bytes, as 64 lowercase hex digits")
  }).pipe($I.annotate("RegistryFile", { description: "A file the registry serves, by package and SHA-256" }))
) {}

export declare namespace RegistryFile {
  /**
   * The encoded value of `RegistryFile`, written out.
   *
   * @see {@link RegistryFile} for the schema that checks the `package` and `sha256` fields
   * @category models
   */
  export interface Encoded {
    readonly package: string
    readonly sha256: string
  }
}

/** An address of the registry: `https://pkg.alchemy.run/<package>/-/<64 hex>.tgz`. */
const registryAddress = /^https:\/\/pkg\.alchemy\.run\/((?:@[^/]+\/)?[^/]+)\/-\/([0-9a-f]{64})\.tgz$/

/**
 * An address of the registry, read into its package and SHA-256
 *
 * **Details**
 *
 * An address the registry serves a file from, read into its package and SHA-256; written back as the same address.
 *
 * **Example** (Reading a tarball address and its digest)
 *
 * ```ts
 * import * as Str from "effect/String"
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { RegistryAddress } from "./Alchemy.schema.ts"
 *
 * const digest = Str.repeat(64)("a")
 * const file = Result.getOrThrow(S.decodeResult(RegistryAddress)(`https://pkg.alchemy.run/alchemy/-/${digest}.tgz`))
 * file.package // => "alchemy"
 * file.sha256 // => digest
 * ```
 *
 * @see {@link RegistryAddress.Encoded} for the registry address supplied as a string
 * @see {@link RegistryFile} for the package and digest decoded from the address
 * @category models
 */
export const RegistryAddress = S.String.pipe(
  S.decodeTo(S.toType(RegistryFile), {
    decode: SchemaGetter.transformEffect((spec: string) =>
      Str.match(registryAddress)(spec).pipe(
        O.flatMap((found) => O.map(O.all({ package: A.get(found, 1), sha256: A.get(found, 2) }), RegistryFile.make)),
        Effect.fromOption,
        Effect.mapError(() => new SchemaIssue.InvalidValue({ message: "no address of pkg.alchemy.run" }, O.some(spec)))
      )
    ),
    encode: SchemaGetter.transform(
      (file: RegistryFile.Encoded) => `https://pkg.alchemy.run/${file.package}/-/${file.sha256}.tgz`
    )
  }),
  $I.annotate("RegistryAddress", { description: "An address of the registry, read into its package and SHA-256" }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

export type RegistryAddress = typeof RegistryAddress.Type

export declare namespace RegistryAddress {
  /**
   * The encoded value of `RegistryAddress`, written out.
   *
   * @see {@link RegistryAddress} for the schema that checks the registry address supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A pinned version asked for, <version>-<seven hex>
 *
 * **Details**
 *
 * This is the form `manifestEdit` writes for a sibling in a kept manifest: the sibling's version, then the commit.
 *
 * @see {@link PinnedSpec.Encoded} for the pinned spec supplied as a string
 * @category models
 */
export const PinnedSpec = S.String.check(
  S.isPattern(/^.+-[0-9a-f]{7}$/, { expected: "a version of the form <version>-<seven hex>" })
).pipe(
  $I.annotate("PinnedSpec", { description: "A pinned version asked for, <version>-<seven hex>" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type PinnedSpec = typeof PinnedSpec.Type

export declare namespace PinnedSpec {
  /**
   * The encoded value of `PinnedSpec`, written out.
   *
   * @see {@link PinnedSpec} for the schema that checks the pinned spec supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A commit of the library, seven to forty hex characters
 *
 * **Details**
 *
 * A commit of the library as a move asks for it: seven to forty lowercase hex characters.
 *
 * @see {@link CommitSha.Encoded} for the commit sha supplied as a string
 * @category models
 */
export const CommitSha = S.String.check(
  S.isPattern(/^[0-9a-f]{7,40}$/, { expected: "seven to forty lowercase hex characters" })
).pipe(
  $I.annotate("CommitSha", { description: "A commit of the library, seven to forty hex characters" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type CommitSha = typeof CommitSha.Type

export declare namespace CommitSha {
  /**
   * The encoded value of `CommitSha`, written out.
   *
   * @see {@link CommitSha} for the schema that checks the commit sha supplied as a string
   * @category models
   */
  export type Encoded = string
}
