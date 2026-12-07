import * as Comlink from 'comlink'
import * as kv from 'idb-keyval'

import { isBlobDataSource } from 'shared/utils/general.ts'

import { KeyParts, WRITE_QUEUING_STRATEGY, WRITTEN_SIZE_UPDATE_INTERVAL_MS } from './constants.ts'
import { deleteFile, getDir, getFileHandle, isFileComplete, kvStore } from './utils.ts'

export interface StorageWorkerFileInfo {
  size?: number
}

const getFileHandleForOverwriting = async (
  key: string,
  options: StorageWorkerFileInfo,
): Promise<FileSystemFileHandle> => {
  const fileHandle = await getFileHandle(key, { create: true })

  await kv.setMany(
    [
      [[key, KeyParts.Complete], false],
      [[key, KeyParts.Size], options.size ?? null],
      [[key, KeyParts.CurrentSize], 0],
    ],
    kvStore,
  )

  return fileHandle
}

/** Create a Writable underlying sink to write a file, replacing any existing content. */
class StorageWritableSink {
  readonly #key: string
  readonly #handlePromise: Promise<FileSystemSyncAccessHandle>
  #handle?: FileSystemSyncAccessHandle
  size: number | null

  constructor(key: string, options: StorageWorkerFileInfo) {
    this.#key = key
    this.size = options.size ?? null

    this.#handlePromise = getFileHandleForOverwriting(key, options).then(async (fileHandle) => {
      const handle = await fileHandle.createSyncAccessHandle()
      // eslint-disable-next-line @typescript-eslint/await-thenable, @typescript-eslint/no-confusing-void-expression -- returns a promise in some older browser versions
      await handle.truncate(0)

      return (this.#handle = handle)
    })
  }

  getSize(): number | undefined {
    return this.#handle?.getSize()
  }

  async write(chunk: Uint8Array): Promise<void> {
    const handle = this.#handle ?? (await this.#handlePromise)

    // eslint-disable-next-line @typescript-eslint/await-thenable -- returns a promise in some older browser versions
    await handle.write(chunk.buffer)
  }

  async close(): Promise<void> {
    const handle = this.#handle
    handle?.flush()

    const key = this.#key
    const expectedSize = this.size
    const currentSize = handle?.getSize() ?? 0

    await kv.setMany(
      [
        [[key, KeyParts.Complete], expectedSize === null || expectedSize === currentSize],
        [[key, KeyParts.Size], expectedSize],
        [[key, KeyParts.CurrentSize], currentSize],
      ],
      kvStore,
    )

    await this.#dispose()
  }

  async abort(): Promise<void> {
    await this.#dispose()
    await fileStorageWorker.delete(this.#key)
  }

  async #dispose(): Promise<void> {
    if (this.#handle) this.#handle.close()
    else await this.#handlePromise.then((handle) => handle.close())
  }
}

interface PromiseAndAbort {
  promise: Promise<void>
  abort: () => void
}

class FileStorageWorker {
  getSink(key: string, options: StorageWorkerFileInfo): StorageWritableSink & Comlink.ProxyMarked {
    return Comlink.proxy(new StorageWritableSink(key, options))
  }

  async create(
    key: string,
    source: Blob | ReadableStream<Uint8Array>,
    options: StorageWorkerFileInfo,
  ): Promise<PromiseAndAbort> {
    const abort = new AbortController()

    const sink = new StorageWritableSink(key, options)
    const updateSizeHandle = setInterval(
      () => void kv.set([key, KeyParts.CurrentSize], sink.getSize() ?? 0, kvStore),
      WRITTEN_SIZE_UPDATE_INTERVAL_MS,
    )

    const promise = (isBlobDataSource(source) ? source.stream() : source)
      .pipeTo(new WritableStream(sink, WRITE_QUEUING_STRATEGY), { signal: abort.signal })
      .finally(() => clearInterval(updateSizeHandle))

    return await Promise.resolve(Comlink.proxy({ promise, abort: abort.abort.bind(abort) }))
  }

  async hasComplete(key: string): Promise<boolean> {
    return await isFileComplete(key)
  }

  async delete(key: string): Promise<void> {
    await Promise.all([
      kv.delMany(
        [
          [key, KeyParts.Complete],
          [key, KeyParts.Size],
          [key, KeyParts.CurrentSize],
        ],
        kvStore,
      ),
      deleteFile(key),
    ])
  }

  async deleteAll(): Promise<void> {
    await Promise.all([
      getDir()
        .then(async (dir) => {
          const names = (dir as FileSystemDirectoryHandle & { keys: () => AsyncIterable<string> }).keys()
          for await (const name of names) await dir.removeEntry(name)
        })
        .catch(() => undefined),
      kv.clear(kvStore),
    ])
  }
}

const fileStorageWorker = new FileStorageWorker()

Comlink.expose(fileStorageWorker)

export type { FileStorageWorker }
