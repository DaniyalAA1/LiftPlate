// The two positions of every exercise's demo figure. The floor is at y = 150, so a
// standing ankle is at 146. Side views face right; front views are centered on x = 110
// and describe only the right-hand side of the picture.

import type { Demo, Point, Pose, Shape } from './demoFigure.ts'

const bench: Shape[] = [
  {
    line: [
      [46, 112],
      [130, 112],
    ],
  },
  {
    line: [
      [58, 112],
      [58, 150],
    ],
  },
  {
    line: [
      [122, 112],
      [122, 150],
    ],
  },
]
const seat: Shape[] = [
  {
    line: [
      [82, 118],
      [114, 118],
    ],
  },
  {
    line: [
      [98, 118],
      [98, 150],
    ],
  },
]
const seatWithBack: Shape[] = [
  ...seat,
  {
    line: [
      [84, 118],
      [84, 66],
    ],
  },
]
const inclineBench: Shape[] = [
  {
    line: [
      [106, 120],
      [126, 120],
    ],
  },
  {
    line: [
      [106, 120],
      [64, 80],
    ],
  },
  {
    line: [
      [114, 120],
      [114, 150],
    ],
  },
  {
    line: [
      [78, 94],
      [78, 150],
    ],
  },
]
const highBar: Shape[] = [
  {
    line: [
      [74, -8],
      [146, -8],
    ],
  },
]
const highPulley: Shape[] = [
  {
    line: [
      [182, 150],
      [182, -8],
      [170, -8],
    ],
  },
  { circle: [170, -4], radius: 4 },
]
const lowPulley: Shape[] = [
  {
    line: [
      [194, 150],
      [194, 60],
    ],
  },
  { circle: [190, 104], radius: 4 },
]

const STANDING_LEG = { to: [102, 146] as Point }
const standing = (arm: Pose['arm'], lean = 0): Pose => ({
  hip: [100, 87],
  lean,
  arm,
  leg: STANDING_LEG,
})
const facingFront = (arm: Pose['arm']): Pose => ({
  hip: [110, 87],
  lean: 0,
  arm,
  leg: { to: [124, 146] },
})
const lying = (arm: Pose['arm']): Pose => ({
  hip: [120, 103],
  lean: -90,
  arm,
  leg: { to: [156, 146] },
})
const seated = (arm: Pose['arm'], lean = 0): Pose => ({
  hip: [94, 112],
  lean,
  arm,
  leg: { to: [126, 146] },
})
const inclined = (arm: Pose['arm']): Pose => ({
  hip: [112, 112],
  lean: -45,
  arm,
  leg: { to: [146, 146] },
})
const hinged = (arm: Pose['arm'], lean = 62): Pose => ({
  hip: [84, 92],
  lean,
  arm,
  leg: { to: [98, 146] },
})
const squatBottom = (arm: Pose['arm'], lean: number): Pose => ({
  hip: [78, 120],
  lean,
  headLean: lean / 2,
  arm,
  leg: { to: [100, 146] },
})

const barbellCurl: Demo = {
  start: standing({ angles: [4, 8] }),
  end: standing({ angles: [8, 145] }),
  weight: 'barbell',
}
const hammerCurl: Demo = { ...barbellCurl, weight: 'dumbbell' }
const flatPress: Demo = {
  start: lying({ to: [80, 60] }),
  end: lying({ to: [90, 84] }),
}
const romanianDeadlift: Demo = {
  start: standing({ to: [106, 85] }),
  end: {
    hip: [76, 94],
    lean: 74,
    headLean: 70,
    arm: { to: [112, 124] },
    leg: { to: [98, 146] },
  },
}
const hipThrust: Demo = {
  start: {
    hip: [102, 136],
    lean: -48,
    headLean: -30,
    arm: { to: [100, 120] },
    leg: { to: [146, 146] },
  },
  end: {
    hip: [112, 105],
    lean: -90,
    headLean: -65,
    arm: { to: [104, 96] },
    leg: { to: [146, 146] },
  },
  weightAt: 'hip',
  scenery: [
    {
      line: [
        [46, 112],
        [78, 112],
      ],
    },
    {
      line: [
        [54, 112],
        [54, 150],
      ],
    },
    {
      line: [
        [72, 112],
        [72, 150],
      ],
    },
  ],
}
const kneeling = (hip: Point, lean: number, arm: Pose['arm']): Pose => ({
  hip,
  lean,
  arm,
  leg: { angles: [0, -90] },
  toe: [-10, 2],
})

