import type { LudoColor } from '../types/chat.ts';

export interface GridCoord {
  row: number;
  col: number;
}

export const LUDO_SEAT_COLORS: readonly LudoColor[] = ['violet', 'cyan', 'emerald', 'amber'];

export const LUDO_START_INDICES: Record<LudoColor, number> = {
  violet: 0,
  cyan: 13,
  emerald: 26,
  amber: 39,
};

export const LUDO_SAFE_INDICES: ReadonlySet<number> = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
export const LUDO_STAR_INDICES: ReadonlySet<number> = new Set([8, 21, 34, 47]);

// 52-square clockwise track on a 15x15 grid
export const LUDO_MAIN_TRACK: readonly GridCoord[] = [
  // 0..4: top-left arm exit heading right
  { row: 6, col: 1 },
  { row: 6, col: 2 },
  { row: 6, col: 3 },
  { row: 6, col: 4 },
  { row: 6, col: 5 },
  // 5..10: top arm left column heading up
  { row: 5, col: 6 },
  { row: 4, col: 6 },
  { row: 3, col: 6 },
  { row: 2, col: 6 },
  { row: 1, col: 6 },
  { row: 0, col: 6 },
  // 11: top turn
  { row: 0, col: 7 },
  // 12..17: top arm right column heading down
  { row: 0, col: 8 },
  { row: 1, col: 8 },
  { row: 2, col: 8 },
  { row: 3, col: 8 },
  { row: 4, col: 8 },
  { row: 5, col: 8 },
  // 18..23: right arm top row heading right
  { row: 6, col: 9 },
  { row: 6, col: 10 },
  { row: 6, col: 11 },
  { row: 6, col: 12 },
  { row: 6, col: 13 },
  { row: 6, col: 14 },
  // 24: right turn
  { row: 7, col: 14 },
  // 25..30: right arm bottom row heading left
  { row: 8, col: 14 },
  { row: 8, col: 13 },
  { row: 8, col: 12 },
  { row: 8, col: 11 },
  { row: 8, col: 10 },
  { row: 8, col: 9 },
  // 31..36: bottom arm right column heading down
  { row: 9, col: 8 },
  { row: 10, col: 8 },
  { row: 11, col: 8 },
  { row: 12, col: 8 },
  { row: 13, col: 8 },
  { row: 14, col: 8 },
  // 37: bottom turn
  { row: 14, col: 7 },
  // 38..43: bottom arm left column heading up
  { row: 14, col: 6 },
  { row: 13, col: 6 },
  { row: 12, col: 6 },
  { row: 11, col: 6 },
  { row: 10, col: 6 },
  { row: 9, col: 6 },
  // 44..49: left arm bottom row heading left
  { row: 8, col: 5 },
  { row: 8, col: 4 },
  { row: 8, col: 3 },
  { row: 8, col: 2 },
  { row: 8, col: 1 },
  { row: 8, col: 0 },
  // 50..51: left turn back to 0
  { row: 7, col: 0 },
  { row: 6, col: 0 },
];

// 5-cell safe home lane for each color (step 51..55)
export const LUDO_HOME_LANES: Record<LudoColor, readonly GridCoord[]> = {
  violet: [
    { row: 7, col: 1 },
    { row: 7, col: 2 },
    { row: 7, col: 3 },
    { row: 7, col: 4 },
    { row: 7, col: 5 },
  ],
  cyan: [
    { row: 1, col: 7 },
    { row: 2, col: 7 },
    { row: 3, col: 7 },
    { row: 4, col: 7 },
    { row: 5, col: 7 },
  ],
  emerald: [
    { row: 7, col: 13 },
    { row: 7, col: 12 },
    { row: 7, col: 11 },
    { row: 7, col: 10 },
    { row: 7, col: 9 },
  ],
  amber: [
    { row: 13, col: 7 },
    { row: 12, col: 7 },
    { row: 11, col: 7 },
    { row: 10, col: 7 },
    { row: 9, col: 7 },
  ],
};

