import { computed, ref } from 'fine-jsx'

import type * as pub from '#core'
import { Rational } from 'shared/utils/math.ts'

import { nodesAreLinked } from '../../../components/utils.ts'
import type { EditView } from '../edit-nodes.ts'

import { getDragResult } from './get-drag-result.ts'
import { moveClips } from './move-clips.ts'
import type {
  ClipDragContextIsDragging,
  DragResult,
  DragResultPosition,
  TargetTrack,
  WithGenerateId,
} from './types.ts'

export class ClipDragContext {
  _clip = ref<EditView.AnyTrackChild>()
  _newStart = ref(Rational.ZERO)
  _offsetY = ref(0)
  _targetTrack = ref<TargetTrack>()

  _linkedClips = computed(() => {
    const clip = this.clip?.original
    if (!clip?.parent) return new Map()

    const linkedNodes = clip.link?.nodes.sort((a, b) => a.index - b.index)
    if (!linkedNodes) return new Map([[clip.id, clip]])

    const trackCount = clip.doc.timeline.count

    const getParentTrackIndex = (clip: pub.AnyClip): number => {
      const track = clip.parent
      // sort audio tracks after video
      return track ? track.index + (track.isAudio() ? trackCount : 0) : -1
    }
    return new Map(
      linkedNodes.sort((a, b) => getParentTrackIndex(a) - getParentTrackIndex(b)).map((n) => [n.id, n]),
    )
  })

  _dragRangeDuration = computed(() => {
    let start = Rational.INFINITY
    let end = Rational.MINUS_INFINITY

    this.linkedClips.forEach((clip) => {
      start = Rational.min(start, clip.timeRational.start)
      end = Rational.max(end, clip.timeRational.end)
    })

    return end.subtract(start)
  })
  _draggedLinkId = computed(() => this.clip?.link?.id)
  _allLinkMemberOffsets = computed(() => {
    if (!this.isActive()) return

    const linkOffsets = new Map<string, Rational[]>()

    this.clip.original.doc.links.forEach((link) => {
      if (!link.nodes[0].isClip()) return

      const nodes = (link.nodes as pub.AnyClip[]).sort((a, b) => a.index - b.index)
      const first = nodes[0]
      const firstStart = first.timeRational.start
      linkOffsets.set(
        link.id,
        nodes.map((node) => node.timeRational.start.subtract(firstStart)),
      )
    })

    return linkOffsets
  })
  _clipWasAloneInTrack = computed(() => {
    const { clip } = this
    const parent = clip?.parent
    return !!parent && parent.head?.id === clip.id && parent.children.length === 1
  })
  _originalParentsToDraggedClips = computed(() => {
    const map = new Map<string, pub.AnyClip[]>()
    this.linkedClips.forEach((clip) => {
      const parentId = clip.parent?.id
      if (!parentId) return

      const array = map.get(parentId) ?? []
      array.push(clip)
      map.set(parentId, array)
    })
    return map
  })
  _getNewPosition(time: Rational): pub.ChildNodePosition | undefined {
    if (!this.isActive()) return

    const { clip, targetTrack } = this

    if (targetTrack?.before === true || !clip.parent) return

    const newStartS = time.valueOf()
    const track = clip.docView._getNode(clip.doc.nodes.get<pub.AnyTrack>(targetTrack?.id ?? clip.parent.id))
    const searchResult = track.original.search((a) => a.time.start - newStartS)
    const index = searchResult < 0 ? -searchResult - 1 : searchResult

    return { parentId: track.id, index }
  }

  _result = computed((): DragResult | undefined => {
    if (!this.isActive()) return

    const draggedRangeDuration = this._dragRangeDuration.value.valueOf()
    let result: DragResult | undefined
    let tryTime = this.newStart

    const greatestNonZero = (values: Rational[]) => {
      let max: Rational | undefined

      for (const value of values) if (value.value < 0) max = max ? Rational.max(max, value) : value
      return max ?? Rational.ZERO
    }

    const getRetryTimeDelta = (result?: DragResult) => {
      if (!result) return Rational.ZERO
      const { minPrevGap, overlap } = result
      const minusOverlap = overlap.scale(-1)
      const overlapDelta = Rational.max(minPrevGap.onlyNegative(), minusOverlap)

      const { primaryInsertBefore } = result
      const deltaToStickToStartOfNext = primaryInsertBefore
        ? tryTime
            .add(result.startDelta)
            .subtract(primaryInsertBefore.timeRational.start.subtract(this.clip.duration))
            .onlyNegative()
        : Rational.ZERO

      return greatestNonZero([overlapDelta, deltaToStickToStartOfNext])
    }

    let retryTimeDelta!: Rational
    let firstTryAtIndex = true

    while (
      result?.isValid !== true &&
      ((retryTimeDelta = getRetryTimeDelta(result)).value < 0 || firstTryAtIndex)
    ) {
      tryTime = tryTime.add(retryTimeDelta)

      const prevPosition = result?.positions.get(this.clip.id)
      const tryPosition = this._getNewPosition(tryTime)
      result = getDragResult(this, tryPosition, tryTime)

      firstTryAtIndex = tryPosition?.index !== prevPosition?.index

      if (tryTime.valueOf() < -draggedRangeDuration) break
    }

    return result
  })

