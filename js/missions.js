// The same UTC day boundary drives the Exchange and the three arena missions.
export const today = () => Math.floor(Date.now() / 86400000);
export const objectives = [
  { key: "kills", label: "Eliminate 10 enemy bots", target: 10, xp: 300 },
  { key: "matches", label: "Complete 3 matches", target: 3, xp: 200 },
  { key: "wins", label: "Win 2 matches", target: 2, xp: 400 },
];

export function dailyProgress(saved, day = today()) {
  const progress = { day };
  for (const { key, target } of objectives) {
    const n = saved?.day === day ? saved[key] : 0;
    progress[key] = Number.isSafeInteger(n) ? Math.max(0, Math.min(n, target)) : 0;
  }
  return progress;
}

export function completeMatch(state, result, day = today()) {
  const progress = state.daily = dailyProgress(state.daily, day);
  const earned = [];
  const increment = { kills: result.kills, matches: 1, wins: Number(result.won) };
  for (const goal of objectives) {
    const { key, target, xp } = goal;
    if (progress[key] >= target) continue;
    progress[key] = Math.min(target, progress[key] + increment[key]);
    if (progress[key] === target) {
      state.xp += xp;
      earned.push(goal);
    }
  }
  return earned;
}
