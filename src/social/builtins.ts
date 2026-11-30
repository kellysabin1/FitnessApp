// Built-in challenges: ready-made versions of programs people commonly do together. Picking one fills in
// the new-challenge form (everything stays editable). Names are rep.'s own.

export interface BuiltInChallenge {
  key: string;
  name: string;
  /** one line for the picker card */
  blurb: string;
  description: string;
  days: number;
  tasks: string[];
  scoring: { workouts: boolean; steps: boolean; streaks: boolean };
  stepGoal: number;
  /** shown on the card, e.g. "Hard" */
  level: 'Easy' | 'Medium' | 'Hard';
}

export const BUILT_IN_CHALLENGES: BuiltInChallenge[] = [
  {
    key: 'discipline75',
    name: '75-day discipline',
    blurb: 'The strict one: two workouts, a gallon of water and no cheat meals — every day for 75 days.',
    description:
      'Every daily goal, every day, for 75 days. One of the two workouts has to be outdoors. The traditional rule: miss a day and you start over — decide as a group whether you play it that strict.',
    days: 75,
    tasks: [
      'Two 45-min workouts (one outdoors)',
      'Drink a gallon (3.8 L) of water',
      'Follow your diet — no cheat meals or alcohol',
      'Read 10 pages',
      'Take a progress photo',
    ],
    scoring: { workouts: true, steps: false, streaks: true },
    stepGoal: 8000,
    level: 'Hard',
  },
  {
    key: 'balance75',
    name: '75-day balance',
    blurb: 'The sustainable version: move daily, drink water, read, eat well — with room for a real life.',
    description:
      '45 minutes of movement a day (one active-recovery day a week is fine), 3 L of water, 10 pages, and eating well — alcohol only on social occasions. 75 days, no starting over.',
    days: 75,
    tasks: [
      '45 min of movement (active recovery counts once a week)',
      'Drink 3 L of water',
      'Read 10 pages',
      'Eat well — drink only socially',
    ],
    scoring: { workouts: true, steps: false, streaks: true },
    stepGoal: 8000,
    level: 'Medium',
  },
  {
    key: 'steps30',
    name: '30-day 10K steps',
    blurb: '10,000 steps a day for a month, plus a little stretching and fresh air.',
    description: 'Hit 10,000 steps every day for 30 days. Steps earn points automatically; tick off the daily goals as you go.',
    days: 30,
    tasks: ['Hit 10,000 steps', 'Walk outside for 20 min', 'Stretch for 10 min'],
    scoring: { workouts: true, steps: true, streaks: true },
    stepGoal: 10000,
    level: 'Easy',
  },
];
