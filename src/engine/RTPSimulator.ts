import { GAME_CONFIG } from "../config/gameConfig";
import { randomSymbol, getRandomBombValue } from "./RNG";
import { findWinningCells, calculateWin } from "./WinEngine";
import {
  shouldTriggerBonus,
  shouldRetriggerBonus,
  collectSpinBombTotal,
} from "./BonusEngine";
import type { SymbolType } from "../config/gameConfig";

type SimCell = {
  symbolType: SymbolType;
  bombValue?: number;
};

function createGrid(isBonusMode: boolean): SimCell[][] {
  const grid: SimCell[][] = [];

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

function refillGrid(grid: SimCell[][], winners: SimCell[], isBonusMode: boolean) {
  const winnerSet = new Set(winners);

  for (let col = 0; col < GAME_CONFIG.grid.cols; col++) {
    const remaining: SimCell[] = [];

    for (let row = GAME_CONFIG.grid.rows - 1; row >= 0; row--) {
      const cell = grid[row][col];

      if (!winnerSet.has(cell)) {
        remaining.push(cell);
      }
    }

    const missing = GAME_CONFIG.grid.rows - remaining.length;

    for (let i = 0; i < missing; i++) {
      const symbolType = randomSymbol(isBonusMode);

      remaining.push({
        symbolType,
        bombValue: symbolType === "BOMB" ? getRandomBombValue() : undefined,
      });
    }

    for (let row = GAME_CONFIG.grid.rows - 1; row >= 0; row--) {
      grid[row][col] = remaining[GAME_CONFIG.grid.rows - 1 - row];
    }
  }
}

function playTumbles(grid: SimCell[][], bet: number, isBonusMode: boolean): number {
  let totalWin = 0;
  let safety = 0;

  while (safety < 50) {
    safety++;

    let bonusMultiplier = 1;

    if (isBonusMode) {
      const bombTotal = collectSpinBombTotal(grid);
      bonusMultiplier = Math.max(1, bombTotal);
    }

    const winners = findWinningCells(grid);

    if (winners.length === 0) break;

    const win = calculateWin(winners, bet, bonusMultiplier, isBonusMode);
    totalWin += win;

    const maxWin = bet * GAME_CONFIG.limits.maxWinMultiplier;

    if (totalWin >= maxWin) {
      return maxWin;
    }

    refillGrid(grid, winners, isBonusMode);
  }

  return totalWin;
}

function playBonus(bet: number): number {
  let bonusWin = 0;
  let spinsLeft = GAME_CONFIG.bonus.freeSpins;

  while (spinsLeft > 0) {
    const grid = createGrid(true);

    bonusWin += playTumbles(grid, bet, true);

    if (shouldRetriggerBonus(grid)) {
      spinsLeft += GAME_CONFIG.bonus.retriggerSpins;
    }

    spinsLeft--;

    const maxWin = bet * GAME_CONFIG.limits.maxWinMultiplier;

    if (bonusWin >= maxWin) {
      return maxWin;
    }
  }

  return bonusWin;
}

export function simulateRTP(rounds = 100000, bet = 100) {
  let totalBet = 0;
  let totalWin = 0;
  let bonusCount = 0;
  let maxWinCount = 0;

  const maxWin = bet * GAME_CONFIG.limits.maxWinMultiplier;

  for (let i = 0; i < rounds; i++) {
    totalBet += bet;

    const grid = createGrid(false);

    let roundWin = playTumbles(grid, bet, false);

    if (shouldTriggerBonus(grid)) {
      bonusCount++;
      roundWin += playBonus(bet);
    }

    if (roundWin >= maxWin) {
      roundWin = maxWin;
      maxWinCount++;
    }

    totalWin += roundWin;
  }

  const rtp = totalWin / totalBet;
  const hitRate = totalWin > 0 ? undefined : undefined;

  console.table([{
    rounds,
    bet,
    totalBet,
    totalWin,
    RTP: `${(rtp * 100).toFixed(2)}%`,
    houseEdge: `${((1 - rtp) * 100).toFixed(2)}%`,
    bonusFrequency: `1 in ${(rounds / Math.max(1, bonusCount)).toFixed(1)}`,
    maxWinHits: maxWinCount,
  }]);

  return {
    rounds,
    bet,
    totalBet,
    totalWin,
    rtp,
    bonusCount,
    maxWinCount,
  };
}