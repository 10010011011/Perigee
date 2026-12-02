/**
 * Skeleton Freelancer Progression, Ship Upgrade Bay, Placeholder Contracts & Hull-Seal Comms Feed.
 * Pure TypeScript (zero DOM/Three.js imports) so all state transitions are cleanly unit-testable
 * and ready for full story/dialogue integration later.
 */

export type UpgradeTrackId = 'iaTimer' | 'cannons' | 'hull' | 'dustFilter';

export interface UpgradeTrackDef {
  id: UpgradeTrackId;
  name: string;
  shortRole: string;
  maxLevel: number;
  costs: readonly [number, number, number, number];
  statLabels: readonly [string, string, string, string, string];
}

export const UPGRADE_TRACKS: UpgradeTrackDef[] = [
  {
    id: 'iaTimer',
    name: 'IA Capacitor',
    shortRole: 'Extends Isogonal Aegis countdown & shortens cooldown',
    maxLevel: 4,
    costs: [320, 520, 780, 1100],
    statLabels: ['50s / 16s CD', '65s / 14s CD', '82s / 12s CD', '100s / 10s CD', '120s / 8s CD'],
  },
  {
    id: 'cannons',
    name: 'Pulse Cannons',
    shortRole: 'Increases bolt damage & rapid-fire cycle rate',
    maxLevel: 4,
    costs: [300, 480, 720, 1020],
    statLabels: ['22 DMG', '30 DMG', '40 DMG', '52 DMG', '66 DMG'],
  },
  {
    id: 'hull',
    name: 'Reinforced Hull',
    shortRole: 'Raises structural Hull Integrity for close-range runs',
    maxLevel: 4,
    costs: [260, 440, 680, 960],
    statLabels: ['100 HP', '130 HP', '165 HP', '205 HP', '250 HP'],
  },
  {
    id: 'dustFilter',
    name: 'Kagomite Dust Filter',
    shortRole: 'Boosts Engine Integrity & Arrakis storm resistance',
    maxLevel: 4,
    costs: [280, 460, 700, 980],
    statLabels: ['0% Resist', '25% Resist', '50% Resist', '70% Resist', '85% Resist'],
  },
];

export type ContractKind = 'kill_any' | 'kill_shielded' | 'kill_creature' | 'kill_belt' | 'dock_hub';

export interface ContractState {
  id: string;
  client: string;
  title: string;
  brief: string;
  kind: ContractKind;
  targetHubId?: string;
  goal: number;
  progress: number;
  reward: number;
  status: 'available' | 'active' | 'completed' | 'claimed';
}

export interface CommsMessage {
  id: number;
  sender: string;
  channel: 'RESEARCH' | 'ATC' | 'KESTREL' | 'SHIP';
  text: string;
  timestamp: string;
}

export interface ProgressionState {
  credits: number;
  kills: number;
  breaches: number;
  upgrades: Record<UpgradeTrackId, number>;
  contracts: ContractState[];
  activeContractId: string | null;
  commsLog: CommsMessage[];
  nextCommsId: number;
}

export function createInitialProgression(): ProgressionState {
  const contracts: ContractState[] = [
    {
      id: 'c_research_sweep',
      client: 'Research Dept',
      title: 'Orbital Scavenger Sweep',
      brief: 'Clear 3 hostile raiders interfering with orbital telemetry.',
      kind: 'kill_any',
      goal: 3,
      progress: 0,
      reward: 380,
      status: 'active',
    },
    {
      id: 'c_ia_breach',
      client: 'Research Dept',
      title: 'IA Field Breach Protocol',
      brief: 'Neutralize and destroy 2 IA-shielded gunships or interceptors at close range.',
      kind: 'kill_shielded',
      goal: 2,
      progress: 0,
      reward: 620,
      status: 'available',
    },
    {
      id: 'c_arrakis_fauna',
      client: 'Research Dept',
      title: 'Arrakis Dust-Fauna Cull',
      brief: 'Descend into Arrakis dunes and eliminate 2 native IA Kagomite Mantas.',
      kind: 'kill_creature',
      goal: 2,
      progress: 0,
      reward: 850,
      status: 'available',
    },
    {
      id: 'c_belt_bounty',
      client: 'Kestrel Board',
      title: 'Shattered Belt Bounty',
      brief: 'Eliminate 3 hostiles prowling the Shattered Belt near Kestrel Hollow.',
      kind: 'kill_belt',
      goal: 3,
      progress: 0,
      reward: 560,
      status: 'available',
    },
    {
      id: 'c_hub_courier',
      client: 'Trade Ring Dispatch',
      title: 'Kestrel Hollow Relay Drop',
      brief: 'Jump to Kestrel Hollow in the Shattered Belt and dock to sync hull-seal packets.',
      kind: 'dock_hub',
      targetHubId: 'outlaw_hub',
      goal: 1,
      progress: 0,
      reward: 420,
      status: 'available',
    },
  ];

  return {
    credits: 450,
    kills: 0,
    breaches: 0,
    upgrades: {
      iaTimer: 0,
      cannons: 0,
      hull: 0,
      dustFilter: 0,
    },
    contracts,
    activeContractId: 'c_research_sweep',
    commsLog: [
      {
        id: 1,
        sender: 'RESEARCH DEPT',
        channel: 'RESEARCH',
        text: 'Hull-seal relay synced. Press [E] for IA Field, [I] to toggle IA system for landing tests, and [L] to land or dock.',
        timestamp: '00:00',
      },
      {
        id: 2,
        sender: 'NOVARA & CORVUS ATC',
        channel: 'ATC',
        text: 'Full-time Planetary IA Barriers active over Novara & Corvus Prime. No surface landing — dock at Orbital Trade Rings.',
        timestamp: '00:02',
      },
    ],
    nextCommsId: 3,
  };
}

