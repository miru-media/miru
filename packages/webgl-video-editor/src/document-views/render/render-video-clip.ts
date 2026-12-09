import * as Pixi from 'pixi.js'

import type * as pub from '#core'
import type { StringKeyof } from '#internal'

import { getClipTransformMatrix } from '../../utils.ts'

import { RenderClip } from './render-clip.ts'
import type { RenderDocument } from './render-document.ts'

export class RenderVideoClip extends RenderClip<pub.VideoClip> {
  pixiNode!: Pixi.Sprite

  constructor(renderView: RenderDocument, original: pub.VideoClip) {
    super(renderView, original)

    const sprite = this.pixiNode
    const { source } = sprite.texture
    sprite.texture.source.on('destroy', () => (source.resource as Partial<VideoFrame> | undefined)?.close?.())

    this._update([], { type: 'update', key: 'mediaRef', from: undefined })
  }

  _init(): void {
    this.pixiNode = new Pixi.Sprite({
      visible: false,
      texture: new Pixi.Texture(new Pixi.ImageSource({})),
    })
  }

  updateTransform(): void {
    this.pixiNode.setFromMatrix(getClipTransformMatrix(this, this.docView.applyVideoRotation))
    super.updateTransform(true)
  }

  /** @internal */
  _update(
    path: pub.NodeChangeEvent.Path<pub.VideoClip, StringKeyof<pub.VideoClip>>,
    action: pub.NodeChangeEvent.Action,
  ): void {
    super._update(path, action)

    if (this._updateSpatialVisualField(path, action)) return undefined
  }

  dispose(): void {
    const { texture } = this.pixiNode
    super.dispose()
    texture.destroy(true)

    this._scope.stop()
  }
}
