import '@interactjs/actions/drag'

import { IntervalTree } from '@flatten-js/interval-tree'
import type { DragEvent } from '@interactjs/actions/drag/plugin'
import interact from '@interactjs/interact'
import { effect, ref } from 'fine-jsx'

import type * as pub from '#core'
import styles from '#index.module.css'
import type { Point } from '#schema'
import { intervalsIntersect } from 'shared/utils/math.ts'

import { getNodeAtTargetPosition, useEditor } from '../utils.ts'

type Tlbr = [topLeftX: number, topLeftY: number, bottomRightX: number, bottomRightY: number]

const getClipInterval = (clip: pub.AnyClip): [number, number] => {
  const { start, end } = clip.time
  return [start, end]
}

const pointsToTlbr = (a: Point, b: Point): Tlbr => {
  const { x: ax, y: ay } = a
  const { x: bx, y: by } = b

  let x0, y0, x1, y1

  if (ax < bx) {
    x0 = ax
    x1 = bx
  } else {
    x0 = bx
    x1 = ax
  }
  if (ay < by) {
    y0 = ay
    y1 = by
  } else {
    y0 = by
    y1 = ay
  }

  return [x0, y0, x1, y1]
}

export const BoxSelection = () => {
  const editor = useEditor()

  const intervalTree = new IntervalTree<string>()
  const map = new Map<string, [number, number]>()

  const tlbr = ref<Tlbr>()

  const updateClip = (clip: pub.AnyClip) => {
    const key = clip.id
    const interval = getClipInterval(clip)
    const cached = map.get(key)

    if (cached) {
      if (cached[0] === interval[0] || cached[1] === interval[1]) return

      intervalTree.remove(cached, key)
    }

    if (clip.next) updateClip(clip.next)
    map.set(key, interval)
    intervalTree.insert(interval, key)
  }

  const updatePosition = (position: pub.ChildNodePosition | undefined) => {
    const prevSibling = position && getNodeAtTargetPosition<pub.AnyClip>(editor.doc.doc, position)
    if (prevSibling) updateClip(prevSibling)
  }

  editor.doc.doc.nodes.forEach((node) => node.isClip() && updateClip(node))

  editor.doc.doc.on('node:move', ({ node, from }) => {
    if (!node.isClip()) return

    updateClip(node)
    updatePosition(from)
  })

  editor.doc.on('node:update', ({ node, key }) => {
    if (!node.isClip() || !map.has(node.id) || key !== 'duration') return
    updateClip(node)
  })

  editor.doc.on('node:gap-update', ({ node }) => {
    if (!node.isClip() || !map.has(node.id)) return
    updateClip(node)
  })

  editor.doc.on('node:delete', ({ node, from }) => {
    if (!node.isClip()) return
    const key = node.id
    const cached = map.get(key)

    if (cached) {
      map.delete(key)
      intervalTree.remove(cached, key)
    }

    updatePosition(from)
  })

  effect((onCleanup) => {
    const container = editor._timelineContainer.value
    if (!container || editor.isMobileWorkspace) return

    let startPoint = { x: 0, y: 0 }

    const interactable = interact(container, {
      unique: true,
      drag: {
        origin: 'self',
        listeners: {
          start({ page: { x, y } }: DragEvent) {
            editor.selection.clear()
            startPoint = { x: x - editor._timelineOffset.value, y }
          },
          move({ page: { x, y } }: DragEvent) {
            const ns = (tlbr.value = pointsToTlbr(startPoint, { x: x - editor._timelineOffset.value, y }))
            const interval: [number, number] = [editor.pixelsToSeconds(ns[0]), editor.pixelsToSeconds(ns[2])]
            const toSelect = new Set(intervalTree.search(interval))
            const { selection, doc } = editor

            const containerTop = container.getBoundingClientRect().top
            const yInterval = [ns[1], ns[3]] as const

            const tracks = new Set<string | null | undefined>(
              [...(editor._timelineContainer.value?.querySelectorAll('[data-track-id]') ?? [])]
                .filter((element) => {
                  const rect = element.querySelector('[data-interactive-clip-id]')?.getBoundingClientRect()
                  return (
                    rect &&
                    intervalsIntersect([rect.top - containerTop, rect.bottom - containerTop], yInterval)
                  )
                })
                .map((element) => element.getAttribute('data-track-id')),
            )

            toSelect.forEach((id) => {
              if (!tracks.has(doc.nodes.get(id).parent?.id)) toSelect.delete(id)
            })

            selection.nodes.forEach((node) => {
              const { id } = node
              if (toSelect.has(id)) toSelect.delete(id)
              else selection.removeNode(id)
            })

            toSelect.forEach((id) => selection.addNode(id, false))
          },
          end() {
            tlbr.value = undefined
          },
        },
      },
    })

    onCleanup(() => {
      interactable.unset()
      tlbr.value = undefined
    })
  })

  return (
    <svg class={styles.boxSelection}>
      {() => {
        const ns = tlbr.value
        if (!ns) return

        return <rect x={ns[0]} y={ns[1]} width={ns[2] - ns[0] || 1} height={ns[3] - ns[1] || 1} />
      }}
    </svg>
  )
}
