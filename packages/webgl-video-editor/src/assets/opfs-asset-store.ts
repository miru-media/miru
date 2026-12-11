import { uid } from 'uid'

import type * as pub from '#core'

import { FileSystemStorage } from '../storage/file-system-storage.ts'

import { AssetStore } from './asset-store.ts'

export class OpfsAssetStore extends AssetStore {
  fileStorage = new FileSystemStorage()

  constructor(generateId: () => string = uid) {
    super(generateId)

    this.on('asset:create', ({ asset, source }) => {
      switch (asset.type) {
        case 'asset:media:image':
        case 'asset:media:av': {
          this.getOrCreateFile(asset, source ?? ('uri' in asset ? asset.uri : undefined))
            .then(asset.setResource.bind(asset))
            .catch(asset.setError.bind(asset))
          break
        }
        default:
      }
    })
  }

  async getFile(key: string, name?: string, options?: FilePropertyBag): Promise<File> {
    return await this.fileStorage.get(key, name, options)
  }

  async getOrCreateFile(
    asset: pub.BaseFileAsset,
    source_: Blob | string | undefined,
    options?: { signal?: AbortSignal | null },
  ): Promise<File> {
    const storageHasFile = await this.fileStorage.hasCompleteFile(asset.id)
    let source = source_

    if (!storageHasFile) {
      source ??= asset.uri
      if (source == null) throw new Error('[webgl-video-editor] Missing file blob or uri.')

      let stream
      let size

      if (typeof source === 'string') {
        const loader = this.loaders.find((l) => l.canLoad(asset))

        if (!loader) throw new Error('[webgl-video-editor] Unable to load asset.')
        ;({ stream, size } = await loader.load(asset, options))
      } else {
        stream = source.stream()
        ;({ size } = source)
      }

      await this.fileStorage.create(asset.id, stream, { ...options, size })
    }

    return await this.fileStorage.get(asset.id, asset.name, { type: asset.mimeType })
  }

  async refresh(asset: pub.BaseFileAsset): Promise<void> {
    asset.setResource(await this.getOrCreateFile(asset, undefined))
  }

  async delete(key: string): Promise<void> {
    await Promise.all([super.delete(key), this.fileStorage.delete(key)])
  }

  dispose(): void {
    super.dispose()
    this.fileStorage.dispose()
  }
}
