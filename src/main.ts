import { GAME_CONFIG } from "./config/gameConfig";
import type { SymbolType } from "./config/gameConfig";
import {
  Application,
  Assets,
  Container,
  Graphics,
  Sprite,
  Text,
  Texture,
} from "pixi.js";
import { randomSymbol, getRandomBombValue } from "./engine/RNG";
import { findWinningCells, calculateWin } from "./engine/WinEngine";
import {
  shouldTriggerBonus,
  shouldRetriggerBonus,
  collectSpinBombTotal,
  getBuyFreeSpinsCost,
} from "./engine/BonusEngine";
import { simulateRTP } from "./engine/RTPSimulator";
import { generateRoundResult } from "./engine/RoundEngine";
import { createRoundHash } from "./engine/ProvablyFair";

type GameState =
  | "IDLE"
  | "SPINNING"
  | "EVALUATING"
  | "TUMBLING"
  | "BONUS"
  | "PAYOUT";

type SlotCell = Container & {
  row: number;
  col: number;
  symbolType: SymbolType;
  bombValue?: number;
  symbolContainer: Container;
  box: Graphics;
  targetY: number;
  isReelSpinning: boolean;
  reelTicks: number;
  finalSymbol?: SymbolType;
};

type Particle = {
  graphic: Graphics;
  vx: number;
  vy: number;
  life: number;
};

type Sparkle = {
  dot: Graphics;
  speed: number;
};

type FloatingText = {
  text: Text;
  vy: number;
  life: number;
};

type SpinHistoryItem = {
  bet: number;
  win: number;
  multiplier: number;
  bonusTriggered: boolean;
};

let gameState: GameState = "IDLE";

const app = new Application();

await app.init({
  resizeTo: window,
  backgroundColor: 0x2b1326,
  antialias: true,
});

document.body.style.margin = "0";
document.body.style.overflow = "hidden";
document.body.appendChild(app.canvas);

const backgroundLayer = new Container();
const gameLayer = new Container();
const sparkleLayer = new Container();
const effectLayer = new Container();
const uiLayer = new Container();

app.stage.addChild(backgroundLayer);
app.stage.addChild(gameLayer);
app.stage.addChild(sparkleLayer);
app.stage.addChild(effectLayer);
app.stage.addChild(uiLayer);

const SYMBOL_ASSET_PATHS: Record<SymbolType, string> = {
  CHOC: "/assets/symbols/choc.png",
  BAR: "/assets/symbols/bar.png",
  CAKE: "/assets/symbols/cake.png",
  DONUT: "/assets/symbols/donut.png",
  CANDY: "/assets/symbols/candy.png",
  COOKIE: "/assets/symbols/cookie.png",
  CREAM: "/assets/symbols/cream.png",
  GUMMY: "/assets/symbols/gummy.png",
  STAR: "/assets/symbols/star.png",
  KEY: "/assets/symbols/key.png",
  BOMB: "/assets/symbols/bomb.png",
};

const symbolTextures = new Map<SymbolType, Texture>();

const SPEED_MODES = [
  { name: "Classic Cocoa", dropSpeed: 24, tumbleDelay: 900, bonusDelay: 900 },
  { name: "Caramel Rush", dropSpeed: 36, tumbleDelay: 600, bonusDelay: 600 },
  { name: "Chocolate Thunder", dropSpeed: 54, tumbleDelay: 350, bonusDelay: 350 },
];

const sparkles: Sparkle[] = [];
const particles: Particle[] = [];
const floatingTexts: FloatingText[] = [];
const spinHistory: SpinHistoryItem[] = [];
const historyTexts: Text[] = [];

const cells: SlotCell[][] = [];


let loadingText: Text;
let loadingBarBg: Graphics;
let loadingBarFill: Graphics;

let currentRoundResult: ReturnType<typeof generateRoundResult> | null = null;

let serverSeed = "CHOCO_SECRET_SERVER_SEED";
let clientSeed = "PLAYER123";
let nonce = 0;

let gridFrame: Graphics | null = null;
let speedModeIndex = 0;

let balance: number = GAME_CONFIG.limits.startingBalance;
let bet: number = GAME_CONFIG.limits.defaultBet;

let totalWin = 0;
let displayedWin = 0;
let winCounterTarget = 0;

let betInput = "";
let typingBet = false;

let bonusMode = false;
let bonusSpinsLeft = 0;
let bonusMultiplier = 1;
let bonusBombTotal = 0;

let autoBet = false;

let winAnimationActive = false;
let winAnimationTime = 0;
let winCells: SlotCell[] = [];

let shakeTime = 0;
let shakePower = 0;

let buyFsPriceText: Text | null = null;

let spinButton: Container;
let minusBetButton: Container;
let plusBetButton: Container;
let typeBetButton: Container;
let speedButton: Container;
let buyFsButton: Container;
let autoBetButton: Container;

let paytablePanel: Container | null = null;
let paytableVisible = false;

let paytableButton: Container;

const sounds = {
  spin: new Audio("/sounds/spin.mp3"),
  win: new Audio("/sounds/win.mp3"),
  tumble: new Audio("/sounds/tumble.mp3"),
  bonus: new Audio("/sounds/bonus.mp3"),
  bomb: new Audio("/sounds/bomb.mp3"),
  click: new Audio("/sounds/click.mp3"),
};

function currentSpeedMode() {
  return SPEED_MODES[speedModeIndex];
}

function playSound(name: keyof typeof sounds) {
  const original = sounds[name];
  const sound = original.cloneNode() as HTMLAudioElement;

  sound.volume = name === "tumble" ? 0.25 : 0.45;
  sound.playbackRate = 0.95 + Math.random() * 0.1;
  sound.play().catch(() => {});
}

