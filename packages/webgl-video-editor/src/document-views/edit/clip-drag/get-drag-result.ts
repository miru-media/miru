import type * as pub from '#core'
import { Rational } from 'shared/utils'

import type { ClipDragContextIsDragging, DragResult } from './types.ts'
import { validateResult } from './validate-result.ts'

export const getDragResult = (
  clipDrag: ClipDragContextIsDragging,
  newDragPosition: pub.ChildNodePosition | undefined,
  dragClipStartTime: Rational,
): DragResult => {
  const dragClip = clipDrag.clip.original
  const { linkedClips } = clipDrag

  const startDelta = dragClipStartTime.subtract(dragClip.timeRational.start)
  const positions: DragResult['positions'] = new Map()
  const newStarts: DragResult['newStarts'] = {}
  let minPrevGap = Rational.INFINITY
  let minNextGap = Rational.INFINITY
  const originallyNextToDragged = new Set<string>()
  const draggedChildrenUnderParentId = new Map<string, pub.AnyClip[]>()

  const resolvedDragParent = newDragPosition && dragClip.doc.nodes.get<pub.AnyTrack>(newDragPosition.parentId)
  const targetParentIndexDelta = resolvedDragParent ? resolvedDragParent.index - clipDrag.parent.index : 0
  const primaryInsertBefore = newDragPosition && resolvedDragParent?.children[newDragPosition.index]

  for (const clip of linkedClips.values()) {
    const newStart = clip.timeRational.start.add(startDelta)
    const { parent } = clip
    if (!parent) continue

    if (clip.next) originallyNextToDragged.add(clip.next.id)

    let resolvedParent
    let insertBefore

    if (newDragPosition) {
      if (clip.id === dragClip.id) {
        resolvedParent = resolvedDragParent
        insertBefore = primaryInsertBefore
      } else {
        // TODO: improve linking UX
        if (linkedClips.size === 2 && dragClip.isVideo() && clip.isAudio()) {
          resolvedParent =
            resolvedDragParent?.link?.nodes.find(
              (trackLinkItem) =>
                trackLinkItem.id !== resolvedDragParent.id && trackLinkItem.type === clip.parent!.type,
            ) ?? clip.parent
        }

        if (!resolvedParent) {
          for (
            resolvedParent = parent.parent?.children.at(parent.index + targetParentIndexDelta);
            resolvedParent && !clipDrag.isValidTarget(resolvedParent, false, clip);
            resolvedParent = resolvedParent.next
          );
        }

        if (!resolvedParent) continue

        const newStartS = newStart.valueOf()
        const index = resolvedParent.search((clip) => clip.time.start - newStartS)
        insertBefore = resolvedParent.children.at(index < 0 ? -index - 1 : index)
      }
    }

    let prev
    let next
    let newIndex

    if (resolvedParent) {
      insertBefore ??= resolvedParent.tail?.id === clip.id ? clip : undefined

      const isSamePosition = insertBefore?.id === clip.id || insertBefore?.prev?.id === clip.id
      prev = isSamePosition ? clip.prev : insertBefore ? insertBefore.prev : resolvedParent.tail
      next = isSamePosition ? clip.next : insertBefore
      newIndex = isSamePosition ? clip.index : (insertBefore?.index ?? resolvedParent.count)
    } else {
      newIndex = 0
    }

    let indicesUnderParent = draggedChildrenUnderParentId.get(parent.id)
    if (!indicesUnderParent) draggedChildrenUnderParentId.set(parent.id, (indicesUnderParent = []))
    indicesUnderParent.push(clip)

    const isSameParentLowerIndex = resolvedParent?.id === parent.id && newIndex < clip.index
    const gap = newStart.subtract(prev?.timeRational.end ?? Rational.ZERO)
    const end = newStart.add(clip.duration)

    minPrevGap = Rational.min(gap, minPrevGap)

    if (next) {
      const nextGap = next.timeRational.start.subtract(end)
      minNextGap = Rational.min(nextGap, minNextGap)
    }

    if (resolvedParent) {
      positions.set(clip.id, {
        id: clip.id,
        parentId: resolvedParent.id,
        index: newIndex,
        isSameParentLowerIndex,
        gap,
        next: next?.id,
        isNoop: false,
      })
    }
  }

  const totalAvailableGap = minPrevGap.add(minNextGap)
  const overlap = totalAvailableGap.value < 0 ? totalAvailableGap.scale(-1) : Rational.ZERO

  const adjustment =
    overlap.value <= 0
      ? minPrevGap.value < 0
        ? minPrevGap.scale(-1)
        : minNextGap.onlyNegative()
      : minPrevGap.scale(-1)
  const adjustedStartDelta = startDelta.add(adjustment)

  const pushedLinks = new Set<string>()

  const result: DragResult = {
    primaryInsertBefore,
    positions,
    startDelta: adjustedStartDelta,
    originallyNextToDragged,
    overlap,
    minPrevGap,
    newStarts,
    pushedLinks,
    isValid: true,
  }

  const pushLinkAndNextLinks = (link: pub.NodeLink<pub.AnyClip> | undefined) => {
    if (!link || pushedLinks.has(link.id)) return
    pushedLinks.add(link.id)

    link.nodes.forEach((linked) => {
      setNewStartWithOverlap(linked)
      pushLinkAndNextLinks(linked.next?.link)
    })
  }
  const setNewStartWithOverlap = (clip: pub.AnyClip) => {
    newStarts[clip.id] ??= clip.timeRational.start.add(
      linkedClips.has(clip.id) ? adjustedStartDelta : overlap,
    )
  }

  for (const clip of linkedClips.values()) {
    newStarts[clip.id] = clip.timeRational.start.add(adjustedStartDelta)

    const position = positions.get(clip.id)
    if (!position) continue

    position.gap = position.gap.add(adjustment)

    const next = position.next ? clip.doc.nodes.get<pub.AnyClip>(position.next) : undefined

    if (next) {
      const { link } = next
      if (link) pushLinkAndNextLinks(link)
      else setNewStartWithOverlap(next)
    }
  }

  validateResult(result, clipDrag)

  return result
}
