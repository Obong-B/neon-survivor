let ctx: AudioContext | null = null;

function ac(): AudioContext {
  if (!ctx) ctx = new AudioContext();
  return ctx;
}

// ── 배경음악 ────────────────────────────────────────────────────────────────

const BPM = 138;
const STEP = (60 / BPM) / 2; // 8분음표 길이(초)
const LOOKAHEAD = 0.12;       // 스케줄 선행 시간
const SCHEDULE_INTERVAL = 50; // ms

// C장조 음 주파수
const N: Record<string, number> = {
  C3:130.81, F3:174.61, G3:196.00, A3:220.00,
  C4:261.63, D4:293.66, E4:329.63, F4:349.23, G4:392.00, A4:440.00,
  C5:523.25, D5:587.33, E5:659.25, F5:698.46, G5:783.99, A5:880.00,
};

// 16스텝 루프: _=쉼표
const MELODY = ['C5','_','E5','_','G5','A5','_','G5','F5','_','E5','_','D5','E5','C5','_'];
const BASS   = ['C3','_','_','C3','G3','_','_','G3','F3','_','_','F3','G3','_','_','G3'];
const CHORD  = ['C4','_','_','_','G4','_','_','_','F4','_','_','_','G4','_','_','_'];

let musicTimerId: ReturnType<typeof setInterval> | null = null;
let nextStepTime = 0;
let stepIndex = 0;
let masterGain: GainNode | null = null;

function scheduleMusicNote(c: AudioContext, freq: number, t: number, dur: number, type: OscillatorType, gain: number) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.connect(g); g.connect(masterGain!);
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.01);
  g.gain.setValueAtTime(gain, t + dur - 0.02);
  g.gain.linearRampToValueAtTime(0, t + dur);
  o.start(t); o.stop(t + dur + 0.01);
}

function scheduleKick(c: AudioContext, t: number) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.connect(g); g.connect(masterGain!);
  o.type = 'sine';
  o.frequency.setValueAtTime(160, t);
  o.frequency.exponentialRampToValueAtTime(40, t + 0.08);
  g.gain.setValueAtTime(0.35, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
  o.start(t); o.stop(t + 0.13);
}

function scheduleHihat(c: AudioContext, t: number, accent: boolean) {
  const bufSize = Math.floor(c.sampleRate * 0.04);
  const buf = c.createBuffer(1, bufSize, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < bufSize; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource(); src.buffer = buf;
  const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000;
  const g = c.createGain();
  src.connect(hp); hp.connect(g); g.connect(masterGain!);
  g.gain.setValueAtTime(accent ? 0.08 : 0.04, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
  src.start(t); src.stop(t + 0.05);
}

function tick() {
  const c = ac();
  while (nextStepTime < c.currentTime + LOOKAHEAD) {
    const i = stepIndex % 16;
    const t = nextStepTime;

    // 멜로디
    const mn = MELODY[i];
    if (mn !== '_') scheduleMusicNote(c, N[mn], t, STEP * 0.85, 'triangle', 0.13);

    // 베이스
    const bn = BASS[i];
    if (bn !== '_') scheduleMusicNote(c, N[bn], t, STEP * 1.8, 'sawtooth', 0.09);

    // 화음
    const cn = CHORD[i];
    if (cn !== '_') scheduleMusicNote(c, N[cn], t, STEP * 0.9, 'sine', 0.06);

    // 킥 (1,5,9,13번째 스텝 = 박자 1,2,3,4)
    if (i % 4 === 0) scheduleKick(c, t);

    // 하이햇 (매 스텝, 박자 위치에 악센트)
    scheduleHihat(c, t, i % 2 === 0);

    nextStepTime += STEP;
    stepIndex++;
  }
}

export function startBgMusic() {
  if (musicTimerId !== null) return;
  try {
    const c = ac();
    if (c.state === 'suspended') c.resume();
    masterGain = c.createGain();
    masterGain.gain.value = 0.55;
    masterGain.connect(c.destination);
    nextStepTime = c.currentTime + 0.1;
    stepIndex = 0;
    musicTimerId = setInterval(tick, SCHEDULE_INTERVAL);
  } catch { /* ignore */ }
}

export function stopBgMusic() {
  if (musicTimerId !== null) { clearInterval(musicTimerId); musicTimerId = null; }
  if (masterGain) { masterGain.disconnect(); masterGain = null; }
}

export function setBgMusicVolume(v: number) {
  if (masterGain) masterGain.gain.value = v;
}

function play(fn: (ac: AudioContext) => void) {
  try {
    const c = ac();
    if (c.state === 'suspended') c.resume();
    fn(c);
  } catch { /* ignore */ }
}

function osc(
  c: AudioContext, type: OscillatorType,
  freq: number, freqEnd: number,
  gain: number, attack: number, decay: number,
  start = 0,
) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.connect(g); g.connect(c.destination);
  o.type = type;
  const t = c.currentTime + start;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(freqEnd, t + attack + decay);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.001, t + attack + decay);
  o.start(t); o.stop(t + attack + decay + 0.01);
}

