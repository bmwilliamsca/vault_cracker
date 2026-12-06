import { device } from "@shared/device";
import { loadValues } from "@shared/settings";
import manifest from "./appmeta/manifest.json";

const APP = manifest.id;
const LOG_PREFIX = "[vault-cracker]";
const dev = device as any;

type Difficulty = "easy" | "normal" | "hard";
type GameState = "title" | "playing" | "won" | "lost";

interface DiffConfig {
  pins: number;
  timeLimitSec: number;
  tolerance: number;
  penaltySec: number;
}

const CONFIGS: Record<Difficulty, DiffConfig> = {
  easy: { pins: 3, timeLimitSec: 45, tolerance: 5, penaltySec: 2 },
  normal: { pins: 4, timeLimitSec: 40, tolerance: 3, penaltySec: 3 },
  hard: { pins: 5, timeLimitSec: 35, tolerance: 2, penaltySec: 4 },
};

let difficulty: Difficulty = "normal";
let invertWheel = false;
let soundEnabled = true;

let state: GameState = "title";
let dialPos = 50; // 0..99
let targets: number[] = [];
let currentPin = 0;
let timeLeftMs = 40000;
let startTimeMs = 0;
let finalTimeSec = 0;
let isNewBest = false;
let flashColor: string | null = null;
let flashUntil = 0;
let tickTimer: ReturnType<typeof setInterval> | null = null;
let running = true;
let inFlight = false;
let lastTickSoundMs = 0;
let lastWarnSoundMs = 0;

function playSound(file: string): void {
  if (!soundEnabled || !running) return;
  dev.AudioPlay?.({
    application_name: APP,
    path: `sounds/${file}`,
  }).catch((err: unknown) => {
    console.error(LOG_PREFIX, `AudioPlay(${file}) failed:`, err);
  });
}

function rect(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  color: string,
  zIndex = 1
): any {
  return {
    id,
    type: "rectangle",
    x,
    y,
    width,
    height,
    fill: "solid",
    fill_colors: [color],
    border_width: 0,
    z_index: zIndex,
  };
}

function getBestKey(diff: Difficulty): string {
  return `vault_cracker_best_${diff}`;
}

function getBestTime(diff: Difficulty): number | null {
  try {
    const raw = localStorage.getItem(getBestKey(diff));
    if (!raw) return null;
    const val = parseFloat(raw);
    return Number.isFinite(val) ? val : null;
  } catch {
    return null;
  }
}

function saveBestTime(diff: Difficulty, sec: number): boolean {
  const prev = getBestTime(diff);
  if (prev === null || sec < prev) {
    try {
      localStorage.setItem(getBestKey(diff), sec.toFixed(1));
    } catch (err) {
      console.error(LOG_PREFIX, "Failed to save best time:", err);
    }
    return true;
  }
  return false;
}

function generateTargets(count: number): number[] {
  const nums: number[] = [];
  for (let i = 0; i < count; i++) {
    let n = Math.floor(Math.random() * 90) + 5;
    if (i > 0 && Math.abs(n - nums[i - 1]) < 15) {
      n = ((n + 45) % 95) + 2;
    }
    nums.push(n);
  }
  return nums;
}

function startGame(): void {
  const cfg = CONFIGS[difficulty];
  targets = generateTargets(cfg.pins);
  currentPin = 0;
  dialPos = 50;
  timeLeftMs = cfg.timeLimitSec * 1000;
  startTimeMs = Date.now();
  isNewBest = false;
  lastWarnSoundMs = 0;
  flashColor = null;
  state = "playing";
  playSound("tick.snd");
  draw(true);
}

function getProximityColor(dist: number, tol: number): string {
  if (dist <= tol) return "#00FF44FF";      // Bright green: locked on
  if (dist <= tol + 8) return "#FFEE00FF";  // Yellow: warm
  if (dist <= tol + 18) return "#FF8800FF"; // Orange: getting closer
  return "#0088FFFF";                       // Cool blue: cold
}

function getTimerColor(ratio: number): string {
  if (ratio > 0.5) return "#00EE55FF";
  if (ratio > 0.25) return "#FF8800FF";
  return "#FF2222FF";
}

function buildFrontElements(): any[] {
  const cfg = CONFIGS[difficulty];
  const elements: any[] = [];

  if (state === "title") {
    elements.push(
      { id: "t1", type: "text", font: "small", x: 10, y: 1, text: "VAULT CRACK", color: "#00FF66FF" },
      { id: "t2", type: "text", font: "small", x: 10, y: 9, text: "PRESS START", color: "#88CCFFFF" }
    );
    return elements;
  }

  if (state === "won") {
    const header = isNewBest ? "NEW BEST!" : "UNLOCKED!";
    elements.push(
      { id: "w1", type: "text", font: "small", x: 14, y: 1, text: header, color: "#00FF44FF" },
      { id: "w2", type: "text", font: "small", x: 24, y: 9, text: `${finalTimeSec.toFixed(1)}s`, color: "#FFFFFFFF" }
    );
    return elements;
  }

  if (state === "lost") {
    elements.push(
      { id: "l1", type: "text", font: "small", x: 20, y: 1, text: "ALARM!", color: "#FF3333FF" },
      { id: "l2", type: "text", font: "small", x: 14, y: 9, text: "TRY AGAIN", color: "#FFAA88FF" }
    );
    return elements;
  }

  // Playing state
  const now = Date.now();
  const ratio = Math.max(0, timeLeftMs / (cfg.timeLimitSec * 1000));
  const barWidth = Math.max(1, Math.round(ratio * 46));
  const bg = flashColor && now < flashUntil ? flashColor : "#000000FF";

  elements.push(rect("bg", 0, 0, 72, 16, bg, 0));

  // Top-left: Alarm timer bar
  elements.push(rect("tbg", 2, 2, 46, 3, "#222222FF", 1));
  elements.push(rect("tbar", 2, 2, barWidth, 3, getTimerColor(ratio), 2));

  // Top-right: Pin lock indicators
  for (let i = 0; i < cfg.pins; i++) {
    const px = 51 + i * 4;
    const pColor = i < currentPin ? "#00FF44FF" : i === currentPin ? "#FFEE00FF" : "#334455FF";
    elements.push(rect(`pin_${i}`, px, 2, 3, 3, pColor, 2));
  }

  // Bottom: Tumbler track (x: 2..69, width 68)
  const target = targets[currentPin] ?? 50;
  const dist = Math.abs(dialPos - target);
  const glowColor = getProximityColor(dist, cfg.tolerance);
  const cursorX = 2 + Math.round((dialPos / 99) * 63);

  elements.push(rect("track", 2, 9, 68, 4, "#182230FF", 1));
  elements.push(rect("cursor", cursorX, 8, 5, 6, glowColor, 3));

  return elements;
}

