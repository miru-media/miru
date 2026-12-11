import { getCurrentUser, getRequestToken } from '@nextcloud/auth'
import { showError } from '@nextcloud/dialogs'
import { emit } from '@nextcloud/event-bus'
import {
  type ActionContext,
  getUniqueName,
  File as NcFile,
  Permission,
  registerFileAction,
} from '@nextcloud/files'
import * as l10n from '@nextcloud/l10n'
import * as encoding from 'lib0/encoding'
import { relative } from 'path-module'
import { uid } from 'uid'
import { getMediaAssetInfo } from 'webgl-video-editor'

import { createInitialDocument } from 'webgl-video-editor/sync'
import { initYmapFromJson } from 'webgl-video-editor/yjs'

import videoFileIcon from '../img/video-file.svg?raw'

import { APP_ID, ASSET_MIMES, FILE_EXTENSION } from './constants.ts'
import { getBasename, onError } from './utils.ts'

const execBatch = async (context: ActionContext) => {
  const { folder } = context
  const firstFileName = context.nodes[0].basename
  const newFileName = getUniqueName(
    `${firstFileName.replace(/\.[^.]*$/u, '') || l10n.t(APP_ID, 'Untitled project')}.${FILE_EXTENSION}`,
    context.contents.map((n) => (typeof n === 'string' ? getBasename(n) : n.basename)),
  )
  const requesttoken = getRequestToken() ?? ''

  try {
    const Y = await import('yjs')
    const ydoc = new Y.Doc()
    const docJson = createInitialDocument()

    const fileRequestInit = { credentials: 'include', headers: { requesttoken } } satisfies RequestInit

    await Promise.all(
      context.nodes.map(async (node) => {
        const asset = await getMediaAssetInfo(uid(), node.encodedSource, {
          size: node.size,
          uri: `dav:${relative(folder.path, node.path)}`,
          thumbnailUri: '',
          requestInit: fileRequestInit,
        })

        docJson.assets.push(asset)
      }),
    )

    initYmapFromJson({ root: ydoc, content: docJson, assetsYmap: ydoc.getMap('assets') })

    const newFileContent = encoding.encode((encoder) => {
      const update = Y.encodeStateAsUpdate(ydoc)
      encoding.writeVarUint(encoder, update.byteLength)
      encoding.writeUint8Array(encoder, update)
    })

    const res = await fetch(`${folder.encodedSource}/${encodeURIComponent(newFileName)}`, {
      method: 'PUT',
      body: newFileContent,
      ...fileRequestInit,
      headers: { ...fileRequestInit.headers, requesttoken, Overwrite: 'F' },
    })

    if (!res.ok) throw new Error(`Couldn't create the new file.`, { cause: res })

    const file = new NcFile({
      id: res.headers.get('oc-fileid') ?? undefined,
      source: `${folder.source}/${newFileName}`,
      owner: getCurrentUser()?.uid ?? null,
      root: folder.root,
      permissions: Permission.ALL,
    })

    emit('files:node:updated', folder)

    ;((window as any).OCA.Viewer.open as (file: NcFile) => unknown)(file)

    return new Array<boolean>(context.nodes.length).fill(true)
  } catch (error: unknown) {
    onError(error)
    showError(l10n.t(APP_ID, `Couldn't create new project.`))
  }

  return new Array<boolean>(context.nodes.length).fill(false)
}

registerFileAction({
  id: `${APP_ID}-create-from-assets`,
  displayName: () => l10n.t(APP_ID, 'Compose a video'),
  enabled(context) {
    return context.nodes.every(
      (node) => ASSET_MIMES.has(node.mime) && (node.permissions & Permission.READ) !== 0,
    )
  },
  iconSvgInline: () => videoFileIcon,
  async exec(context) {
    return (await execBatch(context))[0]
  },
  execBatch,
})
