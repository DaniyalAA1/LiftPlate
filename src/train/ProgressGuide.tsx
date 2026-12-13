import { MAX_JUMP_PERCENT } from './progression.ts'
import { VOLUME_GUIDE } from './programs.ts'

/** A short guide to getting stronger safely, behind the goals shown during a workout. */
export function ProgressGuide() {
  return (
    <section className="today-card train-card" aria-label="How to progress">
      <details className="how-calculated progress-guide">
        <summary>How to progress</summary>
        <p>
          To keep improving, do a little more over time. This is called progressive overload. You
          won’t beat every workout, and that’s normal, especially if you’re eating less to lose
          weight. Holding steady then is fine.
        </p>
        <ul>
          <li>
            <strong>Reps first.</strong> Pick a weight you can lift with good form inside your rep
            range, such as 8–12. Try to add a rep here and there.
          </li>
          <li>
            <strong>Then weight.</strong> When every set reaches the top of your range two workouts
            in a row, use the smallest increase you can, never more than {MAX_JUMP_PERCENT}%.
            Smaller muscles need smaller increases.
          </li>
          <li>
            <strong>Then build back up.</strong> Your reps will drop at the new weight. If you’re
            far below your range or your form slips, go a little lighter.
          </li>
          <li>
            <strong>Sets.</strong> If you’re new, 1–3 sets of each exercise is enough. Over time,{' '}
            {VOLUME_GUIDE.low}–{VOLUME_GUIDE.high} hard sets a week for each muscle helps most
            people grow. Add sets slowly.
          </li>
          <li>
            <strong>Rest.</strong> Take 2–3 minutes between sets of big, heavy lifts and 1–2 minutes
            for smaller ones.
          </li>
          <li>
            <strong>Effort.</strong> Sets should feel hard, but you don’t have to keep going until
            you can’t do another rep. Stop when your form starts to slip.
          </li>
          <li>
            <strong>Stay put or go lighter</strong> when your form slips, you’re sore or worn out,
            or you’re back from a break.
          </li>
          <li>
            <strong>Stop</strong> if you feel sharp pain, dizziness, or chest pain. Get medical help
            right away for chest pain or if you faint.
          </li>
          <li>
            <strong>Heavy barbell lifts.</strong> Set the safety bars, or ask someone to spot you,
            especially on bench press and squats.
          </li>
        </ul>
        <p className="hint">
          General advice, not medical advice. If you have an injury or a health condition, ask a
          doctor first. When to add weight, how much, sets for beginners, and rest are based on{' '}
          <a href="https://pubmed.ncbi.nlm.nih.gov/19204579/" target="_blank" rel="noreferrer">
            ACSM’s 2009 guideline
          </a>
          . We count the top of your range as ready; ACSM waits for 1–2 reps past your target. In{' '}
          <a
            href="https://pmc.ncbi.nlm.nih.gov/articles/PMC9528903"
            target="_blank"
            rel="noreferrer"
          >
            an 8-week study of leg training
          </a>
          , adding reps and adding weight worked about equally well.
        </p>
      </details>
    </section>
  )
}
