import '@interactjs/actions/drop'
import type { DropEvent } from '@interactjs/actions/drop/DropEvent'
import interact from '@interactjs/interact'
import { effect } from 'fine-jsx'

import type * as pub from '#core'

import type { VideoEditor } from '../../video-editor.ts'

export const useTrackDropzone = (editor: VideoEditor) => {
  effect((onCleanup) => {
    const container = editor._timelineContainer.value
    if (!container) return

    interact.dynamicDrop(true)

    const dropzone = interact('[data-track-id], [data-before-track-id]', {
      unique: true,
      context: container,
      getRect(element) {
        const { top, bottom, width } = element.getBoundingClientRect()
        const left = 0
        const right = Math.max(width, editor.secondsToPixels(editor.doc.duration))

        return { left, right, top, bottom }
      },
    })
      .dropzone({
        accept: '[data-interactive-clip-id]',
        overlap: 'pointer',
      })
      .on({
        dragenter(event: DropEvent) {
          const { clipDrag } = editor.doc
          if (!clipDrag.isActive()) return

          const { trackId, beforeTrackId, end } = event.target.dataset
          const id = trackId ?? beforeTrackId ?? ''
          const maybeTrack = id ? editor.doc.nodes.get<pub.AnyTrack>(id) : undefined

          if (end !== undefined) {
            clipDrag.targetTrack =
              clipDrag.clipWasAloneInTrack && clipDrag.parent.id === editor.doc.timeline.tail?.id
                ? undefined
                : { id: undefined, before: true }
            return
          }

          if (!clipDrag.isValidTarget(maybeTrack, !!beforeTrackId)) {
            clipDrag.targetTrack = undefined
            return
          }

          const track = maybeTrack!

          if (trackId) {
            clipDrag.targetTrack = { id, before: false }
          } else if (beforeTrackId) {
            const clipParentId = clipDrag.clip.parent?.id

            if (
              (!track.head || (track.prev !== undefined && !track.prev.head)) &&
              clipDrag.isValidTarget(track, false)
            ) {
              clipDrag.targetTrack = { id, before: false }
            } else if (
              (track.id === clipParentId || track.prev?.id === clipParentId) &&
              clipDrag.clipWasAloneInTrack
            )
              clipDrag.targetTrack = undefined
            else clipDrag.targetTrack = { id, before: true }
          }
        },
        dragleave() {
          const { clipDrag } = editor.doc
          if (!clipDrag.isActive()) return
          clipDrag.targetTrack = undefined
        },
      })

    onCleanup(dropzone.unset.bind(dropzone))
  })
}
