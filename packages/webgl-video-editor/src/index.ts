import { VideoEditorElement } from './elements/video-editor-element.ts'

export type * as Schema from '#schema'

export * from './elements/index.ts'
export type * from '#core'
export * from './editor-actions.ts'

if (typeof customElements !== 'undefined' && 'define' in customElements) {
  customElements.define('video-editor', VideoEditorElement)
}

export { VideoEditor } from './video-editor.ts'
export { AssetStore, FileSystemAssetStore, HttpAssetLoader, getMediaAssetInfo } from '#assets'

export { VideoEditorUI } from './components/video-editor-ui.jsx'
