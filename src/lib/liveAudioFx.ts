export type LiveSoundEffectId = 'laugh' | 'applause' | 'fanfare' | 'bell' | 'drum' | 'wow';
export type LiveVoiceEffectId = 'none' | 'studio' | 'echo' | 'deep' | 'robot';
export type LiveMusicTrackId = 'none' | 'lofi' | 'urbano' | 'synth' | 'acustico';

let sharedAudioCtx: AudioContext | null = null;
let musicLoopTimer: number | null = null;
let musicMasterGain: GainNode | null = null;
let sfxMonitorGain: GainNode | null = null;
let activeTrackId: LiveMusicTrackId = 'none';
let currentMusicVolume = 0.5;

// Broadcast audio mixer graph (sends processed mic + music + SFX to WebRTC viewers)
let broadcastDest: MediaStreamAudioDestinationNode | null = null;
let micSourceNode: MediaStreamAudioSourceNode | null = null;
let micSourceStreamId: string | null = null;
let micFxNodes: AudioNode[] = [];
let currentVoiceEffect: LiveVoiceEffectId = 'none';

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function ensureMixerNodes(ctx: AudioContext): {
  musicGain: GainNode;
  sfxGain: GainNode;
  dest: MediaStreamAudioDestinationNode | null;
} {
  if (!broadcastDest && typeof ctx.createMediaStreamDestination === 'function') {
    try {
      broadcastDest = ctx.createMediaStreamDestination();
    } catch {
      broadcastDest = null;
    }
  }
  if (!musicMasterGain) {
    musicMasterGain = ctx.createGain();
    musicMasterGain.gain.setValueAtTime(
      Math.max(0, Math.min(0.45, currentMusicVolume * 0.38)),
      ctx.currentTime
    );
    musicMasterGain.connect(ctx.destination);
    if (broadcastDest) {
      musicMasterGain.connect(broadcastDest);
    }
  }
  if (!sfxMonitorGain) {
    sfxMonitorGain = ctx.createGain();
    sfxMonitorGain.gain.setValueAtTime(0.95, ctx.currentTime);
    sfxMonitorGain.connect(ctx.destination);
    if (broadcastDest) {
      sfxMonitorGain.connect(broadcastDest);
    }
  }
  return { musicGain: musicMasterGain, sfxGain: sfxMonitorGain, dest: broadcastDest };
}

function disconnectMicChain() {
  for (const node of micFxNodes) {
    try {
      node.disconnect();
    } catch {
      // ignore
    }
  }
  micFxNodes = [];
  if (micSourceNode) {
    try {
      micSourceNode.disconnect();
    } catch {
      // ignore
    }
    micSourceNode = null;
  }
  micSourceStreamId = null;
}

/**
 * Connects raw mic audio through the active voice effect DSP chain and returns
 * a mixed MediaStreamTrack (Processed Mic + Background Music + Soundboard SFX)
 * ready to stream to WebRTC viewers.
 */
