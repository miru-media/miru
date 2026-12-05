import { expect } from 'vitest'

import type * as pub from '#core'
import { Timeline } from '#nodes'
import { Rational } from 'shared/utils'

import { NodeView } from '../src/document-views/node-view.ts'

import { timelineToString } from './utils.ts'

expect.addSnapshotSerializer({
  serialize(val: pub.Timeline) {
    const { doc } = val
    const timelineDuration = Rational.fromDecimal(doc.duration, doc.frameRate).value
    return `#  ${''.padEnd(timelineDuration, '.123456789')}\n${timelineToString(doc.timeline)}`
  },
  test(val) {
    return (
      val != null &&
      (val instanceof Timeline ||
        (val instanceof NodeView &&
          (val as any).type === 'timeline' &&
          typeof (val as any).isTimeline === 'function' &&
          (val as unknown as pub.AnyNode).isTimeline()))
    )
  },
})
