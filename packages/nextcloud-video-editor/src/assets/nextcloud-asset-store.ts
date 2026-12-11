import * as dav from '@nextcloud/files/dav'
import * as ncRouter from '@nextcloud/router'
import { getSharingToken, isPublicShare } from '@nextcloud/sharing/public'
import { dirname, join } from 'path-module'
import { type AssetsByType, AssetStore, type Schema } from 'webgl-video-editor'
import type * as Y from 'yjs'

const PREVIEW_SIZE = 256

export class NextcloudAssetStore extends AssetStore {
  ymap: Y.Map<Schema.AnyAsset>
  docPath: string
  docDirname: string
  shareToken = isPublicShare() ? getSharingToken() : null
  previewBaseUrl =
    ncRouter.getBaseUrl() +
    (this.shareToken ? `/apps/files_sharing/publicpreview/${this.shareToken}` : `/core/preview.png`)

  constructor({ ymap, documentPath }: { ymap: Y.Map<Schema.AnyAsset>; documentPath: string }) {
    super()

    this.ymap = ymap
    this.docPath = documentPath
    this.docDirname = dirname(this.docPath)

    ymap.forEach((init) => {
      this.create(init)
    })

    this.on('asset:create', ({ asset }) => {
      if (asset.isBuiltIn || this.ymap.has(asset.id)) return
      this.ymap.set(asset.id, asset.toJSON())
    })

    this.on('asset:delete', ({ asset }) => {
      this.ymap.delete(asset.id)
    })
  }

  create<T extends Schema.AnyAsset>(
    init: T,
    options?: { source?: Blob | string; isBuiltIn?: boolean },
  ): AssetsByType[T['type']] {
    const patchedInit = this.getPatchedAssetInit(init)
    return super.create(patchedInit, {
      source: options?.source ?? ('uri' in patchedInit ? patchedInit.uri : undefined),
      isBuiltIn: options?.isBuiltIn,
    })
  }

  getPatchedAssetInit<T extends Schema.AnyAsset>(asset: T): T {
    if ('uri' in asset && asset.uri?.startsWith('dav:')) {
      const relativePath = asset.uri.slice(4)
      const encodedPath = encodeURIComponent(join(this.docDirname, relativePath))

      return {
        ...asset,
        uri: dav.defaultRemoteURL + join(dav.defaultRootPath, this.docDirname, relativePath),
        thumbnailUri: `${this.previewBaseUrl}?file=${encodedPath}&x=${PREVIEW_SIZE}&y=${PREVIEW_SIZE}`,
      }
    }

    return asset
  }

  createMediaAsset(): never {
    throw new Error(`NextcloudAssetStore.createMediaAsset() not implemented`)
  }

  dispose(): void {
    if (this.isDisposed) return
    super.dispose()
  }
}
