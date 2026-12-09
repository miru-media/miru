import * as Pixi from 'pixi.js'

import { NODE_FIELD_FLAGS } from '#constants'
import type * as pub from '#core'
import type { StringKeyof } from '#internal'
import type { Size } from 'shared/types'
import { useChangeCounter } from 'shared/utils/composables.ts'

import { RenderClip } from './render-clip.ts'
import type { RenderDocument } from './render-document.ts'

type TextClipStyleFieldKey =
  | 'content'
  | 'fontFamily'
  | 'fontSize'
  | 'fontWeight'
  | 'fontStyle'
  | 'align'
  | 'inlineSize'
  | 'fill'
  | 'stroke'

export class RenderTextClip extends RenderClip<pub.TextClip> {
  pixiNode!: Pixi.Text
  styleUpdated = useChangeCounter()

  constructor(renderView: RenderDocument, original: pub.TextClip) {
    super(renderView, original)

    const text = this.pixiNode
    text.text = this.original.content
    text.style = {
      fontFamily: original.fontFamily,
      fontSize: original.fontSize,
      fontWeight: original.fontWeight as any,
      fontStyle: original.fontStyle,
      align: original.align,
      wordWrapWidth: original.inlineSize,
      fill: original.fill,
      stroke: original.stroke,
      wordWrap: true,
    }
  }

  _init(): void {
    this.pixiNode = new Pixi.Text()
  }

  getSize(): Size {
    this.styleUpdated.track()

    return {
      width: this.original.inlineSize,
      height: Pixi.CanvasTextMetrics.measureText(this.original.content, this.pixiNode.style).height,
    }
  }

  onRendererUpdate(): void {
    const { original } = this

    for (const { 0: key, 1: animation } of original.animationMap.entries()) {
      if (animation.flags & NODE_FIELD_FLAGS.TextStyleProp && animation.canInterpolate())
        this.onUpdateTextField(key as TextClipStyleFieldKey)
    }

    super.onRendererUpdate()
  }

  updateTransform(): void {
    const { align } = this.original

    if (align === 'center' || align === 'right') {
      const measuredWidth = Pixi.CanvasTextMetrics.measureText(
        this.original.content,
        this.pixiNode.style,
      ).width
      const offset = (this.getSize().width - measuredWidth) / (align === 'center' ? 2 : 1)
      const matrix = new Pixi.Matrix().appendFrom(new Pixi.Matrix().translate(offset, 0), this.matrix.value)

      this.pixiNode.setFromMatrix(matrix)
      super.updateTransform(true)
    } else {
      super.updateTransform()
    }
  }

  onUpdateTextField(key: TextClipStyleFieldKey): void {
    const value: any = this.original[key]
    const { style } = this.pixiNode

    switch (key) {
      case 'content':
        this.pixiNode.text = this.original.content
        break
      case 'inlineSize':
        style.wordWrapWidth = value
        break
      case 'align':
        style.align = value
        break
      default:
        style[key] = value
    }

    this.styleUpdated.inc()
    this.transformUpdated.inc()
  }

  _update(
    path: pub.NodeChangeEvent.Path<pub.TextClip, StringKeyof<pub.TextClip>>,
    action: pub.NodeChangeEvent.Action,
  ): void {
    if (this._updateSpatialVisualField(path, action)) return

    if (path.length === 0 && action.type === 'update') {
      const { key } = action
      const field = this.original._fieldsByKey()[key]
      if (field && field.flags & NODE_FIELD_FLAGS.TextStyleProp)
        this.onUpdateTextField(key as TextClipStyleFieldKey)
    }
  }
}
