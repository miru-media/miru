import { type MaybeRef, toValue } from 'fine-jsx'

import styles from '#index.module.css'

import type { AssetDragContext } from './asset-drag-context.ts'

export const AssetDragCursor = ({ assetDrag }: { assetDrag: MaybeRef<AssetDragContext> }) => (
  <>
    {() => {
      const { asset } = toValue(assetDrag)
      if (!asset) return undefined

      return (
        <div
          class={styles.assetDragCursor}
          style={() => {
            const { dragCoords } = toValue(assetDrag)
            return `--asset-drag-x: ${dragCoords.x}px; --asset-drag-y: ${dragCoords.y}px`
          }}
        >
          {asset.thumbnailUri ? (
            <img src={asset.thumbnailUri} alt="" class={styles.assetDragThumbnail} />
          ) : asset.isVideo() ? (
            <IconMsPhotoOutlineRounded class={styles.assetDragThumbnail} />
          ) : asset.isAudio() ? (
            <IconMsMusicNoteRounded class={styles.assetDragThumbnail} />
          ) : null}
        </div>
      )
    }}
  </>
)
