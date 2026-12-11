import { type Ref, ref, watch } from 'fine-jsx'
import * as Pixi from 'pixi.js'

import type * as pub from '#core'
import type { StringKeyof } from '#internal'

import { getClipTransformMatrix } from '../../utils.ts'

import { RenderClip } from './render-clip.ts'
import type { RenderDocument } from './render-document.ts'

export class RenderImageClip extends RenderClip<pub.ImageClip> {
  pixiNode!: Pixi.Sprite
  get isReady(): boolean {
    return super.isReady && !!this.img.value
  }

  img!: Ref<HTMLImageElement | undefined>

  constructor(renderView: RenderDocument, original: pub.ImageClip) {
    super(renderView, original)

    const { source } = this.pixiNode.texture
    source.on('destroy', () => (source.resource as Partial<ImageBitmap> | undefined)?.close?.())

    this._update([], { type: 'update', key: 'mediaRef', from: undefined })

    watch(
      [() => original.asset?.resourceUrl, () => original.asset?.isLoading === true],
      async ([resourceUrl, loading], _prev, onCleanup) => {
        if (loading) return

        let isStale = false as boolean
        onCleanup(() => (isStale = true))
        const { texture } = this.pixiNode

        if (resourceUrl === undefined) {
          this.img.value = undefined
        } else {
          const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const img = new Image()
            img.onload = () => resolve(img)
            img.onerror = reject
            img.src = resourceUrl
          })

          if (isStale || this.isDisposed) {
            img.removeAttribute('src')
            return
          }
          this.img.value = img

          texture.source.resource = this.img.value
          texture.source.update()
          texture.update()
        }
      },
    )
  }

  _init(): void {
    this.pixiNode = new Pixi.Sprite({
      visible: false,
      texture: new Pixi.Texture(new Pixi.ImageSource({})),
    })
    this.img = ref()
  }

  updateTransform(): void {
    this.pixiNode.setFromMatrix(getClipTransformMatrix(this, this.docView.applyVideoRotation))
    super.updateTransform(true)
  }

  /** @internal */
  _update(
    path: pub.NodeChangeEvent.Path<pub.ImageClip, StringKeyof<pub.ImageClip>>,
    action: pub.NodeChangeEvent.Action,
  ): void {
    super._update(path, action)
    this._updateSpatialVisualField(path, action)
  }
}