function createText(text: string, x: number, y: number, color: string): Text {
  const label = new Text({
    text,
    style: {
      fill: color,
      fontSize: 24,
      fontWeight: "bold",
    },
  });

  label.x = x;
  label.y = y;
  uiLayer.addChild(label);

  return label;
}
const fairText = createText("", 40, 175, "#9fe8ff");
const balanceText = createText("", 40, 35, "#ffffff");
const winText = createText("", 40, 70, "#7CFF9B");
const bonusText = createText("", 40, 105, "#ffdf6e");
const messageText = createText("Click SPIN to play", 390, 40, "#ffe1b4");
const speedText = createText("", 40, 140, "#ffd1a8");

const bigWinText = new Text({
  text: "",
  style: {
    fill: "#ffdf6e",
    fontSize: 58,
    fontWeight: "bold",
    stroke: { color: "#5a2d1c", width: 8 },
  },
});5

bigWinText.anchor.set(0.5);
bigWinText.alpha = 0;
app.stage.addChild(bigWinText);

function togglePaytable() {
  paytableVisible = !paytableVisible;

  if (paytableVisible) {
    showPaytable();
  } else {
    hidePaytable();
  }
}

function addSpinHistory(item: SpinHistoryItem) {
  spinHistory.unshift(item);

  if (spinHistory.length > 6) {
    spinHistory.pop();
  }

  updateHistoryPanel();
}
async function preloadAssets(): Promise<void> {
  const entries = Object.entries(SYMBOL_ASSET_PATHS) as [
    SymbolType,
    string
  ][];

  loadingBarFill.clear();
  loadingBarFill.roundRect(0, 0, 0, 24, 12);
  loadingBarFill.fill(0xffd700);

  for (let index = 0; index < entries.length; index++) {
    const [symbolType, path] = entries[index];

    const startProgress = index / entries.length;

    loadingText.text = `Loading ${symbolType}... ${Math.floor(
      startProgress * 100
    )}%`;

    try {
      const texture = (await Assets.load(path)) as Texture;

      symbolTextures.set(symbolType, texture);
    } catch (error) {
      console.error(`Asset could not be loaded: ${path}`, error);

      loadingText.text = `LOAD ERROR: ${path}`;
      loadingText.style.fill = "#ff6666";

      throw error;
    }

    const progress = (index + 1) / entries.length;

    loadingBarFill.clear();
    loadingBarFill.roundRect(0, 0, 360 * progress, 24, 12);
    loadingBarFill.fill(0xffd700);

    loadingText.text = `Loading Chocolate Cascade... ${Math.round(
      progress * 100
    )}%`;
  }

  loadingText.text = "Chocolate Cascade Ready!";
}
function updateHistoryPanel() {
  for (const text of historyTexts) {
    uiLayer.removeChild(text);
  }

  historyTexts.length = 0;

  const title = new Text({
    text: "WIN HISTORY",
    style: {
      fill: "#ffdf6e",
      fontSize: 20,
      fontWeight: "bold",
    },
  });

  title.x = 20;
  title.y = 180;
  uiLayer.addChild(title);
  historyTexts.push(title);

  spinHistory.forEach((item, index) => {
    const row = new Text({
      text: `${index + 1}. Bet ${item.bet} | Win ${item.win} | x${item.multiplier.toFixed(
        2
      )}${item.bonusTriggered ? " | BONUS" : ""}`,
      style: {
        fill: item.win > 0 ? "#7CFF9B" : "#cccccc",
        fontSize: 16,
        fontWeight: "bold",
      },
    });

    row.x = 20;
    row.y = 210 + index * 24;

    uiLayer.addChild(row);
    historyTexts.push(row);
  });
}

function createLoadingScreen() {
  const screenW = app.screen.width;
  const screenH = app.screen.height;

  loadingText = new Text({
    text: "Loading Chocolate Cascade...",
    style: {
      fill: "#ffdf6e",
      fontSize: 30,
      fontWeight: "bold",
    },
  });

  loadingText.anchor.set(0.5);
  loadingText.x = screenW / 2;
  loadingText.y = screenH / 2 - 50;

  loadingBarBg = new Graphics();
  loadingBarBg.roundRect(0, 0, 360, 24, 12);
  loadingBarBg.fill(0x3b1a22);
  loadingBarBg.stroke({ color: 0xffd700, width: 3 });

  loadingBarBg.x = screenW / 2 - 180;
  loadingBarBg.y = screenH / 2;

  loadingBarFill = new Graphics();
  loadingBarFill.roundRect(0, 0, 0, 24, 12);
  loadingBarFill.fill(0xffd700);

  loadingBarFill.x = loadingBarBg.x;
  loadingBarFill.y = loadingBarBg.y;

  uiLayer.addChild(loadingText);
  uiLayer.addChild(loadingBarBg);
  uiLayer.addChild(loadingBarFill);
}

function updateUI() {
  balanceText.text = `Balance: ${balance} | Bet: ${bet}`;
  winText.text = `Total Win: ${Math.floor(displayedWin)}`;

  bonusText.text = bonusMode
    ? `BONUS | Spins: ${bonusSpinsLeft} | Spin Bomb: x${bonusMultiplier}`
    : "4 Keys unlock Bonus";

  speedText.text = `Mode: ${currentSpeedMode().name} | Auto: ${
    autoBet ? "ON" : "OFF"
  }`;

  if (buyFsPriceText) {
    buyFsPriceText.text = `Price: ${getBuyFreeSpinsCost(bet)}`;
  }
}

function showChocolateWinPhrase(winAmount: number) {
  const ratio = winAmount / bet;

  let phrase = "";

  if (ratio >= 500) phrase = "CHOCO LEGEND!";
  else if (ratio >= 200) phrase = "GOLDEN GANACHE!";
  else if (ratio >= 100) phrase = "MEGA CHOCOLATE!";
  else if (ratio >= 50) phrase = "SWEET EXPLOSION!";
  else if (ratio >= 20) phrase = "CREAMY WIN!";
  else if (ratio >= 10) phrase = "CHOCO DELIGHT!";

  if (!phrase) return;

  bigWinText.text = phrase;
  bigWinText.alpha = 1;
  bigWinText.scale.set(0.6);
}