const plankHold: Pose = {
  hip: [95.6, 132.5],
  lean: 82,
  arm: { angles: [0, 88] },
  leg: { to: [36, 141] },
  toe: [2, 8],
}

/** One demo for each exercise in the app's list, by exercise id. */
export const EXERCISE_DEMOS: Record<string, Demo> = {
  // Chest
  'bench-press': { ...flatPress, weight: 'barbell', scenery: bench },
  'db-bench-press': { ...flatPress, weight: 'dumbbell', scenery: bench },
  'incline-db-press': {
    start: inclined({ to: [90, 38] }),
    end: inclined({ to: [100, 64] }),
    weight: 'dumbbell',
    scenery: inclineBench,
  },
  'machine-chest-press': {
    start: seated({ to: [108, 78] }),
    end: seated({ to: [136, 74] }),
    grip: true,
    lever: [122, 16],
    scenery: [
      ...seat,
      {
        line: [
          [84, 118],
          [84, 16],
          [122, 16],
        ],
      },
    ],
  },
  'cable-fly': {
    start: facingFront({ angles: [98, 112] }),
    end: facingFront({ angles: [28, -42] }),
    view: 'front',
    grip: true,
    cable: [196, 18],
    scenery: [
      {
        line: [
          [200, 150],
          [200, 10],
        ],
      },
      {
        line: [
          [20, 150],
          [20, 10],
        ],
      },
    ],
  },
  'db-fly': {
    start: {
      hip: [110, 112],
      lean: 0,
      headLean: 180,
      arm: { angles: [168, 188] },
      leg: { to: [134, 146] },
    },
    end: {
      hip: [110, 112],
      lean: 0,
      headLean: 180,
      arm: { angles: [92, 118] },
      leg: { to: [134, 146] },
    },
    view: 'front',
    bodyLength: 12,
    weight: 'dumbbell',
    scenery: [
      {
        line: [
          [92, 118],
          [128, 118],
        ],
      },
      {
        line: [
          [110, 118],
          [110, 150],
        ],
      },
    ],
  },
  'push-up': {
    start: {
      hip: [95, 120.6],
      lean: 70,
      arm: { to: [138, 148] },
      leg: { to: [39, 141] },
      toe: [2, 8],
    },
    end: {
      hip: [95.9, 138.2],
      lean: 87,
      arm: { to: [138, 148] },
      leg: { to: [36, 141] },
      toe: [2, 8],
    },
  },
  dip: {
    start: {
      hip: [100, 72],
      lean: 8,
      arm: { to: [108, 69] },
      leg: { angles: [10, -60] },
      toe: [-4, 10],
    },
    end: {
      hip: [94, 93],
      lean: 24,
      arm: { to: [108, 69] },
      leg: { angles: [10, -60] },
      toe: [-4, 10],
    },
    scenery: [
      {
        line: [
          [84, 72],
          [150, 72],
        ],
      },
      {
        line: [
          [144, 72],
          [144, 150],
        ],
      },
    ],
  },
  // Back
  'pull-up': {
    start: {
      hip: [110, 80],
      lean: 0,
      arm: { to: [138, -8] },
      leg: { angles: [4, -4] },
      toe: [3, 8],
    },
    end: { hip: [110, 50], lean: 0, arm: { to: [138, -8] }, leg: { angles: [4, -4] }, toe: [3, 8] },
    view: 'front',
    elbow: -1,
    scenery: highBar,
  },
  'db-pullover': {
    start: lying({ angles: [172, 188] }),
    end: lying({ angles: [244, 262] }),
    weight: 'dumbbell',
    scenery: bench,
  },
  'lat-pulldown': {
    start: seated({ to: [114, 28] }, -6),
    end: seated({ to: [106, 70] }, -14),
    grip: true,
    cable: [114, -6],
    scenery: [
      ...seat,
      {
        line: [
          [114, -12],
          [182, -12],
          [182, 150],
        ],
      },
      {
        line: [
          [112, 100],
          [130, 100],
        ],
      },
    ],
  },
  'barbell-row': {
    start: hinged({ to: [126, 112] }),
    end: hinged({ to: [112, 92] }),
    weight: 'barbell',
  },
  'db-row': {
    start: hinged({ to: [128, 116] }, 78),
    end: hinged({ to: [112, 90] }, 78),
    weight: 'dumbbell',
    stillArm: { to: [154, 108] },
    scenery: [
      {
        line: [
          [146, 112],
          [204, 112],
        ],
      },
      {
        line: [
          [154, 112],
          [154, 150],
        ],
      },
      {
        line: [
          [196, 112],
          [196, 150],
        ],
      },
    ],
  },
  'seated-cable-row': {
    start: {
      hip: [70, 122],
      lean: 8,
      arm: { to: [119, 96] },
      leg: { to: [126, 134] },
      toe: [4, -12],
    },
    end: {
      hip: [70, 122],
      lean: -4,
      arm: { to: [84, 104] },
      leg: { to: [126, 134] },
      toe: [4, -12],
    },
    grip: true,
    cable: [190, 104],
    scenery: [
      ...lowPulley,
      {
        line: [
          [50, 130],
          [92, 130],
        ],
      },
      {
        line: [
          [70, 130],
          [70, 150],
        ],
      },
      {
        line: [
          [136, 150],
          [136, 112],
        ],
      },
    ],
  },
  'chest-supported-row': {
    start: seated({ to: [146, 88] }, 24),
    end: seated({ to: [118, 92] }, 24),
    grip: true,
    lever: [136, 148],
    scenery: [
      ...seat,
      {
        line: [
          [112, 104],
          [130, 62],
        ],
      },
    ],
  },
  'inverted-row': {
    start: {
      hip: [91.4, 132],
      lean: -77.5,
      arm: { to: [54, 80] },
      leg: { to: [150, 145] },
      toe: [5, -10],
    },
    end: {
      hip: [97.9, 115],
      lean: -60,
      arm: { to: [54, 80] },
      leg: { to: [150, 145] },
      toe: [5, -10],
    },
    scenery: [
      { circle: [54, 80], radius: 4 },
      {
        line: [
          [34, 80],
          [34, 150],
        ],
      },
      {
        line: [
          [34, 80],
          [50, 80],
        ],
      },
    ],
  },
  // Shoulders
  'face-pull': {
    start: standing({ to: [142, 32] }),
    end: standing({ to: [114, 26] }),
    grip: true,
    cable: [170, 22],
    scenery: [
      {
        line: [
          [176, 150],
          [176, 10],
        ],
      },
      { circle: [172, 22], radius: 4 },
    ],
  },
  'overhead-press': {
    start: standing({ to: [114, 36] }),
    end: standing({ to: [103, -2] }),
    weight: 'barbell',
  },
  'db-shoulder-press': {
    start: {
      hip: [110, 108],
      lean: 0,
      arm: { to: [146, 44] },
      leg: { to: [132, 146] },
    },
    end: {
      hip: [110, 108],
      lean: 0,
      arm: { to: [128, 20] },
      leg: { to: [132, 146] },
    },
    view: 'front',
    elbow: 1,
    weight: 'dumbbell',
    scenery: [
      {
        line: [
          [90, 116],
          [130, 116],
        ],
      },
      {
        line: [
          [110, 116],
          [110, 150],
        ],
      },
    ],
  },
  'lateral-raise': {
    start: facingFront({ angles: [10, 14] }),
    end: facingFront({ angles: [84, 92] }),
    view: 'front',
    weight: 'dumbbell',
  },
  'cable-lateral-raise': {
    start: facingFront({ angles: [-14, -20] }),
    end: facingFront({ angles: [84, 88] }),
    view: 'front',
    grip: true,
    stillArm: { angles: [10, 14] },
    cable: [34, 144],
    scenery: [
      {
        line: [
          [28, 150],
          [28, 60],
        ],
      },
      { circle: [32, 144], radius: 4 },
    ],
  },
  'rear-delt-fly': {
    start: {
      hip: [110, 112],
      lean: 0,
      arm: { angles: [70, 20] },
      armShown: 0.4,
      leg: { to: [134, 146] },
    },
    end: { hip: [110, 112], lean: 0, arm: { angles: [88, 94] }, leg: { to: [134, 146] } },
    view: 'front',
    grip: true,
    scenery: [
      {
        line: [
          [90, 118],
          [130, 118],
        ],
      },
      {
        line: [
          [110, 118],
          [110, 150],
        ],
      },
    ],
  },
  'db-rear-delt-fly': {
    start: {
      hip: [110, 86],
      lean: 0,
      headLean: 180,
      arm: { angles: [4, -6] },
      leg: { to: [124, 146] },
    },
    end: {
      hip: [110, 86],
      lean: 0,
      headLean: 180,
      arm: { angles: [84, 92] },
      leg: { to: [124, 146] },
    },
    view: 'front',
    bodyLength: 14,
    weight: 'dumbbell',
  },
  // Arms
  'barbell-curl': barbellCurl,
  'db-curl': { ...hammerCurl, dumbbellEndOn: true },
  'hammer-curl': hammerCurl,
  'incline-db-curl': {
    start: inclined({ angles: [0, 4] }),
    end: inclined({ angles: [4, 138] }),
    weight: 'dumbbell',
    dumbbellEndOn: true,
    scenery: inclineBench,
  },
  'triceps-pushdown': {
    start: standing({ angles: [4, 112] }, 6),
    end: standing({ angles: [4, 10] }, 6),
    grip: true,
    cable: [130, -4],
    scenery: [
      {
        line: [
          [130, -10],
          [182, -10],
          [182, 150],
        ],
      },
    ],
  },
  'overhead-triceps-extension': {
    start: standing({ angles: [166, 290] }, 10),
    end: standing({ angles: [160, 158] }, 10),
    grip: true,
    cable: [34, 22],
    scenery: [
      {
        line: [
          [28, 150],
          [28, 12],
        ],
      },
      { circle: [32, 22], radius: 4 },
    ],
  },
  'db-overhead-triceps-extension': {
    start: standing({ angles: [172, 310] }),
    end: standing({ angles: [176, 180] }),
    weight: 'dumbbell',
  },
  'skull-crusher': {
    start: lying({ angles: [186, 184] }),
    end: lying({ angles: [194, 290] }),
    weight: 'barbell',
    scenery: bench,
  },
  // Legs
  'back-squat': {
    start: standing({ to: [106, 44] }, 4),
    end: squatBottom({ to: [112, 88] }, 38),
    weight: 'barbell',
    weightAt: 'shoulder',
  },
  'front-squat': {
    start: standing({ to: [110, 38] }, 0),
    end: squatBottom({ to: [106, 76] }, 22),
    elbow: -1,
    weight: 'barbell',
  },
  'goblet-squat': {
    start: standing({ to: [114, 52] }),
    end: squatBottom({ to: [110, 88] }, 24),
    weight: 'dumbbell',
  },
  'leg-press': {
    start: {
      hip: [84, 130],
      lean: -52,
      arm: { to: [84, 124] },
      leg: { to: [127, 90] },
      toe: [-8, -10],
    },
    end: {
      hip: [84, 130],
      lean: -52,
      arm: { to: [84, 124] },
      leg: { to: [109, 105] },
      toe: [-8, -10],
    },
    footPlate: true,
    scenery: [
      {
        line: [
          [40, 98],
          [84, 138],
          [104, 138],
        ],
      },
      {
        line: [
          [70, 126],
          [70, 150],
        ],
      },
      {
        line: [
          [104, 138],
          [190, 60],
        ],
      },
      {
        line: [
          [180, 70],
          [180, 150],
        ],
      },
    ],
  },
  'hack-squat': {
    start: {
      hip: [92, 92],
      lean: -22,
      arm: { to: [84, 64] },
      leg: { to: [118, 144] },
      toe: [12, 2],
    },
    end: {
      hip: [104, 122],
      lean: -22,
      arm: { to: [96, 94] },
      leg: { to: [118, 144] },
      toe: [12, 2],
    },
    scenery: [
      {
        line: [
          [56, 26],
          [108, 150],
        ],
      },
      {
        line: [
          [108, 150],
          [150, 150],
        ],
      },
    ],
  },
  'bulgarian-split-squat': {
    start: {
      hip: [100, 90],
      lean: 8,
      arm: { angles: [0, 0] },
      leg: { to: [114, 146] },
      backLeg: { to: [58, 114] },
    },
    end: {
      hip: [92, 114],
      lean: 16,
      arm: { angles: [0, 0] },
      leg: { to: [114, 146] },
      backLeg: { to: [58, 114] },
    },
    weight: 'dumbbell',
    scenery: [
      {
        line: [
          [26, 120],
          [66, 120],
        ],
      },
      {
        line: [
          [34, 120],
          [34, 150],
        ],
      },
      {
        line: [
          [58, 120],
          [58, 150],
        ],
      },
    ],
  },
  'walking-lunge': {
    start: {
      hip: [96, 92],
      lean: 0,
      arm: { angles: [0, 0] },
      leg: { to: [118, 146] },
      backLeg: { to: [74, 144] },
    },
    end: {
      hip: [94, 114],
      lean: 4,
      arm: { angles: [0, 0] },
      leg: { to: [126, 146] },
      backLeg: { to: [56, 142] },
    },
    weight: 'dumbbell',
  },
  'leg-extension': {
    start: { ...seated({ to: [94, 108] }), leg: { angles: [90, 0] } },
    end: { ...seated({ to: [94, 108] }), leg: { angles: [90, 84] }, toe: [2, -12] },
    pad: 'ankle',
    scenery: seatWithBack,
  },
  'reverse-nordic': {
    start: kneeling([100, 118], 0, { to: [112, 88] }),
    end: {
      ...kneeling([80, 125], -42, { to: [64, 100] }),
      leg: { angles: [42, -90] },
    },
  },
  deadlift: {
    start: {
      hip: [72, 108],
      lean: 58,
      headLean: 45,
      arm: { to: [112, 127] },
      leg: { to: [100, 146] },
    },
    end: standing({ to: [108, 84] }),
    weight: 'barbell',
  },
  'romanian-deadlift': { ...romanianDeadlift, weight: 'barbell' },
  'db-romanian-deadlift': { ...romanianDeadlift, weight: 'dumbbell' },
  'seated-leg-curl': {
    start: { ...seated({ to: [94, 108] }), leg: { angles: [90, 78] }, toe: [2, -12] },
    end: { ...seated({ to: [94, 108] }), leg: { angles: [90, -18] } },
    pad: 'ankle',
    scenery: seatWithBack,
  },
  'lying-leg-curl': {
    start: {
      hip: [104, 103],
      lean: 90,
      arm: { angles: [10, 60] },
      leg: { angles: [-90, -90] },
      toe: [-4, 11],
    },
    end: {
      hip: [104, 103],
      lean: 90,
      arm: { angles: [10, 60] },
      leg: { angles: [-90, -195] },
      toe: [-11, -4],
    },
    pad: 'ankle',
    scenery: [
      {
        line: [
          [70, 112],
          [156, 112],
        ],
      },
      {
        line: [
          [82, 112],
          [82, 150],
        ],
      },
      {
        line: [
          [146, 112],
          [146, 150],
        ],
      },
    ],
  },
  'nordic-curl': {
    start: kneeling([80, 116], 0, { to: [94, 92] }),
    end: {
      ...kneeling([106, 131], 60, { to: [166, 134] }),
      leg: { angles: [-60, -90] },
    },
    scenery: [{ circle: [52, 136], radius: 6 }],
  },
  'hip-thrust': { ...hipThrust, weight: 'barbell' },
  'db-hip-thrust': { ...hipThrust, weight: 'dumbbell' },
  // Calves
  'standing-calf-raise': {
    start: { ...standing({ to: [112, 46] }), toe: [12, -4] },
    end: {
      hip: [102, 72],
      lean: 0,
      arm: { to: [114, 31] },
      leg: { to: [104, 131] },
      toe: [10, 11],
    },
    pad: 'shoulder',
    scenery: [
      {
        line: [
          [108, 144],
          [130, 144],
          [130, 150],
        ],
      },
    ],
  },
  'seated-calf-raise': {
    start: { ...seated({ to: [118, 98] }), leg: { to: [122, 142] }, toe: [12, 0] },
    end: { ...seated({ to: [118, 92] }), leg: { to: [124, 131] }, toe: [10, 11] },
    pad: 'knee',
    scenery: [
      ...seat,
      {
        line: [
          [128, 144],
          [150, 144],
          [150, 150],
        ],
      },
    ],
  },
  'single-leg-calf-raise': {
    start: {
      hip: [100, 87],
      lean: 0,
      arm: { to: [134, 64] },
      leg: { to: [102, 146] },
      backLeg: { angles: [4, -80] },
      toe: [12, -4],
    },
    end: {
      hip: [102, 72],
      lean: 0,
      arm: { to: [134, 58] },
      leg: { to: [104, 131] },
      backLeg: { angles: [4, -80] },
      toe: [10, 11],
    },
    scenery: [
      {
        line: [
          [108, 144],
          [130, 144],
          [130, 150],
        ],
      },
      {
        line: [
          [140, 150],
          [140, 40],
        ],
      },
    ],
  },
  // Abs
  'cable-crunch': {
    start: kneeling([92, 118], 14, { to: [112, 60] }),
    end: kneeling([92, 118], 72, { to: [146, 92] }),
    elbow: 1,
    grip: true,
    cable: [166, -4],
    scenery: highPulley,
  },
  'hanging-leg-raise': {
    start: {
      hip: [104, 83],
      lean: 0,
      arm: { to: [104, -6] },
      leg: { angles: [0, 0] },
      toe: [6, 6],
    },
    end: {
      hip: [102, 82],
      lean: -8,
      arm: { to: [104, -6] },
      leg: { angles: [92, 86] },
      toe: [2, -11],
    },
    scenery: [
      { circle: [104, -6], radius: 4 },
      {
        line: [
          [60, 150],
          [60, -18],
          [104, -18],
          [104, -10],
        ],
      },
    ],
  },
  plank: { start: plankHold, end: plankHold },
}
