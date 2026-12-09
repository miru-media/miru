import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import type * as pub from '#core'
import { Rational } from 'shared/utils/math.ts'

import { DocumentView } from '../src/document-views/document-view.ts'
import { EditDocument } from '../src/document-views/edit/edit-document.ts'
import type { EditView } from '../src/document-views/edit/edit-nodes.ts'
import { NodeView } from '../src/document-views/node-view.ts'
import { Document } from '../src/document.ts'
import * as events from '../src/events.ts'

import { docWithTracks } from './test-content.ts'
import { makeAudioClip, makeAudioTrack, makeAvAsset, makeVideoClip, makeVideoTrack } from './utils.ts'

class TestView extends NodeView<TestDocument, any> {
  _move = vi.fn()
  _update = vi.fn()
}

class TestDocument extends DocumentView<Record<string, TestView>> {
  _createView = vi.fn((original) => new TestView(this, original) as any)
  constructor(doc: pub.Document) {
    super(doc)
    this._init()
  }
}

let stack: DisposableStack
let doc: Document
let editDoc: EditDocument
let testDoc: TestDocument

let editClip1: EditView<pub.AudioClip> & pub.AudioClip
let editClip2: EditView<pub.VideoClip> & pub.VideoClip
let originalClip1: pub.AudioClip
let originalClip2: pub.VideoClip

const clipInit1 = makeAudioClip({ id: 'clip-1' })
const clipInit2 = makeAudioClip({ id: 'clip-2' })
const clipInit3 = makeVideoClip({ id: 'clip-3' })
const trackInit1 = makeAudioTrack('track-1', [clipInit1, clipInit2])
const trackInit2 = makeVideoTrack('track-2', [clipInit3])

const onDocUpdate = vi.fn()
const onDocMove = vi.fn()
const onDocDelete = vi.fn()
const onEditDocUpdate = vi.fn()
const onEditDocMove = vi.fn()
const onEditDocDelete = vi.fn()
const viewMarkerMatcher = expect.objectContaining({ _is_edit_view: true })

const clearMockListeners = () =>
  [
    onDocUpdate,
    onDocMove,
    onDocDelete,
    onEditDocUpdate,
    onEditDocUpdate,
    onEditDocMove,
    onEditDocDelete,
  ].forEach((fn) => fn.mockClear())

beforeEach(() => {
  stack = new DisposableStack()
  doc = stack.use(new Document({}))
  doc.on('node:change', onDocUpdate)
  doc.on('node:move', onDocMove)
  doc.on('node:delete', onDocDelete)
  doc.importFromJson(docWithTracks([trackInit1, trackInit2]))

  editDoc = stack.use(new EditDocument(doc))
  testDoc = stack.use(new TestDocument(editDoc))
  editDoc.on('node:change', onEditDocUpdate)
  editDoc.on('node:move', onEditDocMove)
  editDoc.on('node:delete', onEditDocDelete)

  editClip1 = editDoc.nodes.get(clipInit1.id)
  editClip2 = editDoc.nodes.get(clipInit2.id)
  originalClip1 = doc.nodes.get(clipInit1.id)
  originalClip2 = doc.nodes.get(clipInit2.id)

  clearMockListeners()
})

afterEach(() => {
  stack.dispose()
  clearMockListeners()
})

test('gets proxied nodes', () => {
  expect(editClip1._is_edit_view).toBe(true)
  expect(editClip2._is_edit_view).toBe(true)
  expect(editDoc.timeline._is_edit_view).toBe(true)
})

test('re-emits events from original doc with proxied nodes', () => {
  const listener = vi.fn()
  editDoc.on('node:create', listener)
  editDoc.on('node:change', listener)
  editDoc.on('node:delete', listener)

  editDoc.on('asset:create', listener)
  editDoc.on('canvas:pointerup', listener)
  editDoc.on('playback:seek', listener)

  const newClip = doc.createNode(makeVideoClip({ id: 'clip-new' }))
  newClip.duration = newClip.duration.add(new Rational(1, 1))
  newClip.delete()

  doc.emit(new events.AssetCreateEvent(makeAvAsset('x', 1) as any))
  doc.emit(new events.CanvasEvent('pointerup', originalClip2))
  doc.emit(new events.PlaybackSeekEvent())

  expect(listener).toHaveBeenNthCalledWith(
    1,
    expect.objectContaining({ type: 'node:create', node: viewMarkerMatcher }),
  )
  expect(listener).toHaveBeenNthCalledWith(
    2,
    expect.objectContaining({
      type: 'node:change',
      node: viewMarkerMatcher,
      path: [],
      action: { type: 'update', key: 'duration', from: new Rational(1, 1) },
    } satisfies Partial<pub.NodeChangeEvent>),
  )
  expect(listener).toHaveBeenNthCalledWith(
    3,
    expect.objectContaining({ type: 'node:delete', node: viewMarkerMatcher }),
  )
  expect(listener).toHaveBeenNthCalledWith(4, expect.objectContaining({ type: 'asset:create' }))
  expect(listener).toHaveBeenNthCalledWith(
    5,
    expect.objectContaining({ type: 'canvas:pointerup', node: viewMarkerMatcher }),
  )
  expect(listener).toHaveBeenNthCalledWith(6, expect.objectContaining({ type: 'playback:seek' }))
})

