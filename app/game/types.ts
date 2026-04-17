export interface PlayerState {
  x: number; y: number;
  hp: number; maxHp: number;
  speed: number; damage: number;
  fireRate: number; pierce: number; multishot: number;
  magnetRadius: number; orbitCount: number;
  invincibleTimer: number;
  auraLevel: number; frostShot: boolean;
  powerTimer: number; // nutbag 파워업 남은 시간
}

export interface Enemy {
  id: number; x: number; y: number;
  hp: number; maxHp: number;
  speed: number; damage: number; radius: number;
  type: 'slime' | 'bat' | 'ghost' | 'goblin' | 'tank' | 'elite';
  color: string; hitTimer: number; expValue: number; slowTimer: number;
}

export interface Projectile {
  id: number; x: number; y: number;
  vx: number; vy: number;
  damage: number; pierce: number; radius: number;
  hitEnemies: Set<number>; life: number;
}

export interface ExperienceGem {
  id: number; x: number; y: number;
  value: number; radius: number; vx: number; vy: number;
}

export interface HealthPack {
  id: number; x: number; y: number; radius: number; life: number;
}

export interface NutBag {
  id: number; x: number; y: number; radius: number; life: number;
}

export interface OrbitOrb {
  angle: number; radius: number; damage: number; hitTimer: number;
}

export type UpgradeId =
  | 'atk_up' | 'fire_rate' | 'move_speed' | 'pierce'
  | 'hp_up' | 'magnet' | 'multishot' | 'orbit'
  | 'aura' | 'frost';

export interface UpgradeOption {
  id: UpgradeId; name: string; description: string; color: string; icon: string;
}

export interface GameState {
  phase: 'playing' | 'levelup' | 'gameover' | 'start' | 'victory';
  player: PlayerState;
  enemies: Enemy[];
  projectiles: Projectile[];
  gems: ExperienceGem[];
  orbs: OrbitOrb[];
  healthPacks: HealthPack[];
  nutBags: NutBag[];
  exp: number; nextExp: number;
  level: number; time: number; killCount: number;
  spawnTimer: number; fireTimer: number;
  upgradeChoices: UpgradeOption[];
  upgradeCounts: Record<UpgradeId, number>;
}
