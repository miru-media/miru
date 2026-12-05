/* eslint-disable vitest/expect-expect -- TODO */
import { afterEach, beforeEach, describe, expect, test } from 'vitest'

import type * as pub from '#core'
import { Rational } from 'shared/utils'
import { EDITOR_SELECTION_ACTIONS_BY_ID } from 'webgl-video-editor'

import { moveAndFillGaps } from '../src/components/utils.ts'
import type { ClipDragContext } from '../src/document-views/edit/clip-drag/clip-drag-context.ts'
import type { ClipResizeContext } from '../src/document-views/edit/clip-resize-context.ts'
import { EditDocument } from '../src/document-views/edit/edit-document.ts'
import type { EditView } from '../src/document-views/edit/edit-nodes.ts'
import { Document } from '../src/document.ts'
import { Selection } from '../src/selection.ts'

import { docWithTracks } from './test-content.ts'
import { makeAudioClip, makeVideoClip, timelineToString, tracksFromString } from './utils.ts'

describe('drag and resize', () => {
  let editDoc: EditDocument
  let clipDrag: ClipDragContext
  let clipResize: ClipResizeContext
  let clipA: EditView.AnyTrackChild
  let clipB: EditView.AnyTrackChild
  let clipC: EditView.AnyTrackChild
  let clipX: EditView.AnyTrackChild
  let clipY: EditView.AnyTrackChild

  beforeEach(() => {
    editDoc = new EditDocument(new Document({}))
    editDoc.importFromJson({
      ...docWithTracks(
        tracksFromString(
          `
#  0         10        20
#  .123456789.123456789.123456789
v [aaaaaa     bbbbb ccccc]
a [  xx  yyyyy zzzzz]`,
          { rate: 1 },
        ),
      ),
      frameRate: 1,
    })
    ;({ clipDrag, clipResize } = editDoc)
    ;[clipA, clipB, clipC, clipX, clipY] = ['a', 'b', 'c', 'x', 'y'].map(
      (id) => editDoc.nodes.get(id) as EditView.AnyTrackChild,
    )
  })

  afterEach(() => {
    editDoc.doc.dispose()
    editDoc.dispose()
  })

  describe(`resizing clip start edge`, () => {
    test(`|-->[clip]: start time is increased, duration is reduced, end is unchanged`, () => {
      clipResize.start(clipA)
      clipResize.move(clipA.original.time.duration - 1, clipResize.START)

      expect(clipA.time).toEqual({ ...clipA.original.time, start: 1, source: 1, duration: 5 })
      expect(clipA.gap).toEqual(new Rational(1, 1))
      expect(clipB.time).toEqual(clipB.original.time)
    })

    test(`[gap] <--[clip] clip start is reduced`, () => {
      clipX.sourceStart = new Rational(2, 1)
      clipResize.start(clipX)
      clipResize.move(clipX.original.time.duration + 2, clipResize.START)

      expect(clipX.time).toEqual({ ...clipX.original.time, start: 0, source: 0, duration: 4 })
      expect(clipY.time.start).toBe(6)
    })
  })

  describe(`resizing clip end edge`, () => {
    test(`[gap] [clip]-->: clip duration is increased; start is unchanged`, () => {
      clipResize.start(clipC)
      clipResize.move(clipC.original.time.duration + 1, clipResize.END)

      expect(clipC.time).toEqual({ ...clipC.original.time, end: 23, duration: 6 })
    })

    test(`[gap] [clip]--> [gap] [clip]: following gap is reduced`, () => {
      clipResize.start(clipX)
      clipResize.move(clipX.original.time.duration + 1, clipResize.END)

      expect(clipX.time).toEqual({ ...clipX.original.time, end: 5, duration: 3 })
      expect(clipY.time).toEqual(clipY.original.time)
      expect(clipY.gap).toEqual(clipY.original.gap.subtract(new Rational(1, 1)))
    })

    test(`[gap] [clip]<--|: clip duration is reduced; start is unchanged`, () => {
      clipResize.start(clipC)
      clipResize.move(clipC.original.time.duration - 1, clipResize.END)

      expect(clipC.time).toEqual({ ...clipC.original.time, end: 21, duration: 4 })
    })

    test(`[gap] [clip]<-- [gap] [clip]: next gap duration is increased`, () => {
      clipResize.start(clipX)
      clipResize.move(clipX.original.time.duration - 1, clipResize.END)

      expect(clipX.time).toEqual({ ...clipX.original.time, end: 3, duration: 1 })
      expect(clipY.time).toEqual(clipY.original.time)
      expect(clipY.gap).toEqual(clipY.original.gap.add(new Rational(1, 1)))
    })
  })

  describe(`dragging clips`, () => {
    test('[clip]-->: leading gap is increased', () => {
      while (clipA.next) clipA.next.delete()

      clipDrag.start(clipA)
      clipDrag.newStart = new Rational(1, 1)

      expect(clipA.time).toEqual({ ...clipA.original.time, start: 1, end: 7 })
      expect(clipA.gap).toEqual(new Rational(1, 1))
      expect(clipA.gap).not.toEqual(clipA.original.gap)
    })

    test('[clip]--> [gap] [clip]: following gap is reduced', () => {
      clipDrag.start(clipA)
      clipDrag.newStart = new Rational(1, 1)

      expect(clipA.time).toEqual({ ...clipA.original.time, start: 1, end: 7 })
      expect(clipA.gap).toEqual(new Rational(1, 1))
      expect(clipB.time).toEqual(clipB.original.time)
      expect(clipB.gap).toEqual(new Rational(4, 1))
    })

    test('[clip] [gap] <--[clip] [clip]: preceding gap is reduced; following gap is increased', () => {
      clipDrag.start(clipB)
      clipDrag.newStart = new Rational(6, 1)

      expect(clipA.time).toEqual(clipA.original.time)
      expect(clipA.gap).toEqual(clipA.original.gap)
      expect(clipB.time).toEqual({ ...clipB.original.time, start: 6, end: 11 })
      expect(clipC.time).toEqual(clipC.original.time)
      expect(clipC.gap).toEqual(clipC.original.gap.add(new Rational(5, 1)))
    })

    // TODO:
    test('[clip]<--[clip] [clip]: gap becomes negative to appear before preceding clip')
  })
})

