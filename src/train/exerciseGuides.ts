// How to do every exercise in the app's list: short steps, and the mistake to watch for.
// General form cues, not medical advice. Each matches its figure in exerciseDemos.ts.

/** What an exercise is for in one line (the library has one for each), its steps, and the mistake to avoid. */
export type ExerciseGuide = { about?: string; steps: string[]; avoid: string }

const guide = (steps: string[], avoid: string): ExerciseGuide => ({ steps, avoid })

/** One guide for each exercise in the app's list, by exercise id. */
export const EXERCISE_GUIDES: Record<string, ExerciseGuide> = {
  // Chest
  'bench-press': guide(
    [
      'Lie with your eyes under the bar, feet flat, and shoulder blades squeezed together. Hold the bar a little wider than your shoulders, thumbs wrapped around it.',
      'Bring the bar over your shoulders, then lower it to your mid-chest with your elbows partly tucked, not straight out to the sides.',
      'Press it back up until your arms are straight. Use safety bars or a spotter for heavy sets.',
    ],
    'Bouncing the bar off your chest, or lifting your hips off the bench.',
  ),
  'incline-db-press': guide(
    [
      'Set the bench to about 30 to 45 degrees and sit back with a dumbbell in each hand at your upper chest.',
      'Press the dumbbells up until your arms are straight over your shoulders.',
      'Lower them slowly to the sides of your upper chest.',
    ],
    'Arching so much that it turns into a flat press.',
  ),
  'db-bench-press': guide(
    [
      'Lie on a flat bench with your feet flat and a dumbbell over each shoulder, arms straight.',
      'Lower them to the sides of your chest, with your elbows partly tucked.',
      'Press them back up over your shoulders.',
    ],
    'Dropping the weights quickly at the bottom, which strains your shoulders.',
  ),
  'machine-chest-press': guide(
    [
      'Set the seat so the handles line up with your mid-chest. Keep your back against the pad.',
      'Push the handles forward until your arms are almost straight.',
      'Let them come back slowly until you feel your chest stretch.',
    ],
    'Letting your shoulders roll forward as you push.',
  ),
  'cable-fly': guide(
    [
      'Set both pulleys high. Hold a handle in each hand and step forward, arms out wide with a slight bend in your elbows.',
      'Bring your hands down and together in front of you, like hugging a barrel.',
      'Open your arms slowly, keeping the same bend, until you feel your chest stretch.',
    ],
    'Bending and straightening your elbows, which turns it into a press.',
  ),
  'db-fly': guide(
    [
      'Lie on a flat bench with the dumbbells over your chest, palms facing each other and elbows slightly bent.',
      'Open your arms out to the sides until you feel your chest stretch, about level with the bench.',
      'Bring them back together over your chest, keeping the same bend.',
    ],
    'Going too heavy, or lowering past a comfortable stretch.',
  ),
  'push-up': guide(
    [
      'Put your hands on the floor a little wider than your shoulders. Make a straight line from head to heels.',
      'Lower your chest until it is just above the floor, elbows angled back.',
      'Push the floor away until your arms are straight.',
    ],
    'Letting your hips sag. Put your hands on a bench to make it easier.',
  ),
  dip: guide(
    [
      'Hold yourself up on the bars with your arms straight and shoulders down.',
      'Lean forward a little and lower yourself until your upper arms are about level with the floor.',
      'Push back up until your arms are straight.',
    ],
    'Dropping lower than your shoulders can comfortably go.',
  ),
  // Back
  'pull-up': guide(
    [
      'Hang from the bar with your palms facing away, hands a little wider than your shoulders.',
      'Pull your shoulders down, then pull your elbows toward your sides until your chin is over the bar.',
      'Lower yourself slowly until your arms are straight.',
    ],
    'Swinging or kicking to get up. Use a band or an assisted machine if you need it.',
  ),
  'db-pullover': guide(
    [
      'Lie on a bench and hold one dumbbell over your chest with both hands, elbows slightly bent. Check that it is secure.',
      'Lower it back behind your head until you feel a stretch along your sides.',
      'Pull it back over your chest, keeping the same bend in your elbows.',
    ],
    'Letting your lower back arch as the weight goes back.',
  ),
  'lat-pulldown': guide(
    [
      'Set the pad snugly over your thighs. Hold the bar a little wider than your shoulders.',
      'Lean back slightly and pull the bar to your upper chest, driving your elbows down.',
      'Let the bar rise slowly until your arms are straight.',
    ],
    'Rocking back to move the weight, or pulling the bar behind your neck.',
  ),
  'barbell-row': guide(
    [
      'Hold the bar, bend your knees a little, and push your hips back until your body leans well forward. Keep your back flat.',
      'Pull the bar to your lower ribs or stomach, driving your elbows back.',
      'Lower it until your arms are straight, keeping your body still.',
    ],
    'Rounding your back, or standing up more with each rep.',
  ),
  'db-row': guide(
    [
      'Rest one hand on a bench and lean forward with a flat back. Let the dumbbell hang from your other hand.',
      'Pull the dumbbell toward your hip, keeping your elbow close.',
      'Lower it until your arm is straight. Finish your reps, then switch sides.',
    ],
    'Twisting your body to swing the weight up.',
  ),
  'seated-cable-row': guide(
    [
      'Sit with your feet on the plate and knees slightly bent. Hold the handle with your arms straight.',
      'Sit tall and pull the handle to your stomach, squeezing your shoulder blades together.',
      'Let your arms straighten slowly.',
    ],
    'Leaning far forward and back to move the weight.',
  ),
  'chest-supported-row': guide(
    [
      'Set the seat so the pad supports your chest, then reach forward for the handles.',
      'Keep your chest on the pad and pull your elbows back, squeezing your shoulder blades together.',
      'Let your arms straighten slowly.',
    ],
    'Lifting your chest off the pad.',
  ),
  'inverted-row': guide(
    [
      'Use a bar that is fixed in place. Hang under it with straight arms, heels on the floor, and your body in a straight line.',
      'Pull your chest up to the bar.',
      'Lower yourself slowly until your arms are straight.',
    ],
    'Letting your hips sag. Raise the bar or bend your knees to make it easier.',
  ),
  // Shoulders
  'face-pull': guide(
    [
      'Attach a rope to a pulley at about face height. Hold the ends and step back until your arms are straight.',
      'Pull the rope toward your face, moving your hands apart and your elbows out to the sides.',
      'Let your arms straighten slowly.',
    ],
    'Leaning back, or using so much weight that it becomes a row.',
  ),
  'overhead-press': guide(
    [
      'Hold the bar at the front of your shoulders, hands just outside them. Tighten your stomach and glutes.',
      'Press the bar straight up, moving your head back slightly so it can pass your face.',
      'Finish with the bar over the middle of your feet, then lower it to your shoulders.',
    ],
    'Leaning back and arching your lower back.',
  ),
  'db-shoulder-press': guide(
    [
      'Sit tall with the dumbbells beside your head and your forearms pointing straight up.',
      'Press them up until your arms are straight.',
      'Lower them slowly until they are about level with your ears.',
    ],
    'Arching your back to push the weight up.',
  ),
  'lateral-raise': guide(
    [
      'Stand with a dumbbell at each side and your elbows slightly bent.',
      'Raise your arms out to the sides until they are about shoulder height.',
      'Lower them slowly.',
    ],
    'Swinging the weights, or shrugging your shoulders toward your ears.',
  ),
  'cable-lateral-raise': guide(
    [
      'Set the pulley low and stand side-on to it. Hold the handle in your far hand, with the cable crossing in front of you.',
      'Raise that arm out to the side until it is about shoulder height.',
      'Lower it slowly. Finish your reps, then switch sides.',
    ],
    'Leaning away to help lift the weight.',
  ),
  'rear-delt-fly': guide(
    [
      'Sit facing the pad with your chest against it. Hold the handles in front of you at shoulder height.',
      'Open your arms out to the sides with a slight bend in your elbows.',
      'Bring them back to the front slowly.',
    ],
    'Pulling with bent elbows, which turns it into a row.',
  ),
  'db-rear-delt-fly': guide(
    [
      'Push your hips back and lean forward with a flat back. Let the dumbbells hang below your shoulders.',
      'Raise your arms out to the sides, elbows slightly bent, until they are about level with your body.',
      'Lower them slowly.',
    ],
    'Swinging your body up with each rep. Start light.',
  ),
  // Arms
  'barbell-curl': guide(
    [
      'Stand tall and hold the bar at your thighs, palms facing forward.',
      'Keep your elbows by your sides and curl the bar toward your shoulders.',
      'Lower it slowly until your arms are straight.',
    ],
    'Swinging your hips to lift the bar.',
  ),
  'db-curl': guide(
    [
      'Stand tall with a dumbbell in each hand, palms facing forward.',
      'Keep your elbows by your sides and curl the weights toward your shoulders.',
      'Lower them slowly until your arms are straight.',
    ],
    'Letting your elbows drift forward, or swinging the weights.',
  ),
  'hammer-curl': guide(
    [
      'Stand tall with a dumbbell in each hand, palms facing each other.',
      'Keep your palms facing in and curl the weights toward your shoulders.',
      'Lower them slowly until your arms are straight.',
    ],
    'Turning your palms up, which makes it a regular curl.',
  ),
  'incline-db-curl': guide(
    [
      'Set the bench to about 45 to 60 degrees. Sit back and let your arms hang straight down, palms facing forward.',
      'Curl the weights up without moving your upper arms.',
      'Lower them slowly until your arms are straight.',
    ],
    'Bringing your elbows forward, which loses the stretch.',
  ),
  'triceps-pushdown': guide(
    [
      'Stand facing a high pulley. Hold the bar or rope with your elbows bent and close to your sides.',
      'Push down until your arms are straight.',
      'Let your hands rise slowly, keeping your elbows in place.',
    ],
    'Leaning over the weight, or letting your elbows move forward.',
  ),
  'overhead-triceps-extension': guide(
    [
      'Attach a rope and face away from the pulley. Hold the rope behind your head with your elbows pointing up and forward.',
      'Straighten your arms without moving your upper arms much.',
      'Bend your elbows slowly until you feel a stretch in the backs of your arms.',
    ],
    'Arching your lower back. Put one foot forward for balance.',
  ),
  'db-overhead-triceps-extension': guide(
    [
      'Hold one dumbbell overhead with both hands. Check that it is secure.',
      'Bend your elbows and lower it slowly behind your head.',
      'Straighten your arms to lift it back overhead.',
    ],
    'Letting your elbows spread wide or your lower back arch.',
  ),
  'skull-crusher': guide(
    [
      'Lie on a bench and hold the bar over your shoulders with your arms straight, thumbs wrapped around it.',
      'Bend only your elbows and lower the bar slowly toward the top of your head.',
      'Straighten your arms to lift it back up. Use a spotter for heavy sets.',
    ],
    'Lowering quickly near your face. Start light and stay in control.',
  ),
  // Legs
  'back-squat': guide(
    [
      'Set the safety bars. Rest the bar across your upper back, not your neck, and stand with your feet about shoulder width.',
      'Tighten your stomach, then bend your knees and hips together. Keep your knees in line with your toes.',
      'Go as low as you can with a flat back and your heels down, then push the floor away to stand.',
    ],
    'Letting your knees cave in or your heels lift.',
  ),
  'front-squat': guide(
    [
      'Set the safety bars. Rest the bar on the front of your shoulders with your elbows high.',
      'Keep your chest up and squat down, with your knees in line with your toes.',
      'Push through your whole foot to stand, keeping your elbows high.',
    ],
    'Dropping your elbows, which tips the bar forward.',
  ),
  'goblet-squat': guide(
    [
      'Hold one dumbbell against your chest with both hands, feet about shoulder width.',
      'Squat down with your chest up and your knees in line with your toes.',
      'Push through your whole foot to stand.',
    ],
    'Letting the weight pull your chest forward.',
  ),
  'leg-press': guide(
    [
      'Sit with your back and hips against the pad and your feet about shoulder width on the plate. Release the safety handles.',
      'Bend your knees and lower the plate as far as you can with your hips still on the pad.',
      'Push until your legs are almost straight. Lock the safety handles when you finish.',
    ],
    'Letting your hips curl off the pad, or snapping your knees straight.',
  ),
  'hack-squat': guide(
    [
      'Put your shoulders under the pads, your back flat against the machine, and your feet about shoulder width. Release the safety handles.',
      'Lower yourself by bending your knees, keeping them in line with your toes.',
      'Push through your whole foot to come up. Lock the safety handles when you finish.',
    ],
    'Lifting your heels or letting your hips come off the pad.',
  ),
  'bulgarian-split-squat': guide(
    [
      'Hold a dumbbell in each hand and rest the top of your back foot on a bench behind you.',
      'Bend your front knee and lower yourself until your front thigh is about level with the floor.',
      'Push through your front foot to come up. Finish your reps, then switch legs.',
    ],
    'Standing so close to the bench that your front heel lifts.',
  ),
  'walking-lunge': guide(
    [
      'Stand tall with a dumbbell in each hand and take a long step forward.',
      'Lower your back knee until it is just above the floor.',
      'Push through your front foot and step straight into the next lunge with your other leg.',
    ],
    'Taking short steps, or letting your front knee cave in.',
  ),
  'leg-extension': guide(
    [
      'Sit with your back against the pad. Line your knees up with the machine’s hinge and put the ankle pad just above your feet.',
      'Straighten your legs, squeezing the fronts of your thighs.',
      'Lower the pad slowly.',
    ],
    'Kicking the weight up, or lifting your hips off the seat.',
  ),
  'reverse-nordic': guide(
    [
      'Kneel on something soft with your body upright and the tops of your feet on the floor.',
      'Lean back slowly, keeping a straight line from your knees to your shoulders.',
      'Go only as far as you can control, then use the fronts of your thighs to come back up.',
    ],
    'Bending at your hips, or going too far too soon.',
  ),
  deadlift: guide(
    [
      'Stand with the bar over the middle of your feet. Push your hips back, bend your knees, and hold the bar just outside your legs.',
      'Flatten your back and tighten your stomach. Push the floor away, keeping the bar close to your legs.',
      'Stand tall, then push your hips back to lower the bar, bending your knees once it passes them.',
    ],
    'Rounding your back, or letting the bar drift away from you.',
  ),
  'romanian-deadlift': guide(
    [
      'Stand tall with the bar at your thighs and your knees slightly bent.',
      'Push your hips back and slide the bar down close to your legs, keeping your back flat.',
      'Stop when you feel a strong stretch in the backs of your thighs, then push your hips forward to stand.',
    ],
    'Rounding your back to go lower, or turning it into a squat.',
  ),
  'db-romanian-deadlift': guide(
    [
      'Stand tall with the dumbbells in front of your thighs and your knees slightly bent.',
      'Push your hips back and lower the weights close to your legs, keeping your back flat.',
      'Stop when you feel a strong stretch in the backs of your thighs, then push your hips forward to stand.',
    ],
    'Rounding your back to reach for the floor.',
  ),
  'seated-leg-curl': guide(
    [
      'Line your knees up with the machine’s hinge. Put the ankle pad behind your lower legs and lock the thigh pad down.',
      'Pull your heels down and back under the seat.',
      'Let your legs straighten slowly.',
    ],
    'Letting the weight pull your legs back up quickly.',
  ),
  'lying-leg-curl': guide(
    [
      'Lie face down with your knees just past the edge of the bench and the pad just above your heels.',
      'Curl your heels toward your glutes.',
      'Lower the pad slowly until your legs are almost straight.',
    ],
    'Lifting your hips off the bench.',
  ),
  'nordic-curl': guide(
    [
      'Kneel on something soft with your ankles held down securely. Keep your hands ready in front of you.',
      'Lean forward as slowly as you can, keeping a straight line from your knees to your shoulders.',
      'Catch yourself with your hands, then push off the floor to help yourself back up.',
    ],
    'Bending at your hips. This one is hard, so start with a few reps.',
  ),
  'hip-thrust': guide(
    [
      'Rest your upper back on a steady bench. Put the padded bar across your hips and your feet flat on the floor.',
      'Push through your heels and raise your hips until your body is level from shoulders to knees.',
      'Squeeze your glutes, then lower your hips slowly.',
    ],
    'Arching your lower back at the top. Keep your ribs down.',
  ),
  'db-hip-thrust': guide(
    [
      'Rest your upper back on a steady bench. Hold a dumbbell across your hips, with your feet flat on the floor.',
      'Push through your heels and raise your hips until your body is level from shoulders to knees.',
      'Squeeze your glutes, then lower your hips slowly.',
    ],
    'Arching your lower back at the top, or letting go of the dumbbell.',
  ),
  // Calves
  'standing-calf-raise': guide(
    [
      'Put your shoulders under the pads and the balls of your feet on the step. Let your heels drop until you feel a stretch.',
      'Push up onto your toes as high as you can.',
      'Pause, then lower your heels slowly.',
    ],
    'Bouncing at the bottom, or bending your knees to help.',
  ),
  'seated-calf-raise': guide(
    [
      'Put the pad just above your knees and the balls of your feet on the step. Let your heels drop until you feel a stretch.',
      'Push up onto your toes as high as you can.',
      'Pause, then lower your heels slowly.',
    ],
    'Doing quick, short reps.',
  ),
  'single-leg-calf-raise': guide(
    [
      'Stand with the ball of one foot on a step, holding something steady. Let your heel drop until you feel a stretch.',
      'Push up onto your toes as high as you can.',
      'Lower your heel slowly. Finish your reps, then switch legs.',
    ],
    'Pulling yourself up with your hands.',
  ),
  // Abs
  'cable-crunch': guide(
    [
      'Kneel facing a high pulley and hold the rope beside your head.',
      'Curl your ribs down toward your hips, rounding your back on purpose.',
      'Come back up slowly, keeping your hips still.',
    ],
    'Pulling with your arms, or sitting back onto your heels.',
  ),
  'hanging-leg-raise': guide(
    [
      'Hang from a bar with your arms straight and your stomach tight.',
      'Raise your legs in front of you until they are about level with the floor, tipping your hips up.',
      'Lower them slowly without swinging.',
    ],
    'Swinging your legs. Bend your knees to make it easier.',
  ),
  plank: guide(
    [
      'Rest on your forearms with your elbows under your shoulders and your toes on the floor.',
      'Make a straight line from head to heels, and tighten your stomach and glutes.',
      'Hold it while breathing normally. Log the seconds you held it as your reps.',
    ],
    'Letting your hips sag or rise.',
  ),
}
