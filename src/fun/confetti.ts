// A small burst of Memphis-style confetti (dots, triangles, squiggles) from wherever a button
// is pressed, so every tap gets a visible reaction. Skipped for people who ask for less motion.

const COLORS = ['#ff3d7f', '#00b8a9', '#ffd23f', '#7b5cff', '#ff8a3d', '#3d8bff']
const SHAPES = ['dot', 'triangle', 'bar']
const PIECES = 8
const LIFETIME_MS = 700

/** Throws a few confetti pieces outward from a point on the screen; they clean themselves up. */
export function burstAt(x: number, y: number, randomNumber: () => number = Math.random): void {
  const burst = document.createElement('div')
  burst.className = 'confetti'
  burst.setAttribute('aria-hidden', 'true')
  burst.style.left = `${x}px`
  burst.style.top = `${y}px`
  for (let index = 0; index < PIECES; index++) {
    const piece = document.createElement('span')
    const angle = (index / PIECES) * Math.PI * 2 + randomNumber() * 0.6
    const distance = 28 + randomNumber() * 26
    piece.className = `confetti-piece confetti-${SHAPES[index % SHAPES.length]}`
    piece.style.setProperty('--dx', `${Math.cos(angle) * distance}px`)
    piece.style.setProperty('--dy', `${Math.sin(angle) * distance}px`)
    piece.style.setProperty('--spin', `${Math.round(randomNumber() * 360)}deg`)
    piece.style.setProperty('--color', COLORS[index % COLORS.length])
    burst.append(piece)
  }
  document.body.append(burst)
  window.setTimeout(() => burst.remove(), LIFETIME_MS)
}

/** Sends confetti from every enabled button the student presses, anywhere in the app. */
export function startButtonConfetti(): void {
  const lessMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (lessMotion) return
  document.addEventListener('pointerdown', (event) => {
    const button = (event.target as Element | null)?.closest('button')
    if (!button || button.disabled) return
    burstAt(event.clientX, event.clientY)
  })
}
