import type { VideoEditor } from 'webgl-video-editor'

import { IS_LIKE_MAC } from 'shared/user-agent'
import { isElement } from 'shared/utils'
import { ARROW_KEY_DELTA_S } from 'shared/video/constants'

export const onKeyDown = (getEditor: () => VideoEditor | undefined, event: KeyboardEvent) => {
  if (event.altKey || (event.ctrlKey && event.metaKey)) return

  const target = event.composedPath()[0]
  const editor = getEditor()

  if (
    !editor ||
    (isElement(target) &&
      target.closest(
        'label:has(select,input),select,input:not([type=range],[type=radio],[type=button],[type=checkbox],[type=file],[type=reset],[type=submit]),textarea,[contenteditable=true],dialog',
      ))
  )
    return

  const { sync } = editor

  if (IS_LIKE_MAC ? event.metaKey : event.ctrlKey) {
    switch (event.code) {
      case 'KeyZ': {
        if (event.shiftKey) sync?.redo()
        else sync?.undo()
        event.preventDefault()
        break
      }
      case 'KeyY': {
        sync?.redo()
        event.preventDefault()
        break
      }
    }
    return
  }

  switch (event.code) {
    case 'Space':
    case 'MediaPlayPause':
      if (event.repeat) break
      if (editor.playback.isPaused) editor.playback.play()
      else editor.playback.pause()
      event.preventDefault()
      break

    case 'Backspace':
    case 'Delete':
      editor.action('delete')
      break

    case 'KeyS':
      if (event.repeat) break
      editor.action('split')
      break

    case 'ArrowLeft':
    case 'ArrowRight':
    case 'ArrowUp':
    case 'ArrowDown': {
      const { frameRate } = editor.doc
      const deltaS =
        (event.shiftKey ? ARROW_KEY_DELTA_S : 1 / frameRate) *
        (event.code === 'ArrowLeft' || event.code === 'ArrowUp' ? -1 : 1)
      editor.seekTo(editor.currentTime + deltaS)
      event.preventDefault()
      break
    }
  }
}
