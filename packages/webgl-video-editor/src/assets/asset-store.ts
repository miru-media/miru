import { uid } from 'uid'
import { getDefaultFilterDefinitions } from 'webgl-effects'

import type * as pub from '#core'
import type { Schema } from '#core'
import { useChangeCounter } from 'shared/utils/composables.ts'

import { AssetCreateEvent, AssetDeleteEvent } from '../events.ts'

import { FontAsset } from './font-asset.ts'
import { HttpAssetLoader } from './http-asset-loader.ts'
import { ImageAsset, MediaAsset } from './media-asset.ts'
import { getMediaAssetInfo } from './utils.ts'
import { VideoEffectAsset } from './video-effect-asset.ts'

export class AssetStore extends EventTarget implements pub.VideoEditorAssetStore {
  readonly #map = new Map<string, pub.AnyAsset>()
  readonly #abort = new AbortController()
  isDisposed = false
  loaders: pub.AssetLoader[] = [new HttpAssetLoader()]
  protected generateId: () => string
  protected getMediaAssetInfo = getMediaAssetInfo

  readonly #changeCounter = useChangeCounter()

  constructor(generateId: () => string = uid) {
    super()
    this.generateId = generateId

    getDefaultFilterDefinitions().forEach((def) => {
      this.create({ ...def, id: `filter:${def.id!}`, type: 'asset:effect:video' }, { isBuiltIn: true })
    })

    this.on('asset:create', this.#changeCounter.inc)
    this.on('asset:delete', this.#changeCounter.inc)
  }

  values(): MapIterator<pub.AnyAsset> {
    this.#changeCounter.track()
    return this.#map.values()
  }

  has(id: string): boolean {
    this.#changeCounter.track()
    return this.#map.has(id)
  }

  create<T extends Schema.AnyAsset>(
    init: T,
    { source, isBuiltIn }: { source?: Blob | string; isBuiltIn?: boolean } = {},
  ): pub.AssetsByType[T['type']] {
    let asset

    switch (init.type) {
      case 'asset:media:image':
      case 'asset:media:av': {
        const options = { store: this, source, isBuiltIn }
        asset = init.type === 'asset:media:av' ? new MediaAsset(init, options) : new ImageAsset(init, options)
        break
      }

      case 'asset:font':
        asset = new FontAsset(init, this, isBuiltIn)
        break

      case 'asset:effect:video':
        asset = new VideoEffectAsset(init, this, isBuiltIn)
        break
    }

    this.#map.set(asset.id, asset)
    this.#emit(new AssetCreateEvent(asset))

    return asset as unknown as pub.AssetsByType[T['type']]
  }

  getAsset<T extends pub.AnyAsset | undefined>(id: string): T {
    this.#changeCounter.track()
    return this.#map.get(id) as T
  }

  refresh(asset: pub.BaseFileAsset): Promise<void> | void {
    asset.setResource(asset.resource ?? asset.uri)
  }

  delete(key: string): Promise<void> | void {
    const asset = this.getAsset(key)
    asset?.dispose()
    this.#map.delete(key)
    if (asset) this.#emit(new AssetDeleteEvent(asset))
  }

  async createMediaAsset(source: Blob | string): Promise<pub.MediaAsset | pub.ImageAsset> {
    const init = await getMediaAssetInfo(this.generateId(), source)
    return this.create(init, { source })
  }

  #emit(event: pub.VideoEditorEvents[pub.AssetEventType]): void {
    this.dispatchEvent(event)
  }

  on<T extends pub.AssetEventType>(
    type: T,
    listener: (event: pub.VideoEditorEvents[T]) => void,
    options_?: AddEventListenerOptions,
  ) {
    const options = { signal: this.#abort.signal, ...options_ }
    this.addEventListener(type, listener as EventListener, options)
    return () => this.removeEventListener(type, listener as EventListener, options)
  }

  dispose(): void {
    this.isDisposed = true
    this.#abort.abort()

    this.#map.forEach((s) => s.dispose())
    this.#map.clear()
  }

  [Symbol.dispose](): void {
    this.dispose()
  }
}
