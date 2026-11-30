import { GAME_CONFIG } from "../config/gameConfig";
import type { SymbolType } from "../config/gameConfig";
import { randomSymbol, getRandomBombValue } from "./RNG";

export type RoundCell = {
  symbolType: SymbolType;
  bombValue?: number;
};

export type RoundGrid = RoundCell[][];

export type RoundResult = {
  grid: RoundGrid;
  bet: number;
  isBonusMode: boolean;
  createdAt: number;
};

export function generateRoundGrid(isBonusMode: boolean): RoundGrid {
  const grid: RoundGrid = [];

  for (let row = 0; row < GAME_CONFIG.grid.rows; row++) {
    grid[row] = [];

    for (let col = 0; col < GAME_CONFIG.grid.cols; col++) {
      const symbolType = randomSymbol(isBonusMode);

      grid[row][col] = {
        symbolType,
        bombValue: symbolType === "BOMB" ? getRandomBombValue() : undefined,
      };
    }
  }

  return grid;
}

export function generateRoundResult(
  bet: number,
  isBonusMode: boolean
): RoundResult {
  return {
    grid: generateRoundGrid(isBonusMode),
    bet,
    isBonusMode,
    createdAt: Date.now(),
  };
}