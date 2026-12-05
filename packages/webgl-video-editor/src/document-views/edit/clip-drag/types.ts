import type * as pub from '#core'
import type { Rational } from 'shared/utils'

import type { ClipDragContext } from './clip-drag-context.ts'

export type TargetTrack = { id: string; before: boolean } | { id: string | undefined; before: true }

export interface WithGenerateId {
  generateId: () => string
}

export interface DragResult {
  primaryInsertBefore: pub.AnyClip | undefined
  positions: Map<string, DragResultPosition>
  startDelta: Rational
  overlap: Rational
  minPrevGap: Rational
  originallyNextToDragged: Set<string>
  newStarts: Partial<Record<string, Rational>>
  pushedLinks: Set<string>
  isValid: boolean
}

export interface DragResultPosition extends pub.ChildNodePosition {
  id: string
  isSameParentLowerIndex: boolean
  gap: Rational
  next: string | undefined
  isNoop: false
}

export interface ClipDragContextIsDragging extends ClipDragContext {
  clip: NonNullable<ClipDragContext['clip']>
  parent: NonNullable<ClipDragContext['parent']>
}