export function setupBroadcastAudioPipeline(
  rawStream: MediaStream | null,
  voiceEffect: LiveVoiceEffectId
): MediaStreamTrack | null {
  currentVoiceEffect = voiceEffect;
  const ctx = getAudioContext();
  if (!ctx) return null;
  const { dest } = ensureMixerNodes(ctx);
  if (!dest) return rawStream?.getAudioTracks()[0] || null;

  disconnectMicChain();

  const rawAudioTracks = rawStream?.getAudioTracks() || [];
  if (rawStream && rawAudioTracks.length > 0) {
    try {
      const micOnlyStream = new MediaStream([rawAudioTracks[0]]);
      micSourceNode = ctx.createMediaStreamSource(micOnlyStream);
      micSourceStreamId = rawStream.id;

      if (voiceEffect === 'none') {
        const unity = ctx.createGain();
        unity.gain.value = 1.0;
        micSourceNode.connect(unity);
        unity.connect(dest);
        micFxNodes = [unity];
      } else if (voiceEffect === 'studio') {
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 95;

        const presence = ctx.createBiquadFilter();
        presence.type = 'peaking';
        presence.frequency.value = 3200;
        presence.Q.value = 1.1;
        presence.gain.value = 6.5;

        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -24;
        comp.ratio.value = 6;
        comp.attack.value = 0.005;
        comp.release.value = 0.15;

        const out = ctx.createGain();
        out.gain.value = 1.15;

        micSourceNode.connect(hp);
        hp.connect(presence);
        presence.connect(comp);
        comp.connect(out);
        out.connect(dest);
        micFxNodes = [hp, presence, comp, out];
      } else if (voiceEffect === 'echo') {
        const dry = ctx.createGain();
        dry.gain.value = 0.9;
        const delay = ctx.createDelay(1.0);
        delay.delayTime.value = 0.24;
        const feedback = ctx.createGain();
        feedback.gain.value = 0.42;
        const wetFilter = ctx.createBiquadFilter();
        wetFilter.type = 'lowpass';
        wetFilter.frequency.value = 2600;
        const wet = ctx.createGain();
        wet.gain.value = 0.55;

        micSourceNode.connect(dry);
        dry.connect(dest);

        micSourceNode.connect(delay);
        delay.connect(wetFilter);
        wetFilter.connect(feedback);
        feedback.connect(delay);
        wetFilter.connect(wet);
        wet.connect(dest);

        micFxNodes = [dry, delay, feedback, wetFilter, wet];
      } else if (voiceEffect === 'deep') {
        const lowShelf = ctx.createBiquadFilter();
        lowShelf.type = 'lowshelf';
        lowShelf.frequency.value = 280;
        lowShelf.gain.value = 12;

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 1350;
        lp.Q.value = 1.4;

        const out = ctx.createGain();
        out.gain.value = 1.25;

        micSourceNode.connect(lowShelf);
        lowShelf.connect(lp);
        lp.connect(out);
        out.connect(dest);
        micFxNodes = [lowShelf, lp, out];
      } else if (voiceEffect === 'robot') {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1100;
        bp.Q.value = 2.2;

        const modGain = ctx.createGain();
        modGain.gain.value = 0.6;

        const carrier = ctx.createOscillator();
        carrier.type = 'square';
        carrier.frequency.value = 55;
        const carrierDepth = ctx.createGain();
        carrierDepth.gain.value = 0.45;
        carrier.connect(carrierDepth);
        carrierDepth.connect(modGain.gain);
        carrier.start();

        const out = ctx.createGain();
        out.gain.value = 1.25;

        micSourceNode.connect(bp);
        bp.connect(modGain);
        modGain.connect(out);
        out.connect(dest);
        micFxNodes = [
          bp,
          modGain,
          carrierDepth,
          out,
          {
            disconnect: () => {
              try {
                carrier.stop();
                carrier.disconnect();
              } catch {
                // ignore
              }
            },
          } as unknown as AudioNode,
        ];
      }
    } catch {
      return rawAudioTracks[0] || null;
    }
  }

  return dest.stream.getAudioTracks()[0] || rawAudioTracks[0] || null;
}

export function teardownBroadcastAudioPipeline(): void {
  disconnectMicChain();
  stopAmbientMusic();
  currentVoiceEffect = 'none';
}

export function getActiveBroadcastAudioTrack(rawStream: MediaStream | null): MediaStreamTrack | null {
  if (broadcastDest && micSourceStreamId && rawStream && micSourceStreamId === rawStream.id) {
    return broadcastDest.stream.getAudioTracks()[0] || rawStream.getAudioTracks()[0] || null;
  }
  return setupBroadcastAudioPipeline(rawStream, currentVoiceEffect);
}