function forEachCell(callback: (cell: SlotCell) => void) {
  for (const row of cells) {
    for (const cell of row) {
      callback(cell);
    }
  }
}

function createFloatingWinText(amount: number, x: number, y: number) {
  const text = new Text({
    text: `+${amount}`,
    style: {
      fill: "#7CFF9B",
      fontSize: 34,
      fontWeight: "bold",
      stroke: {
        color: "#1b0c14",
        width: 6,
      },
    },
  });

  text.anchor.set(0.5);
  text.x = x;
  text.y = y;

  effectLayer.addChild(text);

  floatingTexts.push({
    text,
    vy: -2.2,
    life: 1,
  });
}

function startScreenShake(power = 6, duration = 18) {
  shakePower = power;
  shakeTime = duration;
}

function updateFloatingTexts() {
  for (let i = floatingTexts.length - 1; i >= 0; i--) {
    const item = floatingTexts[i];

    item.text.y += item.vy;
    item.life -= 0.025;
    item.text.alpha = item.life;
    item.text.scale.x += 0.006;
    item.text.scale.y += 0.006;

    if (item.life <= 0) {
      effectLayer.removeChild(item.text);
      floatingTexts.splice(i, 1);
    }
  }
}

function updateScreenShake() {
  if (shakeTime <= 0) {
    gameLayer.x = 0;
    gameLayer.y = 0;
    return;
  }

  shakeTime--;

  gameLayer.x = (Math.random() - 0.5) * shakePower;
  gameLayer.y = (Math.random() - 0.5) * shakePower;

  shakePower *= 0.92;

  if (shakeTime <= 0) {
    gameLayer.x = 0;
    gameLayer.y = 0;
  }
}

function hidePaytable() {
  if (paytablePanel) {
    uiLayer.removeChild(paytablePanel);
    paytablePanel = null;
  }

  paytableVisible = false;
}

function showPaytable() {
  if (paytablePanel) {
  uiLayer.removeChild(paytablePanel);
  paytablePanel = null;
  }

  paytablePanel = new Container();

  const bg = new Graphics();
  bg.roundRect(0, 0, 420, 520, 24);
  bg.fill({ color: 0x1b0c14, alpha: 0.95 });
  bg.stroke({ color: 0xffd700, width: 4 });

  paytablePanel.addChild(bg);

  const title = new Text({
    text: "PAYTABLE",
    style: {
      fill: "#ffdf6e",
      fontSize: 30,
      fontWeight: "bold",
    },
  });

  title.x = 135;
  title.y = 20;
  paytablePanel.addChild(title);

  let y = 75;

  const normalSymbols = Object.keys(GAME_CONFIG.symbols).filter(
    (s) => s !== "KEY" && s !== "BOMB"
  ) as SymbolType[];

  for (const symbol of normalSymbols) {
    const row = new Text({
      text: `${symbol} — pays x${GAME_CONFIG.symbols[symbol].payout}`,
      style: {
        fill: "#ffffff",
        fontSize: 18,
        fontWeight: "bold",
      },
    });

    row.x = 35;
    row.y = y;
    paytablePanel.addChild(row);

    y += 30;
  }

  const rules = new Text({
    text:
      `\n8+ matching symbols pay.\n` +
      `${GAME_CONFIG.bonus.triggerKeys} Keys trigger ${GAME_CONFIG.bonus.freeSpins} Free Spins.\n` +
      `${GAME_CONFIG.bonus.retriggerKeys} Keys in bonus add ${GAME_CONFIG.bonus.retriggerSpins} spins.\n` +
      `Bombs appear only in bonus.\n` +
      `Bomb multipliers apply per spin only.\n` +
      `Buy Free Spins: x${GAME_CONFIG.bonus.buyFeatureMultiplier} bet.\n` +
      `Max Win: x${GAME_CONFIG.limits.maxWinMultiplier} bet.`,
    style: {
      fill: "#ffe1b4",
      fontSize: 16,
      fontWeight: "bold",
      lineHeight: 24,
    },
  });

  rules.x = 35;
  rules.y = y + 10;
  paytablePanel.addChild(rules);

  const close = new Text({
    text: "CLOSE",
    style: {
      fill: "#ff6666",
      fontSize: 20,
      fontWeight: "bold",
    },
  });

  close.x = 175;
  close.y = 470;
  close.eventMode = "static";
  close.cursor = "pointer";
  close.on("pointerdown", togglePaytable);

  paytablePanel.addChild(close);

  paytablePanel.x = app.screen.width / 2 - 210;
  paytablePanel.y = app.screen.height / 2 - 260;

  uiLayer.addChild(paytablePanel);
}

function createSymbol(type: SymbolType, bombValue?: number): Container {
  const symbol = new Container();

  const texture = symbolTextures.get(type);

  if (!texture) {
    console.error(`Texture not loaded for symbol: ${type}`);

    const fallback = new Graphics();
    fallback.circle(0, 0, 30);
    fallback.fill(0xff00ff);

    symbol.addChild(fallback);
    return symbol;
  }

  const sprite = new Sprite(texture);

  sprite.anchor.set(0.5);

  const maxSymbolSize = GAME_CONFIG.grid.size * 0.82;

  const textureWidth = Math.max(texture.width, 1);
  const textureHeight = Math.max(texture.height, 1);

  const scale = Math.min(
    maxSymbolSize / textureWidth,
    maxSymbolSize / textureHeight
  );

  sprite.scale.set(scale);

  symbol.addChild(sprite);

  if (type === "BOMB") {
    const multiplierText = new Text({
      text: `x${bombValue ?? 2}`,
      style: {
        fill: "#ffdf6e",
        fontSize: 22,
        fontWeight: "bold",
        stroke: {
          color: "#2b1326",
          width: 6,
        },
      },
    });

    multiplierText.anchor.set(0.5);
    multiplierText.y = 8;

    symbol.addChild(multiplierText);
  }

  return symbol;
}

