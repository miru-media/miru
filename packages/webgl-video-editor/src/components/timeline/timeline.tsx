import '@interactjs/pointer-events'
import '@interactjs/actions/gesture'

import type { GestureEvent } from '@interactjs/actions/gesture/plugin'
import interact from '@interactjs/interact'
import { effect, type MaybeChild, type MaybeRefOrGetter, ref, toValue } from 'fine-jsx'

import { ACCEPT_AUDIO_FILE_TYPES, ACCEPT_VISUAL_FILE_TYPE } from '#constants'
import styles from '#index.module.css'
import type { InputEvent } from 'shared/types'
import { IS_LIKE_MAC } from 'shared/user-agent.ts'
import { useI18n } from 'shared/utils'
import { useScrubber } from 'shared/video/use-scrubber.ts'

import { useEditor } from '../utils.ts'

import { AssetDragClipIndicator } from './asset-drag-clip-indicator.jsx'
import { BoxSelection } from './box-selection.jsx'
import { Playhead } from './playhead.jsx'
import { Ruler } from './ruler.jsx'
import { Track } from './track.jsx'

const WHEEL_ZOOM_DELTA_MODE_SCALE: Record<number, number> = {
  0: 20,
  1: 80,
  2: 500,
}
const WHEEL_SCROLL_LINE = 20
const WHEEL_SCROLL_PAGE = 200

