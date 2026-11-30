import { GAME_CONFIG } from "../config/gameConfig";
import type { SymbolType } from "../config/gameConfig";

export type BonusCell = {
  symbolType: SymbolType;
  bombValue?: number;
};

export function countKeys<T extends BonusCell>(cells: T[][]): number {
  let keyCount = 0;

  for (const row of cells) {
    for (const cell of row) {
      if (cell.symbolType === "KEY") {
        keyCount++;
      }
    }
  }

  return keyCount;
}

export function shouldTriggerBonus<T extends BonusCell>(cells: T[][]): boolean {
  return countKeys(cells) >= GAME_CONFIG.bonus.triggerKeys;
}

export function shouldRetriggerBonus<T extends BonusCell>(cells: T[][]): boolean {
  return countKeys(cells) >= GAME_CONFIG.bonus.retriggerKeys;
}

export function collectSpinBombTotal<T extends BonusCell>(cells: T[][]): number {
  let spinBombTotal = 0;

  for (const row of cells) {
    for (const cell of row) {
      if (cell.symbolType === "BOMB" && cell.bombValue) {
        spinBombTotal += cell.bombValue;
      }
    }
  }

  return spinBombTotal;
}

export function getBuyFreeSpinsCost(bet: number): number {
  return bet * GAME_CONFIG.bonus.buyFeatureMultiplier;
}