import { computed } from 'fine-jsx'

import {
  DEFAULT_FILL_COLOR,
  DEFAULT_FONT_FAMILY,
  FONT_FAMILIES,
  FONT_WEIGHT_BOLD,
  FONT_WEIGHT_NORMAL,
} from '#constants'
import type { AnyTrack } from '#core'
import styles from '#index.module.css'
import { Rational, useI18n } from 'shared/utils'

import { useEditor } from '../utils.ts'

const ALIGNMENTS = [
  { value: 'left', Icon: IconMsFormatAlignLeftRounded, labelKey: 'asset_bin_fonts_align_left' },
  { value: 'center', Icon: IconMsFormatAlignCenterRounded, labelKey: 'asset_bin_fonts_align_center' },
  { value: 'right', Icon: IconMsFormatAlignRightRounded, labelKey: 'asset_bin_fonts_align_right' },
] as const

export const Fonts = () => {
  const editor = useEditor()
  const { t } = useI18n()
  const textIsSelected = computed(() => editor.selection.nodes.some((node) => node.isTextClip()))

  const singleSelectedTextClip = computed(() => {
    const textClips = editor.selection.nodes.filter((node) => node.isTextClip())
    return textClips.length === 1 ? textClips[0] : undefined
  })

  const createClip = () => {
    try {
      let firstVideoTrack: AnyTrack | undefined
      let targetTrack: AnyTrack | undefined

      // use the first video valid track only if there are multiple video tracks in the timeline
      for (const track of editor.tracks) {
        if (track.isVideo()) {
          // TODO: allow mixing linked and unlinked clips
          if (firstVideoTrack && !track.link) {
            targetTrack = firstVideoTrack
            break
          } else firstVideoTrack = track
        }
      }
      // otherwise create and use a new track
      targetTrack ??= editor.addTrack('video')

      editor._transact(() => {
        const clip = editor.doc.createNode({
          id: editor.generateId(),
          type: 'clip:text',
          sourceStart: Rational.ZERO,
          duration: Rational.fromDecimal(3, editor.doc.frameRate),
          content: 'hello world',
          fontFamily: DEFAULT_FONT_FAMILY,
          fontSize: 96,
          inlineSize: editor.doc.resolution.width * (1 - 2 / 10),
          fill: '#ffffff',
          stroke: '#000000',
        })

        clip.move({ parentId: targetTrack.id, index: targetTrack.children.length })
        editor.selection.addNode(clip.id)
      })
    } catch {
      // eslint-disable-next-line no-alert -- TODO
      alert(t('error_cannot_create_clip'))
    }
  }

  const onTextContentChange = (event: InputEvent) => {
    const clip = singleSelectedTextClip.value
    if (!clip) return
    clip.content = (event.target as HTMLInputElement).value
  }

  const onFontFamilyChange = (event: InputEvent) => {
    const clip = singleSelectedTextClip.value
    if (!clip) return
    const { value } = event.target as HTMLSelectElement
    clip.fontFamily = value
  }

  const onFontSizeChange = (event: InputEvent) => {
    const clip = singleSelectedTextClip.value
    if (!clip) return
    const value = Number((event.target as HTMLInputElement).value)
    if (!Number.isFinite(value) || value <= 0) return
    clip.fontSize = value
  }

  const onFontWeightToggle = () => {
    const clip = singleSelectedTextClip.value
    if (!clip) return
    clip.fontWeight = clip.fontWeight >= FONT_WEIGHT_BOLD ? FONT_WEIGHT_NORMAL : FONT_WEIGHT_BOLD
  }

  const onFontstyleToggle = () => {
    const clip = singleSelectedTextClip.value
    if (!clip) return
    clip.fontStyle = clip.fontStyle === 'italic' ? 'normal' : 'italic'
  }

  const onTextAlignChange = (align: 'left' | 'center' | 'right') => {
    const clip = singleSelectedTextClip.value
    if (!clip) return
    clip.align = align
  }

  const onFillColorChange = (event: InputEvent) => {
    const clip = singleSelectedTextClip.value
    if (!clip) return
    const color = (event.target as HTMLInputElement).value
    editor._transact(() => {
      clip.fill = color
      clip.stroke = color
    })
  }

  return (
    <div class={styles.panelBody}>
      <button onClick={createClip} class={[styles.wideButton, styles.textBodyBold]}>
        <IconMsAddCircleOutlineRounded />
        <span>{t('asset_bin_fonts_add')}</span>
      </button>

      {() => {
        if (!textIsSelected.value) return

        const clip = singleSelectedTextClip.value
        const getFillColor = () => (clip ? (clip.fill ?? DEFAULT_FILL_COLOR) : '')

        return (
          <>
            {clip && (
              <div style="width:100%">
                <h3 class={styles.textBodyBold}>{t('fonts')}</h3>
                <textarea
                  value={() => clip.content}
                  onInput={onTextContentChange}
                  aria-label={t('asset_bin_fonts_content')}
                  placeholder={t('asset_bin_fonts_content')}
                  rows={1}
                  class={styles.panelInput}
                />
              </div>
            )}

            <h3 class={styles.textBodyBold}>{t('asset_bin_fonts_text_settings')}</h3>
            <select
              value={() => clip?.fontFamily ?? ''}
              onInput={onFontFamilyChange}
              aria-label={t('asset_bin_fonts_select_family')}
              class={styles.dropdownTrigger}
              style="width:100%"
            >
              {FONT_FAMILIES.map((family) => (
                <option value={family}>{family}</option>
              ))}
            </select>

            <div class={styles.inputRow}>
              <label class={[styles.numberInput, styles.asText]}>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={() => (clip ? String(clip.fontSize) : '')}
                  onInput={onFontSizeChange}
                  aria-label={t('asset_bin_fonts_size')}
                />
                <span class={styles.inputSuffix}>px</span>
              </label>
              <div class={[styles.controlGroup, styles.assetBinFontControlGroup]} role="group">
                <button
                  type="button"
                  onClick={onFontWeightToggle}
                  aria-label={t('asset_bin_fonts_bold')}
                  aria-pressed={() => clip?.fontWeight === FONT_WEIGHT_BOLD}
                >
                  <IconMsFormatBoldRounded />
                </button>
                <button
                  type="button"
                  onClick={onFontstyleToggle}
                  aria-label={t('asset_bin_fonts_italic')}
                  aria-pressed={() => clip?.fontStyle === 'italic'}
                >
                  <IconMsFormatItalicRounded />
                </button>
              </div>
            </div>

            <div class={styles.inputRow}>
              <div class={[styles.controlGroup, styles.assetBinFontControlGroup]} role="group">
                {ALIGNMENTS.map(({ value, Icon, labelKey }) => (
                  <button
                    type="button"
                    onClick={() => onTextAlignChange(value)}
                    class={() => clip?.align === value && styles.assetBinFontsStyleButtonActive}
                    aria-label={t(labelKey)}
                    aria-pressed={() => clip?.align === value}
                  >
                    <Icon />
                  </button>
                ))}
              </div>
            </div>

            <hr class={styles.panelDivider} />

            <div>
              <h3 class={styles.textBodyBold}>{t('asset_bin_fonts_color_settings')}</h3>
              <label class={styles.input}>
                <input
                  type="color"
                  colorspace="limited-srgb"
                  value={getFillColor}
                  onInput={onFillColorChange}
                  aria-label={t('asset_bin_fonts_color_settings')}
                  class={styles.srOnly}
                />
                <span style={() => `color:${getFillColor()}`}>&#11044;</span>
                <span style={() => (getFillColor().startsWith('#') ? 'text-transform:uppercase' : '')}>
                  {getFillColor}
                </span>
              </label>
            </div>
          </>
        )
      }}
    </div>
  )
}
