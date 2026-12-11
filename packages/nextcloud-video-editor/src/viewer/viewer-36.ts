import 'pixi.js/unsafe-eval'

import type { File as NcFile } from '@nextcloud/files'
import * as l10n from '@nextcloud/l10n'
import { registerHandler } from '@nextcloud/viewer-next'

import { APP_ID } from '../constants.ts'

import { commonHandlerProps, createAndMountEditor } from './viewer-base.ts'

const tagName = `${APP_ID}-viewer`

registerHandler({
  tagName,
  onInit: () => {
    class VideoEditorElement extends HTMLElement {
      _abort?: AbortController
      _file?: NcFile

      get file(): NcFile | undefined {
        return this._file
      }
      set file(file) {
        this._abort?.abort()
        this._file = file
        if (!file) return

        if (!file.id) throw new Error(l10n.t(APP_ID, 'Missing file.id in viewer handler file'))

        const { signal } = (this._abort = new AbortController())

        createAndMountEditor({
          element: this,
          fileInfo: file as typeof file & { id: string },
          signal,
        })
          .then(({ hostClassName }) => {
            this.className += hostClassName
            this.dispatchEvent(new Event('loaded'))
          })
          .catch((error: unknown) => {
            this.dispatchEvent(new ErrorEvent('errored', { error }))
          })
      }
    }

    if (window.customElements.get(tagName) === undefined) {
      window.customElements.define(tagName, VideoEditorElement)
    }

    return Promise.resolve()
  },
  ...commonHandlerProps,
})
