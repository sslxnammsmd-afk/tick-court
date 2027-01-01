// Synthetic, device-independent event traces. Times and positions use integers.
export const cases = [
  {
    id: 'finish',
    query: 'deadline last frame',
    symptom: 'A shot at the buzzer counted',
    invariant:
      'A target opening at tick 80 for 12 ticks accepts 80 through 91. The end tick is exclusive.',
    trace: [
      { open: 80, duration: 12, at: 79 },
      { open: 80, duration: 12, at: 80 },
      { open: 80, duration: 12, at: 91 },
      { open: 80, duration: 12, at: 92 },
    ],
    expected: [false, true, true, false],
    fault: 'An inclusive upper bound grants a thirteenth tick.',
    fix: 'Compare the timestamp with open <= at && at < open + duration. Test the ticks on both sides of both boundaries.',
    control:
      'Move open and all attempts forward by the same number of ticks. The decisions must be unchanged.',
    limit:
      'Some designs deliberately include a grace period. Add it to duration and document how raw time becomes a tick.',
  },
  {
    id: 'photo',
    query: 'simultaneous input order',
    symptom: 'The left player wins every tie',
    invariant:
      'A round awards two points total. Valid shots in the earliest tick split them equally. Each player may score only once.',
    trace: [
      { tick: 20, player: 'B' },
      { tick: 20, player: 'A' },
      { tick: 20, player: 'B' },
    ],
    expected: { A: 1, B: 1 },
    fault: 'Resolving inside the first handler lets dispatch order select the winner.',
    fix: 'Buffer until the tick closes. Find the earliest tick, then take the set of player IDs at that tick before scoring.',
    control:
      'Reverse the event list. The score must stay equal. Move B one tick later on both occurrences and A should win outright.',
    limit:
      'This assumes valid shots already share a simulation clock. It cannot estimate network delay or compensate for a slow controller.',
  },
  {
    id: 'blur',
    query: 'focus stuck key',
    symptom: 'A runner moves after switching windows',
    invariant:
      'Only focused ticks with the right key held advance the runner. Focus loss clears pressed keys and focus gain never replays them.',
    trace: ['down', 'tick', 'blur', 'tick', 'focus', 'tick', 'down', 'tick', 'up', 'tick'],
    expected: [1, 1, 1, 2, 2],
    fault: 'The release occurred in another window. The local pressed-key set survived the blur.',
    fix: 'Clear held input on blur or visibility loss. On resume require a fresh keydown. Treat duplicate down events as idempotent.',
    control:
      'Insert a second down before blur. No extra movement should occur. A normal release without blur must also cancel motion.',
    limit:
      'This models one direction, with no inertia. Engines that preserve momentum must inspect commanded movement separately from velocity.',
  },
  {
    id: 'resume',
    query: 'pause resume jump',
    symptom: 'Time advances during a pause',
    invariant:
      'Sample wall time in milliseconds. The first resumed frame establishes a baseline. It consumes none of the preceding gap.',
    trace: [
      { ms: 0, event: 'start' },
      { ms: 16, event: 'frame' },
      { ms: 16, event: 'pause' },
      { ms: 4000, event: 'resume' },
      { ms: 4016, event: 'frame' },
    ],
    expected: [0, 16, 16, 16, 32],
    fault:
      'The resumed frame uses the pre-pause timestamp and charges the whole gap to the simulation.',
    fix: 'Rebase the wall timestamp at resume and keep the existing simulation time. Preserve only the pre-pause substep remainder.',
    control:
      'Lengthen the pause by ten seconds without changing active time. Simulated elapsed time must stay at 32 ms.',
    limit:
      'Wall-clock countdowns, idle rewards and server deadlines often intentionally advance offline. Do not apply this rule to those clocks.',
  },
  {
    id: 'scale',
    query: 'canvas pointer offset',
    symptom: 'A button misses after resizing',
    invariant:
      'The borderless drawing area has a 960 by 540 logical grid. Map viewport client coordinates into that grid and exclude right and bottom edges.',
    trace: [
      { left: 40, top: 70, width: 480, height: 270, x: 280, y: 205 },
      { left: 40, top: 70, width: 480, height: 270, x: 520, y: 205 },
      { left: 40, top: 70, width: 480, height: 270, x: 39, y: 90 },
    ],
    expected: [[480, 270], null, null],
    fault:
      'Subtracting the origin without scaling leaves hits in CSS pixels. Multiplying by devicePixelRatio also fails under CSS zoom.',
    fix: 'Subtract the rendered content origin, reject outside points, scale by logical size divided by displayed size and floor once.',
    control:
      'Double the displayed size and pointer displacement together. The central point must still map to [480,270]. Translate the origin and pointer together too.',
    limit:
      'Measure the actual content rectangle, excluding letterboxing. A rotated or skewed canvas needs an inverse transform first.',
  },
  {
    id: 'drift',
    query: 'framerate fractional drift',
    symptom: 'Faster displays make a timer run slow',
    invariant:
      'For a 60 Hz fixed step and integer microsecond deltas, groupings of the same elapsed time must produce identical tick counts and residual credit.',
    trace: [8333, 8333, 8334, 8333, 8333, 8334],
    expected: { ticks: 3, credit: 0 },
    fault:
      'Flooring every frame separately discards the fraction. Here none of the six frames reaches a tick in isolation.',
    fix: 'Add dt_us times 60 to credit. Consume one tick per million units and carry the remainder, avoiding a rounded 16.67 ms step.',
    control:
      'Replace all six frames with one 50000 microsecond interval. Both schedules should advance three ticks.',
    limit:
      'All products must be safe integers. Disable deliberate catch-up truncation for this check, or compare only schedules inside the configured cap.',
  },
]
