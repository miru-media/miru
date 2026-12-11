import type * as pub from '#core'
import type { ChildNodePosition, Schema } from '#core'
import type { KeyofUnion } from '#internal'

export class DocDisposeEvent extends Event {
  declare readonly type: 'doc:dispose'
  readonly doc: pub.Document

  constructor(doc: pub.Document)
  clone(doc: pub.Document)
}

export class SettingsUpdateEvent extends Event {
  readonly type: 'settings:update'
  readonly from: Partial<pub.Schema.DocumentSettings>

  constructor(from: Partial<pub.Schema.AnyNode>)
  clone(from?: Partial<pub.Schema.DocumentSettings>): this
}

export class NodeCreateEvent extends Event {
  readonly type: 'node:create'
  readonly node: pub.AnyNode

  constructor(node: pub.AnyNode)
  clone(node?: pub.AnyNode): this
}

export namespace NodeChangeEvent {
  export interface Insert {
    type: 'insert'
    index: number
  }
  export interface Update {
    type: 'update'
    key: string
    from: unknown
  }
  export interface Delete {
    type: 'delete'
    index: number
    item: unknown
  }

  export type Action = Insert | Update | Delete

  type Path<
    T extends object = object,
    K extends Extract<KeyofUnion<T>, string> = Extract<KeyofUnion<T>, string>,
  > = [] | [K, ...((string | number)[] | [])]
}

export class NodeChangeEvent<
  T extends object = any,
  K extends Extract<KeyofUnion<T>, string> = Extract<KeyofUnion<T>, string>,
  P extends NodeChangeEvent.Path<T, K> = NodeChangeEvent.Path<T, K>,
> extends Event {
  readonly type: 'node:change'
  readonly node: pub.AnyNode
  readonly path: P
  readonly action: NodeChangeEvent.Action

  constructor(node: pub.AnyNode, path: P, action: NodeChangeEvent.Action<P extends [] ? T : unknown>)
  clone(node?: pub.AnyNode, path?: NodeChangeEvent.Path<T, K>, action?: NodeChangeEvent.Action): this
}

export class NodeMoveEvent extends Event {
  readonly type: 'node:move'
  readonly node: pub.AnyNode
  readonly from: ChildNodePosition | undefined

  constructor(node: pub.AnyNode, from: ChildNodePosition | undefined)
  clone(node?: pub.AnyNode, from?: ChildNodePosition): this
}

export class NodeDeleteEvent extends Event {
  readonly type: 'node:delete'
  readonly node: pub.AnyNode
  readonly from: ChildNodePosition | undefined

  constructor(node: pub.AnyNode, from: pub.ChildNodePosition | undefined)
  clone(node?: pub.AnyNode, from?: pub.ChildNodePosition): this
}

export class AssetCreateEvent extends Event {
  readonly type: 'asset:create'
  readonly asset: pub.AnyAsset
  readonly source?: Blob | string
  readonly isBuiltIn?: boolean

  constructor(asset: pub.AnyAsset, source?: Blob | string, isBuiltIn?: boolean)
  clone(asset?: pub.AnyAsset, source?: Blob | string): this
}

export class AssetRefreshEvent extends Event {
  readonly type: 'asset:refresh'
  readonly asset: pub.MediaAsset

  constructor(asset: pub.MediaAsset)
  clone(asset?: pub.MediaAsset): this
}

export class AssetDeleteEvent extends Event {
  readonly type: 'asset:delete'
  readonly asset: pub.AnyAsset

  constructor(asset: pub.AnyAsset)
  clone(asset?: pub.AnyAsset): this
}

export class LinkCreateEvent extends Event {
  readonly type: 'link:create'
  readonly link: Schema.NodeLink

  constructor(link: Schema.NodeLink)
  clone(link?: Schema.NodeLink): this
}

export class LinkUpdateEvent extends LinkCreateEvent {
  readonly type: 'link:update'
  constructor(link: Schema.NodeLink, from: Schema.NodeLink['nodes'])
  clone(link?: Schema.NodeLink, from?: Schema.NodeLink['nodes']): this
}

export class LinkDeleteEvent extends LinkCreateEvent {
  readonly type: 'link:delete'
}

export class PlaybackPlayEvent extends Event {
  readonly type: 'playback:play'
}

export class PlaybackPauseEvent extends Event {
  readonly type: 'playback:pause'
}

export class PlaybackUpdateEvent extends Event {
  readonly type: 'playback:update'
}

export class PlaybackSeekEvent extends Event {
  readonly type: 'playback:seek'
}

export declare class CanvasEvent<
  T extends 'click' | 'pointerdown' | 'pointermove' | 'pointerup',
> extends Event {
  readonly type: `canvas:${T}`
  readonly canvasEventType: T
  readonly node?: pub.AnyVideoClip
  constructor(type: T, node: pub.AnyVideoClip | undefined)
  clone(node?: pub.VideoClip): this
}
