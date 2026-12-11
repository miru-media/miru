/* eslint-disable import/no-extraneous-dependencies -- dev tool */
import { join } from 'node:path'

import { createAppConfig } from '@nextcloud/vite-config'
import { extendViteConfig } from 'miru/config/base-vite-config.ts'
import _postcss from 'postcss'
import increaseSpecificity from 'postcss-scopify'

const postcss = _postcss([increaseSpecificity(':not(#\\#)')])

export default createAppConfig(
  {
    files: join(import.meta.dirname, 'src', 'files.ts'),
    'viewer-35': join(import.meta.dirname, 'src', 'viewer/viewer-35.ts'),
    'viewer-36': join(import.meta.dirname, 'src', 'viewer/viewer-36.ts'),
  },
  {
    assetsPrefix: '',
    createEmptyCSSEntryPoints: true,
    assetFileNames(chunkInfo) {
      if (/\.(?:png|jpe?g|svg|gif|tiff|bmp|ico|webp)$/iu.test(chunkInfo.names[0])) {
        return 'dist/assets/[name]-[hash][extname]'
      }
    },
    config: extendViteConfig(
      {
        plugins: [
          {
            name: 'app:increase-css-specificity',
            async generateBundle(_outputOptions, bundle) {
              for (const id in bundle) {
                if (!Object.hasOwn(bundle, id)) continue

                const item = bundle[id]

                if (item.type === 'asset' && item.fileName.endsWith('.css')) {
                  const { fileName } = item
                  // eslint-disable-next-line no-await-in-loop -- only sync plugins
                  const result = await postcss.process(item.source, { from: fileName, to: fileName })
                  item.source = result.css
                }
              }
            },
          },
        ],
      },
      { addVue: false },
    ),
  },
)
