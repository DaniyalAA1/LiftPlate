// Little retro food characters that peek over the top edge of a card. They rise a bit more
// when the card is touched, blink now and then, and hop and say something when tapped.
// They are decoration, so screen readers skip them.

import { useState } from 'react'

export type BuddyKind = 'burger' | 'broccoli' | 'egg' | 'pizza' | 'donut'

const SAYINGS: Record<BuddyKind, string[]> = {
  burger: ['Protein time!', 'Grill on!', 'Stack it up!'],
  broccoli: ['Fiber is my thing.', 'Greens = power', 'Tiny tree, big win'],
  egg: ['Egg-cellent!', 'Crack on!', "You've got this!"],
  pizza: ['A slice of life!', 'Cheesy hello!', 'Pick a hall!'],
  donut: ['Treat days count too!', 'Sweet!', 'Rate me 10?'],
}

const INK = '#1d1a2f'

function Eyes({ left, right, y }: { left: number; right: number; y: number }) {
  return (
    <g className="buddy-eyes">
      <circle cx={left} cy={y} r="3.2" fill={INK} />
      <circle cx={right} cy={y} r="3.2" fill={INK} />
      <circle cx={left + 1} cy={y - 1} r="1" fill="#fff" />
      <circle cx={right + 1} cy={y - 1} r="1" fill="#fff" />
    </g>
  )
}

function Cheeks({ left, right, y }: { left: number; right: number; y: number }) {
  return (
    <g fill="#ff7aa8" opacity="0.8">
      <ellipse cx={left} cy={y} rx="3" ry="2" />
      <ellipse cx={right} cy={y} rx="3" ry="2" />
    </g>
  )
}

function Smile({ x, y }: { x: number; y: number }) {
  return (
    <path
      d={`M${x - 4} ${y} q4 4 8 0`}
      fill="none"
      stroke={INK}
      strokeWidth="2"
      strokeLinecap="round"
    />
  )
}

function Drawing({ kind }: { kind: BuddyKind }) {
  const outline = { stroke: INK, strokeWidth: 2.5, strokeLinejoin: 'round' as const }
  switch (kind) {
    case 'burger':
      return (
        <>
          <rect x="8" y="44" width="44" height="12" rx="5" fill="#8a4b2a" {...outline} />
          <path d="M6 42 q6 -5 12 0 t12 0 t12 0 t12 0" fill="#3bb273" {...outline} />
          <path d="M6 38 C6 14 54 14 54 38 Z" fill="#ffb84d" {...outline} />
          <g fill="#fff6e5">
            <ellipse cx="20" cy="19" rx="2" ry="1.2" />
            <ellipse cx="30" cy="16" rx="2" ry="1.2" />
            <ellipse cx="40" cy="19" rx="2" ry="1.2" />
          </g>
          <Eyes left={23} right={37} y={28} />
          <Cheeks left={17} right={43} y={33} />
          <Smile x={30} y={33} />
        </>
      )
    case 'broccoli':
      return (
        <>
          <rect x="22" y="34" width="16" height="26" rx="5" fill="#a5e07a" {...outline} />
          <circle cx="17" cy="26" r="12" fill="#3bb273" {...outline} />
          <circle cx="43" cy="26" r="12" fill="#3bb273" {...outline} />
          <circle cx="30" cy="20" r="15" fill="#3bb273" {...outline} />
          <Eyes left={24} right={36} y={22} />
          <Cheeks left={19} right={41} y={28} />
          <Smile x={30} y={28} />
        </>
      )
    case 'egg':
      return (
        <>
          <path
            d="M30 6 C46 6 54 30 54 42 C54 56 42 62 30 62 C18 62 6 56 6 42 C6 30 14 6 30 6 Z"
            fill="#ffffff"
            {...outline}
          />
          <Eyes left={23} right={37} y={26} />
          <Cheeks left={17} right={43} y={32} />
          <Smile x={30} y={32} />
        </>
      )
    case 'pizza':
      return (
        <>
          <path d="M6 10 L54 10 L30 62 Z" fill="#ffd23f" {...outline} />
          <rect x="4" y="4" width="52" height="10" rx="5" fill="#e8a33d" {...outline} />
          <g fill="#e0413a" stroke={INK} strokeWidth="1.5">
            <circle cx="18" cy="34" r="3.5" />
            <circle cx="40" cy="20" r="3" />
            <circle cx="30" cy="44" r="3" />
          </g>
          <Eyes left={24} right={36} y={22} />
          <Smile x={30} y={28} />
        </>
      )
    case 'donut':
      return (
        <>
          <circle cx="30" cy="34" r="25" fill="#f2c48d" {...outline} />
          <path
            d="M8 30 C10 12 50 12 52 30 C50 36 46 32 42 36 C36 40 30 34 24 38 C18 40 12 34 8 30 Z"
            fill="#ff7aa8"
            {...outline}
          />
          <g strokeWidth="2.5" strokeLinecap="round">
            <path d="M16 22 l3 -2" stroke="#ffd23f" />
            <path d="M44 22 l-3 -2" stroke="#00b8a9" />
            <path d="M30 14 l3 1" stroke="#7b5cff" />
          </g>
          <Eyes left={23} right={37} y={26} />
          <Smile x={30} y={32} />
        </>
      )
  }
}

type BuddyProps = {
  kind: BuddyKind
  /** Which end of the card's top edge it peeks over. */
  side?: 'left' | 'right'
}

export function Buddy({ kind, side = 'right' }: BuddyProps) {
  const [saying, setSaying] = useState<string | null>(null)
  const [hops, setHops] = useState(0)

  function handleTap() {
    const sayings = SAYINGS[kind]
    setSaying(sayings[hops % sayings.length])
    setHops((count) => count + 1)
  }

  return (
    <span className={`buddy buddy-${side}`} aria-hidden="true" onClick={handleTap}>
      {saying && (
        <span key={hops} className="buddy-bubble" onAnimationEnd={() => setSaying(null)}>
          {saying}
        </span>
      )}
      <span className="buddy-window">
        <svg key={hops} className="buddy-drawing" viewBox="0 0 60 64" width="60" height="64">
          <Drawing kind={kind} />
        </svg>
      </span>
    </span>
  )
}
