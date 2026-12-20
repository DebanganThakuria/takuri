// An in-memory stand-in for the File System Access API's directory handles,
// enough for Takuri's storage code: folders, files, writes, removal and walks.

let clock = Date.now()
/** Modification times always move forward, even within one millisecond. */
const tick = () => ++clock

type Data = string | Blob

class MemFile {
  readonly kind = 'file' as const
  data: Data = ''
  modified = tick()
  readonly name: string

  constructor(name: string) {
    this.name = name
  }

  async getFile() {
    return new File([this.data], this.name, { lastModified: this.modified })
  }

  async createWritable() {
    let next: Data = ''
    return {
      write: async (d: Data) => void (next = d),
      close: async () => {
        this.data = next
        this.modified = tick()
      },
    }
  }

  async isSameEntry(other: unknown) {
    return other === this
  }
}

/** A folder held in memory. Cast it to FileSystemDirectoryHandle where the app expects one. */
export class MemDir {
  readonly kind = 'directory' as const
  readonly name: string
  readonly children = new Map<string, MemDir | MemFile>()

  constructor(name = 'root') {
    this.name = name
  }

  private notFound(name: string) {
    return new DOMException(`${name} not found`, 'NotFoundError')
  }

  async getDirectoryHandle(name: string, opts: { create?: boolean } = {}) {
    const found = this.children.get(name)
    if (found instanceof MemDir) return found
    if (found) throw new DOMException(`${name} is a file`, 'TypeMismatchError')
    if (!opts.create) throw this.notFound(name)
    const dir = new MemDir(name)
    this.children.set(name, dir)
    return dir
  }

  async getFileHandle(name: string, opts: { create?: boolean } = {}) {
    const found = this.children.get(name)
    if (found instanceof MemFile) return found
    if (found) throw new DOMException(`${name} is a folder`, 'TypeMismatchError')
    if (!opts.create) throw this.notFound(name)
    const file = new MemFile(name)
    this.children.set(name, file)
    return file
  }

  async removeEntry(name: string, opts: { recursive?: boolean } = {}) {
    const found = this.children.get(name)
    if (!found) throw this.notFound(name)
    if (found instanceof MemDir && found.children.size && !opts.recursive)
      throw new DOMException(`${name} is not empty`, 'InvalidModificationError')
    this.children.delete(name)
  }

  async *values() {
    yield* this.children.values()
  }

  async isSameEntry(other: unknown) {
    return other === this
  }

  /** Writes a file as another program would, creating folders on the way. */
  async put(path: string, data: Data): Promise<void> {
    const slash = path.indexOf('/')
    if (slash >= 0)
      return (await this.getDirectoryHandle(path.slice(0, slash), { create: true })).put(path.slice(slash + 1), data)
    const w = await (await this.getFileHandle(path, { create: true })).createWritable()
    await w.write(data)
    await w.close()
  }

  /** The node at `path`, or undefined. */
  at(path: string): MemDir | MemFile | undefined {
    const slash = path.indexOf('/')
    if (slash < 0) return this.children.get(path)
    const next = this.children.get(path.slice(0, slash))
    return next instanceof MemDir ? next.at(path.slice(slash + 1)) : undefined
  }

  /** The text of the file at `path`, or undefined. */
  async text(path: string) {
    const node = this.at(path)
    if (!(node instanceof MemFile)) return undefined
    return typeof node.data === 'string' ? node.data : node.data.text()
  }

  /** Every file path under this folder, sorted. */
  paths(prefix = ''): string[] {
    const out: string[] = []
    for (const [name, node] of this.children)
      if (node instanceof MemDir) out.push(...node.paths(`${prefix}${name}/`))
      else out.push(prefix + name)
    return out.toSorted()
  }

  /** This folder as the handle type the app uses. */
  get handle() {
    return this as unknown as FileSystemDirectoryHandle
  }
}
