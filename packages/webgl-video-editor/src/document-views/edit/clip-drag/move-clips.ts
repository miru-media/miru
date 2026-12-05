import type * as pub from '#core'

import { moveAndFillGaps } from '../../../components/utils.ts'

import type { ClipDragContextIsDragging, WithGenerateId } from './types.ts'

export const moveClips = (clipDrag: ClipDragContextIsDragging, options: WithGenerateId): void => {
  const { result } = clipDrag
  if (!result?.isValid) return

  const dragClip = clipDrag.clip.original
  const { linkedClips, targetTrack } = clipDrag
  const { positions, startDelta, newStarts, pushedLinks } = result
  const { doc } = dragClip

  const beforeTrack =
    targetTrack?.before && targetTrack.id ? doc.nodes.get<pub.AnyTrack>(targetTrack.id) : undefined
  const newLinkedTracks: pub.AnyTrack[] = []

  linkedClips.forEach((clip) => {
    const position = positions.get(clip.id)

    if (position) {
      moveAndFillGaps(clip, position, newStarts[clip.id] ?? clip.timeRational.start.add(startDelta))
    } else {
      if (!clip.parent) return

      const newTrack = doc.createNode({
        id: options.generateId(),
        type: clip.parent.type,
      })

      const position = { parentId: newTrack.id, index: 0 }
      moveAndFillGaps(clip, position, clip.timeRational.start.add(startDelta))
      // TODO: improve linking UX
      newTrack.move(
        beforeTrack
          ? { parentId: beforeTrack.parent!.id, index: beforeTrack.index }
          : { parentId: doc.timeline.id, index: doc.timeline.count },
      )
      newLinkedTracks.push(newTrack)
    }

    if (newLinkedTracks.length > 1) doc.createLink({ id: options.generateId(), nodes: newLinkedTracks })
  })

  pushedLinks.forEach((linkId) => {
    const link = doc.links.get(linkId) as pub.NodeLink<pub.AnyClip> | undefined

    link?.nodes
      .sort((a, b) => a.index - b.index)
      .forEach((clip) => {
        if (linkedClips.has(clip.id)) return

        const newStart = newStarts[clip.id]
        if (!newStart) return

        const delta = newStart.subtract(clip.timeRational.start)

        if (delta.value) {
          clip.gap = clip.gap.add(delta).onlyPositive()
          const { next } = clip
          if (next) next.gap = next.gap.add(delta).onlyPositive()
        }
      })
  })
}
