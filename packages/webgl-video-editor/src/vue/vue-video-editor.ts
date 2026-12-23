import { createEffectScope } from 'fine-jsx'
import * as Vue from 'vue'

import type * as pub from '#core'

import { toVue } from '../document-views/vue/utils.ts'
import { VueDocument } from '../document-views/vue/vue-document.ts'
import { VideoEditor } from '../video-editor.ts'

import { VueSelection } from './selection.ts'

export class VueVideoEditor implements pub.VideoEditor {
  readonly #fineJsxScope = createEffectScope()
  readonly #ownsEditor: boolean

  /** @internal */
  _editor: VideoEditor
  doc: VueDocument
  readonly sync: pub.VideoEditor['sync']
  declare readonly readonly: pub.VideoEditor['readonly']
  readonly canvas: pub.VideoEditor['canvas']

  selection!: pub.VideoEditor['selection']
  effectRenderer!: pub.VideoEditor['effectRenderer']

  declare readonly _showStats: pub.VideoEditor['_showStats']
  declare readonly activeAssetBin: pub.VideoEditor['activeAssetBin']
  declare readonly currentTime: pub.VideoEditor['currentTime']
  declare readonly effects: pub.VideoEditor['effects']
  declare readonly exportProgress: pub.VideoEditor['exportProgress']
  declare readonly playback: pub.VideoEditor['playback']
  get tracks(): pub.VideoEditor['tracks'] {
    return this.doc.timeline.children
  }
  declare readonly viewportContainerSize: pub.VideoEditor['viewportContainerSize']
  declare readonly viewportSize: pub.VideoEditor['viewportSize']
  declare readonly canvasZoom: pub.VideoEditor['canvasZoom']
  declare readonly timelineZoom: pub.VideoEditor['timelineZoom']
  declare readonly isMobileWorkspace: pub.VideoEditor['isMobileWorkspace']

  declare secondsToPixels: pub.VideoEditor['secondsToPixels']
  declare pixelsToSeconds: pub.VideoEditor['pixelsToSeconds']
  declare seekTo: pub.VideoEditor['seekTo']
  declare addTrack: pub.VideoEditor['addTrack']
  declare replaceClipAsset: pub.VideoEditor['replaceClipAsset']
  declare createClipInitWithAsset: pub.VideoEditor['createClipInitWithAsset']
  declare createMediaAsset: pub.VideoEditor['createMediaAsset']
  declare action: pub.VideoEditor['action']
  declare importJson: pub.VideoEditor['importJson']
  declare export: pub.VideoEditor['export']
  declare generateId: pub.VideoEditor['generateId']
  declare getPartId: pub.VideoEditor['getPartId']

  constructor(options: { editor: pub.VideoEditor } | pub.VideoEditorOptions) {
    Vue.markRaw(this)

    if ('editor' in options && typeof options.editor === 'object') {
      this._editor = options.editor._editor
      this.#ownsEditor = false
    } else {
      this._editor = new VideoEditor(options as pub.VideoEditorOptions)
      this.#ownsEditor = true
    }

    const editor = this._editor
    const doc = (this.doc = editor.doc instanceof VueDocument ? editor.doc : new VueDocument(editor))
    const fineJsxScope = this.#fineJsxScope

    this.canvas = editor.canvas

    doc.vueScope.run(() => {
      this.effectRenderer = Vue.markRaw(editor.effectRenderer)
      this.selection = new VueSelection(doc, editor.selection)

      Vue.onScopeDispose(() => {
        if (fineJsxScope.active) fineJsxScope.stop()
      })

      fineJsxScope.run(() => {
        this.#defineReactive('readonly', () => editor.readonly)
        this.#defineReactive('currentTime', () => editor.currentTime)
        this.#defineReactive('effects', () => editor.effects)
        this.#defineReactive('exportProgress', () => editor.exportProgress)
        this.#defineReactive('viewportContainerSize', () => editor.viewportContainerSize)
        this.#defineReactive('viewportSize', () => editor.viewportSize)
        this.#defineReactive('isMobileWorkspace', () => editor.isMobileWorkspace)
        this.#defineReactive('canvasZoom', () => editor.canvasZoom)
        this.#defineReactive('timelineZoom', () => editor.timelineZoom)
        this.#defineReactive('playback', () => editor.playback)
        this.#defineReactive(
          '_showStats',
          () => editor._showStats,
          (value) => (this._editor._showStats = !!value),
        )
        this.#defineReactive(
          'activeAssetBin',
          () => editor.activeAssetBin,
          (value) => (editor.activeAssetBin = value),
        )
      })
    })
  }

  addMediaClip(asset: pub.MediaAsset): pub.AnyClip {
    return this.doc._getNode(this._editor.addMediaClip(asset))
  }

  splitClip(clip: pub.AnyClip, time: number): [pub.AnyClip, pub.AnyClip] | undefined {
    const newClips = this._editor.splitClip(clip, time)
    const docView = this.doc
    return newClips && [docView._getNode(newClips[0]), docView._getNode(newClips[1])]
  }

  #defineReactive<K extends keyof this>(
    key: K,
    getter: () => this[K],
    setter?: (newValue: this[K]) => unknown,
  ): void {
    const _ref = toVue(getter, setter)
    Object.defineProperty(this, key, { get: () => _ref.value, enumerable: true })
  }

  dispose(): void {
    this.#fineJsxScope.stop()
    this.selection.dispose()
    this.doc.dispose()
    if (this.#ownsEditor) this._editor.dispose()
    this._editor = this.doc = undefined as never
  }

  [Symbol.dispose](): void {
    this.dispose()
  }
}

for (const key of [
  'action',
  'addMediaClip',
  'addTrack',
  'createClipInitWithAsset',
  'createMediaAsset',
  'export',
  'generateId',
  'getPartId',
  'importJson',
  'pixelsToSeconds',
  'replaceClipAsset',
  'secondsToPixels',
  'seekTo',
  'splitClip',
] satisfies (keyof pub.VideoEditor)[])
  VueVideoEditor.prototype[key] = function (...args: any[]): any {
    const editor = this._editor
    return editor[key](
      // @ts-expect-error -- ts(2556)
      ...args,
    )
  }
