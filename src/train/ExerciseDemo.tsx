import { useEffect, useRef, useState } from 'react'
import { FRONT_CENTER, jointsAt, type Demo, type Joints, type Point } from './demoFigure.ts'

const VIEW_BOX = '0 -32 220 190'
const FLOOR = 150
const HEAD_RADIUS = 10
const SECONDS_PER_REP = 3.2

/** How far through the move (0 to 1) a moment is: slow at each end, then back again. */
function amountAt(milliseconds: number): number {
  return (1 - Math.cos((milliseconds / 1000 / SECONDS_PER_REP) * 2 * Math.PI)) / 2
}

const round = (value: number) => Math.round(value * 10) / 10
const pathOf = (points: Point[]) =>
  points.map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${round(x)} ${round(y)}`).join(' ')
const mirrored = ([x, y]: Point): Point => [2 * FRONT_CENTER - x, y]

type Part = { className: string; path: (joints: Joints) => string }

function circlePath([x, y]: Point, radius: number): string {
  return `M${round(x - radius)} ${round(y)} a${radius} ${radius} 0 1 0 ${radius * 2} 0 a${radius} ${radius} 0 1 0 ${-radius * 2} 0`
}

/** A dumbbell: a short bar with a head at each end. */
function dumbbellPath([x, y]: Point): string {
  return `${pathOf([
    [x - 9, y],
    [x + 9, y],
  ])} ${pathOf([
    [x - 9, y - 5],
    [x - 9, y + 5],
  ])} ${pathOf([
    [x + 9, y - 5],
    [x + 9, y + 5],
  ])}`
}

/** The parts of the picture that move, back to front. */
function movingParts(demo: Demo): Part[] {
  const front = demo.view === 'front'
  const parts: Part[] = []
  // A front view draws each limb twice, once on each side.
  const bothArms = front && !demo.stillArm
  const add = (
    className: string,
    points: (joints: Joints) => Point[],
    onBothSides: boolean = front,
  ) => {
    parts.push({ className, path: (joints) => pathOf(points(joints)) })
    if (onBothSides)
      parts.push({ className, path: (joints) => pathOf(points(joints).map(mirrored)) })
  }

  if (demo.cable) {
    const from = demo.cable
    add('demo-cable', (joints) => [from, joints.hand], bothArms)
  }
  if (demo.lever) {
    const from = demo.lever
    add('demo-scenery', (joints) => [from, joints.hand], bothArms)
  }
  if (demo.stillArm)
    parts.push({
      className: front ? 'demo-limb demo-arm' : 'demo-limb demo-far-arm',
      path: ({ shoulder, stillElbow, stillHand }) => {
        const points = [shoulder, stillElbow ?? shoulder, stillHand ?? shoulder]
        return pathOf(front ? points.map(mirrored) : points)
      },
    })
  if (demo.footPlate)
    parts.push({
      className: 'demo-scenery',
      path: ({ ankle, toe }) => {
        const foot: Point = [toe[0] - ankle[0], toe[1] - ankle[1]]
        // Beside the foot, on the side away from the leg.
        const beside: Point = [ankle[0] - foot[1] * 0.6, ankle[1] + foot[0] * 0.6]
        return pathOf([
          [beside[0] - foot[0], beside[1] - foot[1]],
          [beside[0] + foot[0] * 2, beside[1] + foot[1] * 2],
        ])
      },
    })
  if (demo.start.backLeg)
    add('demo-limb demo-far', (joints) => [
      joints.hip,
      joints.backKnee ?? joints.hip,
      joints.backAnkle ?? joints.hip,
    ])
  add('demo-limb demo-leg', (joints) => [joints.hip, joints.knee, joints.ankle, joints.toe])
  parts.push({
    className: 'demo-limb demo-body',
    path: front
      ? ({ shoulder, hip }) => `${pathOf([mirrored(shoulder), shoulder, hip, mirrored(hip)])} Z`
      : ({ shoulder, hip }) => pathOf([shoulder, hip]),
  })
  parts.push({ className: 'demo-head', path: ({ head }) => circlePath(head, HEAD_RADIUS) })
  add('demo-limb demo-arm', (joints) => [joints.shoulder, joints.elbow, joints.hand], bothArms)

  if (demo.pad) {
    const joint = demo.pad
    parts.push({ className: 'demo-weight', path: (joints) => circlePath(joints[joint], 6) })
  }
  if (demo.grip) {
    parts.push({ className: 'demo-weight', path: ({ hand }) => circlePath(hand, 5) })
    if (bothArms)
      parts.push({ className: 'demo-weight', path: ({ hand }) => circlePath(mirrored(hand), 5) })
  }
  if (demo.weight) {
    const at = demo.weightAt ?? 'hand'
    if (demo.weight === 'barbell' || demo.dumbbellEndOn) {
      const radius = demo.weight === 'barbell' ? 11 : 6
      parts.push({ className: 'demo-weight', path: (joints) => circlePath(joints[at], radius) })
    } else {
      parts.push({ className: 'demo-dumbbell', path: (joints) => dumbbellPath(joints[at]) })
      if (front)
        parts.push({
          className: 'demo-dumbbell',
          path: (joints) => dumbbellPath(mirrored(joints[at])),
        })
    }
  }
  return parts
}

function Figure({ demo, moving, amount }: { demo: Demo; moving: boolean; amount: number }) {
  const movingGroup = useRef<SVGGElement>(null)
  const parts = movingParts(demo)
  const shown = jointsAt(demo, amount)

  // Redraws the parts on every frame, straight on the page, so React has no work to do.
  // SVG's own animation did not move these shapes when tried in Chrome.
  useEffect(() => {
    if (!moving) return
    const partsToMove = movingParts(demo)
    let startedAt: number | null = null
    let frame = requestAnimationFrame(function draw(time) {
      startedAt ??= time
      const joints = jointsAt(demo, amountAt(time - startedAt))
      const paths = movingGroup.current?.children ?? []
      partsToMove.forEach((part, index) => paths[index]?.setAttribute('d', part.path(joints)))
      frame = requestAnimationFrame(draw)
    })
    return () => cancelAnimationFrame(frame)
  }, [demo, moving])

  return (
    <svg className="demo-figure" viewBox={VIEW_BOX} aria-hidden="true">
      <path className="demo-floor" d={`M4 ${FLOOR} H216`} />
      {demo.scenery?.map((shape, index) => (
        <path
          key={index}
          className="demo-scenery"
          d={'line' in shape ? pathOf(shape.line) : circlePath(shape.circle, shape.radius)}
        />
      ))}
      <g ref={movingGroup}>
        {parts.map((part, index) => (
          <path key={index} className={part.className} d={part.path(shown)} />
        ))}
      </g>
    </svg>
  )
}

/** An exercise's move, playing over and over, or its two positions side by side. */
export function ExerciseDemo({ demo, name }: { demo: Demo; name: string }) {
  const [playing, setPlaying] = useState(
    () => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  )
  // A hold, such as a plank, has one position and nothing to play.
  if (demo.start === demo.end)
    return (
      <figure className="exercise-demo" aria-label={`${name}: the position to hold`}>
        <Figure demo={demo} moving={false} amount={0} />
        <figcaption>Hold this position</figcaption>
      </figure>
    )
  return (
    <div className="exercise-demo">
      {playing ? (
        <div role="img" aria-label={`${name}: the move from start to finish and back`}>
          <Figure demo={demo} moving amount={0} />
        </div>
      ) : (
        <div className="demo-positions">
          {[0, 1].map((amount) => (
            <figure key={amount} aria-label={`${name}: position ${amount + 1}`}>
              <Figure demo={demo} moving={false} amount={amount} />
              <figcaption>{amount + 1}</figcaption>
            </figure>
          ))}
        </div>
      )}
      <button type="button" className="small-button" onClick={() => setPlaying(!playing)}>
        {playing ? 'Show the two positions' : 'Play the move'}
      </button>
    </div>
  )
}