  _resultPositionsByParent = computed(() => {
    const map = new Map<string, DragResultPosition[]>()
    const { result } = this
    if (!this.isActive() || !result) return map

    const { positions } = result

    positions.forEach((position) => {
      const { parentId } = position
      const array = map.get(parentId) ?? []
      array.push(position)
      map.set(parentId, array)
    })

    return map
  })

  get clip(): EditView.AnyTrackChild | undefined {
    return this._clip.value
  }
  get linkedClips(): Map<string, pub.AnyClip> {
    return this._linkedClips.value
  }
  get parent(): pub.AnyClip['parent'] {
    return this._clip.value?.original.parent
  }
  get newStart(): Rational {
    return this._newStart.value
  }
  set newStart(value) {
    const { _newStart } = this
    if (!_newStart.value.isEqualTo(value)) _newStart.value = value
  }
  get inputDelta(): Rational {
    const { clip } = this
    return clip ? this.newStart.subtract(clip.original.timeRational.start) : Rational.ZERO
  }
  get result(): DragResult | undefined {
    return this._result.value
  }
  get resultDelta(): Rational | undefined {
    const { result } = this
    return result?.isValid ? result.startDelta : undefined
  }
  get targetTrack(): TargetTrack | undefined {
    return this._targetTrack.value
  }
  set targetTrack(value) {
    this._targetTrack.value = value
  }
  get clipWasAloneInTrack(): boolean {
    return this._clipWasAloneInTrack.value
  }

  isActive(): this is ClipDragContextIsDragging {
    return !!this._clip.value
  }

  isValidTarget(track: pub.AnyTrack | undefined, before: boolean, clip: pub.AnyClip | undefined = this.clip) {
    return !!track && (before || clip?.isVideo() === track.isVideo())
  }

  isDraggedOrLinked(clip: EditView.AnyTrackChild | undefined): boolean {
    return !!clip && this.isActive() && nodesAreLinked(clip, this.clip)
  }

  getAdjustedGap(clip: EditView.AnyTrackChild): Rational | undefined {
    const result = this._result.value
    if (!result?.isValid) return

    const { newStarts } = result
    const newStart = newStarts[clip.id]

    if (newStart) return newStart.subtract(clip.prev?.timeRational.end ?? Rational.ZERO)

    if (result.originallyNextToDragged.has(clip.id)) {
      const dragPosition = result.positions.get(clip.prev!.id)
      // if (dragPosition?.isSameParentLowerIndex) return clip.original.gap.add(result.startDelta)
      return clip.original.gap
        .subtract(result.startDelta)
        .add(dragPosition?.isSameParentLowerIndex ? result.overlap : Rational.ZERO)
    }
  }

  start(clip: EditView.AnyTrackChild): boolean {
    const { parent } = clip
    if (!parent) return false

    this._newStart.value = clip.original.timeRational.start
    this._offsetY.value = 0
    this._targetTrack.value = undefined

    this._clip.value = clip
    return true
  }

  end(options: WithGenerateId): void {
    if (!this.isActive()) return

    const { result, parent: prevParent } = this

    try {
      moveClips(this, options)
    } finally {
      const linkedParents = prevParent.link?.nodes ?? [prevParent]

      if (result && linkedParents.every(({ count }) => count === 0)) {
        linkedParents.forEach((node) => node.delete())
      }

      this.cancel()
    }
  }

  cancel(): void {
    this._clip.value = this._targetTrack.value = undefined
    this._newStart.value = Rational.ZERO
    this._offsetY.value = 0
  }
}
