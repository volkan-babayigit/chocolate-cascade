import { GAME_CONFIG } from "../config/gameConfig";
import type { SymbolType } from "../config/gameConfig";

export type WinCell = {
  symbolType: SymbolType;
};

export function findWinningCells<T extends WinCell>(cells: T[][]): T[] {
  const groups = new Map<SymbolType, T[]>();

  for (const row of cells) {
    for (const cell of row) {
      if (cell.symbolType === "KEY" || cell.symbolType === "BOMB") continue;

      const group = groups.get(cell.symbolType) ?? [];
      group.push(cell);
      groups.set(cell.symbolType, group);
    }
  }

  return Array.from(groups.values())
    .filter((group) => group.length >= 8)
    .flat();
}

export function calculateWin<T extends WinCell>(
  winners: T[],
  bet: number,
  bonusMultiplier: number,
  isBonusMode: boolean
): number {
  const counts = new Map<SymbolType, number>();

  for (const cell of winners) {
    const currentCount = counts.get(cell.symbolType) ?? 0;
    counts.set(cell.symbolType, currentCount + 1);
  }

  let win = 0;

  for (const [symbol, count] of counts.entries()) {
    win += bet * GAME_CONFIG.symbols[symbol].payout * (count / 8);
  }

  if (isBonusMode) {
    win *= bonusMultiplier;
  }

  return Math.floor(win);
}