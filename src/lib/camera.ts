export interface CameraAcquisitionResult {
  stream: MediaStream | null;
  hasAudio: boolean;
  errorMessage: string | null;
  resolvedFacing?: 'user' | 'environment';
}

export async function listVideoInputDevices(): Promise<MediaDeviceInfo[]> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return [];
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((d) => d.kind === 'videoinput');
  } catch {
    return [];
  }
}

export function pickVideoDeviceForFacing(
  facing: 'user' | 'environment',
  devices: MediaDeviceInfo[],
  currentDeviceId?: string
): string | undefined {
  if (!devices || devices.length === 0) return undefined;
  const frontRe = /\b(front|user|frontal|selfie|facing front|webcam)\b/i;
  const rearRe = /\b(back|rear|environment|trasera|facing back|main|primary)\b/i;

  const targetRe = facing === 'user' ? frontRe : rearRe;
  const matches = devices.filter((d) => d.deviceId && targetRe.test(d.label || ''));
  if (matches.length > 0) {
    const nonCurrent = matches.find((d) => d.deviceId !== currentDeviceId);
    return (nonCurrent || matches[0]).deviceId;
  }

  // If device labels are hidden before permissions or ambiguous, return undefined
  // so getUserMedia uses exact/ideal facingMode natively instead of picking the wrong rear lens.
  return undefined;
}

export function inferFacingFromTrack(
  track?: MediaStreamTrack | null
): 'user' | 'environment' | null {
  if (!track) return null;
  try {
    const settings = track.getSettings?.();
    if (settings?.facingMode === 'user' || settings?.facingMode === 'environment') {
      return settings.facingMode;
    }
  } catch {
    // ignore
  }
  const label = (track.label || '').toLowerCase();
  if (/\b(front|user|frontal|selfie|facing front)\b/.test(label)) return 'user';
  if (/\b(back|rear|environment|trasera|facing back)\b/.test(label)) return 'environment';
  return null;
}

export async function requestCameraStream(
  facingMode: 'user' | 'environment' = 'user',
  options?: { audio?: boolean; deviceId?: string; resolution?: '720' | '1080' }
): Promise<CameraAcquisitionResult> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return {
      stream: null,
      hasAudio: false,
      errorMessage:
        'Tu dispositivo o conexión actual no permite acceder a la cámara. Verifica los permisos o actualiza la aplicación.',
    };
  }

  const wantAudio = options?.audio !== false;
  const deviceId = options?.deviceId;
  const targetWidth = options?.resolution === '1080' ? 1080 : 720;
  const targetHeight = options?.resolution === '1080' ? 1920 : 1280;

  const attempts: Array<{ constraints: MediaStreamConstraints; audio: boolean }> = [];

  if (deviceId) {
    attempts.push({
      constraints: {
        video: { deviceId: { exact: deviceId }, width: { ideal: targetWidth }, height: { ideal: targetHeight } },
        audio: wantAudio,
      },
      audio: wantAudio,
    });
    attempts.push({
      constraints: { video: { deviceId: { exact: deviceId } }, audio: wantAudio },
      audio: wantAudio,
    });
  } else {
    attempts.push(
      {
        constraints: {
          video: { facingMode: { exact: facingMode }, width: { ideal: targetWidth }, height: { ideal: targetHeight } },
          audio: wantAudio,
        },
        audio: wantAudio,
      },
      {
        constraints: {
          video: { facingMode: { exact: facingMode } },
          audio: wantAudio,
        },
        audio: wantAudio,
      }
    );
  }

  attempts.push(
    {
      constraints: {
        video: { facingMode: { ideal: facingMode }, width: { ideal: targetWidth }, height: { ideal: targetHeight } },
        audio: wantAudio,
      },
      audio: wantAudio,
    },
    {
      constraints: {
        video: { facingMode: { ideal: facingMode } },
        audio: wantAudio,
      },
      audio: wantAudio,
    },
    {
      constraints: { video: true, audio: wantAudio },
      audio: wantAudio,
    }
  );

  if (wantAudio) {
    attempts.push(
      {
        constraints: {
          video: deviceId
            ? { deviceId: { exact: deviceId } }
            : { facingMode: { exact: facingMode } },
          audio: false,
        },
        audio: false,
      },
      {
        constraints: {
          video: { facingMode: { ideal: facingMode } },
          audio: false,
        },
        audio: false,
      },
      {
        constraints: { video: true, audio: false },
        audio: false,
      }
    );
  }

  let lastError: unknown = null;
  for (const attempt of attempts) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(attempt.constraints);
      const resolvedFacing = inferFacingFromTrack(stream.getVideoTracks()[0]) || facingMode;
      return {
        stream,
        hasAudio: attempt.audio && stream.getAudioTracks().length > 0,
        errorMessage: null,
        resolvedFacing,
      };
    } catch (err) {
      lastError = err;
    }
  }

  const name = lastError instanceof DOMException ? lastError.name : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return {
      stream: null,
      hasAudio: false,
      errorMessage: 'Permiso de cámara denegado. Habilita la cámara en los ajustes de tu dispositivo y toca Reintentar.',
    };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      stream: null,
      hasAudio: false,
      errorMessage: 'No se encontró ninguna cámara conectada en este dispositivo.',
    };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return {
      stream: null,
      hasAudio: false,
      errorMessage: 'La cámara está siendo usada por otra aplicación. Ciérrala y toca Reintentar.',
    };
  }

  return {
    stream: null,
    hasAudio: false,
    errorMessage: 'No se pudo iniciar la cámara en este dispositivo.',
  };
}

export function attachStreamToVideo(
  el: HTMLVideoElement | null,
  stream: MediaStream | null,
  muted: boolean
) {
  if (!el) return;
  el.playsInline = true;
  el.setAttribute('playsinline', 'true');
  el.setAttribute('webkit-playsinline', 'true');
  el.muted = muted;
  el.defaultMuted = muted;
  if (el.srcObject !== stream) {
    el.srcObject = stream;
  }
  if (stream) {
    el.play().catch(() => {
      // Some mobile browsers defer autoplay until interaction; muted playback avoids blocks
    });
  }
}
