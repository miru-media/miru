import type { DragEvent } from '@interactjs/actions/drag/plugin'
import type { DropEvent } from '@interactjs/actions/drop/DropEvent'
import interact from '@interactjs/interact'
import type { PointerEvent as InteractPointerEvent } from '@interactjs/pointer-events/PointerEvent'
import { computed, createEffectScope, h, onScopeDispose, ref, render, watch } from 'fine-jsx'

import { DEFAULT_STILL_CLIP_DURATION_S } from '#constants'
import type * as pub from '#core'
import { useEventListener } from 'shared/utils/composables.ts'
import { clamp, Rational } from 'shared/utils/math.ts'

import { AssetDragCursor } from './asset-drag-cursor.jsx'
import { moveAndFillGaps } from './utils.ts'

import '@interactjs/auto-start'
import '@interactjs/auto-scroll'
import '@interactjs/pointer-events'

type Target =
  | {
      trackId: string
      index: number
      before: false
      time: number
      asset: pub.AnyAsset
      duration: number
      overlap: number
    }
  | {
      beforeTrackId: string
      index: number
      before: true
      time: number
      asset: pub.AnyAsset
      duration: number
    }

export class AssetDragContext {
  #editor: pub.VideoEditor
  readonly #scope = createEffectScope()

  readonly #assetId = ref<string>()
  readonly #asset = computed(() =>
    this.#assetId.value ? this.#editor.doc.assets.getAsset(this.#assetId.value) : undefined,
  )
  readonly #targetTrack = ref<{ id: string; before: boolean; left: number; top: number }>()
  readonly #dragOffsetPx = ref({ x: 0, y: 0 })
  readonly #dragCoords = ref({ x: 0, y: 0 })
  readonly #dragTime = computed(() => {
    const target = this.#targetTrack.value
    return target ? this.#editor.pixelsToSeconds(this.#dragOffsetPx.value.x) : 0
  })
  readonly #target = computed((): Target | undefined => {
    const { asset } = this
    const target = this.#targetTrack.value
    if (!asset || !target) return
    const track = this.#editor.doc.nodes.get(target.id) as pub.AnyTrack | undefined
    if (!track && !target.before) return

    const offsetS = this.#dragTime.value
    const foundIndex = target.before
      ? 0
      : track!.search((clip) => {
          const { start, duration } = clip.time
          return start + duration / 2 - offsetS
        })
    const index = foundIndex >= 0 ? foundIndex : -(foundIndex + 1) + 0
    const clipAtTarget = track?.children.at(index)
    const time = Math.max(
      0,
      target.before
        ? offsetS
        : clamp(
            offsetS,
            clipAtTarget ? (clipAtTarget.prev?.time.end ?? 0) : (track?.head?.time.end ?? 0),
            clipAtTarget?.time.start ?? Infinity,
          ),
    )
    const duration = asset.type === 'asset:media:av' ? asset.duration : DEFAULT_STILL_CLIP_DURATION_S
    const overlap = Math.max(0, time + duration - (clipAtTarget?.time.start ?? 0))

    return target.before
      ? { beforeTrackId: target.id, index, before: true, time, asset, duration }
      : { trackId: target.id, index, before: false, time, asset, duration, overlap }
  })
  cursorContainer = document.createElement('div')

  get asset(): pub.AnyAsset | undefined {
    return this.#asset.value
  }
  get dragCoords(): pub.Schema.Point {
    return this.#dragCoords.value
  }
  get dragOffset() {
    return this.#dragOffsetPx.value
  }
  get dragTime() {
    return this.#dragTime.value
  }
  get target() {
    return this.#target.value
  }

  readonly #lastPointerWasDragged = ref(false)

  readonly #activeDropzoneElement = ref<Element>()
  get timelineHasDrag(): boolean {
    return !!this.#activeDropzoneElement.value
  }

  #dragStartElement: HTMLElement | undefined

  constructor(editor: pub.VideoEditor) {
    this.#editor = editor

    interact.dynamicDrop(true)

    this.#scope.run(() => {
      watch(
        [editor._editor._workspaceContainer, editor._editor._timelineScroller],
        ([context, timelineScroller]) => {
          if (!context || !timelineScroller) return

          const draggable = interact('[data-asset-id]', { unique: true, context }).draggable({
            origin: context,
            manualStart: true,
            autoScroll: {
              container: timelineScroller,
            },
            listeners: {
              start: this.#onDragStart.bind(this),
              move: this.#onDragMove.bind(this),
              end: this.#onDragEnd.bind(this),
            },
            max: 1,
          })

          draggable.on('touchmove', (event: TouchEvent & { originalEvent: TouchEvent }) => {
            if (event.currentTarget === this.#dragStartElement) event.originalEvent.preventDefault()
          })

          draggable
            .on(['hold', 'move'], (event: InteractPointerEvent) => {
              const { interaction } = event

              if (
                !interaction.pointerIsDown ||
                interaction.interacting() ||
                !(event.pointerType === 'mouse' || event.type === 'hold')
              )
                return

              const currentTarget = event.currentTarget as HTMLElement
              const { cursorContainer } = this

              this.#dragStartElement = currentTarget
              cursorContainer.dataset.assetId = currentTarget.dataset.assetId ?? ''
              cursorContainer.setPointerCapture(event.pointerId)

              interaction.start({ name: 'drag' } as any, draggable, currentTarget)
            })
            .on('down', (event: InteractPointerEvent) => {
              if (event.pointerType === 'touch') event.preventDefault()
            })
            .on('contextmenu', (event: Event & { preventOriginalDefault: () => void }) => {
              event.preventOriginalDefault()
            })

          const timelineDropzone = interact('[data-timeline-id]', { unique: true, context }).dropzone({
            accept: '[data-asset-id]',
            overlap: 'pointer',
            listeners: {
              enter: (event: DropEvent) => (this.#activeDropzoneElement.value = event.target),
              leave: () => (this.#activeDropzoneElement.value = undefined),
              move: this.#onDropMove.bind(this),
              deactivate: this.#onDropDeactivate.bind(this),
            },
          })

          const trackDropzone = interact('[data-track-id],[data-before-track-id]', {
            unique: true,
            context,
          }).dropzone({
            accept: '[data-asset-id]',
            overlap: 'pointer',
            listeners: {
              enter: this.#onDragEnter.bind(this),
              leave: this.#onTrackDragLeave.bind(this),
              move: this.#onDropMove.bind(this),
              deactivate: this.#onDropDeactivate.bind(this),
              drop: this.#onDrop.bind(this),
            },
          })

          const stopCursorRender = render(h(AssetDragCursor, { assetDrag: this }), this.cursorContainer)

          onScopeDispose(() => {
            draggable.unset()
            timelineDropzone.unset()
            trackDropzone.unset()
            this.#onDragEnd()
            stopCursorRender()
          })
        },
      )

      useEventListener(
        window,
        'pointerdown',
        () => {
          this.#lastPointerWasDragged.value = false
        },
        { capture: true },
      )

      useEventListener(
        () => (this.#lastPointerWasDragged.value ? window : undefined),
        'click',
        (event) => {
          if (this.#lastPointerWasDragged.value) {
            event.preventDefault()
            event.stopImmediatePropagation()
          }
        },
        { capture: true },
      )
    })
  }

  #onDragStart(event: DragEvent): void {
    this.#lastPointerWasDragged.value = true

    const asset = this.#getAssetFromDragEvent(event)
    if (!asset) {
      event.interaction.end()
      return
    }

    this.#assetId.value = asset.id
    this.cursorContainer.setAttribute('data-active', '')
    this.#dragCoords.value = event.client
  }

  #onDragMove(event: DragEvent): void {
    this.#dragCoords.value = event.client
  }

  #onDragEnd(): void {
    // close asset mobile drawers
    this.#dragStartElement?.closest('dialog')?.close()

    this.#assetId.value = this.#activeDropzoneElement.value = this.#targetTrack.value = undefined
    this.cursorContainer.removeAttribute('data-active')
  }

  #onDragEnter(event: DropEvent): void {
    this.#activeDropzoneElement.value = event.target
  }
  #onTrackDragLeave(): void {
    this.#activeDropzoneElement.value = undefined
    this.#targetTrack.value = undefined
  }

  #onDropMove(event: DropEvent): void {
    const coords = event.dragEvent.client
    const editor = this.#editor._editor
    const timelineElement = editor._timelineContainer.value
    const trackElement = event.target.matches('[data-track-id],[data-before-track-id]')
      ? event.target
      : undefined
    const { left, top } = timelineElement?.getBoundingClientRect() ?? { left: 0, top: 0 }
    const targetTrack = this.#targetTrack

    this.#dragOffsetPx.value = { x: coords.x - left - editor._timelineOffset.value, y: coords.y - top }

    if (trackElement) {
      const { trackId, beforeTrackId } = trackElement.dataset
      const id = (trackId ?? '') || beforeTrackId

      const { asset } = this
      const track = id ? this.#editor.doc.nodes.get<pub.AnyTrack>(id) : undefined

      if (
        !track ||
        (asset &&
          (beforeTrackId ? true : track.isVideo() === asset.isVideo() || track.isAudio() === asset.isAudio()))
      ) {
        targetTrack.value = { id: id ?? '', before: !trackId, left, top }
      } else targetTrack.value = undefined
    } else {
      targetTrack.value = undefined
    }
  }

  #onDrop(): void {
    this.#editor._editor._transact(() => {
      const target = this.#target.value
      if (!target) return

      const { asset } = target
      if (asset.type !== 'asset:media:av' && asset.type !== 'asset:media:image') return

      const editor = this.#editor
      const { doc } = editor

      let track

      if (target.before) {
        const beforeTrack = doc.nodes.get(target.beforeTrackId) as pub.AnyTrack | undefined

        track = doc.createNode({
          id: editor.generateId(),
          type: asset.isVideo() ? 'track:video' : 'track:audio',
        })
        track.move({ parentId: doc.timeline.id, index: beforeTrack?.index ?? doc.timeline.count })

        // always create linked audio tracks for video tracks
        // TODO: reconsider when improving linking UX
        if (track.isVideo()) {
          const audioTrack = this.#createNodeAndLink(track, { id: editor.generateId(), type: 'track:audio' })
          audioTrack.move({ parentId: track.parent!.id, index: track.index + 1 })
        }
      } else {
        track = doc.nodes.get(target.trackId) as pub.AnyTrack | undefined
      }

      if (!track) return

      const clip = doc.createNode(editor.createClipInitWithAsset(asset, track.isVideo() ? 'video' : 'audio'))
      const newStart = Rational.fromDecimal(target.time, doc.frameRate)

      moveAndFillGaps(clip, { parentId: track.id, index: target.index }, newStart)

      // TODO: reconsider when improving linking UX
      if (asset.isVideo() && asset.isAudio()) {
        const audioTrack = track.link?.nodes.find((track) => track.isAudio())
        if (audioTrack) {
          const audioClip = this.#createNodeAndLink(clip, editor.createClipInitWithAsset(asset, 'audio'))

          moveAndFillGaps(audioClip, { parentId: audioTrack.id, index: target.index }, newStart)
        }
      }

      editor.selection.addNode(clip.id)
    })
  }

  #onDropDeactivate(event: DropEvent): void {
    if (event.target === this.#activeDropzoneElement.value) this.#activeDropzoneElement.value = undefined
  }

  #getAssetFromDragEvent(event: InteractPointerEvent | DragEvent): pub.AnyAsset | undefined {
    const { assetId } = (event.currentTarget as HTMLElement).dataset
    return assetId ? this.#editor.doc.assets.getAsset(assetId) : undefined
  }

  #createNodeAndLink<T extends pub.Linkable, U extends pub.Schema.Linkable>(node: T, init: U) {
    const { doc } = node
    const newNode = doc.createNode(init)
    doc.createLink({ id: this.#editor.generateId(), nodes: [node, newNode] })

    return newNode
  }

  dispose(): void {
    this.#scope.stop()
    this.#activeDropzoneElement.value = this.#targetTrack.value = undefined
    this.#editor = undefined as never
  }

  [Symbol.dispose](): void {
    this.dispose()
  }
}
