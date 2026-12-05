import type { EditDocument } from '../edit-document.ts'
import type { EditView } from '../edit-nodes.ts'

import type { ClipDragContextIsDragging, DragResult } from './types.ts'
export const validateResult = (
  result: DragResult,
  clipDrag: ClipDragContextIsDragging,
): result is DragResult & { isValid: true } => {
  if (!result.overlap.value) return (result.isValid = true)

  const editDoc = clipDrag.clip.doc as EditDocument
  const parentsToDragged = clipDrag._originalParentsToDraggedClips.value

  const allLinkOffsets = clipDrag._allLinkMemberOffsets.value

  for (const link of editDoc.links.values()) {
    const linkOffsets = allLinkOffsets?.get(link.id)
    if (!linkOffsets) continue

    if (!link.nodes[0].isClip()) continue

    const nodes = (link.nodes as EditView.AnyClip[]).sort((a, b) => a.index - b.index)
    const { positions } = result
    let prevLinkedIsBeforeDrag: boolean | undefined

    const linkCrossesDragged = nodes.some((clip) => {
      if (clipDrag.linkedClips.has(clip.id)) return false

      const { index, parent } = clip

      return (
        parent &&
        parentsToDragged.get(parent.id)?.some((dragged) => {
          const position = positions.get(dragged.id)
          if (!position) return false

          const isBeforeDrag = index < position.index

          if (!isBeforeDrag) result.pushedLinks.add(link.id)

          return isBeforeDrag !== (prevLinkedIsBeforeDrag ??= isBeforeDrag)
        })
      )
    })

    if (linkCrossesDragged) {
      result.isValid = false
      break
    }
    continue
  }

  return result.isValid
}
