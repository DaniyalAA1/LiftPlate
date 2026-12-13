// The title at the top of every screen: a tilted sticker with retro shapes floating around it.

export function AppHeader() {
  return (
    <header className="app-header">
      <svg className="header-shapes" viewBox="0 0 360 96" aria-hidden="true">
        <path
          className="float-a"
          d="M246 20 q8 -10 16 0 t16 0 t16 0"
          fill="none"
          stroke="#00b8a9"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path
          className="float-b"
          d="M318 58 l14 -24 l14 24 z"
          fill="#ffd23f"
          stroke="#1d1a2f"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <circle
          className="float-c"
          cx="290"
          cy="72"
          r="9"
          fill="#7b5cff"
          stroke="#1d1a2f"
          strokeWidth="3"
        />
        <path
          className="float-a"
          d="M200 82 l8 -8 l8 8 l8 -8 l8 8"
          fill="none"
          stroke="#ff3d7f"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <g className="float-b" fill="#1d1a2f">
          <circle cx="226" cy="40" r="2.5" />
          <circle cx="236" cy="40" r="2.5" />
          <circle cx="226" cy="50" r="2.5" />
          <circle cx="236" cy="50" r="2.5" />
        </g>
      </svg>
      <h1 className="title-sticker">LiftPlate</h1>
      <p className="tagline">Good food, picked for you</p>
    </header>
  )
}
