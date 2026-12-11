import { ref } from 'fine-jsx'

import type * as pub from '#core'
import type * as Schema from '#schema'

import { BaseAsset } from './base-asset.ts'

export class BaseFileAsset<T extends Schema.MediaAsset | Schema.ImageAsset>
  extends BaseAsset<T>
  implements pub.BaseFileAsset
{
  name?: string
  readonly mimeType: string
  readonly color: Schema.MediaAsset['color']
  readonly metadata: Schema.MediaAsset['metadata']

  resource: Blob | string | undefined
  readonly #resourceUrl = ref('')
  #isRefreshing = false
  readonly #isLoading = ref(true)
  readonly #error = ref<unknown>()

  get resourceUrl() {
    return this.#resourceUrl.value
  }

  get size() {
    return this.raw.size
  }

  get isLoading() {
    return this.#isLoading.value
  }

  get error() {
    return this.#error.value
  }

  readonly #uri = ref<string>()
  get uri(): string | undefined {
    return this.#uri.value
  }
  set uri(value) {
    this.#uri.value = value
    if (!this.isLoading && this.resource !== undefined) void this._refreshObjectUrl()
  }

  constructor(
    init: T,
    options: { source?: Blob | string; store: pub.VideoEditorAssetStore; isBuiltIn?: boolean },
  ) {
    const { store, source, isBuiltIn } = options
    super(init, store, isBuiltIn)

    this.setResource(source)

    this.name = init.name
    this.mimeType = init.mimeType
    this.uri = init.uri
    this.color = init.color
    this.metadata = init.metadata
  }

  setResource(source: Blob | string | undefined): void {
    URL.revokeObjectURL(this.resourceUrl)

    if (source === undefined) {
      this.resource = undefined
      this.#isLoading.value = true
    } else {
      this.resource = source
      this.#resourceUrl.value = typeof source === 'string' ? source : URL.createObjectURL(source)
      this.#isRefreshing = this.#isLoading.value = false
    }
  }

  setError(error: unknown) {
    this.#error.value = error
  }

  async _refreshObjectUrl() {
    if (this.#isRefreshing) return
    this.#isRefreshing = this.#isLoading.value = true

    try {
      const res = await fetch(this.resourceUrl)
      res.body?.cancel().catch(() => undefined)
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
      this.#isRefreshing = this.#isLoading.value = false
    } catch (error) {
      // eslint-disable-next-line no-console -- dev error message
      if (import.meta.env.DEV) console.error(error)

      await this.store.refresh(this)
    }
  }

  dispose(): void {
    super.dispose()
    if (this.resourceUrl.startsWith('blob:')) URL.revokeObjectURL(this.resourceUrl)
    this.resource = undefined
  }
}

export class MediaAsset extends BaseFileAsset<Schema.MediaAsset> implements pub.MediaAsset {
  readonly duration: number
  readonly audio: Schema.MediaAsset['audio']
  readonly video: Schema.MediaAsset['video']

  constructor(
    init: Schema.MediaAsset,
    options: { source?: Blob | string; store: pub.VideoEditorAssetStore; isBuiltIn?: boolean },
  ) {
    super(init, options)
    this.duration = init.duration
    this.audio = init.audio
    this.video = init.video
  }

  isVideo(): this is MediaAsset & { video: NonNullable<MediaAsset['video']> } {
    return !!this.raw.video
  }

  isAudio(): this is MediaAsset & { audio: NonNullable<MediaAsset['audio']> } {
    return !!this.raw.audio
  }
}

export class ImageAsset extends BaseFileAsset<Schema.ImageAsset> implements pub.ImageAsset {
  readonly video: Schema.ImageAsset['video']

  constructor(
    init: Schema.ImageAsset,
    options: { source?: Blob | string; store: pub.VideoEditorAssetStore; isBuiltIn?: boolean },
  ) {
    super(init, options)
    this.video = init.video
  }

  isVideo(): this is ImageAsset {
    return true
  }
}
