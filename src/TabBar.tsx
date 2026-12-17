// The bar of screen tabs. On phones it is fixed to the bottom of the screen, where a thumb
// reaches it, like the tab bars in most phone apps; on wide screens it sits at the top,
// where websites put their navigation.

const SCREENS = [
  { id: 'menu', label: 'Menu' },
  { id: 'today', label: 'Today' },
  { id: 'train', label: 'Train' },
  { id: 'trends', label: 'Trends' },
  { id: 'profile', label: 'Profile' },
] as const

export type ScreenId = (typeof SCREENS)[number]['id']

type TabBarProps = {
  current: ScreenId
  onChange: (screen: ScreenId) => void
}

export function TabBar({ current, onChange }: TabBarProps) {
  return (
    <nav className="tab-bar" aria-label="Screen">
      {SCREENS.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={current === option.id}
          onClick={() => onChange(option.id)}
        >
          <TabIcon screen={option.id} />
          <span>{option.label}</span>
        </button>
      ))}
    </nav>
  )
}

/** Line icons drawn on a 24-unit grid; they take the button's text color. */
function TabIcon({ screen }: { screen: ScreenId }) {
  return (
    <svg
      className="tab-icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {screen === 'menu' && (
        // A fork and a knife.
        <>
          <path d="M7 3v8a2 2 0 0 0 2 2v8" />
          <path d="M11 3v8a2 2 0 0 1-2 2" />
          <path d="M17 21V3c-2 1-3 4-3 8h3" />
        </>
      )}
      {screen === 'today' && (
        // A clipboard with a check mark.
        <>
          <rect x="5" y="4" width="14" height="17" rx="2" />
          <path d="M9 4V3h6v1" />
          <path d="M9 13l2 2 4-4" />
        </>
      )}
      {screen === 'train' && (
        // A dumbbell.
        <>
          <rect x="4" y="6" width="4" height="12" rx="1" />
          <rect x="16" y="6" width="4" height="12" rx="1" />
          <path d="M8 12h8M2 10v4M22 10v4" />
        </>
      )}
      {screen === 'trends' && (
        // A line chart going up and down.
        <>
          <path d="M3 3v18h18" />
          <path d="M7 15l4-5 3 3 5-6" />
        </>
      )}
      {screen === 'profile' && (
        // A person.
        <>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
        </>
      )}
    </svg>
  )
}
