/* eslint-disable max-lines -- TODO: break up tests */
import { afterEach, beforeEach, describe, expect, test } from 'vitest'

import { docWithTracks } from '#tests/test-content.ts'
import { makeVideoClip, tracksFromString } from '#tests/utils.ts'
import { Rational } from 'shared/utils'

import { Document } from '../../../document.ts'
import { EditDocument } from '../edit-document.ts'
import type { EditView } from '../edit-nodes.ts'

import type { ClipDragContext } from './clip-drag-context.ts'

let doc!: Document
let editDoc!: EditDocument
let clipDrag!: ClipDragContext
let idN: number
const withGenerateId = { generateId: () => String.fromCharCode('A'.charCodeAt(0) + (idN += 1)) }

beforeEach(() => {
  doc = new Document({})
  editDoc = new EditDocument(doc)
  ;({ clipDrag } = editDoc)
  idN = -1
})
afterEach(() => doc.dispose())

describe('two tracks with cross link', () => {
  let clipA!: EditView.AnyTrackChild
  let clipB!: EditView.AnyTrackChild
  let clipC!: EditView.AnyTrackChild
  let clipX!: EditView.AnyTrackChild
  let clipY!: EditView.AnyTrackChild
  let clipZ!: EditView.AnyTrackChild

  beforeEach(() => {
    doc.importFromJson(
      docWithTracks(
        tracksFromString(`
#  0         10        20
#  .123456789.123456789.123456789
v [aaaaa     bbbbb ccccc]
#    |            X
v [  x       yyyy  zzzzz]`),
        { frameRate: 1 },
      ),
    )

    ;[clipA, clipB, clipC] = editDoc.timeline.head!.children as EditView.AnyTrackChild[]
    ;[clipX, clipY, clipZ] = editDoc.timeline.tail!.children as EditView.AnyTrackChild[]
    doc.createLink({ id: 'link-0', nodes: [clipA, clipX] })
    doc.createLink({ id: 'link-1', nodes: [clipB, clipZ] })
    doc.createLink({ id: 'link-2', nodes: [clipC, clipY] })
  })

  test(`clip and its links move when space is available`, () => {
    clipDrag.start(clipA)
    clipDrag.newStart = new Rational(2, 1)
    expect(doc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.
      v [aaaaa     bbbbb ccccc]
      v [  x       yyyy  zzzzz]
    `)
    expect(editDoc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.
      v [  aaaaa   bbbbb ccccc]
      v [    x     yyyy  zzzzz]
    `)
    clipDrag.end(withGenerateId)
    expect(doc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.
      v [  aaaaa   bbbbb ccccc]
      v [    x     yyyy  zzzzz]
    `)

    clipDrag.start(clipB)
    clipDrag.newStart = new Rational(11, 1)
    expect(editDoc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.1
      v [  aaaaa    bbbbbccccc ]
      v [    x     yyyy   zzzzz]
    `)
    clipDrag.newStart = new Rational(8, 1)
    clipDrag.end(withGenerateId)
    expect(doc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.
      v [  aaaaa bbbbb   ccccc]
      v [    x     yyyyzzzzz  ]
    `)
  })

  test(`clip or its links can't be dragged to start before 0`, () => {
    clipDrag.start(clipX)
    clipDrag.newStart = new Rational(-1, 1)
    expect(editDoc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.
      v [aaaaa     bbbbb ccccc]
      v [  x       yyyy  zzzzz]
    `)
  })

  test.each(['a', 'x'])(
    `clip %s or its link sticks to the start of linked next clips instead of overlapping`,
    (id) => {
      const clip = editDoc.nodes.get<EditView.AnyClip>(id)
      clipDrag.start(clip)
      // move the clip so it ends at next clip start + 1
      clipDrag.newStart = new Rational(clip.original.next!.time.start - clip.original.time.duration + 1, 1)
      expect(editDoc.timeline).toMatchInlineSnapshot(`
        #  .123456789.123456789.
        v [     aaaaabbbbb ccccc]
        v [       x  yyyy  zzzzz]
      `)
      clipDrag.cancel()
    },
  )

  test(`sticks to the end of linked prev clips instead of overlapping`, () => {
    clipDrag.start(clipZ)
    clipDrag.newStart = new Rational(13, 1)

    expect(editDoc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.
      v [aaaaa   bbbbb   ccccc]
      v [  x       yyyyzzzzz  ]
    `)

    clipDrag.end(withGenerateId)

    expect(doc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.
      v [aaaaa   bbbbb   ccccc]
      v [  x       yyyyzzzzz  ]
    `)
  })

  test(`avoids changing linked clip offsets`, () => {
    clipDrag.start(clipA)
    clipDrag.newStart = new Rational(10, 1)
    expect(editDoc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.
      v [     aaaaabbbbb ccccc]
      v [       x  yyyy  zzzzz]
    `)

    clipDrag.newStart = new Rational(13, 1)
    expect(editDoc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.
      v [     aaaaabbbbb ccccc]
      v [       x  yyyy  zzzzz]
    `)

    clipDrag.newStart = new Rational(15, 1)
    expect(editDoc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.
      v [     aaaaabbbbb ccccc]
      v [       x  yyyy  zzzzz]
    `)

    clipDrag.newStart = new Rational(16, 1)
    expect(editDoc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.
      v [     aaaaabbbbb ccccc]
      v [       x  yyyy  zzzzz]
    `)

    clipDrag.newStart = new Rational(21, 1)
    expect(editDoc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.12345
      v [          bbbbb cccccaaaaa]
      v [          yyyy  zzzzz  x  ]
    `)

    clipDrag.newStart = new Rational(22, 1)
    expect(editDoc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.123456
      v [          bbbbb ccccc aaaaa]
      v [          yyyy  zzzzz   x  ]
    `)
    clipDrag.cancel()

    clipDrag.start(clipY)
    expect(editDoc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.
      v [aaaaa     bbbbb ccccc]
      v [  x       yyyy  zzzzz]
    `)

    clipDrag.newStart = new Rational(12, 1)
    expect(editDoc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.12
      v [aaaaa     bbbbb   ccccc]
      v [  x         yyyyzzzzz  ]
    `)

    clipDrag.newStart = new Rational(14, 1)
    expect(editDoc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.12
      v [aaaaa     bbbbb   ccccc]
      v [  x         yyyyzzzzz  ]
    `)

    clipDrag.newStart = new Rational(6, 1)
    expect(editDoc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.
      v [aaaaa     bbbbbccccc ]
      v [  x      yyyy   zzzzz]
    `)

    clipDrag.newStart = new Rational(4, 1)
    expect(editDoc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.1234
      v [aaaaa    cccccbbbbb      ]
      v [  xyyyy             zzzzz]
    `)

    clipDrag.newStart = new Rational(3, 1)
    expect(editDoc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.1234
      v [aaaaa    cccccbbbbb      ]
      v [  xyyyy             zzzzz]
    `)

    clipDrag.newStart = new Rational(2, 1)
    expect(editDoc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.123456789.1
      v [      cccccaaaaa     bbbbb      ]
      v [yyyy         x             zzzzz]
    `)
  })

  test(`clip positions are swapped`, () => {
    clipDrag.start(clipA)
    clipDrag.newStart = new Rational(17, 1)
    expect(editDoc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.12345
      v [          bbbbb cccccaaaaa]
      v [          yyyy  zzzzz  x  ]
    `)
    clipDrag.cancel()

    clipDrag.start(clipX)
    clipDrag.newStart = new Rational(21, 1)
    expect(editDoc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.12345
      v [          bbbbb cccccaaaaa]
      v [          yyyy  zzzzz  x  ]
    `)
    clipDrag.cancel()

    clipDrag.start(clipB)
    clipDrag.newStart = clipC.timeRational.end
    expect(editDoc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.123456789.1
      v [aaaaa           cccccbbbbb      ]
      v [  x       yyyy             zzzzz]
    `)
    clipDrag.cancel()
  })

  test(`clip fits between linked clips`, () => {
    const newClip = editDoc.createNode(makeVideoClip({ id: '■' })) as EditView.VideoClip
    newClip.move({ parentId: clipC.parent!.id, index: clipC.index + 1 })
    expect(editDoc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.1
      v [aaaaa     bbbbb ccccc■]
      v [  x       yyyy  zzzzz ]
    `)

    clipDrag.start(newClip)
    clipDrag.newStart = new Rational(15, 1)
    expect(clipDrag.result?.positions.get(newClip.id)).toEqual(
      expect.objectContaining({ parentId: 'track-0', index: 2 }),
    )
    expect(editDoc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.
      v [aaaaa     bbbbb■ccccc]
      v [  x       yyyy  zzzzz]
    `)
    clipDrag.newStart = new Rational(11, 1)
    expect(clipDrag.result?.positions.get(newClip.id)).toEqual(
      expect.objectContaining({ parentId: 'track-0', index: 2 }),
    )
    expect(editDoc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.
      v [aaaaa     bbbbb■ccccc]
      v [  x       yyyy  zzzzz]
    `)
    clipDrag.newStart = new Rational(10, 1)
    expect(clipDrag.result?.positions.get(newClip.id)).toEqual(
      expect.objectContaining({ parentId: 'track-0', index: 1 }),
    )
    expect(editDoc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.
      v [aaaaa    ■bbbbb ccccc]
      v [  x       yyyy  zzzzz]
    `)
    clipDrag.newStart = new Rational(5, 1)
    expect(clipDrag.result?.positions.get(newClip.id)).toEqual(
      expect.objectContaining({ parentId: 'track-0', index: 1 }),
    )
    expect(editDoc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.
      v [aaaaa■    bbbbb ccccc]
      v [  x       yyyy  zzzzz]
    `)
    clipDrag.newStart = new Rational(2, 1)
    expect(clipDrag.result?.positions.get(newClip.id)).toEqual(
      expect.objectContaining({ parentId: 'track-0', index: 1 }),
    )
    expect(editDoc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.
      v [aaaaa■    bbbbb ccccc]
      v [  x       yyyy  zzzzz]
    `)
    clipDrag.end(withGenerateId)
    expect(doc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.
      v [aaaaa■    bbbbb ccccc]
      v [  x       yyyy  zzzzz]
    `)
  })

  test(`single dragged clip pushes next clip and its links`, () => {
    const newClip = editDoc.createNode(
      makeVideoClip({ id: '■', duration: { value: 6, rate: 1 } }),
    ) as EditView.VideoClip
    newClip.move({ parentId: clipC.parent!.id, index: Infinity })

    clipDrag.start(newClip)
    clipDrag.newStart = new Rational(10, 1)
    expect(editDoc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.1
      v [aaaaa■■■■■■bbbbb ccccc]
      v [  x        yyyy  zzzzz]
    `)
    clipDrag.newStart = new Rational(0, 1)
    expect(editDoc.timeline).toMatchInlineSnapshot(`
      #  .123456789.123456789.123456
      v [■■■■■■aaaaa     bbbbb ccccc]
      v [        x       yyyy  zzzzz]
    `)
  })
})

describe('unlinked, single-track', () => {
  let clip: EditView.VideoClip

  beforeEach(() => {
    doc.importFromJson(
      docWithTracks(
        tracksFromString(`
#  0         10        20
#  .123456789.123456
v [aaaaabbbbbccccc■■]`),
        { frameRate: 1 },
      ),
    )

    clip = editDoc.nodes.get<EditView.VideoClip>('■')
  })

  test(`drags past end of track`, () => {
    expect(editDoc.timeline).toMatchInlineSnapshot(`
        #  .123456789.123456
        v [aaaaabbbbbccccc■■]
      `)

    clipDrag.start(clip)
    clipDrag.newStart = new Rational(16, 1)
    expect(editDoc.timeline).toMatchInlineSnapshot(`
        #  .123456789.1234567
        v [aaaaabbbbbccccc ■■]
      `)

    clipDrag.newStart = new Rational(17, 1)
    expect(editDoc.timeline).toMatchInlineSnapshot(`
        #  .123456789.12345678
        v [aaaaabbbbbccccc  ■■]
      `)

    clipDrag.newStart = new Rational(19, 1)
    expect(editDoc.timeline).toMatchInlineSnapshot(`
        #  .123456789.123456789.
        v [aaaaabbbbbccccc    ■■]
      `)

    clipDrag.end(withGenerateId)
    expect(doc.timeline).toMatchInlineSnapshot(`
        #  .123456789.123456789.
        v [aaaaabbbbbccccc    ■■]
      `)
  })

  test(`clip squeezes between clips`, () => {
    expect(editDoc.timeline).toMatchInlineSnapshot(`
        #  .123456789.123456
        v [aaaaabbbbbccccc■■]
      `)

    clipDrag.start(clip)
    clipDrag.newStart = new Rational(10, 1)
    expect(clipDrag.result?.positions.get(clip.id)).toEqual(
      expect.objectContaining({ parentId: 'track-0', index: 2 }),
    )
    expect(editDoc.timeline).toMatchInlineSnapshot(`
        #  .123456789.123456
        v [aaaaabbbbb■■ccccc]
      `)
    clipDrag.end(withGenerateId)
    expect(doc.timeline).toMatchInlineSnapshot(`
        #  .123456789.123456
        v [aaaaabbbbb■■ccccc]
      `)

    clipDrag.start(clip)
    clipDrag.newStart = new Rational(5, 1)
    expect(clipDrag.result?.positions.get(clip.id)).toEqual(
      expect.objectContaining({ parentId: 'track-0', index: 1 }),
    )
    expect(editDoc.timeline).toMatchInlineSnapshot(`
        #  .123456789.12345678
        v [aaaaa■■bbbbb  ccccc]
      `)
    clipDrag.newStart = new Rational(0, 1)
    expect(clipDrag.result?.positions.get(clip.id)).toEqual(
      expect.objectContaining({ parentId: 'track-0', index: 0 }),
    )
    expect(editDoc.timeline).toMatchInlineSnapshot(`
        #  .123456789.12345678
        v [■■aaaaabbbbb  ccccc]
      `)
    clipDrag.end(withGenerateId)
    expect(doc.timeline).toMatchInlineSnapshot(`
        #  .123456789.12345678
        v [■■aaaaabbbbb  ccccc]
      `)

    clipDrag.start(clip)
    clipDrag.newStart = new Rational(4, 1)
    expect(clipDrag.result?.positions.get(clip.id)).toEqual(
      expect.objectContaining({ parentId: 'track-0', index: 2 }),
    )
    expect(editDoc.timeline).toMatchInlineSnapshot(`
        #  .123456789.123456789.
        v [  aaaaa■■bbbbb  ccccc]
      `)
    clipDrag.newStart = new Rational(7, 1)
    expect(clipDrag.result?.positions.get(clip.id)).toEqual(
      expect.objectContaining({ parentId: 'track-0', index: 2 }),
    )
    expect(editDoc.timeline).toMatchInlineSnapshot(`
        #  .123456789.123456789.
        v [  aaaaa■■bbbbb  ccccc]
      `)
    clipDrag.newStart = new Rational(8, 1)
    expect(clipDrag.result?.positions.get(clip.id)).toEqual(
      expect.objectContaining({ parentId: 'track-0', index: 3 }),
    )
    expect(editDoc.timeline).toMatchInlineSnapshot(`
        #  .123456789.12345678
        v [  aaaaabbbbb■■ccccc]
      `)
    clipDrag.newStart = new Rational(20, 1)
    expect(clipDrag.result?.positions.get(clip.id)).toEqual(
      expect.objectContaining({ parentId: 'track-0', index: 4 }),
    )
    expect(editDoc.timeline).toMatchInlineSnapshot(`
        #  .123456789.123456789.1
        v [  aaaaabbbbb  ccccc ■■]
      `)
  })
})

describe('linked, dual-track', () => {
  let clip: EditView.VideoClip

  beforeEach(() => {
    doc.importFromJson(
      docWithTracks(
        tracksFromString(`
#  0         10        20
#  .123456789.123456
v [aaaaabbbbbccccc■■]
a [xxxxxyyyyyzzzzz●●]`),
        { frameRate: 1 },
      ),
    )

    clip = editDoc.nodes.get<EditView.VideoClip>('■')
    doc.createLink({ id: 'link-0', nodes: ['■', '●'].map((id) => doc.nodes.get<EditView.AnyClip>(id)) })
  })

  test(`squeezes between and clips`, () => {
    clipDrag.start(clip)
    clipDrag.newStart = new Rational(5, 1)
    expect(editDoc.timeline).toMatchInlineSnapshot(`
        #  .123456789.123456
        v [aaaaa■■bbbbbccccc]
        a [xxxxx●●yyyyyzzzzz]
      `)
    clipDrag.end(withGenerateId)
    expect(editDoc.timeline).toMatchInlineSnapshot(`
        #  .123456789.123456
        v [aaaaa■■bbbbbccccc]
        a [xxxxx●●yyyyyzzzzz]
      `)

    clipDrag.start(clip)
    clipDrag.newStart = new Rational(20, 1)
    expect(editDoc.timeline).toMatchInlineSnapshot(`
        #  .123456789.123456789.1
        v [aaaaa  bbbbbccccc   ■■]
        a [xxxxx  yyyyyzzzzz   ●●]
      `)
    clipDrag.end(withGenerateId)
    expect(editDoc.timeline).toMatchInlineSnapshot(`
        #  .123456789.123456789.1
        v [aaaaa  bbbbbccccc   ■■]
        a [xxxxx  yyyyyzzzzz   ●●]
      `)
  })

  test(`maintains link offsets`, () => {
    for (let i = 0; i < clip.index; i++) {
      editDoc.nodes.get<EditView.AnyClip>('y').setGap('x', new Rational(2, 1))
      editDoc.nodes.get<EditView.AnyClip>('a').setGap('', new Rational(1, 1))
      editDoc.createLink({
        id: `link-${i}`,
        nodes: editDoc.timeline.children.map((track) => track.children[i]),
      })
    }
    expect(editDoc.timeline).toMatchInlineSnapshot(`
        #  .123456789.12345678
        v [ aaaaabbbbbccccc■■ ]
        a [xxxxx  yyyyyzzzzz●●]
      `)

    clipDrag.start(clip)
    clipDrag.newStart = new Rational(8, 1)
    expect(editDoc.timeline).toMatchInlineSnapshot(`
        #  .123456789.12345678
        v [ aaaaabbbbb■■ccccc ]
        a [xxxxx  yyyyy●●zzzzz]
      `)

    clipDrag.newStart = new Rational(5, 1)
    expect(editDoc.timeline).toMatchInlineSnapshot(`
        #  .123456789.12345678
        v [ aaaaa■■bbbbbccccc ]
        a [xxxxx  ●●yyyyyzzzzz]
      `)

    clipDrag.newStart = new Rational(1, 1)
    expect(editDoc.timeline).toMatchInlineSnapshot(`
        #  .123456789.123456789
        v [■■  aaaaabbbbbccccc ]
        a [ ●●xxxxx  yyyyyzzzzz]
      `)
    clipDrag.end(withGenerateId)
    expect(editDoc.timeline).toMatchInlineSnapshot(`
        #  .123456789.123456789
        v [■■  aaaaabbbbbccccc ]
        a [ ●●xxxxx  yyyyyzzzzz]
      `)
  })
})