async function clearScreen(): Promise<void> {
  try {
    await device.DisplayClear({ application_name: APP });
  } catch {
    // 1.5.1 returns 409 if BUSY/CUSTOM timer is active
  }
}

async function draw(clearFirst = false): Promise<void> {
  if (!running || (inFlight && !clearFirst)) return;
  inFlight = true;
  try {
    if (clearFirst) {
      await clearScreen();
    }
    await dev.DisplayDraw({
      application_name: APP,
      priority: 50,
      elements: buildFrontElements(),
    });
  } catch (err) {
    console.error(LOG_PREFIX, "DisplayDraw failed:", err);
  } finally {
    inFlight = false;
  }
}

function handleAttempt(): void {
  const cfg = CONFIGS[difficulty];
  const target = targets[currentPin];
  const dist = Math.abs(dialPos - target);

  if (dist <= cfg.tolerance) {
    currentPin++;
    flashColor = "#003311FF";
    flashUntil = Date.now() + 180;

    if (currentPin >= cfg.pins) {
      finalTimeSec = (Date.now() - startTimeMs) / 1000;
      isNewBest = saveBestTime(difficulty, finalTimeSec);
      state = "won";
      playSound("win.snd");
      draw(true);
      return;
    }
    playSound("lock.snd");
  } else {
    timeLeftMs = Math.max(0, timeLeftMs - cfg.penaltySec * 1000);
    flashColor = "#440000FF";
    flashUntil = Date.now() + 220;
    playSound("buzz.snd");
    if (timeLeftMs <= 0) {
      state = "lost";
      draw(true);
      return;
    }
  }
  draw();
}

async function loadSettings(): Promise<void> {
  try {
    const vals = (await loadValues()) as Record<string, unknown>;
    if (vals.difficulty === "easy" || vals.difficulty === "normal" || vals.difficulty === "hard") {
      difficulty = vals.difficulty;
    }
    invertWheel = typeof vals.invert_wheel === "boolean" ? vals.invert_wheel : false;
    soundEnabled = typeof vals.sound === "boolean" ? vals.sound : true;
  } catch (err) {
    console.error(LOG_PREFIX, "Failed to load settings, using defaults:", err);
  }
}

async function main(): Promise<void> {
  await loadSettings();
  await draw(true);

  let lastTick = Date.now();
  tickTimer = setInterval(() => {
    const now = Date.now();
    const dt = now - lastTick;
    lastTick = now;

    if (state === "playing") {
      timeLeftMs -= dt;
      if (timeLeftMs <= 0) {
        timeLeftMs = 0;
        state = "lost";
        playSound("buzz.snd");
        draw(true);
      } else {
        const cfg = CONFIGS[difficulty];
        const ratio = timeLeftMs / (cfg.timeLimitSec * 1000);
        if (ratio <= 0.5) {
          const warnInterval = ratio <= 0.25 ? 500 : 1000;
          if (now - lastWarnSoundMs >= warnInterval) {
            lastWarnSoundMs = now;
            playSound("warn.snd");
          }
        }
        draw();
      }
    }
  }, 100);

  const unbind = listen("input", (ev: any) => {
    if (!running) return;

    if (ev.key === "back" && ev.action === "short") {
      running = false;
      if (tickTimer) clearInterval(tickTimer);
      unbind?.();
      dev.AudioStop?.().catch(() => {});
      clearScreen();
      return;
    }

    if ((ev.key === "start" || ev.key === "ok") && ev.action === "short") {
      if (state === "playing") {
        handleAttempt();
      } else {
        startGame();
      }
      return;
    }

    if (ev.key === "encoder" && state === "playing") {
      const moveRight = invertWheel
        ? ev.action === "counterclockwise"
        : ev.action === "clockwise";
      const moveLeft = invertWheel
        ? ev.action === "clockwise"
        : ev.action === "counterclockwise";

      if (moveRight || moveLeft) {
        dialPos = moveRight ? Math.min(99, dialPos + 2) : Math.max(0, dialPos - 2);
        const now = Date.now();
        if (now - lastTickSoundMs > 45) {
          lastTickSoundMs = now;
          playSound("tick.snd");
        }
        draw();
      }
    }
  });
}

main();