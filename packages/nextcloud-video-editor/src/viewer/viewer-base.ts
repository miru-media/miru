import 'pixi.js/unsafe-eval'

import type { IFile } from '@nextcloud/files'
import * as l10n from '@nextcloud/l10n'
import { onKeyDown } from 'app-video-editor'

import de from 'shared/locales/de.json'
import en from 'shared/locales/en.json'
import { renderComponentTo } from 'shared/video/render-to.ts'

import { APP_ID, FILE_EXTENSION } from '../constants.ts'
import type { SyncFileInfo } from '../types.ts'
import { onError } from '../utils.ts'

import styles from './viewer.module.css'

const projectFileMimes = ['application/vnd.miru', 'application/octet-stream']

export const createAndMountEditor = async ({
  element,
  signal,
  fileInfo,
}: {
  element: HTMLElement
  signal: AbortSignal
  fileInfo: SyncFileInfo
}) => {
  const [{ VideoEditor, VideoEditorUI }, { getVideoDocSync }] = await Promise.all([
    import('webgl-video-editor'),
    import('../sync/get-video-doc-sync.ts'),
  ])
  signal.throwIfAborted()

  const { sync, provider } = await getVideoDocSync(fileInfo)
  signal.throwIfAborted()

  const editor = new VideoEditor({ sync })

  const stopRender = renderComponentTo(
    VideoEditorUI,
    {
      editor,
      i18n: { messages: { en, de }, languages: [l10n.getLanguage()] },
      onError,
    },
    element,
  )

  const onKeyDownForEditor = onKeyDown.bind(null, () => editor)
  window.addEventListener('keydown', onKeyDownForEditor, { signal })

  signal.addEventListener('abort', () => {
    stopRender()
    sync.dispose()
    editor.dispose()
    void provider.flush().finally(() => provider.destroy())
  })

  return { hostClassName: `${VideoEditorUI.__hostClassName__} ${styles.viewerContainer}` }
}

export const commonHandlerProps = {
  id: APP_ID,
  displayName: l10n.t(APP_ID, 'Video editor'),
  mimes: projectFileMimes,
  enabled: (nodes: IFile[]) => nodes.length === 1 && nodes[0].extension?.slice(1) === FILE_EXTENSION,
  theme: 'default',
  canSlideshow: false,
} as const
