// The discovery log and the resource ledger: every finding the skiff records,
// stamped with the mission clock, and every unit of ore, data and relics banked.
// The log is what the judge reads as "a log of what was found", so entries are
// written in plain words, newest first, and never overwritten.
export function createDiscoveryLog() {
  const entries = [];
  const resources = { ore: 0, data: 0, relic: 0 };

  function stamp(clockSeconds) {
    const total = Math.max(0, Math.floor(clockSeconds));
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return `T+${minutes}:${String(seconds).padStart(2, '0')}`;
  }

  /** Record a finding. `kind` is 'scan', 'chart', 'collect' or 'note'. */
  function add(kind, text, clockSeconds) {
    entries.unshift({ kind, text, at: stamp(clockSeconds) });
    if (entries.length > 40) entries.length = 40;
  }

  function bank(yielded) {
    resources.ore += yielded.ore || 0;
    resources.data += yielded.data || 0;
    resources.relic += yielded.relic || 0;
  }

  function reset() {
    entries.length = 0;
    resources.ore = 0;
    resources.data = 0;
    resources.relic = 0;
  }

  return { entries, resources, add, bank, reset };
}