function drawPolishedBackground() {
  backgroundLayer.removeChildren();

  const screenW = app.screen.width;
  const screenH = app.screen.height;

  const bg = new Graphics();

  bg.rect(0, 0, screenW, screenH);
  bg.fill(0x1b0c14);

  bg.circle(screenW * 0.25, screenH * 0.25, 420);
  bg.fill({ color: 0x5a2d1c, alpha: 0.35 });

  bg.circle(screenW * 0.75, screenH * 0.65, 520);
  bg.fill({ color: 0x7a2942, alpha: 0.28 });

  bg.circle(screenW * 0.5, screenH * 0.5, 650);
  bg.fill({ color: 0x2b1326, alpha: 0.55 });

  backgroundLayer.addChild(bg);

  const topGlow = new Graphics();
  topGlow.roundRect(12, 12, screenW - 24, 165, 26);
  topGlow.fill({ color: 0x3b1a22, alpha: 0.72 });
  topGlow.stroke({ color: 0xffd700, width: 2, alpha: 0.4 });
  backgroundLayer.addChild(topGlow);
}

function createSparkles() {
  sparkles.length = 0;
  sparkleLayer.removeChildren();

  for (let i = 0; i < 55; i++) {
    const dot = new Graphics();

    dot.circle(0, 0, 1.5 + Math.random() * 2.5);
    dot.fill({ color: 0xffdf6e, alpha: 0.4 + Math.random() * 0.4 });

    dot.x = Math.random() * app.screen.width;
    dot.y = Math.random() * app.screen.height;

    sparkleLayer.addChild(dot);

    sparkles.push({
      dot,
      speed: 0.15 + Math.random() * 0.35,
    });
  }
}

function updateSparkles() {
  for (const sparkle of sparkles) {
    sparkle.dot.y += sparkle.speed;
    sparkle.dot.alpha =
      0.35 + Math.sin(Date.now() * 0.002 + sparkle.dot.x) * 0.25;

    if (sparkle.dot.y > app.screen.height + 10) {
      sparkle.dot.y = -10;
      sparkle.dot.x = Math.random() * app.screen.width;
    }
  }
}

function drawGridFrame() {
  if (gridFrame && gridFrame.parent) {
    gridFrame.parent.removeChild(gridFrame);
  }

  const screenW = app.screen.width;
  const screenH = app.screen.height;

  const gridWidth =
    GAME_CONFIG.grid.cols * GAME_CONFIG.grid.size +
    (GAME_CONFIG.grid.cols - 1) * GAME_CONFIG.grid.gap;

  const gridHeight =
    GAME_CONFIG.grid.rows * GAME_CONFIG.grid.size +
    (GAME_CONFIG.grid.rows - 1) * GAME_CONFIG.grid.gap;

  const startX = (screenW - gridWidth) / 2;
  const startY = (screenH - gridHeight) / 2 - 40;

  gridFrame = new Graphics();

  gridFrame.roundRect(
    startX - 22,
    startY - 22,
    gridWidth + 44,
    gridHeight + 44,
    34
  );

  gridFrame.fill({ color: 0x3b1a22, alpha: 0.72 });
  gridFrame.stroke({ color: 0xffd700, width: 5, alpha: 0.75 });

  gameLayer.addChildAt(gridFrame, 0);
}

function createBox(color = 0x6b3a4a): Graphics {
  const box = new Graphics();

  box.roundRect(0, 0, GAME_CONFIG.grid.size, GAME_CONFIG.grid.size, 16);
  box.fill(color);
  box.stroke({
    color: 0xffe1b4,
    width: 3,
  });

  return box;
}

function resetCellBox(cell: SlotCell) {
  cell.removeChild(cell.box);
  const box = createBox();
  cell.box = box;
  cell.addChildAt(box, 0);
}

function highlightCell(cell: SlotCell) {
  cell.removeChild(cell.box);
  const box = createBox(0xd9a441);
  cell.box = box;
  cell.addChildAt(box, 0);
}

function createCell(row: number, col: number): SlotCell {
  const cell = new Container() as SlotCell;

  cell.x = 0;
  cell.y = 0;
  cell.targetY = 0;
  cell.row = row;
  cell.col = col;

  cell.isReelSpinning = false;
  cell.reelTicks = 0;
  cell.finalSymbol = undefined;

  const box = createBox();
  const symbolType = randomSymbol(bonusMode);
  const bombValue = symbolType === "BOMB" ? getRandomBombValue() : undefined;
  const symbol = createSymbol(symbolType, bombValue);

  symbol.x = GAME_CONFIG.grid.size / 2;
  symbol.y = GAME_CONFIG.grid.size / 2;

  cell.box = box;
  cell.symbolType = symbolType;
  cell.bombValue = bombValue;
  cell.symbolContainer = symbol;

  cell.addChild(box);
  cell.addChild(symbol);

  return cell;
}
function setMainUIVisible(visible: boolean) {
  const alpha = visible ? 1 : 0;

  fairText.alpha = alpha;
  balanceText.alpha = alpha;
  winText.alpha = alpha;
  bonusText.alpha = alpha;
  messageText.alpha = alpha;
  speedText.alpha = alpha;
  bigWinText.alpha = visible ? bigWinText.alpha : 0;
}
function createGrid() {
  for (let row = 0; row < GAME_CONFIG.grid.rows; row++) {
    cells[row] = [];

    for (let col = 0; col < GAME_CONFIG.grid.cols; col++) {
      const cell = createCell(row, col);
      cells[row][col] = cell;
      gameLayer.addChild(cell);
    }
  }
}