// 4 home yard base token positions (step === -1)
export const LUDO_HOME_YARDS: Record<LudoColor, readonly GridCoord[]> = {
  violet: [
    { row: 1.5, col: 1.5 },
    { row: 1.5, col: 3.5 },
    { row: 3.5, col: 1.5 },
    { row: 3.5, col: 3.5 },
  ],
  cyan: [
    { row: 1.5, col: 10.5 },
    { row: 1.5, col: 12.5 },
    { row: 3.5, col: 10.5 },
    { row: 3.5, col: 12.5 },
  ],
  emerald: [
    { row: 10.5, col: 10.5 },
    { row: 10.5, col: 12.5 },
    { row: 12.5, col: 10.5 },
    { row: 12.5, col: 12.5 },
  ],
  amber: [
    { row: 10.5, col: 1.5 },
    { row: 10.5, col: 3.5 },
    { row: 12.5, col: 1.5 },
    { row: 12.5, col: 3.5 },
  ],
};

// Center goal token resting offsets (step === 56)
export const LUDO_GOAL_COORDS: Record<LudoColor, GridCoord> = {
  violet: { row: 7, col: 6.2 },
  cyan: { row: 6.2, col: 7 },
  emerald: { row: 7, col: 7.8 },
  amber: { row: 7.8, col: 7 },
};

export function getRingIndex(color: LudoColor, step: number): number | null {
  if (step < 0 || step > 50) return null;
  return (LUDO_START_INDICES[color] + step) % 52;
}

export function getTokenGridCoord(color: LudoColor, tokenId: number, step: number): GridCoord {
  if (step === -1) {
    return LUDO_HOME_YARDS[color][tokenId % 4];
  }
  if (step >= 0 && step <= 50) {
    const idx = (LUDO_START_INDICES[color] + step) % 52;
    return LUDO_MAIN_TRACK[idx];
  }
  if (step >= 51 && step <= 55) {
    return LUDO_HOME_LANES[color][step - 51];
  }
  // step === 56 (finished at center)
  const base = LUDO_GOAL_COORDS[color];
  const jitter = (tokenId - 1.5) * 0.18;
  if (color === 'violet' || color === 'emerald') {
    return { row: base.row + jitter, col: base.col };
  }
  return { row: base.row, col: base.col + jitter };
}

export function getColorMeta(color: LudoColor): {
  label: string;
  hex: string;
  light: string;
  ring: string;
  bgSoft: string;
} {
  switch (color) {
    case 'violet':
      return {
        label: 'Purple',
        hex: '#8B5CF6',
        light: '#C4B5FD',
        ring: '#A855F7',
        bgSoft: 'rgba(139, 92, 246, 0.18)',
      };
    case 'cyan':
      return {
        label: 'Blue',
        hex: '#0EA5E9',
        light: '#7DD3FC',
        ring: '#38BDF8',
        bgSoft: 'rgba(14, 165, 233, 0.18)',
      };
    case 'emerald':
      return {
        label: 'Emerald',
        hex: '#10B981',
        light: '#6EE7B7',
        ring: '#34D399',
        bgSoft: 'rgba(16, 185, 129, 0.18)',
      };
    case 'amber':
      return {
        label: 'Gold',
        hex: '#F59E0B',
        light: '#FCD34D',
        ring: '#FBBF24',
        bgSoft: 'rgba(245, 158, 11, 0.18)',
      };
  }
}

export function computeSeatsForMaxPlayers(maxPlayers: 2 | 4): Array<{ seatIndex: number; color: LudoColor }> {
  if (maxPlayers === 2) {
    return [
      { seatIndex: 0, color: 'violet' },
      { seatIndex: 2, color: 'emerald' },
    ];
  }
  return [
    { seatIndex: 0, color: 'violet' },
    { seatIndex: 1, color: 'cyan' },
    { seatIndex: 2, color: 'emerald' },
    { seatIndex: 3, color: 'amber' },
  ];
}
