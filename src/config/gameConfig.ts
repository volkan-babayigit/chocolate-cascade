export const GAME_CONFIG = {
  grid: {
    rows: 5,
    cols: 6,
    size: 90,
    gap: 12,
  },

  bonus: {
    triggerKeys: 4,
    freeSpins: 10,
    retriggerKeys: 3,
    retriggerSpins: 2,
    buyFeatureMultiplier: 100,
  },

limits: {
  startingBalance: 2000 as number,
  defaultBet: 50 as number,
  minBet: 10 as number,
  maxWinMultiplier: 5000 as number,
},

  normalMode: {
    keyChance: 0.03,
    bombChance: 0,
  },

  bonusMode: {
    keyChance: 0.03,
    bombChance: 0.08,
  },

  symbols: {
    CHOC: { color: 0x6b351f, payout: 0.4, weight: 18 },
    BAR: { color: 0xb87922, payout: 0.5, weight: 16 },
    CAKE: { color: 0xf5b5bd, payout: 0.7, weight: 14 },
    DONUT: { color: 0xe75f9c, payout: 0.9, weight: 12 },
    CANDY: { color: 0xff4d3d, payout: 1.1, weight: 10 },
    COOKIE: { color: 0xc58b4b, payout: 1.4, weight: 8 },
    CREAM: { color: 0xfff0c2, payout: 1.8, weight: 6 },
    STAR: { color: 0xffd700, payout: 2.3, weight: 4 },
    GUMMY: { color: 0x66d9ff, payout: 3, weight: 3 },
    KEY: { color: 0xffe066, payout: 0, weight: 0 },
    BOMB: { color: 0x222222, payout: 0, weight: 0 },
  },

  bombs: {
    values: [2, 3, 5, 10, 25, 50, 100],
    weights: [45, 14, 7, 3.5, 1.2, 0.35, 0.08],
  },
} as const;

export type SymbolType = keyof typeof GAME_CONFIG.symbols;