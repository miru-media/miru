import { getRequestToken } from '@nextcloud/auth'
import * as l10n from '@nextcloud/l10n'
import * as ncRouter from '@nextcloud/router'
import { getSharingToken, isPublicShare } from '@nextcloud/sharing/public'
import * as decoding from 'lib0/decoding'
import { ObservableV2 } from 'lib0/observable'
import { throttle } from 'throttle-debounce'
import * as Y from 'yjs'

import { APP_ID } from '../constants.ts'
import type { SyncFileInfo } from '../types.ts'

const WRITE_INTERVAL_MS = 300
const POLL_INTERVAL_MS = 2000

const STATUS_NOT_FOUND = 404

export namespace NextcloudProvider {
  export interface Events {
    update: (update: Uint8Array) => unknown
    error: (error: unknown) => unknown
    write: (response: Response) => unknown
  }

  export interface Options {
    ydoc: Y.Doc
    fileInfo: SyncFileInfo
  }
}

export class NextcloudProvider extends ObservableV2<NextcloudProvider.Events> {
  ydoc: Y.Doc
  private pollHandle: ReturnType<typeof setTimeout> | undefined
  private readonly fileId: string
  private readonly filePath: string
  private readonly fileUrl: string

  private pendingUpdates: Uint8Array[] = []

  shareToken = isPublicShare() ? getSharingToken() : null
  private readonly updateBaseUrl = ncRouter.generateOcsUrl(
    `${ncRouter.getAppRootUrl(APP_ID)}/${this.shareToken ? `public/${this.shareToken}/` : ''}`,
  )

  isReady: Promise<void>

  private writePromise: Promise<void> | undefined
  private readonly abort = new AbortController()

  private prevEtag: string | null | undefined

  constructor({ ydoc, fileInfo }: NextcloudProvider.Options) {
    super()

    this.ydoc = ydoc
    this.fileId = String(fileInfo.id)
    this.filePath = fileInfo.path
    this.fileUrl = fileInfo.source

    ydoc.on('update', this.onDocUpdate)

    this.on('update', (update) => Y.applyUpdate(ydoc, update, this))

    this.isReady = this.poll().then(this.loop)
  }

  private readonly onDocUpdate = (update: Uint8Array, origin: any): void => {
    if (origin === this) return

    this.enqueueUpdate(update)
    this.emit('update', [update])
  }

  private async poll(): Promise<void> {
    clearTimeout(this.pollHandle)

    {
      const res = await this.fetch(this.fileUrl, { method: 'PROPFIND' }).catch(() => undefined)
      const etag = res?.headers.get('etag')

      if (!!etag && etag === this.prevEtag) return
      this.prevEtag = etag
    }

    const res = await this.fetch(this.fileUrl)

    if (!res.ok) {
      if (is404(res)) this.emit('error', [new Error(l10n.t(APP_ID, 'File not found'))])
      else this.emit('error', [res])
    }
    const arrayBuffer = await res.arrayBuffer()
    const buffer = new Uint8Array(arrayBuffer)
    const decoder = decoding.createDecoder(buffer)
    const updates: Uint8Array[] = []

    while (decoder.pos < buffer.byteLength) {
      const length = decoding.readVarUint(decoder)
      updates.push(decoding.readUint8Array(decoder, length))
    }

    this.emit('update', [Y.mergeUpdates(updates)])
  }

  private readonly loop = (): void => {
    this.pollHandle = setTimeout(
      () =>
        void this.poll()
          .catch((error: unknown) => this.emit('error', [error]))
          .then(this.loop),
      POLL_INTERVAL_MS,
    )
  }

  private enqueueUpdate(update: Uint8Array): void {
    this.pendingUpdates.push(update)
    this.writeUpdatesThrottled()
  }

  private async writeUpdates(): Promise<void> {
    const pending = this.pendingUpdates
    if (!pending.length || this.writePromise) return

    this.pendingUpdates = []

    const update = Y.mergeUpdates(pending)

    try {
      await (this.writePromise = this._writeUpdate(update))
    } catch (error) {
      this.emit('error', [error])
      this.pendingUpdates.unshift(update)
    } finally {
      this.writePromise = undefined
    }
  }

  private async _writeUpdate(update: Uint8Array): Promise<void> {
    const { shareToken } = this
    const res = await this.fetch(
      shareToken ? `update?file=${encodeURIComponent(this.filePath)}` : `update/${encodeURI(this.fileId)}`,
      {
        method: 'PUT',
        body: update.buffer as ArrayBuffer,
      },
    )

    if (!res.ok)
      throw new Error(`Error writing update: ${res.status} ${JSON.stringify(res.statusText)}`, { cause: res })

    this.emit('write', [res])
  }

  private readonly writeUpdatesThrottled = throttle(WRITE_INTERVAL_MS, () =>
    this.writeUpdates().finally(() => {
      if (this.pendingUpdates.length) this.writeUpdatesThrottled()
    }),
  )

  private async fetch(url: string, options?: Pick<RequestInit, 'method' | 'body'>): Promise<Response> {
    return await fetch(new URL(url, this.updateBaseUrl).href, {
      method: options?.method,
      body: options?.body,
      headers: { requesttoken: getRequestToken() ?? '' },
      credentials: 'include',
      cache: 'no-cache',
    })
  }

  async flush(): Promise<void> {
    this.writeUpdatesThrottled.cancel()
    if (this.writePromise) await this.writePromise

    await this.writeUpdates()
  }

  destroy(): void {
    super.destroy()
    const ydoc = this.ydoc as Y.Doc | undefined

    if (ydoc) {
      ydoc.off('update', this.onDocUpdate)
      this.ydoc = undefined as never
    }

    this.abort.abort()
    clearTimeout(this.pollHandle)
    this.pollHandle = undefined
    this.writeUpdatesThrottled.cancel()
  }

  [Symbol.dispose](): void {
    this.destroy()
  }
}

const is404 = (error: unknown): boolean =>
  typeof error === 'object' &&
  (error as { response?: Response } | undefined)?.response?.status === STATUS_NOT_FOUND
