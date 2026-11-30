type SymbolType =
  | "CHOC"
  | "BAR"
  | "CAKE"
  | "DONUT"
  | "CANDY"
  | "COOKIE"
  | "CREAM"
  | "STAR"
  | "GUMMY"
  | "KEY"
  | "BOMB";

const ROWS = 5;
const COLS = 6;
const BET = 1;

const SYMBOLS: SymbolType[] = [
  "CHOC",
  "BAR",
  "CAKE",
  "DONUT",
  "CANDY",
  "COOKIE",
  "CREAM",
  "STAR",
  "GUMMY",
];

const PAYOUTS: Record<SymbolType, number> = {
  CHOC: 1.1,
  BAR: 1.2,
  CAKE: 1.4,
  DONUT: 1.6,
  CANDY: 1.9,
  COOKIE: 2.3,
  CREAM: 2.8,
  STAR: 3.4,
  GUMMY: 4.2,
  KEY: 0,
  BOMB: 0,
};

const BOMB_VALUES = [2, 3, 5, 10, 25, 50, 100];
const BOMB_WEIGHTS = [45, 14, 7, 3.5, 1.2, 0.35, 0.08];

function weightedPick<T>(items: T[], weights: number[]): T {
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = Math.random() * total;

  for (let i = 0; i < items.length; i++) {
    roll -= weights[i];

    if (roll <= 0) return items[i];
  }

  return items[0];
}

function randomBombValue(): number {
  return weightedPick(BOMB_VALUES, BOMB_WEIGHTS);
}

function randomBaseSymbol(): SymbolType {
  const r = Math.random();

  if (r < 0.03) return "KEY";

  return SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)];
}

function randomBonusSymbol(): SymbolType {
  const r = Math.random();

  if (r < 0.12) return "BOMB";
  if (r < 0.15) return "KEY";

  return SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)];
}

function createGrid(bonusMode: boolean): SymbolType[][] {
  const grid: SymbolType[][] = [];

  for (let r = 0; r < ROWS; r++) {
    grid[r] = [];

    for (let c = 0; c < COLS; c++) {
      grid[r][c] = bonusMode ? randomBonusSymbol() : randomBaseSymbol();
    }
  }

  return grid;
}

function countKeys(grid: SymbolType[][]): number {
  let count = 0;

  for (const row of grid) {
    for (const symbol of row) {
      if (symbol === "KEY") count++;
    }
  }

  return count;
}

function findWins(grid: SymbolType[][]): SymbolType[] {
  const counts = new Map<SymbolType, number>();

  for (const row of grid) {
    for (const symbol of row) {
      if (symbol === "KEY" || symbol === "BOMB") continue;
      counts.set(symbol, (counts.get(symbol) || 0) + 1);
    }
  }

  const winners: SymbolType[] = [];

  for (const [symbol, count] of counts.entries()) {
    if (count >= 8) {
      for (let i = 0; i < count; i++) winners.push(symbol);
    }
  }

  return winners;
}

function calculateWin(winners: SymbolType[], multiplier: number): number {
  const counts = new Map<SymbolType, number>();

  for (const symbol of winners) {
    counts.set(symbol, (counts.get(symbol) || 0) + 1);
  }

  let win = 0;

  for (const [symbol, count] of counts.entries()) {
    win += BET * PAYOUTS[symbol] * (count / 8);
  }

  return win * multiplier;
}

function tumble(grid: SymbolType[][], bonusMode: boolean): SymbolType[][] {
  const winners = findWins(grid);
  const winningTypes = new Set(winners);

  for (let c = 0; c < COLS; c++) {
    const remaining: SymbolType[] = [];

    for (let r = ROWS - 1; r >= 0; r--) {
      const symbol = grid[r][c];

      if (!winningTypes.has(symbol)) {
        remaining.push(symbol);
      }
    }

    const missing = ROWS - remaining.length;
    const newSymbols: SymbolType[] = [];

    for (let i = 0; i < missing; i++) {
      newSymbols.push(bonusMode ? randomBonusSymbol() : randomBaseSymbol());
    }

    const finalColumn = [...remaining, ...newSymbols];

    for (let r = ROWS - 1; r >= 0; r--) {
      grid[r][c] = finalColumn[ROWS - 1 - r];
    }
  }

  return grid;
}

function collectBombMultiplier(grid: SymbolType[][]): number {
  let sum = 0;

  for (const row of grid) {
    for (const symbol of row) {
      if (symbol === "BOMB") {
        sum += randomBombValue();
      }
    }
  }

  return sum;
}

function playBaseRound(): number {
  let grid = createGrid(false);
  let totalWin = 0;

  while (true) {
    const winners = findWins(grid);

    if (winners.length === 0) break;

    totalWin += calculateWin(winners, 1);
    grid = tumble(grid, false);
  }

  if (countKeys(grid) >= 4) {
    totalWin += playBonusRound();
  }

  return totalWin;
}

function playBonusRound(): number {
  let totalTumbleWin = 0;
  let bombTotal = 0;
  let spins = 10;

  while (spins > 0) {
    let grid = createGrid(true);

    while (true) {
      bombTotal += collectBombMultiplier(grid);

      const winners = findWins(grid);

      if (winners.length === 0) break;

      const multiplier = Math.max(1, bombTotal);
      totalTumbleWin += calculateWin(winners, multiplier);

      grid = tumble(grid, true);
    }

    if (countKeys(grid) >= 3) {
      spins += 2;
    }

    spins--;
  }

  return totalTumbleWin;
}

export function simulateRTP(rounds = 100000) {
  let totalBet = 0;
  let totalReturn = 0;
  let bonusCount = 0;

  for (let i = 0; i < rounds; i++) {
    totalBet += BET;

    const before = totalReturn;
    const result = playBaseRound();

    totalReturn += result;

    if (result - before > 20) {
      bonusCount++;
    }
  }

  const rtp = totalReturn / totalBet;
  const houseEdge = 1 - rtp;

  console.log("Rounds:", rounds);
  console.log("Total Bet:", totalBet.toFixed(2));
  console.log("Total Return:", totalReturn.toFixed(2));
  console.log("RTP:", (rtp * 100).toFixed(2) + "%");
  console.log("House Edge:", (houseEdge * 100).toFixed(2) + "%");
  console.log("Estimated Bonus Frequency:", (bonusCount / rounds * 100).toFixed(2) + "%");
}