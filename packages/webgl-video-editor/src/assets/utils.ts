import type * as Mb from 'mediabunny'

import { CLIP_COLORS } from '#constants'
import type { AssetFileInfoOptions, GetMediaAssetInfo } from '#internal'
import type * as Schema from '#schema'
import {
  blobToDataUrl,
  canvasToDataUrl,
  fit,
  get2dContext,
  isBlobDataSource,
  loadAsyncImageSource,
  Rational,
  resizeImageSync,
  stringHashCode,
} from 'shared/utils/index.ts'
import { FileSignature } from 'shared/video/file-signature'

const ASSET_THUMBNAIL_SIZE = 320

const getAudioCoverArtDataUrl = async (input: Mb.Input): Promise<string | undefined> => {
  const tags = await input.getMetadataTags()
  const cover = tags.images?.find((img) => img.kind === 'coverFront') ?? tags.images?.[0]
  return cover && (await blobToDataUrl(new Blob([cover.data.slice().buffer], { type: cover.mimeType })))
}

const getVideoThumbnailDataUrl = async (videoTrack: Mb.InputVideoTrack): Promise<string | undefined> => {
  const { CanvasSink } = await import('mediabunny')
  const sink = new CanvasSink(videoTrack, {
    width: ASSET_THUMBNAIL_SIZE,
    height: ASSET_THUMBNAIL_SIZE,
    fit: 'cover',
    // Software decoding seems to be more reliable with some video files
    decoderOptions: { hardwareAcceleration: 'prefer-software' },
  })
  const wrappedCanvas = await sink.getCanvas(await videoTrack.getFirstTimestamp())
  if (!wrappedCanvas) return

  return await canvasToDataUrl(wrappedCanvas.canvas, { type: 'image/jpeg', quality: 0.7 })
}

/* eslint-disable  @typescript-eslint/no-magic-numbers -- file signature magic numbers */
const JPEG = new FileSignature('image/jpeg', 0, new Uint8Array([0xff, 0xd8, 0xff]))
const PNG = new FileSignature(
  'image/png',
  0,
  new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
)
/* eslint-enable  @typescript-eslint/no-magic-numbers */

export const getMediaAssetInfo: GetMediaAssetInfo = async (id, source, _options) => {
  const isStringSource = typeof source === 'string'
  const isBlobSource = isBlobDataSource(source)
  const name =
    _options?.name ??
    (isBlobSource
      ? 'name' in source
        ? source.name
        : undefined
      : isStringSource
        ? source.slice(source.lastIndexOf('/') + 1) || source
        : undefined)

  let size: number
  let stream

  const uri = isStringSource ? source : undefined

  if (isBlobSource) {
    ;({ size } = source)
    stream = source.stream()
  } else if (isStringSource) {
    try {
      const res = await fetch(source, _options?.requestInit)
      const { body } = res
      if (!res.ok || !body) throw new Error('Fetch failed')

      const contentLength = parseInt(res.headers.get('content-length') ?? '', 10)

      if (res.body && contentLength) {
        size = contentLength
        stream = res.body
      } else {
        const blob = await res.blob()
        ;({ size } = blob)
        stream = blob.stream()
      }
    } catch (error) {
      throw new Error(`[webgl-video-editor] Failed to fetch asset from "${source}".`, { cause: error })
    }
  } else {
    stream = source
    if (typeof _options?.size !== 'number' || !_options.size)
      throw new Error('Stream asset source must have options.size set')
    ;({ size } = _options)
  }

  const options = {
    name,
    thumbnailUri: _options?.thumbnailUri,
    size,
    uri: _options?.uri ?? uri,
  }

  const imageRes = await getImageInfo(id, stream, options)
  if (imageRes.asset) return imageRes.asset

  ;({ stream } = imageRes)

  return await getAvInfo(id, stream, options)
}