function replaceSymbol(
  cell: SlotCell,
  newType: SymbolType,
  forcedBombValue?: number
) {
  cell.removeChild(cell.symbolContainer);
  cell.bombValue = undefined;

  if (newType === "BOMB") {
    cell.bombValue = forcedBombValue ?? getRandomBombValue();
  }

  const newSymbol = createSymbol(newType, cell.bombValue);

  newSymbol.x = GAME_CONFIG.grid.size / 2;
  newSymbol.y = GAME_CONFIG.grid.size / 2;

  cell.symbolType = newType;
  cell.symbolContainer = newSymbol;

  cell.addChild(newSymbol);
}

function collectBombs(): number {
  if (!bonusMode) return 0;

  const spinBombTotal = collectSpinBombTotal(cells);

  forEachCell((cell) => {
    if (cell.symbolType === "BOMB" && cell.bombValue) {
      highlightCell(cell);
    }
  });

  bonusBombTotal = spinBombTotal;
  bonusMultiplier = Math.max(1, spinBombTotal);

  if (spinBombTotal > 0) {
    playSound("bomb");
    messageText.text = `Bombs this spin: x${spinBombTotal}`;
  } else {
    messageText.text = "No bombs this spin";
  }

  updateUI();

  return spinBombTotal;
}

function spin() {
  if (gameState !== "IDLE" && gameState !== "BONUS") return;

  if (!bonusMode) {
    if (balance < bet) {
      messageText.text = "Not enough balance";
      autoBet = false;
      updateUI();
      return;
    }

    balance -= bet;
    totalWin = 0;
    displayedWin = 0;
    winCounterTarget = 0;
    bonusBombTotal = 0;
    bonusMultiplier = 1;
  }
  nonce++;

  createRoundHash(serverSeed, clientSeed, nonce).then((hash) => {
    fairText.text = `Fair Hash: ${hash.slice(0, 16)}... | Nonce: ${nonce}`;
  });

  const roundResult = generateRoundResult(bet, bonusMode);
  currentRoundResult = roundResult;
  gameState = "SPINNING";
  messageText.text = bonusMode ? "Bonus reel spin..." : "Reels spinning...";

  playSound("spin");
  updateUI();

  forEachCell((cell) => {
    resetCellBox(cell);

    cell.y = cell.targetY;
    cell.symbolContainer.y = GAME_CONFIG.grid.size / 2;

    cell.isReelSpinning = true;
    cell.reelTicks =
      24 +
      cell.col * 8 +
      cell.row * 3 +
      Math.floor(Math.random() * 12);

    const resultCell = roundResult.grid[cell.row][cell.col];

    cell.finalSymbol = resultCell.symbolType;
    cell.bombValue = resultCell.bombValue;
  });
}

function updateReelSpin(): boolean {
  let reelMoving = false;

  forEachCell((cell) => {
    if (!cell.isReelSpinning) return;

    reelMoving = true;

    cell.symbolContainer.y += currentSpeedMode().dropSpeed * 1.35;
    cell.reelTicks--;

    if (cell.symbolContainer.y > GAME_CONFIG.grid.size + 40) {
      replaceSymbol(cell, randomSymbol(bonusMode));
      cell.symbolContainer.y = -40;
    }

    if (
      cell.reelTicks <= 0 &&
      cell.symbolContainer.y >= GAME_CONFIG.grid.size / 2
    ) {
    
    const finalSymbol = cell.finalSymbol ?? randomSymbol(bonusMode);
    const finalBombValue =
      finalSymbol === "BOMB"
        ? currentRoundResult?.grid[cell.row][cell.col].bombValue
        : undefined;

    replaceSymbol(cell, finalSymbol, finalBombValue);
      cell.symbolContainer.y = GAME_CONFIG.grid.size / 2;
      cell.isReelSpinning = false;
      cell.finalSymbol = undefined;
    }
  });

  return reelMoving;
}

function createExplosion(x: number, y: number, color: number) {
  for (let i = 0; i < 16; i++) {
    const particle = new Graphics();

    particle.circle(0, 0, 4 + Math.random() * 4);
    particle.fill(color);

    particle.x = x;
    particle.y = y;

    const angle = Math.random() * Math.PI * 2;
    const speed = 2 + Math.random() * 5;

    particles.push({
      graphic: particle,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 1,
    });

    effectLayer.addChild(particle);
  }
}

function canChangeBet() {
  return gameState === "IDLE";
}

function increaseBet() {
  if (!canChangeBet()) {
    messageText.text = "You cannot change bet during a round";
    return;
  }

  bet += 10;
  updateUI();
}

function decreaseBet() {
  if (!canChangeBet()) {
    messageText.text = "You cannot change bet during a round";
    return;
  }

  bet = Math.max(GAME_CONFIG.limits.minBet, bet - 10);
  updateUI();
}

function startTypingBet() {
  if (!canChangeBet()) {
    messageText.text = "You cannot change bet during a round";
    return;
  }

  typingBet = true;
  betInput = "";
  messageText.text = "Type bet and press ENTER";
}

function confirmTypedBet() {
  const value = Number(betInput);

  if (!Number.isNaN(value) && value > 0) {
    bet = Math.max(GAME_CONFIG.limits.minBet, Math.floor(value));
    messageText.text = `Bet set to ${bet}`;
    playSound("click");
  }

  betInput = "";
  typingBet = false;
  updateUI();
}

function toggleAutoBet() {
  autoBet = !autoBet;
  messageText.text = autoBet ? "Auto Bet ON" : "Auto Bet OFF";
  playSound("click");
  updateUI();

  if (autoBet && canChangeBet()) {
    setTimeout(spin, 500);
  }
}

