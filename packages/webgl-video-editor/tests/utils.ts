import type * as pub from '#core'
import type { Schema } from '#core'
import type { Base } from '#schema'
import { Rational } from 'shared/utils'

const makeBase = <T extends Schema.AnyNode['type']>(
  id: string,
  type: T,
): Omit<Base, 'type'> & { type: T } => ({
  id,
  type,
  name: '',
  enabled: true,
  metadata: {},
})

export const makeTimeline = (children: Schema.SerializedTimeline['children']): Schema.SerializedTimeline => ({
  ...makeBase('timeline', 'timeline'),
  id: 'timeline',
  children,
})
export const makeVideoTrack = (
  id: string,
  children: Schema.SerializedVideoTrack['children'],
): Schema.AnySerializedTrack => ({
  ...makeBase(id, 'track:video'),
  children,
})
export const makeAudioTrack = (
  id: string,
  children: Schema.SerializedAudioTrack['children'],
): Schema.AnySerializedTrack => ({
  ...makeBase(id, 'track:audio'),
  children,
})

const makeBaseClip = <T extends Schema.AnyClip['type']>(id: string, type: T) => ({
  ...makeBase(id, type),
  sourceStart: { value: 0, rate: 1 },
  duration: { value: 1, rate: 1 },
})

export const makeVideoClip = (
  init: Partial<Omit<Schema.SerializedVideoClip, 'id' | 'type'>> & {
    id: string
  },
): Schema.SerializedVideoClip => ({
  ...makeBaseClip(init.id, 'clip:video'),
  ...init,
})

export const makeAudioClip = (
  init: Partial<Omit<Schema.SerializedAudioClip, 'id' | 'type'>> & {
    id: string
  },
): Schema.SerializedAudioClip => ({
  ...makeBaseClip(init.id, 'clip:audio'),
  ...init,
})

export const makeTextClip = (
  init: Partial<Omit<Schema.SerializedTextClip, 'id' | 'type'>> & {
    id: string
  },
): Schema.SerializedTextClip => ({
  ...makeBaseClip(init.id, 'clip:text'),
  content: 'text content',
  fontFamily: 'monospace',
  fontSize: 16,
  inlineSize: 512,
  ...init,
})

export const makeLink = (id: string, nodes: Schema.NodeLink['nodes']) => ({
  id,
  nodes: nodes.map(({ id, type }) => ({ id, type })),
})

export const makeAvAsset = (id: string, duration: number, uri?: string): Schema.MediaAsset => ({
  id,
  type: 'asset:media:av',
  mimeType: 'video/mp4',
  name: id,
  size: 1,
  duration,
  audio: {
    codec: 'aac',
    duration: { value: duration, rate: 1 },
    numberOfChannels: 2,
    sampleRate: 48000,
    firstTimestamp: { value: 0, rate: 1 },
  },
  video: {
    codec: 'avc',
    duration: { value: duration, rate: 1 },
    rotation: 0,
    width: 1920,
    height: 1080,
    frameRate: 25,
    firstTimestamp: { value: 0, rate: 1 },
  },
  uri,
})

export const tracksFromString = (str: string, { rate = 1 } = {}) => {
  const lines = str.trim().split('\n')

  const tracks = lines
    .filter((line) => !line.startsWith('#'))
    .map((s, i) => {
      const { type, content } = /(?<type>v|a)\s*\[(?<content>[^]*)\]/u.exec(s)!.groups!
      const track = (type === 'v' ? makeVideoTrack : makeAudioTrack)(`track-${i}`, [])

      let curClip: Schema.AnyClip | undefined
      let prevGap = 0

      for (const char of content) {
        if (char === ' ') {
          curClip = undefined
          prevGap += 1
          continue
        }

        if (curClip?.id !== char) {
          curClip = (type === 'v' ? makeVideoClip : makeAudioClip)({
            id: char,
            duration: { value: 0, rate },
            gap: prevGap ? { value: prevGap, rate } : undefined,
          })
          prevGap = 0
          track.children.push(curClip as any)
        }

        curClip.duration.value += 1
      }

      return track
    })

  return tracks
}

export const timelineToString = (timeline: pub.Timeline) => {
  const { frameRate, duration } = timeline.doc
  const toDocRateValue = (rational: pub.Rational) => rational.toRate(frameRate).value
  const timelineDuration = toDocRateValue(new Rational(duration, 1))

  return timeline.children
    .map((track) => {
      const clips: string[] = new Array(timelineDuration).fill(' ')
      track.children.forEach((clip) => {
        const start = toDocRateValue(clip.timeRational.start)
        const end = toDocRateValue(clip.timeRational.end)
        for (let i = start; i < end; i++) clips[i] = clip.id
      })

      return `${track.isVideo() ? 'v' : 'a'} [${[...clips].map((id) => id || ' ').join('')}]`
    })
    .join('\n')
}
