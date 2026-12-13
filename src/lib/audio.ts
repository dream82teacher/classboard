let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  startTimeOffset: number,
  duration: number,
  volume = 0.14,
  type: OscillatorType = 'sine'
) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + startTimeOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playCheckSound(enabled: boolean) {
  if (!enabled) return;
  playTone(587.33, 0, 0.12, 0.14, 'triangle'); // D5
  playTone(880.0, 0.055, 0.18, 0.16, 'sine'); // A5
}

export function playUncheckSound(enabled: boolean) {
  if (!enabled) return;
  playTone(440, 0, 0.08, 0.09, 'sine');
  playTone(349.23, 0.04, 0.09, 0.07, 'sine');
}

export function playExcuseSound(enabled: boolean) {
  if (!enabled) return;
  playTone(392, 0, 0.1, 0.09, 'triangle');
  playTone(392, 0.11, 0.12, 0.08, 'triangle');
}

export function playCelebrationSound(enabled: boolean) {
  if (!enabled) return;
  const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
  notes.forEach((freq, idx) => {
    playTone(freq, idx * 0.085, 0.35, 0.16, 'triangle');
  });
}

export function playTimerDoneSound(enabled: boolean) {
  if (!enabled) return;
  playTone(783.99, 0, 0.35, 0.18, 'sine');
  playTone(783.99, 0.35, 0.35, 0.18, 'sine');
  playTone(1046.5, 0.7, 0.55, 0.2, 'triangle');
}