function cycleSpeedMode() {
  speedModeIndex = (speedModeIndex + 1) % SPEED_MODES.length;
  messageText.text = `Speed Mode: ${currentSpeedMode().name}`;
  playSound("click");
  updateUI();
}

function buyFreeSpins() {
  if (!canChangeBet()) {
    messageText.text = "You cannot buy free spins during a round";
    return;
  }

  const cost = getBuyFreeSpinsCost(bet);

  if (balance < cost) {
    messageText.text = `Not enough balance. Need ${cost}`;
    return;
  }

  balance -= cost;

  autoBet = false;
  speedModeIndex = 0;

  totalWin = 0;
  displayedWin = 0;
  winCounterTarget = 0;

  bonusMode = true;
  gameState = "BONUS";
  bonusSpinsLeft = GAME_CONFIG.bonus.freeSpins;
  bonusMultiplier = 1;
  bonusBombTotal = 0;

  messageText.text = `Bought Free Spins for ${cost}`;
  playSound("bonus");
  updateUI();

  setTimeout(spin, 800);
}

function scheduleAutoBet() {
  if (!autoBet) return;
  if (bonusMode) return;

  setTimeout(() => {
    if (autoBet && canChangeBet()) {
      spin();
    }
  }, 900);
}

function checkBonusKeysRetrigger() {
  if (!bonusMode) return;

  if (shouldRetriggerBonus(cells)) {
    bonusSpinsLeft += GAME_CONFIG.bonus.retriggerSpins;
    messageText.text = `${GAME_CONFIG.bonus.retriggerKeys} Keys in Bonus! +${GAME_CONFIG.bonus.retriggerSpins} Free Spins`;
    playSound("bonus");
    updateUI();
  }
}

function startBonus() {
  autoBet = false;
  speedModeIndex = 0;

  bonusMode = true;
  gameState = "BONUS";

  bonusSpinsLeft = GAME_CONFIG.bonus.freeSpins;
  bonusMultiplier = 1;
  bonusBombTotal = 0;

  messageText.text = "4 KEYS! BONUS UNLOCKED!";
  playSound("bonus");
  updateUI();

  setTimeout(spin, 1200);
}

function endBonus() {
  gameState = "PAYOUT";
  bonusMode = false;
  bonusSpinsLeft = 0;
  bonusMultiplier = 1;
  bonusBombTotal = 0;

  balance += totalWin;
  displayedWin = totalWin;
  winCounterTarget = totalWin;

  addSpinHistory({
    bet,
    win: totalWin,
    multiplier: totalWin / bet,
    bonusTriggered: true,
  });

  messageText.text = `Bonus complete! Total win: ${totalWin}`;
  showChocolateWinPhrase(totalWin);
  updateUI();

  setTimeout(() => {
    gameState = "IDLE";
    scheduleAutoBet();
  }, 500);
}

function handleBonusAfterTumble() {
  checkBonusKeysRetrigger();

  bonusSpinsLeft--;

  if (bonusSpinsLeft > 0) {
    gameState = "BONUS";

    messageText.text = `Bonus continues... Spins left: ${bonusSpinsLeft}`;
    updateUI();

    setTimeout(spin, currentSpeedMode().bonusDelay);
  } else {
    endBonus();
  }
}

function applyMaxWinCap(win: number): number {
  const maxWin = bet * GAME_CONFIG.limits.maxWinMultiplier;
  return Math.min(win, maxWin - totalWin);
}

function startTumble() {
  if (bonusMode) {
    collectBombs();
  }

  const winners = findWinningCells(cells);

  if (winners.length === 0) {
    finishTumbleWithoutWin();
    return;
  }

  gameState = "TUMBLING";

  const rawWin = calculateWin(winners, bet, bonusMultiplier, bonusMode);
  const win = applyMaxWinCap(rawWin);

  totalWin += win;
  if (totalWin >= bet * GAME_CONFIG.limits.maxWinMultiplier) {
  messageText.text = "MAX WIN REACHED!";
  winCounterTarget = totalWin;
  updateUI();

    if (bonusMode) {
      endBonus();
    } else {
      finishTumbleWithoutWin();
    }

  return;
  }

  winCounterTarget = totalWin;

  playSound("win");

  updateUI();
  messageText.text = `Win! ${win} points`;

  createFloatingWinText(win, app.screen.width / 2, app.screen.height / 2 - 80);

  if (win >= bet * 10) {
    startScreenShake(8, 22);
  } else {
    startScreenShake(4, 12);
  }

  winCells = winners;
  winAnimationActive = true;
  winAnimationTime = 0;

  for (const cell of winners) {
    highlightCell(cell);
  }
}

function finishTumbleWithoutWin() {
  if (!bonusMode && shouldTriggerBonus(cells)) {
    startBonus();
    return;
  }

  if (bonusMode) {
    handleBonusAfterTumble();
    return;
  }

  gameState = "PAYOUT";

  if (totalWin > 0) {
    balance += totalWin;
    displayedWin = totalWin;
    winCounterTarget = totalWin;
    messageText.text = `Round complete! Won ${totalWin}`;
    showChocolateWinPhrase(totalWin);
  } else {
    messageText.text = "No win. Try again.";
  }

  addSpinHistory({
    bet,
    win: totalWin,
    multiplier: totalWin / bet,
    bonusTriggered: false,
  });

  updateUI();

  setTimeout(() => {
    gameState = "IDLE";
    scheduleAutoBet();
  }, 300);
}