export const Timeline = ({
  children,
}: {
  children?: { empty?: MaybeRefOrGetter<MaybeChild>; tracks?: MaybeRefOrGetter<MaybeChild> }
}): JSX.Element => {
  const editor = useEditor()
  const { t } = useI18n()
  const scrollContainer = editor._timelineScroller
  const scrollOffset = ref(0)
  const { doc } = editor

  const timelineSize = editor._timelineSize
  const timelineOffset = editor._timelineOffset
  const header = ref<HTMLElement>()

  const scrubberContext = {
    pixelsPerSecond: () => 1 / editor.timelineZoom.secondsPerPixel,
    currentTime: () => editor.currentTime,
    mediaDuration: () => editor.doc.duration,
    offsetX: () => timelineOffset.value - scrollOffset.value,
    seekTo: editor.seekTo.bind(editor),
  }

  const filterSeekEvents = (event: MouseEvent) =>
    event.target === event.currentTarget ||
    !(event.target as HTMLElement).closest('[data-interactive-clip-id')

  useScrubber(
    scrubberContext,
    () =>
      editor.isMobileWorkspace ? undefined : editor.readonly ? editor._timelineContainer.value : header.value,
    undefined,
    filterSeekEvents,
  )

  const scrollIsClose = (): boolean =>
    Math.abs(scrollOffset.value - (scrollContainer.value?.scrollLeft ?? 0)) <
    editor.secondsToPixels(5 / doc.frameRate)

  effect(() => {
    if (!editor.isMobileWorkspace) {
      scrollOffset.value = scrollContainer.value?.scrollLeft ?? 0
      return
    }

    const scrollEl = scrollContainer.value
    const newScroll = editor.secondsToPixels(doc.currentTime)
    if (!scrollEl || scrollOffset.value === newScroll) return

    scrollEl.scrollLeft = newScroll
    scrollOffset.value = scrollEl.scrollLeft
  })

  const onScroll = (): void => {
    if (!editor.isMobileWorkspace) {
      scrollOffset.value = scrollContainer.value?.scrollLeft ?? 0
      return
    }

    const scrollEl = scrollContainer.value
    if (!scrollEl || scrollIsClose()) return

    editor.seekTo(editor.pixelsToSeconds((scrollOffset.value = scrollEl.scrollLeft)))
  }

  const changeSpp = (newValue: number, origin = 0): void => {
    const scroller = scrollContainer.value
    const prevScrollTime = editor.pixelsToSeconds((scroller?.scrollLeft ?? 0) + origin)
    editor.timelineZoom.secondsPerPixel = newValue

    if (scroller) {
      scrollOffset.value = scroller.scrollLeft = editor.secondsToPixels(prevScrollTime) - origin
    }
  }

  const onWheel = (event: WheelEvent): void => {
    const { deltaMode, deltaY } = event
    const scroller = scrollContainer.value
    if (!scroller) return

    if (IS_LIKE_MAC ? event.metaKey : event.ctrlKey) {
      changeSpp(
        editor.timelineZoom.secondsPerPixel +
          editor.pixelsToSeconds(deltaY) / WHEEL_ZOOM_DELTA_MODE_SCALE[deltaMode],
        event.clientX - scroller.getBoundingClientRect().left - timelineOffset.value,
      )
    } else {
      if (deltaMode === 0) return

      const scale = deltaMode === 1 ? WHEEL_SCROLL_LINE : WHEEL_SCROLL_PAGE
      let dx = event.deltaX * scale
      let dy = deltaY * scale

      if (event.shiftKey) [dx, dy] = [dy, dx]
      scroller.scrollLeft += dy
      scrollOffset.value = scroller.scrollLeft
      scroller.scrollTop += dx
    }

    event.preventDefault()
  }

  const onInputClipFile = async (event: InputEvent) => {
    const results = await Promise.allSettled(
      [...(event.target.files ?? [])].map(async (file) => {
        const asset = await editor.createMediaAsset(file)
        editor.addMediaClip(asset)
      }),
    )

    if (results.some((result) => result.status === 'rejected'))
      // eslint-disable-next-line no-alert -- TODO
      alert(t('error_cannot_play_type'))
  }

  const onPointerdownScroller = (event: Event): void => {
    const target = event.target as HTMLElement
    if (
      editor._timelineContainer.value?.contains(target) &&
      !target.closest('[data-clip-id]') &&
      !editor.hasModifierKey
    )
      editor.selection.clear()
  }

  effect((onCleanup) => {
    const gestureElement = scrollContainer.value
    if (!gestureElement) return

    const interactable = interact(gestureElement, {
      unique: true,
      gesture: {
        listeners: {
          move: (event: GestureEvent) => changeSpp(editor.timelineZoom.secondsPerPixel / (1 + event.ds)),
        },
      },
    }).on('tap', (event: PointerEvent) => {
      if (editor.isMobileWorkspace) return

      const x = event.clientX - gestureElement.getBoundingClientRect().left - scrubberContext.offsetX()
      editor.seekTo(editor.pixelsToSeconds(x))
    })

    onCleanup(interactable.unset.bind(interactable))
  })

  return (
    <div
      class={styles.timeline}
      style={() => `
          --timeline-width: ${timelineSize.value.width}px;
          --timeline-height: ${timelineSize.value.height}px;
          --timeline-padding-left: ${timelineOffset.value}px;
          --timeline-duration:${editor.secondsToPixels(Math.max(editor.resize.docDuration.value, doc.duration))}px;
          --timeline-current-time:${editor.secondsToPixels(editor.currentTime)}px;
          --clip-drag-offset-y: ${editor.drag._offsetY.value}px;`}
    >
      <div
        ref={scrollContainer}
        class={styles.timelineScroller}
        onScroll={onScroll}
        onPointerdown={onPointerdownScroller}
        onWheel={onWheel}
      >
        <div class={styles.timelineHeader} ref={header}>
          <Ruler {...{ scrollOffset, timelineOffset }} />
          {() => !editor.isMobileWorkspace && <Playhead />}
        </div>

        <div
          class={styles.trackList}
          ref={editor._timelineContainer}
          data-timeline-id={editor.doc.timeline.id}
        >
          {() =>
            doc.isEmpty && !editor.readonly ? (
              <>
                <div
                  style="position:absolute;inset:0;pointer-events:none"
                  data-before-track-id=""
                  data-end=""
                />
                <div class={styles.track}>
                  <label class={[styles.button, styles.trackButton]}>
                    <input
                      type="file"
                      class={styles.srOnly}
                      accept={`${ACCEPT_VISUAL_FILE_TYPE},${ACCEPT_AUDIO_FILE_TYPES}`}
                      multiple
                      onInput={(event: InputEvent) => onInputClipFile(event)}
                    />
                    <span class={styles.textBody}>{t('click_add_clip')}</span>
                  </label>
                </div>
                <div class={styles.track}>
                  <div class={styles.slot}>{toValue(children?.empty)}</div>
                </div>
              </>
            ) : (
              doc.timeline.children
                .map((track) =>
                  // hide linked audio tracks of video
                  import.meta.env.PROD && track.link && track.isAudio() ? null : (
                    <>
                      <div
                        data-before-track-id={track.id}
                        class={() => [
                          styles.clipDragTrackSpace,
                          editor.drag.targetTrack?.id === track.id &&
                            editor.drag.targetTrack.before &&
                            styles.active,
                        ]}
                      >
                        {() => {
                          const { target } = editor.assetDrag
                          return (
                            target?.before === true &&
                            target.beforeTrackId === track.id && <AssetDragClipIndicator />
                          )
                        }}
                      </div>
                      <Track track={track} />
                    </>
                  ),
                )
                // TODO: there's a bug in fine-jsx that causes this element to disappear if it's outside the array
                .concat([
                  <div
                    data-before-track-id=""
                    data-end=""
                    class={() => [
                      styles.clipDragTrackSpace,
                      editor.drag.isActive() &&
                        editor.drag.targetTrack?.id === undefined &&
                        editor.drag.targetTrack?.before &&
                        styles.active,
                    ]}
                  >
                    {() => {
                      const { target } = editor.assetDrag
                      return (
                        target?.before === true && target.beforeTrackId === '' && <AssetDragClipIndicator />
                      )
                    }}
                  </div>,
                ])
            )
          }
        </div>

        <BoxSelection />
      </div>

      {() => editor.isMobileWorkspace && <Playhead />}

      <>
        {() =>
          editor.assetDrag.asset &&
          !editor.assetDrag.timelineHasDrag && <div class={styles.timelineDropzoneIndicator} />
        }
      </>
    </div>
  )
}