function noise(c: AudioContext, gain: number, duration: number, hipass = 800) {
  const bufSize = c.sampleRate * duration;
  const buf = c.createBuffer(1, bufSize, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const filter = c.createBiquadFilter();
  filter.type = 'highpass'; filter.frequency.value = hipass;
  const g = c.createGain();
  src.connect(filter); filter.connect(g); g.connect(c.destination);
  const t = c.currentTime;
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + duration);
  src.start(t); src.stop(t + duration + 0.01);
}

export const SFX = {
  shoot() {
    play(c => {
      osc(c, 'square', 520, 260, 0.18, 0.005, 0.08);
      noise(c, 0.06, 0.05, 2000);
    });
  },

  hit() {
    play(c => {
      osc(c, 'sawtooth', 200, 80, 0.25, 0.003, 0.07);
      noise(c, 0.12, 0.06, 400);
    });
  },

  enemyDie() {
    play(c => {
      osc(c, 'sawtooth', 320, 60, 0.3, 0.005, 0.12);
      osc(c, 'square', 180, 50, 0.15, 0.005, 0.1);
    });
  },

  playerHit() {
    play(c => {
      osc(c, 'sawtooth', 120, 50, 0.45, 0.005, 0.18);
      noise(c, 0.2, 0.12, 100);
    });
  },

  gemCollect() {
    play(c => {
      osc(c, 'sine', 880, 1200, 0.12, 0.005, 0.08);
    });
  },

  levelUp() {
    play(c => {
      const notes = [523, 659, 784, 1047];
      notes.forEach((freq, i) => {
        osc(c, 'sine', freq, freq * 1.02, 0.22, 0.01, 0.18, i * 0.1);
        osc(c, 'triangle', freq * 2, freq * 2.02, 0.08, 0.01, 0.18, i * 0.1);
      });
    });
  },

  gameOver() {
    play(c => {
      const notes = [392, 330, 294, 220];
      notes.forEach((freq, i) => {
        osc(c, 'sawtooth', freq, freq * 0.95, 0.3, 0.01, 0.25, i * 0.18);
      });
    });
  },

  victory() {
    play(c => {
      const notes = [523, 659, 784, 1047, 1319];
      notes.forEach((freq, i) => {
        osc(c, 'sine', freq, freq * 1.01, 0.25, 0.01, 0.22, i * 0.1);
        osc(c, 'triangle', freq * 1.5, freq * 1.5, 0.1, 0.01, 0.2, i * 0.1);
      });
    });
  },

  nutBag() {
    play(c => {
      osc(c, 'sine', 660, 990, 0.2, 0.01, 0.1);
      osc(c, 'sine', 880, 1320, 0.15, 0.01, 0.1, 0.06);
    });
  },
};
