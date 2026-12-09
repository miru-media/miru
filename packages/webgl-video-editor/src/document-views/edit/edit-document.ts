import { computed, createEffectScope, ref } from 'fine-jsx'

import type * as pub from '#core'
import type { Schema } from '#core'

import { DocumentView, type ViewType } from '../document-view.ts'
import { defineWrapperProps } from '../utils.ts'

import { ClipDragContext } from './clip-drag/clip-drag-context.ts'
import { ClipResizeContext } from './clip-resize-context.ts'
import { EditNodeLink } from './edit-node-link.ts'
import { EditClip, EditView } from './edit-nodes.ts'

export interface ViewTypeMap {
  timeline: EditView.Timeline
  'track:video': EditView.VideoTrack
  'track:audio': EditView.AudioTrack
  'clip:video': EditView.VideoClip
  'clip:audio': EditView.AudioClip
  'clip:image': EditView.ImageClip
  'clip:text': EditView.TextClip
}

/**
 * This {@link DocumentView} wraps the original document and timeline nodes, adding methods that let us edit
 * node properties and preview the changes without syncing or being interrupted by external changes to the
 * same prop.
 */
export class EditDocument extends DocumentView<ViewTypeMap> implements pub.Document {
  readonly fineJsxScope = createEffectScope()

  declare resolution: pub.Document['resolution']
  declare frameRate: pub.Document['frameRate']
  declare readonly currentTime: pub.Document['currentTime']
  declare readonly _currentFrameTime: pub.Document['_currentFrameTime']
  declare readonly timeline: pub.Document['timeline']
  declare readonly assets: pub.Document['assets']
  declare readonly isEmpty: pub.Document['isEmpty']
  /** @internal */
  declare readonly activeClipIsStalled: pub.Document['activeClipIsStalled']

  readonly #eventTarget = new EventTarget()
  readonly ownEvents = new WeakSet<Event>()

  readonly nodes = {
    get: <T extends pub.AnyNode>(id: string) =>
      this._getNode(this.doc.nodes.get(id)) as unknown as T & EditView<T>,
    set: () => {
      throw new Error('Unreachable?')
    },
    has: this.doc.nodes.has.bind(this.doc.nodes),
    delete: this.doc.nodes.delete.bind(this.doc.nodes),
    forEach: this.doc.nodes.forEach,
  }

