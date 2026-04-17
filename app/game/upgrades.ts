import { UpgradeId, UpgradeOption } from './types';

export const UPGRADES: Record<UpgradeId, UpgradeOption> = {
  atk_up: {
    id: 'atk_up',
    name: '공격력 증가',
    description: '투사체 피해 +20%',
    color: '#ff4466',
    icon: '⚔',
  },
  fire_rate: {
    id: 'fire_rate',
    name: '연사 속도',
    description: '발사 간격 -15%',
    color: '#ffdd00',
    icon: '⚡',
  },
  move_speed: {
    id: 'move_speed',
    name: '이동 속도',
    description: '이동속도 +12%',
    color: '#44aaff',
    icon: '💨',
  },
  pierce: {
    id: 'pierce',
    name: '관통',
    description: '투사체 관통 +1',
    color: '#cc44ff',
    icon: '◈',
  },
  hp_up: {
    id: 'hp_up',
    name: '체력 강화',
    description: '최대HP +25, 즉시 회복',
    color: '#44ff88',
    icon: '♥',
  },
  magnet: {
    id: 'magnet',
    name: '자석',
    description: '보석 흡수 범위 +60px',
    color: '#00ffff',
    icon: '⊕',
  },
  multishot: {
    id: 'multishot',
    name: '다중 발사',
    description: '동시 발사 수 +1',
    color: '#ff8800',
    icon: '✦',
  },
  orbit: {
    id: 'orbit',
    name: '오브 소환',
    description: '궤도 오브 1개 추가',
    color: '#ffffff',
    icon: '○',
  },
  aura: {
    id: 'aura',
    name: '피해 오라',
    description: '주변 적에게 지속 피해',
    color: '#ff44ff',
    icon: '✺',
  },
  frost: {
    id: 'frost',
    name: '냉기탄',
    description: '투사체 명중 시 적 50% 슬로우',
    color: '#88ddff',
    icon: '❄',
  },
};

export const MAX_STACKS: Record<UpgradeId, number> = {
  atk_up: 7,
  fire_rate: 6,
  move_speed: 3,
  pierce: 4,
  hp_up: 8,
  magnet: 5,
  multishot: 3,
  orbit: 3,
  aura: 3,
  frost: 1,
};

export function getRandomUpgrades(
  counts: Record<UpgradeId, number>,
  count = 3
): UpgradeOption[] {
  const available = (Object.keys(UPGRADES) as UpgradeId[]).filter(
    (id) => (counts[id] ?? 0) < MAX_STACKS[id]
  );
  const shuffled = available.sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count).map((id) => UPGRADES[id]);
}
