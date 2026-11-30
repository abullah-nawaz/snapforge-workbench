import fs from "node:fs";
import path from "node:path";

export interface SiteStats {
  visits: number;
  completed: number;
}

const STORAGE_DIR = path.resolve(
  /*turbopackIgnore: true*/ process.env.TEMP_STORAGE_DIR || "/tmp/snapforge-files"
);
const STATS_FILE = path.join(STORAGE_DIR, "site-stats.json");

function ensureDir() {
  fs.mkdirSync(STORAGE_DIR, { recursive: true });
}

export function readStats(): SiteStats {
  try {
    if (!fs.existsSync(/*turbopackIgnore: true*/ STATS_FILE)) {
      return { visits: 0, completed: 0 };
    }
    const raw = fs.readFileSync(/*turbopackIgnore: true*/ STATS_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<SiteStats>;
    return {
      visits: Number.isFinite(Number(parsed.visits))
        ? Math.max(0, Number(parsed.visits))
        : 0,
      completed: Number.isFinite(Number(parsed.completed))
        ? Math.max(0, Number(parsed.completed))
        : 0,
    };
  } catch {
    return { visits: 0, completed: 0 };
  }
}

function writeStats(stats: SiteStats) {
  ensureDir();
  fs.writeFileSync(STATS_FILE, JSON.stringify(stats), "utf8");
}

export function recordVisit(): SiteStats {
  const current = readStats();
  const next: SiteStats = {
    visits: current.visits + 1,
    completed: current.completed,
  };
  writeStats(next);
  return next;
}

export function recordCompletedWork(): SiteStats {
  const current = readStats();
  const next: SiteStats = {
    visits: current.visits,
    completed: current.completed + 1,
  };
  writeStats(next);
  return next;
}