function removeWinnersAndDrop(winners: SlotCell[]) {
  for (let i = 0; i < 3; i++) {
    setTimeout(() => playSound("tumble"), i * 80);
  }

  const winnerSet = new Set(winners);

  for (let col = 0; col < GAME_CONFIG.grid.cols; col++) {
    const remainingSymbols: SymbolType[] = [];

    for (let row = GAME_CONFIG.grid.rows - 1; row >= 0; row--) {
      const cell = cells[row][col];

      if (!winnerSet.has(cell)) {
        remainingSymbols.push(cell.symbolType);
      }
    }

    const missingCount = GAME_CONFIG.grid.rows - remainingSymbols.length;
    const newSymbols = createNewSymbols(missingCount);
    const finalColumn = [...remainingSymbols, ...newSymbols];

    applyColumnSymbols(col, finalColumn, missingCount);
  }

  messageText.text = "Tumbling...";

  setTimeout(() => {
    gameState = "EVALUATING";
    startTumble();
  }, currentSpeedMode().tumbleDelay);
}

function createNewSymbols(count: number): SymbolType[] {
  const symbols: SymbolType[] = [];

  for (let i = 0; i < count; i++) {
    symbols.push(randomSymbol(bonusMode));
  }

  return symbols;
}

function applyColumnSymbols(
  col: number,
  finalColumn: SymbolType[],
  missingCount: number
) {
  for (let row = GAME_CONFIG.grid.rows - 1; row >= 0; row--) {
    const cell = cells[row][col];
    const symbol = finalColumn[GAME_CONFIG.grid.rows - 1 - row];

    resetCellBox(cell);
    replaceSymbol(cell, symbol);

    cell.y = cell.targetY - missingCount * 120 - Math.random() * 120;
  }
}

function createButton(
  text: string,
  x: number,
  y: number,
  onClick: () => void
): Container {
  const button = new Container();

  const shadow = new Graphics();
  shadow.roundRect(5, 7, 170, 56, 18);
  shadow.fill({ color: 0x000000, alpha: 0.35 });

  const bg = new Graphics();
  bg.roundRect(0, 0, 170, 56, 18);
  bg.fill(0x8c3d4d);
  bg.stroke({ color: 0xffe1b4, width: 3 });

  const shine = new Graphics();
  shine.roundRect(8, 6, 154, 18, 10);
  shine.fill({ color: 0xffffff, alpha: 0.18 });

  const label = new Text({
    text,
    style: {
      fill: "#ffffff",
      fontSize: 22,
      fontWeight: "bold",
      stroke: { color: "#4a1f2a", width: 4 },
    },
  });

  label.anchor.set(0.5);
  label.x = 85;
  label.y = 28;

  button.addChild(shadow);
  button.addChild(bg);
  button.addChild(shine);
  button.addChild(label);

  button.x = x;
  button.y = y;
  button.eventMode = "static";
  button.cursor = "pointer";

  button.on("pointerover", () => {
    button.scale.set(1.04);
  });

  button.on("pointerout", () => {
    button.scale.set(1);
  });

  button.on("pointerdown", () => {
    button.scale.set(0.96);
    playSound("click");
    onClick();
  });

  button.on("pointerup", () => {
    button.scale.set(1.04);
  });

  uiLayer.addChild(button);
  return button;
}

function createCircleButton(
  text: string,
  x: number,
  y: number,
  onClick: () => void
): Container {
  const button = new Container();

  const bg = new Graphics();
  bg.circle(0, 0, 48);
  bg.fill(0x2ecc71);
  bg.stroke({ color: 0xffffff, width: 4 });

  const label = new Text({
    text,
    style: {
      fill: "#ffffff",
      fontSize: 16,
      fontWeight: "bold",
      align: "center",
    },
  });

  label.anchor.set(0.5);

  button.addChild(bg);
  button.addChild(label);

  button.x = x;
  button.y = y;
  button.eventMode = "static";
  button.cursor = "pointer";

  button.on("pointerdown", () => {
    playSound("click");
    onClick();
  });

  uiLayer.addChild(button);
  return button;
}

function createBuyFSButton(x: number, y: number): Container {
  const button = new Container();
  const bg = new Graphics();

  bg.roundRect(0, 0, 260, 88, 24);
  bg.fill(0x5a2d1c);
  bg.stroke({ color: 0xffd700, width: 5 });

  bg.circle(55, 44, 26);
  bg.fill(0x8b4513);

  bg.circle(55, 34, 18);
  bg.fill(0xc9824a);

  bg.circle(55, 25, 10);
  bg.fill(0xffd18a);

  const title = new Text({
    text: "BUY FREE SPINS",
    style: {
      fill: "#ffdf6e",
      fontSize: 22,
      fontWeight: "bold",
    },
  });

  title.x = 100;
  title.y = 18;

  const price = new Text({
    text: `Price: ${getBuyFreeSpinsCost(bet)}`,
    style: {
      fill: "#ffffff",
      fontSize: 18,
      fontWeight: "bold",
    },
  });

  price.x = 100;
  price.y = 50;

  button.addChild(bg);
  button.addChild(title);
  button.addChild(price);

  button.x = x;
  button.y = y;
  button.eventMode = "static";
  button.cursor = "pointer";

  button.on("pointerdown", () => {
    playSound("click");
    buyFreeSpins();
  });

  uiLayer.addChild(button);

  buyFsPriceText = price;

  return button;
}

function updateCellMovement(): boolean {
  let moving = false;

  forEachCell((cell) => {
    if (cell.y < cell.targetY) {
      cell.y += currentSpeedMode().dropSpeed;

      if (cell.y >= cell.targetY) {
        cell.y = cell.targetY;
      }

      moving = true;
    }
  });

  return moving;
}

function updateWinCounter() {
  if (displayedWin < winCounterTarget) {
    displayedWin += (winCounterTarget - displayedWin) * 0.12;

    if (Math.abs(displayedWin - winCounterTarget) < 1) {
      displayedWin = winCounterTarget;
    }

    updateUI();
  }
}