test('views on top of the edit document see the proxied nodes', () => {
  expect(testDoc._createView).toHaveBeenNthCalledWith(1, viewMarkerMatcher)
  expect(testDoc._createView).toHaveBeenNthCalledWith(2, viewMarkerMatcher)
  expect(testDoc._createView).toHaveBeenNthCalledWith(3, viewMarkerMatcher)
  expect(testDoc._createView).toHaveBeenNthCalledWith(4, viewMarkerMatcher)
  expect(testDoc._createView).toHaveBeenNthCalledWith(5, viewMarkerMatcher)
  expect(testDoc._createView).toHaveBeenNthCalledWith(6, viewMarkerMatcher)
  expect(testDoc._createView).toHaveBeenCalledTimes(6)
})

test('while editing, update events to original node are suppressed', () => {
  const editListener = vi.fn()
  editDoc.on('node:change', editListener)
  editClip1._startEditing(['duration'])
  originalClip1.duration = originalClip1.duration.add(new Rational(1, 1))
  expect(editListener).not.toHaveBeenCalled()
  expect(editClip1.duration).toEqual(new Rational(1, 1))
})

test('while editing, changes appear only on proxies', () => {
  editClip1._startEditing(['duration', 'name'])

  editClip1.duration = editClip1.duration.add(new Rational(1, 1))
  editClip1.name = 'new name'

  expect(onDocUpdate).not.toHaveBeenCalled()
  expect(onEditDocUpdate).toHaveBeenCalled()
  expect(onEditDocUpdate).toHaveBeenCalled()

  editClip2.duration = editClip2.duration.add(new Rational(10, 1))

  expect(originalClip1.toJSON()).toMatchObject({ duration: new Rational(1, 1), name: '' })
  expect(editClip1.toJSON()).toEqual({ ...clipInit1, duration: new Rational(2, 1), name: 'new name' })

  expect(originalClip2.toJSON()).toEqual({ ...clipInit2, duration: new Rational(11, 1) })
  expect(editClip2.toJSON()).toEqual({ ...clipInit2, duration: new Rational(11, 1) })

  expect(originalClip2.time).toEqual({ start: 1, source: 0, end: 12, duration: 11 })
  expect(editClip2.time).toEqual({ start: 2, source: 0, end: 13, duration: 11 })

  expect(originalClip2.presentationTime).toEqual({ start: 1, source: 0, end: 12, duration: 11 })
  expect(editClip2.presentationTime).toEqual({ start: 2, source: 0, end: 13, duration: 11 })
})

test('applying edits updates original doc', () => {
  editClip1._startEditing(['duration', 'name'])

  editClip1.duration = editClip1.duration.add(new Rational(1, 1))
  editClip1.name = 'new name'

  editClip2.duration = editClip2.duration.add(new Rational(10, 1))

  editClip1._applyEdits()

  expect(originalClip1).toMatchObject({ duration: new Rational(2, 1), name: 'new name' })
  expect(editClip1.toJSON()).toMatchObject({ duration: new Rational(2, 1), name: 'new name' })

  expect(onDocUpdate).toHaveBeenCalledWith(
    expect.objectContaining({
      path: [],
      action: { type: 'update', key: 'duration', from: new Rational(1, 1) },
    }),
  )

  expect(originalClip2.toJSON()).toMatchObject({ duration: new Rational(11, 1), name: '' })
})

test('dropping edits clears changes without updating original', () => {
  editClip1._startEditing(['duration', 'name'])

  editClip1.duration = editClip1.duration.add(new Rational(1, 1))
  editClip1.name = 'new name'
  editClip2.duration = editClip2.duration.add(new Rational(10, 1))

  editClip1._dropEdits()

  expect(originalClip1.toJSON()).toEqual(clipInit1)
  expect(editClip1.toJSON()).toEqual(clipInit1)

  expect(originalClip2).toMatchObject({ duration: new Rational(11, 1), name: '' })
  expect(editClip2.toJSON()).toMatchObject({ duration: new Rational(11, 1), name: '' })
})

test('deferred update events from original node are fired when dropping edits', () => {
  editClip1._startEditing(['name'])
  originalClip1.name = 'name on original'

  expect(onEditDocUpdate).not.toHaveBeenCalled()
  expect(onEditDocUpdate).not.toHaveBeenCalled()

  editClip1.name = 'name on edit'
  expect(onEditDocUpdate).toHaveBeenCalled()
  expect(onEditDocUpdate).toHaveBeenCalled()

  editClip1.duration = editClip1.duration.add(new Rational(10, 1))

  onEditDocUpdate.mockClear()
  onEditDocUpdate.mockClear()
  editClip1._dropEdits()

  expect(onEditDocUpdate).toHaveBeenCalledWith(
    expect.objectContaining({ action: { type: 'update', key: 'name', from: 'name on edit' } }),
  )
  expect(onEditDocUpdate).toHaveBeenCalledWith(
    expect.objectContaining({ action: { type: 'update', key: 'name', from: 'name on edit' } }),
  )
  expect(editClip1.name).toBe('name on original')
})
