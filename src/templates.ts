import type { Goal } from './store';

/** What a starter needs: a gym (machines, cables), dumbbells, or nothing but a mat. */
export type Needs = 'gym' | 'dumbbells' | 'none';
export type Focus = 'lower' | 'upper' | 'mat' | 'mobility' | 'cardio';
export type Template = { title: string; exercises: string[]; goals?: Goal[]; needs?: Needs; focus?: Focus };

// Quick-start templates covering strength, pilates, mobility and cardio.
export const TEMPLATES: Template[] = [
  {
    title: 'Glutes & hamstrings',
    needs: 'gym',
    focus: 'lower',
    exercises: ['Hip Thrust', 'Romanian Deadlift', 'Bulgarian Split Squat', 'Cable Kickback', 'Hip Abduction Machine'],
    goals: ['grow_glutes', 'build_strength', 'recomp'],
  },
  {
    title: 'Upper body',
    needs: 'gym',
    focus: 'upper',
    exercises: ['Lat Pulldown', 'Dumbbell Bench Press', 'Seated Cable Row', 'Lateral Raise', 'Bicep Curl', 'Tricep Rope Pushdown'],
    goals: ['build_strength', 'recomp'],
  },
  {
    title: 'Quads & core',
    needs: 'gym',
    focus: 'lower',
    exercises: ['Goblet Squat', 'Leg Press', 'Walking Lunge', 'Leg Extension', 'Dead Bug', 'Plank'],
    goals: ['grow_glutes', 'build_strength'],
  },
  {
    title: 'Mat Pilates',
    needs: 'none',
    focus: 'mat',
    exercises: ['The Hundred', 'Roll Up', 'Single Leg Stretch', 'Criss Cross', 'Side-Lying Leg Series', 'Swan'],
    goals: ['flexibility', 'consistency'],
  },
  {
    title: 'Mobility reset',
    needs: 'none',
    focus: 'mobility',
    exercises: ['Cat-Cow', 'World’s Greatest Stretch', '90/90 Hip Switch', 'Pigeon Pose', 'Thoracic Rotation'],
    goals: ['flexibility'],
  },
  {
    title: 'Zone 2 + walk',
    needs: 'none',
    focus: 'cardio',
    exercises: ['Incline Walk', 'Zone 2 Cycling'],
    goals: ['endurance', 'lose_fat', 'consistency'],
  },
];
