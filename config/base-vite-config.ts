import { globSync } from 'node:fs'
import { resolve } from 'node:path'

import basicSsl from '@vitejs/plugin-basic-ssl'
import vue from '@vitejs/plugin-vue'
import glslOptimize from 'rollup-plugin-glsl-optimize'
import { presetIcons, presetTypography, presetWind3 } from 'unocss'
import unocss from 'unocss/vite'
import autoImport from 'unplugin-auto-import/vite'
import icons from 'unplugin-icons/vite'
import { defineConfig, mergeConfig, type UserConfig } from 'vite'
import analyzer from 'vite-bundle-analyzer'
import remoteAssets from 'vite-plugin-remote-assets'

import { autoImportOptions } from '../scripts/auto-import-options.js'
import { cssModuleHmr } from '../scripts/css-module-hmr.ts'
import { globImportFrag } from '../scripts/glob-import-frag.js'
import { ROOT } from '../scripts/utils.js'

const isProd = process.env.NODE_ENV === 'production'

export const extendViteConfig = (config: UserConfig, { addVue = true } = {}): UserConfig => {
  const baseConfig = defineConfig({
    logLevel: 'info',
    resolve: {
      alias: {
        'yjs-orderedtree': resolve(
          ROOT,
          globSync(
            'node_modules/.pnpm/yjs-orderedtree@https+++codeload.github.com+miru-media+yjs-orderedtree+tar.gz+9e56a0313_*',
            { cwd: ROOT },
          )[0],
          'node_modules/yjs-orderedtree/src/index.js',
        ),
      },
    },
    plugins: [
      cssModuleHmr(),
      autoImport(autoImportOptions),
      remoteAssets({
        // this is required to work with eleventy-vite-plugin
        assetsDir: resolve('node_modules', '.remote-assets'),
        awaitDownload: true,
        rules: [
          {
            match:
              /\b(?:https:\/\/(?:github\.com\/miru-media|upload\.wikimedia\.org|storage\.googleapis\.com\/mediapipe-models|commondatastorage\.googleapis\.com\/gtv-videos-bucket)\/.*?\.(?:webm|mp4|mp3|jpg|png|webp|hdr|gltf|glb|task))(?=[`'")\]])/giu,
          },
        ],
      }),
      icons({
        compiler: 'jsx',
        jsx: 'preact',
        defaultClass: 'miru-icon',
        iconCustomizer(collection, _icon, props) {
          props.role = 'presentation'
          if (collection === 'material-symbols') props.width = props.height = '1em'
        },
      }),
      unocss({
        presets: [
          presetWind3({ dark: { dark: '.theme-dark', light: '.theme-light' } }),
          presetIcons(),
          presetTypography(),
        ],
        content: {
          pipeline: {
            include: [/\.(?:vue|svelte|[jt]sx)(?:$|\?)/u],
            exclude: resolve(ROOT, 'website/_site'),
          },
          filesystem: [resolve(ROOT, 'website/**/*.{css,md,mdx,tsx,html,njk}')],
        },
        shortcuts: {
          'task-done': 'inline-block align-middle i-tabler-circle-check-filled text-#30a46c',
          'task-wip': 'inline-block align-middle i-tabler-progress-check text-#da8b17',
          'task-todo': 'inline-block align-middle i-tabler-circle-dashed opacity-50',
        },
        layers: {
          components: -1,
          default: 1,
          typeography: 2,
          utilities: 3,
          typedoc: 4,
        },
        outputToCssLayers: {
          allLayers: true,
        },
      }),
      globImportFrag(),
      glslOptimize({ optimize: isProd, compress: isProd, glslify: true }),
      !!process.env.BASIC_SSL && basicSsl(),
      !!process.env.BUNDLE_ANALYZER && analyzer({ openAnalyzer: false, analyzerPort: 5173 }),
      addVue &&
        vue({
          template: {
            compilerOptions: {
              isCustomElement: (tag) =>
                tag === 'media-trimmer' || tag.startsWith('media-editor') || tag.startsWith('webgl-effects-'),
            },
          },
        }),
    ],
    oxc: {
      jsx: { runtime: 'automatic', importSource: 'fine-jsx' },
    },
    define: {
      global: 'globalThis',
    },
    build: {
      // fully supports es6-module and fully supports webgl2
      // target: ['chrome61', 'firefox60', 'safari11'],
      minify: isProd,
      sourcemap: true,
    },
    assetsInclude: new RegExp(
      `\\.(?:${[
        // Tesnsor flow task file
        'task',
        // HDR textures
        'hdr',
        // glTF
        'gltf',
        'glb',

        // images
        'apng',
        'bmp',
        'png',
        'jpe?g',
        'jfif',
        'pjpeg',
        'pjp',
        'gif',
        'svg',
        'ico',
        'webp',
        'avif',
        'cur',
        'jxl',

        // media
        'mp4',
        'webm',
        'ogg',
        'mp3',
        'wav',
        'flac',
        'aac',
        'opus',
        'mov',
        'm4a',
        'vtt',

        // fonts
        'woff2?',
        'eot',
        'ttf',
        'otf',

        // other
        'webmanifest',
        'pdf',
        'txt',
      ].join('|')})(?:\\?.*)?$`,
      'iu',
    ),
  })

  return mergeConfig(baseConfig, config)
}