describe('deleting clips', () => {
  let doc: EditDocument
  let selection: Selection

  const mockEditor: any = {
    get doc() {
      return doc
    },
    get selection() {
      return selection
    },
  }

  beforeEach(() => {
    doc = new EditDocument(new Document({}))
    doc.importFromJson({
      ...docWithTracks(
        tracksFromString(
          `
#  0         10        20
#  .123456789.123456789.123456789
v [a  bb ccc d]`,
          { rate: 1 },
        ),
      ),
      frameRate: 1,
    })
    selection = new Selection(doc)
  })

  test('preserves positions of surrounding clips', () => {
    selection.addNode('b')
    EDITOR_SELECTION_ACTIONS_BY_ID.delete.exec(mockEditor)
    expect(doc.timeline).toMatchInlineSnapshot(`
      #  .123456789.
      v [a     ccc d]
    `)

    selection.addNode('c')
    EDITOR_SELECTION_ACTIONS_BY_ID.delete.exec(mockEditor)
    expect(doc.timeline).toMatchInlineSnapshot(`
      #  .123456789.
      v [a         d]
    `)
  })
})

describe(`creating and moving clips`, () => {
  let doc: EditDocument

  beforeEach(() => {
    doc = new EditDocument(new Document({}))
    doc.importFromJson({
      ...docWithTracks(
        tracksFromString(
          `
#  0         10        20
#  .123456789.123456789.123456789
v [a   bb   ccc d   ]
a [    xx    yy    z]`,
          { rate: 1 },
        ),
      ),
      frameRate: 1,
    })
  })

  test('swaps and moves clips on the same track', () => {
    moveAndFillGaps(doc.nodes.get('d'), { parentId: 'track-0', index: 0 }, new Rational(0, 1))
    expect(timelineToString(doc.timeline)).toBe(
      `
v [da   bb   ccc    ]
a [    xx    yy    z]`.trim(),
    )

    moveAndFillGaps(doc.nodes.get('x'), { parentId: 'track-1', index: 0 }, new Rational(0, 1))
    expect(timelineToString(doc.timeline)).toBe(
      `
v [da   bb   ccc    ]
a [xx        yy    z]`.trim(),
    )
  })

  test('inserts clips and fills gaps when enough space is available', () => {
    moveAndFillGaps(
      doc.createNode(makeAudioClip({ id: '!' })),
      { parentId: 'track-1', index: 1 },
      new Rational(8, 1),
    )
    expect(timelineToString(doc.timeline)).toBe(
      `
v [a   bb   ccc d   ]
a [    xx  ! yy    z]`.trim(),
    )

    moveAndFillGaps(
      doc.createNode(makeAudioClip({ id: '@' })),
      { parentId: 'track-1', index: 2 },
      new Rational(9, 1),
    )
    expect(timelineToString(doc.timeline)).toBe(
      `
v [a   bb   ccc d   ]
a [    xx  !@yy    z]`.trim(),
    )

    moveAndFillGaps(
      doc.createNode(makeVideoClip({ id: '~' })),
      { parentId: 'track-0', index: 4 },
      new Rational(17, 1),
    )
    expect(timelineToString(doc.timeline)).toBe(
      `
v [a   bb   ccc d   ~]
a [    xx  !@yy    z ]`.trim(),
    )
  })

  test.todo('inserts clips and pushes next clip and its links when space is insufficient', () => {
    doc.createLink({ id: 'bx', nodes: ['b', 'x'].map((id) => doc.nodes.get<pub.Linkable>(id)) })
    doc.createLink({ id: 'cy', nodes: ['c', 'y'].map((id) => doc.nodes.get<pub.Linkable>(id)) })

    moveAndFillGaps(
      doc.createNode(makeAudioClip({ id: '-', duration: { value: 4, rate: 1 } })),
      { parentId: 'track-1', index: 1 },
      new Rational(8, 1),
    )
    expect(timelineToString(doc.timeline)).toBe(
      `
v [a   bb     ccc d   ]
a [    xx  ----yy    z]`.trim(),
    )
  })
})