  readonly #duration = computed(() =>
    Math.max(
      [
        ...[...this.clipDrag.linkedClips.values()].flatMap((dragged) => {
          const editClip = this._getNode(dragged)
          return [editClip, editClip.prev]
        }),
        ...this.timeline.children.map((track) => track.tail),
      ].reduce((max, clip) => Math.max(clip?.time.end ?? 0, max), 0),
      this.clipResize.docDuration.value,
    ),
  )
  get duration(): number {
    return this.#duration.value
  }

  readonly #links = ref(new Map<string, EditView.AnyNodeLink>())

  get links() {
    return this.#links.value
  }

  seekTo = this.doc.seekTo.bind(this.doc)
  _setCurrentTime = this.doc._setCurrentTime.bind(this.doc)
  importFromJson = this.doc.importFromJson.bind(this.doc)
  toJSON = this.doc.toJSON.bind(this.doc)
  emit = this.doc.emit.bind(this.doc)

  readonly clipDrag = new ClipDragContext()
  readonly clipResize = new ClipResizeContext()

  constructor(doc: pub.Document) {
    super(doc)

    const listenerOptions: AddEventListenerOptions = { signal: this._abort.signal }
    const onEventWithNode = this.#onEventWithNode.bind(this)
    const onEventWithLink = this.#onEventWithLink.bind(this)

    // must be before the delete listener is added in this._init()
    this.doc.on('node:delete', onEventWithNode, listenerOptions)

    this._init()
    ;(
      [
        'node:create',
        'node:move',
        'node:change',
        'canvas:pointerdown',
        'canvas:pointermove',
        'canvas:pointerup',
      ] satisfies (keyof pub.VideoEditorEvents)[]
    ).forEach((type) => void this.doc.on(type, onEventWithNode, listenerOptions))
    ;(['link:create', 'link:update', 'link:delete'] satisfies (keyof pub.VideoEditorEvents)[]).forEach(
      (type) => void this.doc.on(type, onEventWithLink, listenerOptions),
    )

    this.timeline = this._getNode(doc.timeline)
    doc.links.forEach(
      (init) => void this.links.set(init.id, new EditNodeLink(this, init) as EditView.AnyNodeLink),
    )
  }

  protected _createView<T extends pub.AnyNode>(original: T): ViewType<ViewTypeMap, T> {
    const view = original.isClip() ? new EditClip(this, original) : new EditView(this, original)
    const proxy = EditView.proxy(view)
    return proxy as unknown as ViewType<ViewTypeMap, T>
  }

  _getNode<T extends undefined>(original: T): T
  _getNode<T extends pub.AnyNode>(original: T): ViewType<ViewTypeMap, T>
  _getNode<T extends pub.AnyNode | undefined>(original: T): ViewType<ViewTypeMap, T>
  _getNode<T extends pub.AnyNode | undefined>(original: T): ViewType<ViewTypeMap, T> | undefined {
    return original?._is_edit_view
      ? (original as unknown as ViewType<ViewTypeMap, T>)
      : super._getNode(original)
  }

  createNode<T extends pub.Schema.AnyNode>(init: T): pub.NodesByType[T['type']] {
    const node = this.doc.createNode(init)
    return (this._createView(node) as typeof node | undefined) ?? node
  }

  #onEventWithNode(
    event: pub.VideoEditorEvents[Extract<keyof pub.VideoEditorEvents, `node:${string}` | `canvas:${string}`>],
  ) {
    const { node } = event
    const view = node && this._getNode(node)

    if (!view) {
      this.#eventTarget.dispatchEvent(event.clone())
      return
    }

    let newEvent

    switch (event.type) {
      case 'node:create':
        newEvent = event.clone(view)
        break
      case 'node:move':
        newEvent = event.clone(view, event.from)
        break
      case 'node:change': {
        const editProps = view._editedProps.value

        if (editProps && !view._isEnding) {
          const { path, action } = event
          let propKey: string | undefined

          if (path.length === 0 && action.type === 'update') propKey = action.key
          else if (event.path[0] === 'gap') propKey = 'gap'

          // ignore updates while editing
          if (propKey !== undefined && propKey in editProps) return
        }
        newEvent = event.clone(view)
        break
      }
      case 'node:delete':
        newEvent = event.clone(view)
        break
      default:
        newEvent = event.clone(view as any)
    }

    this.#eventTarget.dispatchEvent(newEvent)
  }

  createLink(init: pub.Schema.NodeLink): EditView.AnyNodeLink {
    this.doc.createLink(init)
    return this.links.get(init.id)!
  }

  updateLink(id: string, nodes: Schema.NodeLink['nodes']): void {
    this.doc.updateLink(id, nodes)
  }

  deleteLink(id: string): void {
    this.doc.deleteLink(id)
  }

  #onEventWithLink(event: pub.VideoEditorEvents[Extract<keyof pub.VideoEditorEvents, `link:${string}`>]) {
    const linkInit = event.link
    const { id } = linkInit

    let newEvent

    switch (event.type) {
      case 'link:create': {
        const link = new EditNodeLink(this, linkInit) as EditView.AnyNodeLink
        const map = (this.#links.value = new Map(this.links))
        map.set(id, link)

        newEvent = event.clone(link)
        break
      }
      case 'link:update': {
        const link = this.links.get(id)
        if (!link) return
        newEvent = event.clone(link)
        break
      }
      case 'link:delete': {
        const map = (this.#links.value = new Map(this.links))
        const link = map.get(id)
        if (!link) return

        newEvent = event.clone(link)
        link.dispose()
        map.delete(id)
        break
      }
    }

    this.#eventTarget.dispatchEvent(newEvent)
  }

  on<T extends Extract<keyof pub.VideoEditorEvents, string>>(
    type: T,
    listener: (event: pub.VideoEditorEvents[T]) => void,
    options_?: AddEventListenerOptions,
  ): () => void {
    const options: AddEventListenerOptions = { signal: this._abort.signal, ...options_ }

    if (type.startsWith('node:') || type.startsWith('canvas:')) {
      this.#eventTarget.addEventListener(type, listener, options)
      return () => this.#eventTarget.removeEventListener(type, listener, options)
    }

    return this.doc.on(type, listener, options)
  }

  _emit(event: pub.VideoEditorEvents[keyof pub.VideoEditorEvents]): void {
    this.#eventTarget.dispatchEvent(event)
  }

  dispose(): void {
    super.dispose()
    this.clipDrag.cancel()
    this.clipResize.cancel()
  }
}

defineWrapperProps(EditDocument, 'doc', [
  'resolution',
  'frameRate',
  'currentTime',
  '_currentFrameTime',
  'assets',
  'isEmpty',
  'activeClipIsStalled',
])