export function pushCommsMessage(
  prog: ProgressionState,
  sender: string,
  channel: CommsMessage['channel'],
  text: string,
  simTimeSec: number,
): void {
  const m = Math.floor(simTimeSec / 60);
  const s = Math.floor(simTimeSec % 60);
  const timestamp = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  prog.commsLog.unshift({
    id: prog.nextCommsId++,
    sender,
    channel,
    text,
    timestamp,
  });
  if (prog.commsLog.length > 14) {
    prog.commsLog.length = 14;
  }
}

export function getUpgradeCost(prog: ProgressionState, trackId: UpgradeTrackId): number | null {
  const def = UPGRADE_TRACKS.find((t) => t.id === trackId);
  if (!def) return null;
  const lvl = prog.upgrades[trackId];
  if (lvl >= def.maxLevel) return null;
  return def.costs[lvl];
}

export function purchaseUpgrade(
  prog: ProgressionState,
  trackId: UpgradeTrackId,
): { ok: boolean; newLevel: number; cost: number } {
  const cost = getUpgradeCost(prog, trackId);
  if (cost === null || prog.credits < cost) {
    return { ok: false, newLevel: prog.upgrades[trackId], cost: cost ?? 0 };
  }
  prog.credits -= cost;
  prog.upgrades[trackId] += 1;
  return { ok: true, newLevel: prog.upgrades[trackId], cost };
}

export function computeRepairCost(
  hull: number,
  maxHull: number,
  engine: number,
  maxEngine: number,
): number {
  const missing = Math.max(0, maxHull - hull) + Math.max(0, maxEngine - engine);
  if (missing < 1) return 0;
  return Math.max(25, Math.round(missing * 1.1));
}

export function acceptContract(prog: ProgressionState, contractId: string): boolean {
  const c = prog.contracts.find((item) => item.id === contractId);
  if (!c || c.status === 'claimed') return false;
  if (c.status === 'available') {
    c.status = 'active';
  }
  prog.activeContractId = c.id;
  return true;
}

export function claimContractReward(prog: ProgressionState, contractId: string): number {
  const c = prog.contracts.find((item) => item.id === contractId);
  if (!c || c.status !== 'completed') return 0;
  c.status = 'claimed';
  prog.credits += c.reward;
  if (prog.activeContractId === c.id) {
    const next = prog.contracts.find((item) => item.status === 'active' || item.status === 'available');
    if (next) {
      if (next.status === 'available') next.status = 'active';
      prog.activeContractId = next.id;
    } else {
      prog.activeContractId = null;
    }
  }
  return c.reward;
}

export function recordKillProgress(
  prog: ProgressionState,
  info: { hasIaField: boolean; archetype: string; sectorTag: string; bounty: number },
): { completedContract: ContractState | null } {
  prog.kills += 1;
  prog.credits += info.bounty;
  let completedContract: ContractState | null = null;

  for (const c of prog.contracts) {
    if (c.status !== 'active') continue;
    const match =
      c.kind === 'kill_any' ||
      (c.kind === 'kill_shielded' && info.hasIaField) ||
      (c.kind === 'kill_creature' && info.archetype === 'creature') ||
      (c.kind === 'kill_belt' && (info.sectorTag === 'belt' || info.sectorTag === 'outlaw_hub'));
    if (match) {
      c.progress = Math.min(c.goal, c.progress + 1);
      if (c.progress >= c.goal) {
        c.status = 'completed';
        completedContract = c;
      }
    }
  }
  return { completedContract };
}

export function recordDockProgress(
  prog: ProgressionState,
  hubId: string,
): { completedContract: ContractState | null } {
  let completedContract: ContractState | null = null;
  for (const c of prog.contracts) {
    if (c.status !== 'active') continue;
    if (c.kind === 'dock_hub' && (!c.targetHubId || c.targetHubId === hubId)) {
      c.progress = c.goal;
      c.status = 'completed';
      completedContract = c;
    }
  }
  return { completedContract };
}
