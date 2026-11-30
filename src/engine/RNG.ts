import { GAME_CONFIG } from "../config/gameConfig";
import type { SymbolType } from "../config/gameConfig";

const NORMAL_SYMBOLS = Object.keys(GAME_CONFIG.symbols).filter(
  (symbol) => symbol !== "KEY" && symbol !== "BOMB"
) as SymbolType[];

export function pickWeightedSymbol(): SymbolType {
  const weightedSymbols = NORMAL_SYMBOLS.map((symbol) => ({
    symbol,
    weight: GAME_CONFIG.symbols[symbol].weight,
  }));

  const totalWeight = weightedSymbols.reduce(
    (sum, item) => sum + item.weight,
    0
  );

  let roll = Math.random() * totalWeight;

  for (const item of weightedSymbols) {
    roll -= item.weight;

    if (roll <= 0) {
      return item.symbol;
    }
  }

  return NORMAL_SYMBOLS[0];
}

export function randomSymbol(isBonusMode: boolean): SymbolType {
  const r = Math.random();

  if (isBonusMode) {
    if (r < GAME_CONFIG.bonusMode.bombChance) {
      return "BOMB";
    }

    if (
      r <
      GAME_CONFIG.bonusMode.bombChance + GAME_CONFIG.bonusMode.keyChance
    ) {
      return "KEY";
    }

    return pickWeightedSymbol();
  }

  if (r < GAME_CONFIG.normalMode.keyChance) {
    return "KEY";
  }

  return pickWeightedSymbol();
}

export function getRandomBombValue(): number {
  const values = GAME_CONFIG.bombs.values;
  const weights = GAME_CONFIG.bombs.weights;

  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  let roll = Math.random() * totalWeight;

  for (let i = 0; i < values.length; i++) {
    const weight = weights[i] ?? 0;
    roll -= weight;

    if (roll <= 0) {
      return values[i] ?? 2;
    }
  }

  return 2;
}