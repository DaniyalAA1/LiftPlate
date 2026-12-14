/** Offers the newer version once it is downloaded, so the phone never sits on an old one. */
export function UpdateCard({ ready }: { ready: boolean }) {
  if (!ready) return null
  return (
    <div className="logged-note" role="status">
      <p>A newer version of LiftPlate is ready.</p>
      <button type="button" className="small-button" onClick={() => window.location.reload()}>
        Update now
      </button>
    </div>
  )
}
