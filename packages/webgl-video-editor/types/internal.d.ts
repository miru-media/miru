import type { JSXElement } from 'fine-jsx/create-runtime'

import type { Schema } from '#core'

export interface SchemaTypes {
  track: Schema.AnyTrack
  clip: Schema.AnyClip
  'asset:media:av': Schema.MediaAsset
  'asset:effect:video': Schema.VideoEffectAsset
}

export interface MediaElementInfo {
  duration: number
  hasAudio: boolean
  width: number
  height: number
}

declare module './core' {
  export interface VideoEditor {
    /** @internal */
    _showStats?: boolean
  }
}

export type NonReadonly<T> = { -readonly [P in keyof T]: T[P] }
export type KeyofUnion<T> = T extends T ? keyof T : never
export type NonOverlappingUnion<T, U> = T & Pick<U, Exclude<keyof U, keyof T>>
export type Valueof<T> = T[KeyofUnion[T]]
export type StringKeyof<T> = Extract<keyof T, string>

export type AssetFileInfoOptions = Partial<Pick<Schema.MediaAsset, 'name' | 'uri' | 'thumbnailUri'>>

export interface GetMediaAssetInfo {
  (
    id: string,
    blob: Blob | File,
    options?: AssetFileInfoOptions & { size?: never; requestInit?: never },
  ): Promise<Schema.MediaAsset | Schema.ImageAsset>
  (
    id: string,
    url: string,
    options?: AssetFileInfoOptions & { size?: number; requestInit?: RequestInit },
  ): Promise<Schema.MediaAsset | Schema.ImageAsset>
  (
    id: string,
    stream: ReadableStream<Uint8Array<ArrayBuffer>>,
    options: AssetFileInfoOptions & { size: number; requestInit?: RequestInit },
  ): Promise<Schema.MediaAsset | Schema.ImageAsset>
  (
    id: string,
    // eslint-disable-next-line @typescript-eslint/unified-signatures -- false positive
    source: string | Blob | File | ReadableStream<Uint8Array<ArrayBuffer>>,
    options?: AssetFileInfoOptions & { size?: number; requestInit?: RequestInit },
  ): Promise<Schema.MediaAsset | Schema.ImageAsset>
}

export interface IVideoEditorUI {
  (props: {
    editor: VideoEditor
    children?: Record<string, Ref>
    i18n?: I18nOptions
    onClickHelp?: () => unknown
    importMediaFiles?: (bin: ImportMediaBin) => Promise<File[]>
  }): JSXElement
  __hostClassName__: string
}

export type ImportMediaBin = 'video' | 'audio'

export interface I18nOptions {
  messages: MaybeRefOrGetter<Record<string, Record<string, string>>>
  languages?: MaybeRefOrGetter<string[] | undefined>
  fallbackLanguage?: MaybeRefOrGetter<string>
}