export function playSoundEffect(effect: LiveSoundEffectId): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const { sfxGain } = ensureMixerNodes(ctx);
  const now = ctx.currentTime;

  if (effect === 'laugh') {
    // Cheerful rhythmic multi-syllable laughter bursts ("ja-ja-ja-ja-ja!")
    const syllables = [
      { offset: 0.0, pitch: 440, dur: 0.11 },
      { offset: 0.14, pitch: 410, dur: 0.11 },
      { offset: 0.28, pitch: 385, dur: 0.11 },
      { offset: 0.42, pitch: 355, dur: 0.12 },
      { offset: 0.58, pitch: 330, dur: 0.15 },
      { offset: 0.77, pitch: 310, dur: 0.18 },
    ];
    for (const s of syllables) {
      const t = now + s.offset;
      const osc = ctx.createOscillator();
      const formant1 = ctx.createBiquadFilter();
      const formant2 = ctx.createBiquadFilter();
      const g = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(s.pitch, t);
      osc.frequency.exponentialRampToValueAtTime(s.pitch * 0.84, t + s.dur);

      formant1.type = 'bandpass';
      formant1.frequency.setValueAtTime(920, t);
      formant1.Q.value = 3.0;

      formant2.type = 'lowpass';
      formant2.frequency.setValueAtTime(2200, t);

      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.32, t + 0.025);
      g.gain.exponentialRampToValueAtTime(0.002, t + s.dur);

      osc.connect(formant1);
      formant1.connect(formant2);
      formant2.connect(g);
      g.connect(sfxGain);

      osc.start(t);
      osc.stop(t + s.dur + 0.02);
    }
    return;
  }

  if (effect === 'wow') {
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc2.type = 'sine';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(590, now + 0.22);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.55);

    osc2.frequency.setValueAtTime(520, now);
    osc2.frequency.exponentialRampToValueAtTime(880, now + 0.24);
    osc2.frequency.exponentialRampToValueAtTime(510, now + 0.55);

    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.12);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.62);

    osc.connect(g);
    osc2.connect(g);
    g.connect(sfxGain);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.65);
    osc2.stop(now + 0.65);
    return;
  }

  if (effect === 'bell') {
    [880, 1318.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.06);
      gain.gain.setValueAtTime(0.24, now + idx * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.8);
      osc.connect(gain);
      gain.connect(sfxGain);
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.82);
    });
    return;
  }

  if (effect === 'fanfare') {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.11;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.25, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      osc.connect(gain);
      gain.connect(sfxGain);
      osc.start(t);
      osc.stop(t + 0.4);
    });
    return;
  }

  if (effect === 'drum') {
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.12;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(i === 3 ? 175 : 130, t);
      osc.frequency.exponentialRampToValueAtTime(45, t + 0.14);
      gain.gain.setValueAtTime(0.35, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(sfxGain);
      osc.start(t);
      osc.stop(t + 0.18);
    }
    return;
  }

  // Layered realistic applause burst (crowd noise + individual handclap transients)
  const bufferSize = Math.floor(ctx.sampleRate * 1.45);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    const env = Math.sin((i / bufferSize) * Math.PI);
    const pulse = 0.65 + 0.35 * Math.sin(i / 480);
    data[i] = (Math.random() * 2 - 1) * env * pulse * 0.55;
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1850;
  filter.Q.value = 0.7;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.36, now);
  gain.gain.exponentialRampToValueAtTime(0.01, now + 1.4);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(sfxGain);
  src.start(now);
}

const TRACK_CHORDS: Record<Exclude<LiveMusicTrackId, 'none'>, number[][]> = {
  lofi: [
    [261.63, 311.13, 392.0],
    [233.08, 293.66, 349.23],
    [196.0, 246.94, 293.66],
    [220.0, 261.63, 329.63],
  ],
  urbano: [
    [196.0, 233.08, 293.66],
    [196.0, 233.08, 293.66],
    [174.61, 207.65, 261.63],
    [155.56, 196.0, 233.08],
  ],
  synth: [
    [220.0, 277.18, 329.63, 440.0],
    [196.0, 246.94, 293.66, 392.0],
    [174.61, 220.0, 261.63, 349.23],
    [164.81, 196.0, 246.94, 329.63],
  ],
  acustico: [
    [293.66, 369.99, 440.0, 587.33],
    [220.0, 277.18, 329.63, 440.0],
    [246.94, 293.66, 369.99, 493.88],
    [196.0, 246.94, 293.66, 392.0],
  ],
};

