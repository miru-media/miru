import { computed, ref } from 'fine-jsx'

import type { MediaAsset } from '#assets'
import styles from '#index.module.css'
import { Button } from 'shared/components/button'
import { useAsyncCallback, useI18n } from 'shared/utils'
import { formatTime } from 'shared/video/utils'

import { useEditor } from '../utils.ts'

export const AudioPreview = (props: { asset: MediaAsset; [index: string]: unknown }) => {
  const { asset, ...restProps } = props
  const editor = useEditor()
  const { t } = useI18n()
  const audioSrc: string = asset.resourceUrl || (asset.uri ?? '')

  const audioRef = ref<HTMLAudioElement>()
  const isPlaying = ref(false)

  const togglePlayback = async () => {
    if (!audioRef.value) return
    if (audioRef.value.paused) {
      isPlaying.value = true
      await Promise.resolve()
      await audioRef.value.play()
    } else {
      isPlaying.value = false
      audioRef.value.pause()
    }
  }

  const isAudioInUse = computed(() => {
    let activeClip = false
    editor.doc.nodes.forEach((node) => {
      if (!node.isMediaClip()) return
      if (node.mediaRef?.id === asset.id) activeClip = true
    })
    return activeClip
  })

  const [deleteAudio, isDeleting] = useAsyncCallback(async () => {
    if (isAudioInUse.value) return
    try {
      await editor.doc.assets.delete(asset.id)
    } catch {
      // eslint-disable-next-line no-alert -- TODO
      alert(t('error_cannot_delete_music'))
    }
  })

  const createClip = () => {
    try {
      const clip = editor.addMediaClip(asset)
      editor.selection.addNode(clip.id)
      editor.activeAssetBin = null
    } catch {
      // eslint-disable-next-line no-alert -- TODO
      alert(t('error_cannot_create_clip'))
    }
  }

  return (
    <div {...restProps} class={[restProps.class, styles.assetBinAudioAssetContainer]}>
      <div class={styles.assetBinAudioAssetHeader}>
        <div class={styles.assetBinAudioAssetMeta}>
          <button
            class={[styles.assetBinAudioThumbnailContainer, styles.assetBinSanitize]}
            aria-label={() => (isPlaying.value ? t('Pause') : t('Play'))}
            onClick={togglePlayback}
          >
            <div class={styles.assetBinAudioThumbnail} data-asset-drag-thumbnail>
              {asset.thumbnailUri && <img src={asset.thumbnailUri} alt={asset.name} draggable={false} />}
            </div>
            <div class={styles.assetBinAudioThumbnailOverlay}>
              {() => (isPlaying.value ? <IconMsPauseRounded /> : <IconMsPlayArrowRounded />)}
            </div>
          </button>
          <div class={styles.assetBinAudioText}>
            <span class={styles.textBody}>{asset.name}</span>
            <span>{() => formatTime(asset.duration, false)}</span>
          </div>
        </div>
        <div class={styles.assetBinAudioButtonContainer}>
          <Button
            onClick={deleteAudio}
            disabled={() => isAudioInUse.value}
            class={styles.assetBinDelete}
            label={() =>
              isAudioInUse.value ? t('asset_bin_delete_music_disabled') : t('asset_bin_delete_music')
            }
          >
            <IconMsDeleteOutlineRounded />
          </Button>
          <Button
            onClick={createClip}
            disabled={() => isDeleting.value}
            class={styles.assetBinCreateClip}
            label={t('asset_bin_music_create_clip')}
          >
            <IconMsAddCircleOutlineRounded />
          </Button>
        </div>
      </div>
      <audio
        ref={audioRef}
        src={audioSrc}
        style={() => (isPlaying.value ? '' : 'display:none')}
        class={styles.assetBinAudioPlayer}
        onEnded={() => (isPlaying.value = false)}
        onPause={(e: Event) => {
          if (!(e.target as HTMLAudioElement).seeking) {
            isPlaying.value = false
          }
        }}
        controls
        aria-label={asset.name}
      />
    </div>
  )
}
