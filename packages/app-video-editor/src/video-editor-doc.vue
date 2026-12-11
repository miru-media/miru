<script setup lang="ts">
import { useEventListener } from '@vueuse/core'
import { ref } from 'vue'

import de from 'shared/locales/de.json'
import en from 'shared/locales/en.json'
import type { VideoEditor, VideoEditorAssetStore, VideoEditorDocumentSync } from 'webgl-video-editor'
import VideoEditorUI from 'webgl-video-editor/vue'
import DocHeader from './video-editor-doc-header.vue'
import IntroModal from './info-modal.vue'
import { state } from './state.ts'
import { useEditorThumbnail } from './utils.ts'
import { onKeyDown } from './keyboard.ts'

const {
  sync,
  editor: editorProp,
  onUpdateThumbnail,
} = defineProps<{
  sync?: VideoEditorDocumentSync
  assets?: VideoEditorAssetStore
  editor?: VideoEditor
  onUpdateThumbnail?: (canvas: HTMLCanvasElement | OffscreenCanvas) => void
}>()

const editorRef = ref<VideoEditor>()

if (onUpdateThumbnail) useEditorThumbnail(() => editorRef.value?._editor, onUpdateThumbnail)

if (!import.meta.env.SSR) {
  // Keyboard shortcuts
  useEventListener(
    window,
    'keydown',
    onKeyDown.bind(null, () => editorRef.value),
  )
}

const _state = state
</script>

<template>
  <div class="video-editor-app">
    <VideoEditorUI
      ref="editorRef"
      :sync
      :assets
      :messages="{ en, de }"
      :editor="editorProp"
      :onClickHelp="() => (_state.showInfo = true)"
      class="video-editor theme-dark"
    >
      <template #header>
        <DocHeader v-if="editorRef" :editor="editorRef">
          <template #start><slot name="header-start"></slot></template>
          <template #middle><slot name="header-middle"></slot></template>
        </DocHeader>
      </template>
    </VideoEditorUI>
    <IntroModal />
  </div>
</template>
<style scoped>
.video-editor-app {
  --black: #000;
  --white: #fff;
  --gray: #252525;
  --red-dark: #e83757;
  --red: #ff5372;
  --red-light: #ff7a92;
  --purple-dark: #8f54f9;
  --purple: #a06efb;
  --purple-light: #ac7dff;
  --yellow-dark: #ead627;
  --yellow: #feea38;
  --yellow-light: #fff38b;
  --green-dark: #03b072;
  --green: #03ad70;
  --green-light: #1ed291;
  --black-1: rgb(0 0 0 / 10%);
  --black-2: rgb(0 0 0 / 30%);
  --black-3: rgb(0 0 0 / 60%);
  --white-1: rgb(255 255 255 / 10%);
  --white-2: rgb(255 255 255 / 30%);
  --white-3: rgb(255 255 255 / 60%);
  --primary-bg: #171717;
  --primary-bg-05: #17171788;

  --font-size-m: 0.865rem;
  --line-height-ui-m: revert;

  width: 100%;
  accent-color: #006aeb;
  color-scheme: dark;
}

.video-editor {
  /* WIP: move this somewhere else */
  height: 100dvh;
  height: 100%;
}

.demo-video-button {
  position: absolute;
  left: 1rem;
  display: flex;
  gap: 0.675rem;
  align-items: center;
  justify-content: center;
  min-width: var(--clip-height);
  height: var(--clip-height);
  padding: 0.675rem 0.875rem;
  color: var(--white-3);
  cursor: pointer;
  background-color: rgb(255 255 255 / 3%);
  border: dashed;
  border-color: rgb(255 255 255 / 12%);
  border-radius: 0.625rem;
  translate: var(--track-width);

  font-size: 14px;
  font-weight: 500;
  line-height: 17px;
}
</style>
