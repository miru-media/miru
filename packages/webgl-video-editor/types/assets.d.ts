/* eslint-disable @typescript-eslint/no-extraneous-class -- instance properties in interface */

import type * as pub from '#core'
import type { GetMediaAssetInfo } from '#internal'

export const getMediaAssetInfo: GetMediaAssetInfo
export class AssetStore extends EventTarget implements pub.VideoEditorAssetStore {}
export class FileSystemAssetStore extends AssetStore {
  /** Get an asset as a File instance */
  getFile: (key: string, name?: string, options?: FilePropertyBag) => Promise<File>

  getOrCreateFile: (
    asset: BaseFileAsset,
    source: Blob | string | undefined,
    requestInit?: { signal?: AbortSignal | null },
  ) => Promise<File>
}
export class HttpAssetLoader implements pub.AssetLoader {}
