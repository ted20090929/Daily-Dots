/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type MoodType = 'bad' | 'ok' | 'good';

export interface MoodRecord {
  mood: MoodType;
  note: string;
  photo?: string;
}

export interface DotData {
  id: string; // Format: "YYYY-MM-DD"
  dateStr: string; // Format: "M/D"
  month: number;
  day: number;
  isToday: boolean;
}

export interface YearStats {
  total: number;
  recorded: number;
  unrecorded: number;
  goodCount: number;
  okCount: number;
  badCount: number;
  streak: number;
}