function updateParticles() {
  for (let i = particles.length - 1; i >= 0; i--) {
    const particle = particles[i];

    particle.graphic.x += particle.vx;
    particle.graphic.y += particle.vy;
    particle.vy += 0.15;
    particle.life -= 0.025;
    particle.graphic.alpha = particle.life;

    if (particle.life <= 0) {
      effectLayer.removeChild(particle.graphic);
      particles.splice(i, 1);
    }
  }
}

function updateWinAnimation(): boolean {
  if (!winAnimationActive) return false;

  winAnimationTime += 0.1;

  for (const cell of winCells) {
    const scale = 1 + Math.sin(winAnimationTime * 6) * 0.2;
    cell.symbolContainer.scale.set(scale);
  }

  if (winAnimationTime > 2.2) {
    winAnimationActive = false;

    for (const cell of winCells) {
      cell.symbolContainer.scale.set(1);

      const centerX = cell.x + GAME_CONFIG.grid.size / 2;
      const centerY = cell.y + GAME_CONFIG.grid.size / 2;

      createExplosion(centerX, centerY, GAME_CONFIG.symbols[cell.symbolType].color);
    }

    gameState = "TUMBLING";
    removeWinnersAndDrop(winCells);
  }

  return true;
}

function layoutUI() {
  const screenW = app.screen.width;
  const screenH = app.screen.height;

  paytableButton.x = 20;
  paytableButton.y = screenH - 220;

  const gridWidth =
    GAME_CONFIG.grid.cols * GAME_CONFIG.grid.size +
    (GAME_CONFIG.grid.cols - 1) * GAME_CONFIG.grid.gap;

  const gridHeight =
    GAME_CONFIG.grid.rows * GAME_CONFIG.grid.size +
    (GAME_CONFIG.grid.rows - 1) * GAME_CONFIG.grid.gap;

  const startX = (screenW - gridWidth) / 2;
  const startY = (screenH - gridHeight) / 2 - 40;

  forEachCell((cell) => {
    cell.x = startX + cell.col * (GAME_CONFIG.grid.size + GAME_CONFIG.grid.gap);
    cell.targetY = startY + cell.row * (GAME_CONFIG.grid.size + GAME_CONFIG.grid.gap);

    if (gameState !== "SPINNING") {
      cell.y = cell.targetY;
    }
  });

  balanceText.x = 20;
  balanceText.y = 20;

  winText.x = 20;
  winText.y = 60;

  bonusText.x = 20;
  bonusText.y = 100;

  speedText.x = 20;
  speedText.y = 140;

  messageText.x = screenW / 2 - 160;
  messageText.y = 20;

  bigWinText.x = screenW / 2;
  bigWinText.y = screenH / 2;

  updateHistoryPanel();

  const bottomY = screenH - 80;
  const centerX = screenW / 2;

  minusBetButton.x = centerX - 355;
  minusBetButton.y = bottomY;

  spinButton.x = centerX - 175;
  spinButton.y = bottomY;

  plusBetButton.x = centerX + 5;
  plusBetButton.y = bottomY;

  typeBetButton.x = centerX + 185;
  typeBetButton.y = bottomY;

  speedButton.x = 20;
  speedButton.y = screenH - 150;

  buyFsButton.x = screenW - 285;
  buyFsButton.y = screenH / 2 - 45;

  autoBetButton.x = screenW - 80;
  autoBetButton.y = 80;
}

app.ticker.add(() => {
  updateSparkles();
  updateFloatingTexts();
  updateScreenShake();

  if (bigWinText.alpha > 0) {
    bigWinText.scale.x += (1.15 - bigWinText.scale.x) * 0.08;
    bigWinText.scale.y += (1.15 - bigWinText.scale.y) * 0.08;
    bigWinText.alpha -= 0.006;
  }

  updateWinCounter();
  updateParticles();

  if (updateWinAnimation()) return;

  const reelMoving = updateReelSpin();

  if (!reelMoving && gameState === "SPINNING") {
    gameState = "EVALUATING";
    startTumble();
    return;
  }

  updateCellMovement();
});

window.addEventListener("keydown", (event) => {
  if (typingBet) {
    if (event.key === "Enter") {
      confirmTypedBet();
      return;
    }

    if (event.key === "Backspace") {
      betInput = betInput.slice(0, -1);
      messageText.text = `Typing bet: ${betInput}_`;
      return;
    }

    if (/^[0-9]$/.test(event.key)) {
      betInput += event.key;
      messageText.text = `Typing bet: ${betInput}_`;
      return;
    }
  }

  if (event.key === " ") spin();
  if (event.key === "Enter") startTypingBet();
  if (event.key === "ArrowUp") increaseBet();
  if (event.key === "ArrowDown") decreaseBet();
});


drawPolishedBackground();

setMainUIVisible(false);
createLoadingScreen();

await preloadAssets();

uiLayer.removeChild(loadingText);
uiLayer.removeChild(loadingBarBg);
uiLayer.removeChild(loadingBarFill);

setMainUIVisible(true);

createSparkles();
createGrid();

autoBetButton = createCircleButton("AUTO\nBET", 0, 0, toggleAutoBet);
speedButton = createButton("SPEED", 0, 0, cycleSpeedMode);
buyFsButton = createBuyFSButton(0, 0);

minusBetButton = createButton("- BET", 0, 0, decreaseBet);
spinButton = createButton("SPIN", 0, 0, spin);
plusBetButton = createButton("+ BET", 0, 0, increaseBet);
typeBetButton = createButton("TYPE BET", 0, 0, startTypingBet);
paytableButton = createButton("PAYTABLE", 0, 0, togglePaytable);

drawGridFrame();
updateUI();
layoutUI();
updateHistoryPanel();

window.addEventListener("resize", () => {
  drawPolishedBackground();
  drawGridFrame();
  layoutUI();
});

//simulateRTP(100000, bet);