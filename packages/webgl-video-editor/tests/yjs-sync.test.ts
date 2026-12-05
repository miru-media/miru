import { afterEach, beforeEach, expect, test } from 'vitest'
import * as Y from 'yjs'

import type { Schema } from '#core'
import type { VideoClip } from '#nodes'
import { Rational } from 'shared/utils/math.ts'
import { initYmapFromJson, YjsSync, YTREE_YMAP_KEY } from 'webgl-video-editor/yjs'

import { makeAudioClip, makeTimeline, makeVideoClip, makeVideoTrack } from './utils.ts'

let ydoc: Y.Doc
let ydoc2: Y.Doc
let sync: YjsSync
let sync2: YjsSync

let disposables: DisposableStack

const clipInit = makeVideoClip({
  id: 'test-clip',
  name: 'test clip',
  mediaRef: { id: 'unknown', type: 'asset:media:av' },
  effects: [{ assetId: 'test-effect-asset', intensity: 1 }],
  transition: undefined,
})
const trackInit = makeVideoTrack('test-track', [clipInit])

const syncToSecondYdoc = () => Y.applyUpdate(ydoc2, Y.encodeStateAsUpdate(sync.ydoc))

beforeEach(() => {
  const stack = new DisposableStack()
  ydoc = new Y.Doc()
  ydoc2 = new Y.Doc()
  sync = stack.use(new YjsSync(ydoc))
  syncToSecondYdoc()
  sync2 = stack.use(new YjsSync(ydoc2))

  initYmapFromJson({
    root: ydoc,
    content: {
      resolution: { width: 1, height: 2 },
      frameRate: 60,
      assets: [],
      timeline: makeTimeline([trackInit]),
      links: [],
    },
  })

  stack.use({
    [Symbol.dispose]() {
      ydoc.destroy()
      ydoc2.destroy()
    },
  })

  disposables = stack.move()
})

afterEach(() => disposables.dispose())

test('creating a sync with empty YDoc initializes it', () => {
  // not using doc from beforeEach setup
  const ydoc = new Y.Doc()
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- using
  using _sync = new YjsSync(ydoc)

  expect(ydoc.getMap('settings').toJSON()).toEqual({
    frameRate: 24,
    resolution: { height: 1080, width: 1920 },
  })

  const ytreeMap = ydoc.getMap(YTREE_YMAP_KEY)
  expect([...ytreeMap.keys()].sort()).toEqual(['root', 'timeline'].sort())

  ydoc.destroy()
})

test('populates document from Yjs data', () => {
  using sync = new YjsSync(ydoc)

  expect(sync.doc.toJSON()).toEqual({
    resolution: { width: 1, height: 2 },
    frameRate: 60,
    assets: [],
    timeline: makeTimeline([trackInit]),
    links: [],
  } satisfies Schema.SerializedDocument)
})

test('syncs changes changes accross docs', () => {
  sync.doc.resolution = { width: 50, height: 100 }
  const clip = sync.doc.nodes.get<VideoClip>(clipInit.id)
  clip.duration = clip.duration.add(new Rational(1, 1))

  syncToSecondYdoc()
  expect(sync2.doc.nodes.get<VideoClip>(clip.id).duration.toJSON()).toEqual(new Rational(2, 1).toJSON())

  clip.delete()
  syncToSecondYdoc()
  expect(sync2.doc.nodes.has(clip.id)).toBe(false)
})

test('syncs node keyframe changes', () => {
  const clip = sync.doc.nodes.get<VideoClip>(clipInit.id)

  clip._toggleKeyframesAt(['rotate', 'translateX'], Rational.ZERO)

  syncToSecondYdoc()

  expect(sync2.doc.nodes.get(clip.id).toJSON().animations).toEqual({
    rotate: {
      keyframes: [{ value: 0, dt: { value: 0, rate: 1 }, easing: 'linear' }],
    },
    translateX: {
      keyframes: [{ value: 0, dt: { value: 0, rate: 1 }, easing: 'linear' }],
    },
  } satisfies Schema.Base['animations'])
})

test('syncs node links', () => {
  syncToSecondYdoc()

  const { doc } = sync
  const clip1 = doc.nodes.get<VideoClip>(clipInit.id)
  const clip2 = doc.createNode(makeAudioClip({ id: 'new-linked-audio-clip' }))

  doc.createLink({ id: 'link-1', nodes: [clip1, clip2] })

  syncToSecondYdoc()

  expect(sync2.doc.nodes.get<VideoClip>(clip1.id).linkedAudio?.id).toEqual(clip2.id)
})

test('disposes sync on YDoc destroy', () => {
  ydoc.destroy()
  expect(sync.isDisposed).toBe(true)
  expect(sync.doc.isDisposed).toBe(true)
})

test('disposes sync on doc dispose', () => {
  sync.doc.dispose()
  expect(sync.isDisposed).toBe(true)
  expect(ydoc.isDestroyed).toBe(false)
})

test(`disposing sync doesn't destroy YDoc`, () => {
  sync.dispose()

  expect(sync.isDisposed).toBe(true)
  expect(ydoc.isDestroyed).toBe(false)
})
