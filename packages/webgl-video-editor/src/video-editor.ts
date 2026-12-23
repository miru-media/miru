import { computed, createEffectScope, onScopeDispose, ref, type Ref } from 'fine-jsx'
import { uid } from 'uid'
import { Renderer as EffectRenderer } from 'webgl-effects'

import { type AssetBin, DEFAULT_STILL_CLIP_DURATION_S, TIMELINE_OFFSET_DESKTOP_PX } from '#constants'
import type * as pub from '#core'
import type * as Schema from '#schema'
import type { Size } from 'shared/types'
import { IS_FIREFOX, IS_LIKE_MAC } from 'shared/user-agent.ts'
import { useElementSize, useFullscreen } from 'shared/utils/composables.ts'
import { getWebgl2Context } from 'shared/utils/images.ts'
import { Rational } from 'shared/utils/math'

import { AssetDragContext } from './components/asset-drag-context.ts'
import { useClipDragResize } from './components/interactions/clip-drag-resize.ts'
import { useTrackDropzone } from './components/interactions/track-dropzone.ts'
import { EditDocument } from './document-views/edit/edit-document.ts'
import { PlaybackDocument } from './document-views/playback/playback-document.ts'
import { RenderDocument } from './document-views/render/index.ts'
import { Document } from './document.ts'
import { EDITOR_SELECTION_ACTIONS_BY_ID } from './editor-actions.ts'
import type { NodeDeleteEvent } from './events.ts'
import { Selection } from './selection.ts'
import { TimelineZoom } from './utils.ts'

const MOBILE_SCREEN_CUTOFF_PX = 1000

const MODIFIER_PROP = IS_LIKE_MAC ? 'metaKey' : 'ctrlKey'
const MODIFIER_KEY = IS_LIKE_MAC ? 'Meta' : 'Control'

export class VideoEditor implements pub.VideoEditor {
  readonly #uid = uid()

  readonly doc: EditDocument
  readonly _editor = this
  readonly sync?: pub.VideoEditorDocumentSync
  readonly #readonly = ref(false)
  #stopInteractivity: (() => void) | undefined

  readonly selection: Selection
  readonly _timelineScroller = ref<HTMLElement>()
  readonly _scrollContainerSize = useElementSize(this._timelineScroller)
  readonly _timelineOffset = computed(() =>
    this.isMobileWorkspace ? this._scrollContainerSize.value.width / 2 : TIMELINE_OFFSET_DESKTOP_PX,
  )
  readonly _timelineContainer = ref<HTMLElement>()
  readonly _timelineSize = useElementSize(this._timelineContainer)
  readonly _viewportContainer = ref<HTMLElement>()
  readonly _viewportContainerSize = useElementSize(this._viewportContainer)
  readonly _fullscreen = useFullscreen(this._viewportContainer)
  readonly _viewportSize: Ref<Size>
  readonly _viewport = ref<HTMLElement>()
  readonly _workspaceContainer = ref<HTMLElement>()
  readonly _workspaceSize = useElementSize(this._workspaceContainer)
  readonly _zoom = computed(() => this.viewportSize.width / this.doc.resolution.width)

  readonly timelineZoom = new TimelineZoom(this._workspaceSize, () => this.doc)

  get readonly(): boolean {
    return this.#readonly.value
  }
  set readonly(value) {
    if (value !== this.#readonly.value) {
      if (value) {
        this.#stopInteractivity?.()
      } else this.#startInteractivity()
    }
    this.#readonly.value = value
  }

  get drag() {
    return this.doc.clipDrag
  }
  get resize() {
    return this.doc.clipResize
  }

  readonly #abort = new AbortController()
  readonly #hasModifierKey = ref(false)

  get hasModifierKey(): boolean {
    return this.#hasModifierKey.value
  }

  effectRenderer: EffectRenderer
  playback: PlaybackDocument

  canvas = document.createElement('canvas')
  isDisposed = false
  readonly #ownsDoc: boolean

  get isPaused(): boolean {
    return this.playback.isPaused
  }

  get currentTime(): number {
    return this.doc.currentTime
  }

