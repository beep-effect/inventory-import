/**
 * Reads registry tarballs and writes reproducible pax archives and gzip frames compatible with Python's tarfile and gzip.
 *
 * **Details**
 *
 * The reader joins each ustar prefix to its file name and accepts regular files with type zero or NUL. The repin's
 * reader also takes symbolic links, to leave them out and name them.
 * It reports the name of any unsupported member, including directories, links, and pax or GNU headers.
 * The writer omits the gzip name and timestamp. Its caller supplies the compressed stream.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Bytes from "effect/Bytes"
import { dual } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { withStatics } from "@beep/schema/SchemaUtils"
import * as Utf8 from "@beep/text/Utf8"

import { TarMember } from "./Alchemy.schema.ts"

const blockSize = 512
const recordSize = 20 * blockSize
const encoder = new TextEncoder()
const decoder = new TextDecoder()

/** Where a field of a header is: its first byte and its length. */
interface Field {
  readonly at: number
  readonly length: number
}

/** A field's bytes. */
const bytesAt: {
  (field: Field): (header: Uint8Array) => ReadonlyArray<number>
  (header: Uint8Array, field: Field): ReadonlyArray<number>
} = dual(2, (header: Uint8Array, { at, length }: Field): ReadonlyArray<number> =>
  A.fromIterable(header.subarray(at, at + length))
)

/** A field's text: the bytes up to the first NUL, as `tarfile`'s `nts` reads them. */
const textAt: { (field: Field): (header: Uint8Array) => string; (header: Uint8Array, field: Field): string } = dual(
  2,
  (header: Uint8Array, field: Field): string => {
    const bytes = bytesAt(header, field)
    const end = O.getOrElse(
      A.findFirstIndex(bytes, (byte) => byte === 0),
      () => bytes.length
    )
    return decoder.decode(Uint8Array.from(A.take(bytes, end)))
  }
)

/** Whether a field's bytes are all ASCII, which is all this reader takes. */
const asciiAt =
  (header: Uint8Array) =>
  (field: Field): boolean =>
    A.every(bytesAt(header, field), (byte) => byte < 0x80)

