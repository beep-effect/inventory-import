/**
 * The runner's command files in memory, for suites that read back what an action wrote to them.
 *
 * @packageDocumentation
 */

import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"

/**
 * An empty `/rf` directory in a memory filesystem: `layer` provides it, and `written` reads back what landed there.
 *
 * @category constructors
 */
export const runnerFiles = () => {
  const handle = MemoryFileSystem.makeSync({ "/rf": MemoryFileSystem.directory() })
  return { written: handle.volume, layer: handle.layer }
}