const getImageInfo = async (
  id: string,
  source: ReadableStream<Uint8Array<ArrayBuffer>>,
  options: AssetFileInfoOptions & { size: number },
) => {
  const [stream, streamForSignature] = source.tee()
  const reader = streamForSignature.getReader()
  const { value: fileBytes } = await reader.read()
  reader.cancel().catch(() => undefined)

  const imageType = fileBytes && [JPEG, PNG].find((sig) => sig.check(fileBytes))

  if (!imageType) return { asset: undefined, stream } as const

  const chunks: Uint8Array<ArrayBuffer>[] = []
  await stream.pipeTo(new WritableStream({ write: (chunk) => void chunks.push(chunk) }))
  const blob = new Blob(chunks)

  const { promise, close } = loadAsyncImageSource(blob, undefined, false)
  const image = await promise
  const { width, height } = image

  let { thumbnailUri } = options

  if (thumbnailUri === undefined) {
    const context = get2dContext()
    resizeImageSync(
      image,
      undefined,
      fit(image, { width: ASSET_THUMBNAIL_SIZE, height: ASSET_THUMBNAIL_SIZE }),
      context,
    )
    close()
    thumbnailUri = await canvasToDataUrl(context.canvas)
  }

  const asset: Schema.ImageAsset = {
    id,
    type: 'asset:media:image',
    mimeType: imageType.mimeType,
    name: options.name,
    size: options.size,
    video: {
      width,
      height,
      rotation: 0,
    },
    uri: options.uri,
    thumbnailUri,
  }

  return { asset, stream: undefined } as const
}

const getAvInfo = async (
  id: string,
  stream: ReadableStream<Uint8Array<ArrayBuffer>>,
  options: AssetFileInfoOptions & { size: number },
): Promise<Schema.MediaAsset> => {
  const { ReadableStreamSource, Input, ALL_FORMATS } = await import('mediabunny')
  const input = new Input({
    formats: ALL_FORMATS,
    source: new ReadableStreamSource(stream),
  })

  const [video, audio] = await Promise.all([input.getPrimaryVideoTrack(), input.getPrimaryAudioTrack()])
  const [videoCodec, audioCodec] = await Promise.all([video?.getCodec(), audio?.getCodec()])

  if (video && !videoCodec) throw new Error(`[webgl-video-editor] Couldn't get media video codec.`)
  if (audio && !audioCodec) throw new Error(`[webgl-audio-editor] Couldn't get media audio codec.`)

  const thumbnailUri =
    options.thumbnailUri ??
    (await (video ? getVideoThumbnailDataUrl(video) : getAudioCoverArtDataUrl(input)).catch(() => undefined))

  const _getRational = (timeResolution: number, value: number): Rational =>
    Rational.fromDecimal(value, timeResolution)
  const getVideoRational = video
    ? _getRational.bind(null, await video.getTimeResolution())
    : (undefined as never)
  const getAudioRational = audio
    ? _getRational.bind(null, await audio.getTimeResolution())
    : (undefined as never)

  return {
    id,
    type: 'asset:media:av',
    mimeType: await input.getMimeType(),
    name: options.name,
    color: CLIP_COLORS[Math.abs(stringHashCode(id)) % CLIP_COLORS.length],
    size: options.size,
    thumbnailUri,
    audio: audio
      ? {
          codec: audioCodec!,
          duration: getAudioRational(await audio.computeDuration()).toJSON(),
          numberOfChannels: await audio.getNumberOfChannels(),
          sampleRate: await audio.getSampleRate(),
          firstTimestamp: getAudioRational(await audio.getFirstTimestamp()).toJSON(),
        }
      : undefined,
    video: video
      ? {
          codec: videoCodec!,
          duration: getVideoRational(await video.computeDuration()).toJSON(),
          rotation: await video.getRotation(),
          width: await video.getCodedWidth(),
          height: await video.getCodedHeight(),
          frameRate: (await video.computePacketStats()).averagePacketRate,
          firstTimestamp: getVideoRational(await video.getFirstTimestamp()).toJSON(),
        }
      : undefined,
    duration: await input.computeDuration(),
    uri: options.uri,
  }
}