/** A number field's octal text, as `tarfile` writes it: digits 0 to 7 between spaces or nulls, none for zero. */
const OctalNumber = S.String.pipe(
  S.decodeTo(S.String.check(S.isPattern(/^[0-7]*$/)), SchemaTransformation.trim()),
  S.decodeTo(
    S.Int,
    SchemaTransformation.transform({
      decode: (digits: string) => (Str.isEmpty(digits) ? 0 : Number.parseInt(digits, 8)),
      encode: (value: number) => value.toString(8)
    })
  ),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

/** A number field, as `tarfile`'s `nti` reads it: base 256 after a 0o200 or 0o377 byte, otherwise octal text. */
const numberAt: {
  (field: Field): (header: Uint8Array) => O.Option<number>
  (header: Uint8Array, field: Field): O.Option<number>
} = dual(2, (header: Uint8Array, field: Field): O.Option<number> => {
  const first = header[field.at]
  if (first === 0o200 || first === 0o377) {
    const value = A.reduce(A.drop(bytesAt(header, field), 1), 0, (n, byte) => n * 256 + byte)
    return O.some(first === 0o377 ? -(256 ** (field.length - 1) - value) : value)
  }
  return OctalNumber.decodeOption(textAt(header, field))
})

/** The two sums `tarfile` accepts for a header: its bytes unsigned and signed, the checksum field read as spaces. */
const checksums = (header: Uint8Array): readonly [number, number] => {
  const bytes = A.fromIterable(header)
  const counted = A.filter(bytes, (_, index) => index < 148 || index >= 156)
  const unsigned = A.reduce(counted, 256, (sum, byte) => sum + byte)
  const signed = A.reduce(counted, 256, (sum, byte) => sum + (byte > 127 ? byte - 256 : byte))
  return [unsigned, signed]
}

const zeroBlock = (header: Uint8Array): boolean => A.every(A.fromIterable(header), (byte) => byte === 0)

/** Where a header's text fields are. */
const names = {
  name: { at: 0, length: 100 },
  linkname: { at: 157, length: 100 },
  uname: { at: 265, length: 32 },
  gname: { at: 297, length: 32 },
  prefix: { at: 345, length: 155 }
} as const

/** The type byte of a regular file: `0`, or the NUL an old archive writes. */
const isRegularFile = S.is(S.Literals([0x30, 0]))

/** The size of `size` bytes rounded up to whole blocks. */
const blocksOf = (size: number): number => Math.ceil(size / blockSize) * blockSize

/**
 * The members of an uncompressed tar archive, in order, as `tarfile` lists them, up to the first block of zeros; or
 * the sentence that says why it is not one this reader takes.
 *
 * **Example** (Reading the end of an empty archive)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { tarMembers } from "./AlchemyTar.rules.ts"
 *
 * Result.getOrThrow(tarMembers(new Uint8Array(1024))).length // => 0
 * ```
 *
 * @category converting
 */
export const tarMembers = (tar: Uint8Array): Result.Result<ReadonlyArray<TarMember>, string> =>
  membersRead({ tar, links: false })

/**
 * The regular files of an uncompressed tar archive, in order, and the names of the symbolic links it left out; or the
 * sentence that says why it is not one this reader takes.
 *
 * **When to use**
 *
 * Reading an upstream build the repin vendors. `npm pack` leaves symbolic links out of a package, so the vendored file
 * does the same and names each one. Every other member that is not a regular file is still refused by name.
 *
 * **Example** (Leaving a link out of an archive)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { tarFilesLeavingLinks } from "./AlchemyTar.rules.ts"
 *
 * Result.getOrThrow(tarFilesLeavingLinks(new Uint8Array(1024))).links.length // => 0
 * ```
 *
 * @category converting
 */
export const tarFilesLeavingLinks = (
  tar: Uint8Array
): Result.Result<{ readonly members: ReadonlyArray<TarMember>; readonly links: ReadonlyArray<string> }, string> =>
  Result.map(membersRead({ tar, links: true }), (read) => ({
    members: A.filter(read, (member) => !isSymbolicLink(member.type)),
    links: A.map(
      A.filter(read, (member) => isSymbolicLink(member.type)),
      (member) => member.name
    )
  }))

/** The members of an archive, its symbolic links among them when `links` takes them. */
const membersRead = ({
  tar,
  links
}: {
  readonly tar: Uint8Array
  readonly links: boolean
}): Result.Result<ReadonlyArray<TarMember>, string> => {
  const members = Iterable.unfold(0, (offset): O.Option<readonly [Result.Result<TarMember, string>, number]> => {
    if (offset + blockSize > tar.length) return O.none()
    const header = tar.subarray(offset, offset + blockSize)
    if (zeroBlock(header)) return O.none()
    const read = headerRead({ header, offset, links })
    if (Result.isFailure(read)) return O.some([Result.fail(read.failure), tar.length])
    const { numbers, full, type } = read.success
    const start = offset + blockSize
    if (start + numbers.size > tar.length) {
      return O.some([Result.fail(`${full}: the archive ends inside it`), tar.length])
    }
    const member = TarMember.make({
      ...numbers,
      name: full,
      type,
      linkname: textAt(header, names.linkname),
      uname: textAt(header, names.uname),
      gname: textAt(header, names.gname),
      content: isSymbolicLink(type) ? O.none() : O.some(new Uint8Array(tar.subarray(start, start + numbers.size)))
    })
    return O.some([Result.succeed(member), start + blocksOf(numbers.size)])
  })
  return Result.all(members)
}

/** A regular file entry cannot have a directory name. */
const regularMember = ({ type, name }: { readonly type: number; readonly name: string }): boolean =>
  isRegularFile(type) && !Str.endsWith("/")(name)

/** The type byte of a symbolic link: `2`. */
const isSymbolicLink = S.is(S.Literal(0x32))

/** A member the reader takes: a regular file, or a symbolic link when the reader takes links. */
const acceptedMember = (member: { readonly type: number; readonly name: string; readonly links: boolean }): boolean =>
  regularMember(member) || (member.links && isSymbolicLink(member.type))

/** The numbers of one header (its checksum checked), its full name and its type; or why it is not a member taken. */
const headerRead = ({
  header,
  offset,
  links
}: {
  readonly header: Uint8Array
  readonly offset: number
  readonly links: boolean
}): Result.Result<
  {
    readonly numbers: {
      readonly mode: number
      readonly uid: number
      readonly gid: number
      readonly size: number
      readonly mtime: number
      readonly devmajor: number
      readonly devminor: number
    }
    readonly full: string
    readonly type: number
  },
  string
> => {
  const fields = {
    mode: numberAt(header, { at: 100, length: 8 }),
    uid: numberAt(header, { at: 108, length: 8 }),
    gid: numberAt(header, { at: 116, length: 8 }),
    size: numberAt(header, { at: 124, length: 12 }),
    mtime: numberAt(header, { at: 136, length: 12 }),
    chksum: numberAt(header, { at: 148, length: 8 }),
    devmajor: numberAt(header, { at: 329, length: 8 }),
    devminor: numberAt(header, { at: 337, length: 8 })
  }
  const at = `the member at byte ${offset}`
  const numbers = O.flatMap(O.all(fields), (values) => R.pop(values, "chksum"))
  if (O.isNone(numbers)) return Result.fail(`${at} has a number field that is not one`)
  const [chksum, read] = numbers.value
  if (!A.contains(checksums(header), chksum)) return Result.fail(`${at} has a bad checksum`)
  const type = header[156] ?? 0
  const name = textAt(header, { at: 0, length: 100 })
  const prefix = textAt(header, { at: 345, length: 155 })
  const textual = A.every([names.name, names.linkname, names.uname, names.gname, names.prefix], asciiAt(header))
  const full = Str.isEmpty(prefix) ? name : `${prefix}/${name}`
  if (!textual) return Result.fail(`${full}: a name in its header is not ASCII`)
  if (!acceptedMember({ type, name, links }))
    return Result.fail(`${full}: a member of type ${`'${String.fromCharCode(type)}'`}, not a regular file`)
  return Result.succeed({ numbers: read, full, type })
}

/** Text as `stn` writes it with ASCII and "replace": one `?` a character outside ASCII, cut or filled to `length`. */
const textField: { (length: number): (text: string) => Uint8Array; (text: string, length: number): Uint8Array } = dual(
  2,
  (text: string, length: number): Uint8Array => {
    const field = new Uint8Array(length)
    field.set(encoder.encode(Str.replace(/\P{ASCII}/gu, "?")(text)).subarray(0, length))
    return field
  }
)

/** A number as `itn` writes it in the pax format: octal digits, zero-filled, and a NUL. */
const numberField: { (length: number): (value: number) => Uint8Array; (value: number, length: number): Uint8Array } =
  dual(2, (value: number, length: number): Uint8Array =>
    encoder.encode(`${Str.padStart(length - 1, "0")(value.toString(8))}\0`)
  )

/** The ustar magic `tarfile` writes for the pax format. */
const magic = encoder.encode("ustar\u000000")

/** One ustar header, as `tarfile`'s `_create_header` writes it, with its checksum. */
const ustarHeader = (fields: {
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
}): Uint8Array => {
  const header = new Uint8Array(blockSize)
  const device = fields.type === 0x33 || fields.type === 0x34
  const parts: ReadonlyArray<readonly [number, Uint8Array]> = [
    [0, textField(fields.name, 100)],
    [100, numberField(fields.mode & 0o7777, 8)],
    [108, numberField(fields.uid, 8)],
    [116, numberField(fields.gid, 8)],
    [124, numberField(fields.size, 12)],
    [136, numberField(fields.mtime, 12)],
    [148, encoder.encode("        ")],
    [156, Uint8Array.of(fields.type)],
    [157, textField(fields.linkname, 100)],
    [257, magic],
    [265, textField(fields.uname, 32)],
    [297, textField(fields.gname, 32)],
    [329, device ? numberField(fields.devmajor, 8) : new Uint8Array(8)],
    [337, device ? numberField(fields.devminor, 8) : new Uint8Array(8)]
  ]
  A.forEach(parts, ([at, bytes]) => header.set(bytes, at))
  const [unsigned] = checksums(header)
  header.set(encoder.encode(`${Str.padStart(6, "0")(unsigned.toString(8))}\0`), 148)
  return header
}

/** Whether a number is out of what a ustar field of `digits` can hold, so it goes in the pax header. */
const overflows = ({ value, digits }: { readonly value: number; readonly digits: number }): boolean =>
  value < 0 || value >= 8 ** (digits - 1)

/** A record of a pax header, `"<length> <keyword>=<value>\n"`, its length counted as `tarfile` counts it. */
const paxRecord = ([keyword, value]: readonly [string, string]): Uint8Array => {
  const body = `${keyword}=${value}\n`
  const own = Utf8.byteLength(body) + 1
  const length = A.reduce(A.range(1, 8), 0, (p) => own + `${p}`.length)
  return encoder.encode(`${length} ${body}`)
}

/**
 * What `create_pax_header` puts in a member's pax header: a name, link or owner too long or not ASCII, and a number
 * the ustar field cannot hold, each in that order. Most members have none.
 */
const paxFields = (member: TarMember): ReadonlyArray<readonly [string, string]> => {
  const strings: ReadonlyArray<readonly [string, string, number]> = [
    ["path", member.name, 100],
    ["linkpath", member.linkname, 100],
    ["uname", member.uname, 32],
    ["gname", member.gname, 32]
  ]
  const numbers: ReadonlyArray<readonly [string, number, number]> = [
    ["uid", member.uid, 8],
    ["gid", member.gid, 8],
    ["size", member.size, 12],
    ["mtime", member.mtime, 12]
  ]
  return [
    ...A.filterMap(strings, ([keyword, text, length]) =>
      !/^\p{ASCII}*$/u.test(text) || text.length > length ? Result.succeed([keyword, text] as const) : Result.failVoid
    ),
    ...A.filterMap(numbers, ([keyword, value, digits]) =>
      overflows({ value, digits }) ? Result.succeed([keyword, `${value}`] as const) : Result.failVoid
    )
  ]
}

/** Bytes padded with NULs to whole blocks. */
const padded = (bytes: Uint8Array): Uint8Array => {
  const whole = new Uint8Array(blocksOf(bytes.length))
  whole.set(bytes)
  return whole
}

/** Chunks of bytes as one array. */
/** One member as `addfile` writes it in the pax format: its pax header if it needs one, its header, its bytes. */
const memberBytes = (member: TarMember): ReadonlyArray<Uint8Array> => {
  const pax = paxFields(member)
  const records = Bytes.concat(A.map(pax, paxRecord))
  const paxHeader = A.isReadonlyArrayEmpty(pax)
    ? []
    : [
        ustarHeader({
          name: "././@PaxHeader",
          mode: 0,
          uid: 0,
          gid: 0,
          size: records.length,
          mtime: 0,
          type: 0x78,
          linkname: "",
          uname: "",
          gname: "",
          devmajor: 0,
          devminor: 0
        }),
        padded(records)
      ]
  const header = ustarHeader(
    Struct.assign(member, {
      uid: overflows({ value: member.uid, digits: 8 }) ? 0 : member.uid,
      gid: overflows({ value: member.gid, digits: 8 }) ? 0 : member.gid,
      size: overflows({ value: member.size, digits: 12 }) ? 0 : member.size,
      mtime: overflows({ value: member.mtime, digits: 12 }) ? 0 : member.mtime
    })
  )
  const content = O.match(member.content, { onNone: () => [], onSome: (bytes) => [padded(bytes)] })
  return [...paxHeader, header, ...content]
}

/**
 * The archive `tarfile` writes in the pax format from these members, with no pax header of the reader's own: each
 * member, two blocks of zeros, and zeros to a whole record of twenty blocks.
 *
 * **Example** (Padding an empty tar archive)
 *
 * ```ts
 * import { tarArchive } from "./AlchemyTar.rules.ts"
 *
 * tarArchive([]).length // => 10240
 * ```
 *
 * @category converting
 */
export const tarArchive = (members: ReadonlyArray<TarMember>): Uint8Array => {
  const body = Bytes.concat(A.flatMap(members, memberBytes))
  const ended = body.length + 2 * blockSize
  return Bytes.concat([body, new Uint8Array(Math.ceil(ended / recordSize) * recordSize - body.length)])
}

/** The CRC-32 table of the polynomial gzip uses. */
const crcTable = A.map(A.range(0, 255), (n) =>
  A.reduce(A.range(1, 8), n, (c) => ((c & 1) === 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1))
)

/**
 * The CRC-32 of some bytes, as gzip's trailer holds it.
 *
 * **Example** (Computing the gzip checksum for nine ASCII digits)
 *
 * ```ts
 * import { crc32 } from "./AlchemyTar.rules.ts"
 *
 * crc32(new TextEncoder().encode("123456789")) // => 0xcbf43926
 * ```
 *
 * @category converting
 */
export const crc32 = (bytes: Uint8Array): number =>
  (A.reduce(A.fromIterable(bytes), 0xffffffff, (c, byte) => (crcTable[(c ^ byte) & 0xff] ?? 0) ^ (c >>> 8)) ^
    0xffffffff) >>>
  0

/** Four bytes, least significant first. */
const littleEndian = (n: number): Uint8Array => Uint8Array.of(n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, n >>> 24)

/**
 * A raw deflate stream framed as Python's `GzipFile(mtime=0, filename="")` frames it at level 6: the magic, deflate,
 * no flags, no time, no extra flags, an unknown system (255); then the stream; then the CRC-32 and size of what was
 * deflated.
 *
 * **Example** (Framing an empty deflate stream without a timestamp)
 *
 * ```ts
 * import { gzipFramed } from "./AlchemyTar.rules.ts"
 *
 * const frame = gzipFramed({ raw: new Uint8Array(0), deflated: Uint8Array.of(3, 0) })
 * Array.from(frame.subarray(0, 10)) // => [31, 139, 8, 0, 0, 0, 0, 0, 0, 255]
 * ```
 *
 * @category converting
 */
export const gzipFramed = ({ raw, deflated }: { readonly raw: Uint8Array; readonly deflated: Uint8Array }) =>
  Bytes.concat([
    Uint8Array.of(0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 0xff),
    deflated,
    littleEndian(crc32(raw)),
    littleEndian(raw.length >>> 0)
  ])
