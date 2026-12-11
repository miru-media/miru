import { AUDIO_MIME_TYPES, IMAGE_MIME_TYPES, VIDEO_MIME_TYPES } from 'webgl-video-editor'

declare const OC: { config: { version: string } }
export const NC_MAJOR_VERSION = parseInt(OC.config.version.replace(/\..*/u, ''), 10)

/** Defined by `@nextcloud/vite-config` */
declare const appName: string
export const APP_ID = appName

export const FILE_EXTENSION = 'miru'
export const MIME_TYPE = 'application/vnd.miru'

export const ASSET_MIMES = new Set([...VIDEO_MIME_TYPES, ...IMAGE_MIME_TYPES, ...AUDIO_MIME_TYPES])