export function stopAmbientMusic(): void {
  if (musicLoopTimer !== null) {
    window.clearInterval(musicLoopTimer);
    musicLoopTimer = null;
  }
  activeTrackId = 'none';
}

export function setAmbientMusicVolume(volume: number): void {
  currentMusicVolume = Math.max(0, Math.min(1, volume));
  if (musicMasterGain && sharedAudioCtx) {
    musicMasterGain.gain.setValueAtTime(
      Math.max(0, Math.min(0.45, currentMusicVolume * 0.38)),
      sharedAudioCtx.currentTime
    );
  }
}

export function startAmbientMusic(trackId: LiveMusicTrackId, volume = 0.5): void {
  stopAmbientMusic();
  if (trackId === 'none') return;
  const ctx = getAudioContext();
  if (!ctx) return;

  activeTrackId = trackId;
  currentMusicVolume = volume;
  const { musicGain } = ensureMixerNodes(ctx);
  setAmbientMusicVolume(volume);

  const chords = TRACK_CHORDS[trackId];
  let step = 0;

  const triggerDrumHit = (type: 'kick' | 'snare', time: number) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    if (type === 'kick') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(135, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.14);
      g.gain.setValueAtTime(0.42, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.16);
      osc.connect(g);
      g.connect(musicGain);
      osc.start(time);
      osc.stop(time + 0.17);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(210, time);
      osc.frequency.exponentialRampToValueAtTime(110, time + 0.08);
      g.gain.setValueAtTime(0.24, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.1);
      osc.connect(g);
      g.connect(musicGain);
      osc.start(time);
      osc.stop(time + 0.11);
    }
  };

  const playStep = () => {
    if (activeTrackId !== trackId) return;
    const now = ctx.currentTime;
    const chord = chords[Math.floor(step / 4) % chords.length];
    const beatInBar = step % 4;

    if (trackId === 'urbano') {
      // Dembow pulse: kick on 0, 2; syncopated snare on 1, 3
      if (beatInBar === 0 || beatInBar === 2) triggerDrumHit('kick', now);
      if (beatInBar === 1 || beatInBar === 3) triggerDrumHit('snare', now);
      // Bass + chord pluck
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(chord[beatInBar % chord.length], now);
      g.gain.setValueAtTime(0.26, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(g);
      g.connect(musicGain);
      osc.start(now);
      osc.stop(now + 0.25);
    } else if (trackId === 'lofi') {
      if (beatInBar === 0) triggerDrumHit('kick', now);
      if (beatInBar === 2) triggerDrumHit('snare', now);
      if (beatInBar === 0 || beatInBar === 2) {
        for (const freq of chord) {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now);
          g.gain.setValueAtTime(0.14, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
          osc.connect(g);
          g.connect(musicGain);
          osc.start(now);
          osc.stop(now + 0.74);
        }
      }
    } else if (trackId === 'synth') {
      if (beatInBar === 0 || beatInBar === 2) triggerDrumHit('kick', now);
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(chord[beatInBar % chord.length], now);
      lp.type = 'lowpass';
      lp.frequency.value = 1400;
      g.gain.setValueAtTime(0.2, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(lp);
      lp.connect(g);
      g.connect(musicGain);
      osc.start(now);
      osc.stop(now + 0.28);
    } else {
      // acustico gentle arpeggio
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(chord[beatInBar % chord.length], now);
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      osc.connect(g);
      g.connect(musicGain);
      osc.start(now);
      osc.stop(now + 0.5);
    }

    step += 1;
  };

  playStep();
  const intervalMs = trackId === 'urbano' ? 280 : trackId === 'synth' ? 260 : 420;
  musicLoopTimer = window.setInterval(playStep, intervalMs);
}

export async function applyMicNoiseSuppression(
  mediaStream: MediaStream | null,
  enabled: boolean
): Promise<boolean> {
  const track = mediaStream?.getAudioTracks()[0];
  if (!track || typeof track.applyConstraints !== 'function') return false;
  try {
    await track.applyConstraints({
      noiseSuppression: enabled,
      echoCancellation: true,
      autoGainControl: true,
    });
    return true;
  } catch {
    return false;
  }
}
