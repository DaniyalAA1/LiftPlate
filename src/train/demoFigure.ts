// Works out where a demo figure's joints go. A pose says where the body, hands, and feet
// are; the elbows and knees are worked out from fixed limb lengths, so the figure never
// stretches as it moves between its two positions.

export type Point = [x: number, y: number]

/**
 * An arm or leg: either where its end goes (a hand on a fixed bar, a foot on the floor),
 * or the angles of its two halves in degrees (0 down, 90 toward the right, 180 up), for
 * moves that turn around a joint, such as curls.
 */
export type Limb = { to: Point } | { angles: [upper: number, lower: number] }

export type Pose = {
  hip: Point
  /** Degrees the body tips from upright: 90 lies it down with the head to the right. */
  lean: number
  /** The head's own tip, when it differs from the body's. */
  headLean?: number
  arm: Limb
  /** How much of the arm's length shows: less than 1 when it points at the viewer. */
  armShown?: number
  leg: Limb
  backLeg?: Limb
  /** Where the toes are from the ankle; flat and pointing right when left out. */
  toe?: Point
}

export type Shape = { line: Point[] } | { circle: Point; radius: number }

export type Demo = {
  start: Pose
  end: Pose
  /** Seen from the front, the arm and leg are mirrored on the other side. */
  view?: 'side' | 'front'
  /** The body's length on screen, shorter when it tips toward the viewer. */
  bodyLength?: number
  /** Which way elbows and knees bend: 1 or -1. */
  elbow?: 1 | -1
  knee?: 1 | -1
  weight?: 'barbell' | 'dumbbell'
  weightAt?: 'hand' | 'shoulder' | 'hip' | 'knee'
  /** Where a cable starts; it runs to the hand. */
  cable?: Point
  /** Where a machine's arm turns; it runs to the hand. */
  lever?: Point
  /** Shows a handle in the hand. */
  grip?: boolean
  /** The other arm, when it stays still: hanging, or holding on to something. */
  stillArm?: Limb
  /** The joint a machine's pad moves with. */
  pad?: 'ankle' | 'knee' | 'shoulder'
  /** A plate under the foot that moves with it. */
  footPlate?: boolean
  /** Draws a dumbbell from its end, as with the palm facing up. */
  dumbbellEndOn?: boolean
  /** Benches, bars, and machines, which stay still. */
  scenery?: Shape[]
}

export type Joints = {
  head: Point
  shoulder: Point
  hip: Point
  elbow: Point
  hand: Point
  knee: Point
  ankle: Point
  toe: Point
  backKnee: Point | null
  backAnkle: Point | null
  stillElbow: Point | null
  stillHand: Point | null
}

export const BODY_LENGTH = 46
export const ARM_HALF = 22
export const LEG_HALF = 30
const NECK_LENGTH = 19
/** The middle of a front view, which the other side is mirrored around. */
export const FRONT_CENTER = 110
const FRONT_SHOULDER = 13
const FRONT_HIP = 7

const radians = (degrees: number) => (degrees * Math.PI) / 180

function along(from: Point, degreesFromDown: number, length: number): Point {
  const angle = radians(degreesFromDown)
  return [from[0] + Math.sin(angle) * length, from[1] + Math.cos(angle) * length]
}

/** The middle joint and end of a limb. An end too far to reach stops at full stretch. */
export function placeLimb(
  from: Point,
  limb: Limb,
  half: number,
  bend: 1 | -1,
): { middle: Point; end: Point } {
  if ('angles' in limb) {
    const middle = along(from, limb.angles[0], half)
    return { middle, end: along(middle, limb.angles[1], half) }
  }
  const across = limb.to[0] - from[0]
  const down = limb.to[1] - from[1]
  const wanted = Math.max(0.001, Math.hypot(across, down))
  const distance = Math.min(wanted, half * 2)
  const unit: Point = [across / wanted, down / wanted]
  const aside = Math.sqrt(half * half - (distance / 2) ** 2) * bend
  return {
    middle: [
      from[0] + (unit[0] * distance) / 2 - unit[1] * aside,
      from[1] + (unit[1] * distance) / 2 + unit[0] * aside,
    ],
    end: [from[0] + unit[0] * distance, from[1] + unit[1] * distance],
  }
}

const mix = (a: number, b: number, amount: number) => a + (b - a) * amount
const mixPoint = (a: Point, b: Point, amount: number): Point => [
  mix(a[0], b[0], amount),
  mix(a[1], b[1], amount),
]

function mixLimb(a: Limb, b: Limb, amount: number): Limb {
  if ('angles' in a && 'angles' in b) return { angles: mixPoint(a.angles, b.angles, amount) }
  if ('to' in a && 'to' in b) return { to: mixPoint(a.to, b.to, amount) }
  throw new Error('A limb needs the same kind of position in both poses')
}

/** Every joint part of the way from a demo's start (0) to its end (1). */
export function jointsAt(demo: Demo, amount: number): Joints {
  const { start, end } = demo
  const front = demo.view === 'front'
  const center = mixPoint(start.hip, end.hip, amount)
  const lean = mix(start.lean, end.lean, amount)
  const headLean = mix(start.headLean ?? start.lean, end.headLean ?? end.lean, amount)
  const chest = along(center, 180 - lean, demo.bodyLength ?? BODY_LENGTH)
  const shoulder: Point = [chest[0] + (front ? FRONT_SHOULDER : 0), chest[1]]
  const hip: Point = [center[0] + (front ? FRONT_HIP : 0), center[1]]
  const armHalf = ARM_HALF * mix(start.armShown ?? 1, end.armShown ?? 1, amount)
  const elbow = demo.elbow ?? 1
  const arm = placeLimb(shoulder, mixLimb(start.arm, end.arm, amount), armHalf, elbow)
  const still = demo.stillArm ? placeLimb(shoulder, demo.stillArm, ARM_HALF, elbow) : null
  const knee = demo.knee ?? -1
  const leg = placeLimb(hip, mixLimb(start.leg, end.leg, amount), LEG_HALF, knee)
  const back =
    start.backLeg && end.backLeg
      ? placeLimb(hip, mixLimb(start.backLeg, end.backLeg, amount), LEG_HALF, knee)
      : null
  const toe = mixPoint(
    start.toe ?? (front ? [5, 4] : [12, 4]),
    end.toe ?? (front ? [5, 4] : [12, 4]),
    amount,
  )
  return {
    head: along(chest, 180 - headLean, NECK_LENGTH),
    shoulder,
    hip,
    elbow: arm.middle,
    hand: arm.end,
    knee: leg.middle,
    ankle: leg.end,
    toe: [leg.end[0] + toe[0], leg.end[1] + toe[1]],
    backKnee: back?.middle ?? null,
    backAnkle: back?.end ?? null,
    stillElbow: still?.middle ?? null,
    stillHand: still?.end ?? null,
  }
}
