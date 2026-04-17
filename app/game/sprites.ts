const CDN = 'https://cdn2.cdnstep.com';
const LOOPY = `${CDN}/KJF5EGBEA7CFpaRhYAZa`; // 잔망루피 팩 (투명 배경 ✓)
const CRONG = `${CDN}/G50VriI1Le4b9OuppkFh`; // 크롱 팩 (투명 배경 ✓)

export const SPRITE_SRCS = {
  // 플레이어
  player: `${LOOPY}/1-1.thumb128.png`,
  // 크롱 타입 적 (투명 배경 ✓)
  slime:  `${CRONG}/0-1.thumb128.png`,
  goblin: `${CRONG}/4-1.thumb128.png`,
  tank:   `${CRONG}/5-1.thumb128.png`,
  // 뽀로로 타입 적 — 크롱 이미지에 색 반전 적용
  bat:   `${CRONG}/1-1.thumb128.png`,  // 크롱 다른 포즈 → hue-rotate로 파란색
  ghost: `${CRONG}/2-1.thumb128.png`,  // 크롱 다른 포즈 → invert로 유령색
  // 엘리트 (투명 배경 ✓)
  elite: `${LOOPY}/5-1.thumb128.png`,
  // 아이템 (투명 배경 ✓)
  gem:   `${LOOPY}/9-1.thumb128.png`,
  orb:   `${LOOPY}/2-1.thumb128.png`,
};

export type SpriteName = keyof typeof SPRITE_SRCS;

export function loadSprites(): Promise<Record<SpriteName, HTMLImageElement>> {
  const entries = Object.entries(SPRITE_SRCS) as [SpriteName, string][];
  return Promise.all(
    entries.map(([name, src]) =>
      new Promise<[SpriteName, HTMLImageElement]>((resolve) => {
        const img = new Image();
        img.onload = () => resolve([name, img]);
        img.onerror = () => {
          const fb = new Image();
          fb.src = fallbackSvg(name);
          fb.onload = () => resolve([name, fb]);
          fb.onerror = () => resolve([name, fb]);
        };
        img.src = src;
      })
    )
  ).then(pairs => Object.fromEntries(pairs) as Record<SpriteName, HTMLImageElement>);
}

function fallbackSvg(name: SpriteName): string {
  const colors: Record<SpriteName, string> = {
    player: '#ff88cc', slime: '#44cc44', bat: '#4488ff',
    ghost: '#88bbff', goblin: '#cc6600', tank: '#669933',
    elite: '#cc2244', gem: '#00ffaa', orb: '#ffccff',
  };
  const c = colors[name] ?? '#ffffff';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
    <circle cx="16" cy="16" r="14" fill="${c}" opacity="0.9"/>
    <circle cx="11" cy="13" r="3" fill="white"/><circle cx="21" cy="13" r="3" fill="white"/>
    <circle cx="12" cy="13.5" r="1.8" fill="#333"/><circle cx="22" cy="13.5" r="1.8" fill="#333"/>
    <path d="M11,21 Q16,25 21,21" stroke="#333" stroke-width="1.5" fill="none"/>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
