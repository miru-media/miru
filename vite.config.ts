import { resolve } from 'node:path'

import { extendViteConfig } from './config/base-vite-config.ts'
import { ROOT } from './scripts/utils.js'

export default extendViteConfig({
  test: {
    environment: 'happy-dom',
    setupFiles: [resolve(ROOT, 'packages/webgl-video-editor/tests/setup.ts')],
    coverage: {
      enabled: true,
      exclude: ['packages/shared/assets/**', '**/*.{css,svg,d.ts,glsl,frag,vert}'],
    },
  },
})
