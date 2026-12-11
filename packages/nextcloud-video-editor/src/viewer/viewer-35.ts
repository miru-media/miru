import 'pixi.js/unsafe-eval'

import type { File as NcFile } from '@nextcloud/files'
import { registerHandler } from '@nextcloud/viewer'

import { commonHandlerProps, createAndMountEditor } from './viewer-base.ts'

interface ComponentData {
  isUnmounted: boolean
  hostClassName: string
}

interface ComponentProps {
  fileid: string | number
  filename: string
  source: string
  file?: NcFile
}

interface Vue2Component {
  data: () => ComponentData
  props: string[]
  mounted: (this: Vue2ComponentInstance) => void
  beforeDestroy: (this: Vue2ComponentInstance) => void
  render: (this: Vue2ComponentInstance, h: (...args: unknown[]) => unknown) => unknown
}

interface Vue2Component {
  data: () => ComponentData
  props: string[]
  mounted: (this: Vue2ComponentInstance) => void
  beforeDestroy: (this: Vue2ComponentInstance) => void
  render: (this: Vue2ComponentInstance, h: (...args: unknown[]) => unknown) => unknown
}

interface Vue2ComponentInstance extends ComponentData, ComponentProps {
  stopRender?: () => void
  abort: AbortController
  $props: ComponentData & ComponentProps
  $el: HTMLDivElement
  $listeners: Partial<Record<string, (...args: unknown[]) => void>>
  $emit: (type: string, ...args: unknown[]) => void
}

const component: Vue2Component = {
  data() {
    return { isUnmounted: false, hostClassName: '', abort: new AbortController() }
  },
  props: ['fileid', 'filename', 'source'],
  mounted() {
    const isV36 = !!(this.$listeners['update:loaded'] && this.file)

    createAndMountEditor({
      element: this.$el,
      fileInfo: { id: this.fileid, path: this.filename, source: this.source },
      signal: this.abort.signal,
    })
      .then(({ hostClassName }) => {
        this.hostClassName = hostClassName

        this.$emit('update:loaded', true)
      })
      .catch((error: unknown) => {
        this.$emit(isV36 ? 'errored' : 'error', error)
      })
  },
  beforeDestroy() {
    this.abort.abort()
  },
  render(h) {
    return h('div', { class: this.hostClassName, style: 'width:100%;height:100%' })
  },
}

registerHandler({
  component,
  ...commonHandlerProps,
})
