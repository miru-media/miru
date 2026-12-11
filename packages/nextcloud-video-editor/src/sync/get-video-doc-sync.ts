import 'pixi.js/unsafe-eval'

import * as Y from 'yjs'

import { YjsSync } from 'webgl-video-editor/yjs'

import { NextcloudAssetStore } from '../assets/nextcloud-asset-store.ts'

import { NextcloudProvider } from './nextcloud-provider.ts'

export const getVideoDocSync = async (fileInfo: { id: string | number; path: string; source: string }) => {
  const ydoc = new Y.Doc()
  const provider = new NextcloudProvider({ ydoc, fileInfo })

  await provider.isReady

  const sync = new YjsSync(
    ydoc,
    new NextcloudAssetStore({
      ymap: ydoc.getMap('assets'),
      documentPath: fileInfo.path,
    }),
  )

  return { sync, provider }
}