  _isMobileWorkspace = computed(() => {
    const { width } = this._workspaceSize.value
    return width !== 0 && width < MOBILE_SCREEN_CUTOFF_PX
  })

  get isMobileWorkspace(): boolean {
    return this._isMobileWorkspace.value
  }

  readonly #effects = computed(
    () =>
      new Map(
        Array.from(this.doc.assets.values())
          .filter((asset) => asset.type === 'asset:effect:video')
          .map((effect) => [effect.id, effect]),
      ),
  )
  get effects(): Map<string, pub.VideoEffectAsset> {
    return this.#effects.value
  }

  readonly #showStats = ref(false)
  get _showStats(): boolean {
    return this.#showStats.value
  }
  set _showStats(value) {
    this.#showStats.value = value
  }

  readonly #activeAssetBin = ref<AssetBin>(null)
  get activeAssetBin(): AssetBin {
    return this.#activeAssetBin.value
  }
  set activeAssetBin(value: AssetBin) {
    this.#activeAssetBin.value = value
  }

  readonly #exportProgress = ref(-1)
  get exportProgress(): number {
    return this.#exportProgress.value
  }

  get tracks(): pub.AnyTrack[] {
    return this.doc.timeline.children
  }

  get viewportContainerSize(): Size {
    return this._viewportContainerSize.value
  }
  get viewportSize(): Size {
    return this._viewportSize.value
  }

  get canvasZoom(): number {
    return this._zoom.value
  }

  readonly assetDrag = new AssetDragContext(this)

  constructor(options: pub.VideoEditorOptions = {}) {
    const { sync, assets, readonly } = options
    const doc = new EditDocument(sync?.doc ?? new Document({ assets }))

    this.#ownsDoc = !sync
    this.doc = doc
    this.sync = sync
    if (readonly ?? false) this.readonly = true
    else this.#startInteractivity()

    this.selection = new Selection(doc)

    const renderView = new RenderDocument({
      doc,
      applyVideoRotation: IS_FIREFOX,
      gl: getWebgl2Context(this.canvas, { stencil: true }),
    })
    this.playback = new PlaybackDocument({ renderView })

    this.effectRenderer = new EffectRenderer({ gl: getWebgl2Context(document.createElement('canvas')) })

    this.doc.on('node:delete', (event: NodeDeleteEvent) => {
      const deletedId = event.node.id
      this.selection.removeNode(deletedId)
      this.selection.removeGap(deletedId)
    })

    this._viewportSize = useElementSize(this.canvas)

    {
      const { signal } = this.#abort
      window.addEventListener(
        'keydown',
        (event) => {
          if (event.key === MODIFIER_KEY || event[MODIFIER_PROP]) this.#hasModifierKey.value ||= true
        },
        { signal, capture: true },
      )
      window.addEventListener(
        'pointerdown',
        (event) => void (this.#hasModifierKey.value ||= event[MODIFIER_PROP]),
        { signal, capture: true },
      )
      window.addEventListener(
        'keyup',
        (event) => {
          if (event.key === MODIFIER_KEY || !event[MODIFIER_PROP]) this.#hasModifierKey.value &&= false
        },
        { signal, capture: true },
      )
      window.addEventListener('blur', () => void (this.#hasModifierKey.value = false), { signal })
    }
  }

  #startInteractivity(): void {
    const scope = createEffectScope()

    scope.run(() => {
      useClipDragResize(this)
      useTrackDropzone(this)

      const stopPointerDown = this.doc.on('canvas:pointerdown', this.#onCanvasPointerDown.bind(this))

      onScopeDispose(() => {
        stopPointerDown()
        this.selection.clear()
      })
    })

    this.#stopInteractivity = scope.stop.bind(scope)
  }

  #onCanvasPointerDown({ node }: pub.CanvasEvent<'pointerdown'>): void {
    const { selection } = this
    if (!this.hasModifierKey) selection.clear()
    if (node) selection.addNode(node.id)
  }

  generateId(): string {
    const { sync } = this
    return sync ? sync.generateId() : uid()
  }

  getPartId(part: string): string {
    return `${part}-${this.#uid}`
  }

  importJson(content: Schema.SerializedDocument): void {
    this.doc.importFromJson(content)
  }

  async createMediaAsset(source: string | Blob): Promise<pub.MediaAsset | pub.ImageAsset> {
    return await this.doc.assets.createMediaAsset(source)
  }

  createClipInitWithAsset(
    asset: pub.MediaAsset | pub.ImageAsset,
    trackType: 'audio' | 'video',
  ): Schema.AnyMediaClip | Schema.ImageClip {
    const { type } = asset
    const newClipDurationS = type === 'asset:media:av' ? asset.duration : DEFAULT_STILL_CLIP_DURATION_S

    return {
      id: this.generateId(),
      type: type === 'asset:media:image' ? 'clip:image' : `clip:${trackType}`,
      name: asset.name,
      color: asset.color,
      mediaRef: { id: asset.id, type: asset.type },
      sourceStart: Rational.fromDecimal(0, this.doc.frameRate),
      duration: Rational.fromDecimal(newClipDurationS, this.doc.frameRate),
    }
  }

  addMediaClip(asset: pub.MediaAsset | pub.ImageAsset, track_?: pub.AnyTrack): pub.AnyClip {
    return this._transact(() => {
      const track = track_ ?? this.getOrCreateTrackForMedia(asset)
      const init = this.createClipInitWithAsset(asset, track.isVideo() ? 'video' : 'audio')

      const clip = this.doc.createNode(init)
      clip.move({ parentId: track.id, index: track.children.length })

      // Create a linked audio clip for video clips
      // TODO: improve linking UX
      if ('audio' in asset && track.isVideo() && track.link) {
        const linkedAudioTrack = track.link.nodes.find((n) => n.type === 'track:audio')
        if (linkedAudioTrack) {
          const audioClip = this.doc.createNode({
            ...init,
            id: this.generateId(),
            type: 'clip:audio',
            mediaRef: asset.audio ? init.mediaRef : undefined,
          })
          audioClip.move({ parentId: linkedAudioTrack.id, index: track.children.length })
          this.doc.createLink({ id: this.generateId(), nodes: [clip, audioClip] })
        }
      }

      return clip
    })
  }

  replaceClipAsset(asset: pub.MediaAsset): void {
    this._transact(() => {
      this.selection.nodes.forEach((node) => {
        if (!node.isClip()) return

        node.duration = Rational.min(Rational.fromDecimal(asset.duration, node.duration.rate), node.duration)
        node.mediaRef = { id: asset.id, type: asset.type }
      })
    })
  }

  splitClip(clip: pub.AnyClip, time: number): [pub.AnyClip, pub.AnyClip] | undefined {
    if (!clip.parent) return

    const { parent, index: clipIndex, gap: startGap } = clip
    const clipTime = clip.timeRational
    const { frameRate } = this.doc
    const endGap = clip.next?.gap

    const splitTimeRational = Rational.fromDecimal(time, frameRate)

    if (clipTime.end.toRate(frameRate).subtract(splitTimeRational).value < 1) return

    const delta = splitTimeRational.subtract(clipTime.start.toRate(frameRate))

    if (delta.value < 1) return

    const clipJson = clip.toJSON()
    const startAnimations: Schema.AnyClip['animations'] = {}
    const endAnimations: Schema.AnyClip['animations'] = {}

    clip.animationMap.forEach((animation, key) => {
      const keyframeInits = clipJson.animations?.[key]?.keyframes ?? []
      const split = animation.splitAt(delta)
      if (!split) return

      const start = keyframeInits.slice(0, split.sliceToIndex)
      const end = keyframeInits.slice(split.sliceToIndex)
      startAnimations[key] = { keyframes: start }
      endAnimations[key] = { keyframes: end }

      const splitToInit = {
        ...keyframeInits[split.sliceTo ? split.sliceToIndex : split.sliceToIndex - 1],
        value: split.splitValue,
      }

      start.push({
        ...splitToInit,
        dt: delta.subtract(split.sliceTo?.prev?.time ?? Rational.ZERO),
      })
      if (end.at(0)) end[0].dt = split.sliceTo!.time.subtract(delta)

      if (!split.isOnKeyframe) {
        end.unshift({ ...splitToInit, dt: Rational.ZERO })
      }
    })

    const startClip = this.doc.createNode({
      ...clipJson,
      id: this.generateId(),
      transition: undefined,
      duration: delta,
      keyframes: startAnimations,
    })
    const endClip = this.doc.createNode({
      ...clipJson,
      id: this.generateId(),
      sourceStart: clipTime.source.add(delta),
      duration: clipTime.duration.subtract(delta),
      keyframes: endAnimations,
    })

    startClip.move({ parentId: parent.id, index: clipIndex })
    endClip.move({ parentId: parent.id, index: clipIndex + 1 })
    clip.delete()

    startClip.gap = startGap

    if (endClip.next && endGap) endClip.next.gap = endGap

    this.selection.clear()
    this.selection.addNode(startClip.id)
    this.selection.addNode(endClip.id)

    return [startClip, endClip]
  }

  getTrackForMedia(asset: {
    video?: boolean | (pub.MediaAsset | pub.ImageAsset)['video']
  }): pub.AnyTrack | undefined {
    const hasVideo = (asset.video ?? false) !== false

    // add to the last track of the correct type
    return [...this.tracks].reverse().find(
      (t) =>
        t.isVideo() === hasVideo &&
        // if the asset is video, the track must be linked to an audio track
        // TODO: consider relaxing this requirement when improving linking UX
        hasVideo === !!t.link,
    )
  }
  getOrCreateTrackForMedia(asset: {
    video?: (pub.MediaAsset | pub.ImageAsset)['video'] | boolean
  }): pub.AnyTrack {
    const found = this.getTrackForMedia(asset)
    if (found) return found

    const newTrack = this.addTrack((asset.video ?? false) === false ? 'audio' : 'video')

    // always create and linked audio tracks for video tracks
    // TODO: reconsider when improving linking UX
    if (newTrack.isVideo()) {
      const audioTrack = this.addTrack('audio')
      this.doc.createLink({ id: this.generateId(), nodes: [newTrack, audioTrack] })
    }

    return newTrack
  }

  addTrack(trackType: 'video' | 'audio'): pub.AnyTrack {
    const { doc } = this

    return this._transact(() => {
      const track = doc.createNode({ id: this.generateId(), type: `track:${trackType}` })
      track.move({ parentId: doc.timeline.id, index: track.isVideo() ? 0 : doc.timeline.count })
      return track
    })
  }

  play(): void {
    this.playback.play()
  }
  pause(): void {
    this.playback.pause()
  }
  seekTo(time: number): void {
    this.doc.seekTo(time)
  }

  _transact<T>(fn: () => T): T {
    return this.sync ? this.sync.transact(fn) : fn()
  }

  action(id: string) {
    this._transact(() => EDITOR_SELECTION_ACTIONS_BY_ID[id].exec(this))
  }

  secondsToPixels(time: number): number {
    return this.timelineZoom.secondsToPixels(time)
  }

  pixelsToSeconds(offset: number): number {
    return this.timelineZoom.pixelsToSeconds(offset)
  }

  async export(options?: { signal?: AbortSignal }): Promise<Blob> {
    const onProgress = (value: number): void => void (this.#exportProgress.value = value)

    this.playback.pause()
    onProgress(0)

    try {
      const { ExportDocument } = await import('./document-views/export/exporter-document.ts')
      const exporter = new ExportDocument({ doc: this.doc, renderOptions: this.playback.renderView })
      let result

      await this.playback
        .withoutRendering(async () => {
          const blob = await exporter.start({ onProgress, signal: options?.signal })
          result = blob
        })
        .finally(() => exporter.dispose())

      return result!
    } finally {
      onProgress(-1)
    }
  }

  dispose(): void {
    if (this.isDisposed) return
    this.isDisposed = true

    this.playback.renderView.dispose()
    this.playback.dispose()
    this.assetDrag.dispose()
    this.selection.dispose()
    this.#abort.abort()
    if (this.#ownsDoc) this.doc.dispose()
  }

  [Symbol.dispose](): void {
    this.dispose()
  }
}
