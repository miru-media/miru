import type * as pub from '#core'
import styles from '#index.module.css'

import { useEditor } from '../utils.js'

import { AssetDragClipIndicator } from './asset-drag-clip-indicator.jsx'
import { Clip } from './clip.jsx'

export const Track = ({ track }: { track: pub.AnyTrack; [index: string]: unknown }): JSX.Element => {
  const editor = useEditor()

  return (
    <div
      data-track-id={track.id}
      class={() => [
        styles.track,
        editor.getTrackForMedia({ video: true })?.id === track.id && styles.primary,
      ]}
      style={() => `--track-width: ${editor.secondsToPixels(track.duration.valueOf())}px;`}
    >
      <>
        {() => [
          ...track.children.map((node) => {
            const isSelected = (): boolean => editor.selection.linkedNodeIds.has(node.id)

            return <Clip {...{ editor, node, isSelected }} />
          }),
        ]}
      </>
      <>
        {() => {
          const { target } = editor.assetDrag
          return target?.before === false && target.trackId === track.id && <AssetDragClipIndicator />
        }}
      </>
      <>
        {() => {
          const { drag } = editor
          const { result } = drag
          if (!result) return

          const dragDelta = result.isValid ? result.startDelta.valueOf() : 0

          return (
            result.isValid ? drag._resultPositionsByParent.value : drag._originalParentsToDraggedClips.value
          )
            .get(track.id)
            ?.map((position) => {
              const clip = drag.linkedClips.get(position.id)

              return (
                clip && (
                  <div
                    class={styles.clipDragIndicator}
                    style={() => {
                      const left = clip.time.start + dragDelta
                      return `
                      --clip-box-left: ${editor.secondsToPixels(left)}px;
                      --clip-box-right: ${editor.secondsToPixels(left + clip.time.duration)}px;
                      --clip-color: var(--yellow);
                    `
                    }}
                  />
                )
              )
            })
        }}{' '}
      </>
    </div>
  )
}
