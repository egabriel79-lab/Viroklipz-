import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Camera,
  Cast,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Crop,
  ExternalLink,
  Eye,
  EyeOff,
  FolderArchive,
  Gamepad2,
  Gift,
  Globe,
  Hash,
  Heart,
  Home,
  ImagePlus,
  Link2,
  Loader2,
  Lock,
  MessageSquarePlus,
  Monitor,
  MonitorSmartphone,
  Music,
  Play,
  Plus,
  Radio,
  RotateCw,
  Search,
  Settings,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Square,
  SwitchCamera,
  Swords,
  Timer,
  Type,
  Upload,
  Users,
  Video,
  Volume2,
  Wand2,
  X,
  Zap,
  ZapOff,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  attachStreamToVideo,
  listVideoInputDevices,
  pickVideoDeviceForFacing,
  requestCameraStream,
} from '../lib/camera';
import {
  canUseDirectoryPicker,
  loadSavedDeviceMedia,
  pickAndReadDirectoryFiles,
  readSavedDirectoryIfPermitted,
  saveDeviceMediaEntries,
  updateDeviceMediaDuration,
  type StoredDeviceMedia,
} from '../lib/deviceGallery';
import type {
  LiveAudience,
  LiveBattleCandidate,
  LiveResolution,
  LiveSettings,
  LiveStreamItem,
  LiveStudioIngestCredentials,
  UserPublic,
  VideoAudience,
  VideoItem,
} from '../types';
import type { WsSignalEvent } from './LiveBroadcastStage';
import { LiveShareUsersView } from './LiveShareUsersView';

export type StudioMode = 'publish' | 'clip' | 'live';
type PublishTab = 'todo' | 'videos' | 'fotos';
type CameraCaptureMode = 10 | 15 | 20 | 60 | 'photo';
type StudioStage = 'capture' | 'editor' | 'details';
type SoundTab = 'popular' | 'para-ti' | 'favoritos' | 'recientes';
type LiveSourceMode = 'camera' | 'mobile_game' | 'studio';
type LiveOverlaySheet =
  | 'none'
  | 'rewards'
  | 'settings'
  | 'welcome'
  | 'game_tag'
  | 'fan_club'
  | 'studio_download';

interface LiveStudioModalProps {
  initialMode?: StudioMode;
  currentUser: UserPublic | null;
  onClose: () => void;
  onVideoPublished: (video: VideoItem) => void;
  onLiveStarted: (
    stream: LiveStreamItem,
    mediaStream: MediaStream | null,
    facingMode: 'user' | 'environment'
  ) => void;
  onOpenLiveStream?: (streamId: string) => void;
  subscribeWs?: (handler: (msg: WsSignalEvent) => void) => () => void;
  onNotifyToast?: (msg: string) => void;
}

interface GalleryMediaItem {
  id: string;
  kind: 'video' | 'photo';
  url: string;
  file?: File;
  durationSec?: number;
  title: string;
  isObjectUrl?: boolean;
}

interface SoundTrack {
  id: string;
  title: string;
  artist: string;
  duration: string;
  postsLabel: string;
  category: Exclude<SoundTab, 'favoritos' | 'recientes'>;
}

const CAMERA_MODES: Array<{ value: CameraCaptureMode; label: string }> = [
  { value: 60, label: '60 s' },
  { value: 20, label: '20 s' },
  { value: 15, label: '15 s' },
  { value: 10, label: '10 s' },
  { value: 'photo', label: 'FOTO' },
];

const FILTERS = [
  { id: 'normal', label: 'Original', css: 'none' },
  { id: 'neon', label: 'Neón', css: 'contrast(1.15) saturate(1.35)' },
  { id: 'cine', label: 'Cine', css: 'contrast(1.1) sepia(0.15) saturate(1.15)' },
  { id: 'bw', label: 'B&N', css: 'grayscale(1) contrast(1.2)' },
];

const SOUND_TRACKS: SoundTrack[] = [
  {
    id: 'orig',
    title: 'Sonido original',
    artist: 'Audio del clip',
    duration: '0:15',
    postsLabel: 'Original',
    category: 'para-ti',
  },
  {
    id: 'urbano',
    title: 'Ritmo Urbano 120 BPM',
    artist: 'Estudio ViroKlipz',
    duration: '0:40',
    postsLabel: '112 publicaciones',
    category: 'popular',
  },
  {
    id: 'lofi',
    title: 'Lo-Fi Estudio Nocturno',
    artist: 'Beat Nocturno',
    duration: '2:01',
    postsLabel: '523.9K publicaciones',
    category: 'para-ti',
  },
  {
    id: 'synth',
    title: 'Sintetizador Neón',
    artist: 'Pulso Verde',
    duration: '0:28',
    postsLabel: '142.3K publicaciones',
    category: 'popular',
  },
  {
    id: 'acustico',
    title: 'Acústico Suave',
    artist: 'ViroKlipz Sessions',
    duration: '1:18',
    postsLabel: '89.4K publicaciones',
    category: 'para-ti',
  },
];

const CATEGORIES = ['Urbano', 'Música', 'Cocina', 'Arte'];
const MOBILE_GAME_TAGS = [
  'Garena Free Fire',
  'Call of Duty Mobile',
  'Brawl Stars',
  'Fortnite',
  'Minecraft',
  'PUBG Mobile',
];
const MIN_LIVE_FOLLOWERS = 1000;
const DRAFT_STORAGE_KEY = 'viroklipz_video_draft';

const DEFAULT_LIVE_SETTINGS: LiveSettings = {
  audience: 'everyone',
  resolution: '720',
  welcomeBanner: '',
  audienceFavorites: false,
  vipDonorAlert: false,
  battleOpponentId: null,
  battleOpponentHandle: null,
  battleOpponentDisplayName: null,
};

function formatDuration(sec?: number): string {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return '00:15';
  const rounded = Math.round(sec);
  const mins = Math.floor(rounded / 60);
  const rem = rounded % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo cargar la imagen seleccionada.'));
    img.src = src;
  });
}

function drawCoverFrame(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement | HTMLVideoElement,
  srcW: number,
  srcH: number,
  width: number,
  height: number,
  cropFill: boolean
) {
  ctx.fillStyle = '#070916';
  ctx.fillRect(0, 0, width, height);
  if (srcW <= 0 || srcH <= 0) return;

  if (!cropFill) {
    const bgScale = Math.max(width / srcW, height / srcH);
    const bgW = srcW * bgScale;
    const bgH = srcH * bgScale;
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.filter = 'blur(18px)';
    ctx.drawImage(source, (width - bgW) / 2, (height - bgH) / 2, bgW, bgH);
    ctx.restore();
  }

  const fgScale = cropFill
    ? Math.max(width / srcW, height / srcH)
    : Math.min(width / srcW, height / srcH);
  const fgW = srcW * fgScale;
  const fgH = srcH * fgScale;
  ctx.drawImage(source, (width - fgW) / 2, (height - fgH) / 2, fgW, fgH);
}

async function renderPhotosToVideoFile(
  items: GalleryMediaItem[],
  cropFill = false,
  durationPerPhotoMs = 2600
): Promise<{ file: File; durationSec: number }> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Tu dispositivo no admite convertir fotos en video clip.');
  }

  const width = 720;
  const height = 1280;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar el lienzo de video.');
  }

  const loadedImages: HTMLImageElement[] = [];
  for (const item of items) {
    const src = item.file ? URL.createObjectURL(item.file) : item.url;
    try {
      const img = await loadImageElement(src);
      loadedImages.push(img);
    } finally {
      if (item.file) URL.revokeObjectURL(src);
    }
  }

  if (loadedImages.length === 0) {
    throw new Error('No se encontraron imágenes válidas.');
  }

  const stream = canvas.captureStream(30);
  const candidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
  const mime = candidates.find((t) => MediaRecorder.isTypeSupported(t));
  const outType = mime?.startsWith('video/mp4') ? 'video/mp4' : 'video/webm';
  const outExt = outType === 'video/mp4' ? 'mp4' : 'webm';
  const recorder = mime
    ? new MediaRecorder(stream, { mimeType: mime })
    : new MediaRecorder(stream);

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const totalMs = loadedImages.length * durationPerPhotoMs;

  return new Promise((resolve, reject) => {
    let rafId = 0;
    const startTime = performance.now();

    recorder.onstop = () => {
      cancelAnimationFrame(rafId);
      const blob = new Blob(chunks, { type: outType });
      if (blob.size === 0) {
        reject(new Error('No se pudo generar el clip a partir de las fotos.'));
        return;
      }
      const file = new File([blob], `viroklipz_fotos_${Date.now()}.${outExt}`, {
        type: outType,
      });
      resolve({ file, durationSec: Math.max(3, Math.round(totalMs / 1000)) });
    };

    recorder.onerror = () => {
      cancelAnimationFrame(rafId);
      reject(new Error('Error al generar video con las fotos seleccionadas.'));
    };

    const drawTick = () => {
      const elapsed = performance.now() - startTime;
      const idx = Math.min(
        loadedImages.length - 1,
        Math.floor(elapsed / durationPerPhotoMs)
      );
      const img = loadedImages[idx];
      drawCoverFrame(ctx, img, img.naturalWidth, img.naturalHeight, width, height, cropFill);

      if (elapsed < totalMs) {
        rafId = requestAnimationFrame(drawTick);
      } else if (recorder.state !== 'inactive') {
        recorder.stop();
      }
    };

    drawCoverFrame(
      ctx,
      loadedImages[0],
      loadedImages[0].naturalWidth,
      loadedImages[0].naturalHeight,
      width,
      height,
      cropFill
    );
    recorder.start(200);
    rafId = requestAnimationFrame(drawTick);
  });
}

async function resolveVideoItemToFile(item: GalleryMediaItem): Promise<File> {
  if (item.file) return item.file;
  const response = await fetch(item.url);
  if (!response.ok) {
    throw new Error('No se pudo cargar el video seleccionado.');
  }
  const blob = await response.blob();
  const mime = blob.type && blob.type.startsWith('video/') ? blob.type : 'video/mp4';
  const ext = mime.includes('webm') ? 'webm' : mime.includes('quicktime') ? 'mov' : 'mp4';
  return new File([blob], `viroklipz_${Date.now()}.${ext}`, { type: mime });
}

export const LiveStudioModal: React.FC<LiveStudioModalProps> = ({
  initialMode = 'publish',
  currentUser,
  onClose,
  onVideoPublished,
  onLiveStarted,
  onOpenLiveStream,
  subscribeWs,
  onNotifyToast,
}) => {
  const [mode, setMode] = useState<StudioMode>(initialMode);
  const [stage, setStage] = useState<StudioStage>('capture');
  const [publishTab, setPublishTab] = useState<PublishTab>('todo');
  const [multiSelect, setMultiSelect] = useState(false);
  const [useDesignLayout, setUseDesignLayout] = useState(false);
  const [selectedMediaIds, setSelectedMediaIds] = useState<string[]>([]);
  const [galleryItems, setGalleryItems] = useState<GalleryMediaItem[]>([]);
  const [galleryFilterMenuOpen, setGalleryFilterMenuOpen] = useState(false);
  const [preparingMedia, setPreparingMedia] = useState(false);

  // Camera & tools state
  const [cameraCaptureMode, setCameraCaptureMode] = useState<CameraCaptureMode>(15);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [filterIndex, setFilterIndex] = useState(0);
  const [timerEnabled, setTimerEnabled] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [flashOn, setFlashOn] = useState(false);

  // Sound picker sheet & editor state
  const [selectedSoundId, setSelectedSoundId] = useState<string>('orig');
  const [soundSheetOpen, setSoundSheetOpen] = useState(false);
  const [soundTab, setSoundTab] = useState<SoundTab>('para-ti');
  const [favoriteSoundIds, setFavoriteSoundIds] = useState<string[]>(['urbano', 'lofi']);
  const [soundVolume, setSoundVolume] = useState(100);
  const [soundSearchOpen, setSoundSearchOpen] = useState(false);
  const [soundSearchQuery, setSoundSearchQuery] = useState('');

  // In-app editor state
  const [editorItems, setEditorItems] = useState<GalleryMediaItem[]>([]);
  const [editorActiveIdx, setEditorActiveIdx] = useState(0);
  const [editorOverlayText, setEditorOverlayText] = useState('');
  const [textModalOpen, setTextModalOpen] = useState(false);
  const [cropFill, setCropFill] = useState(true);

  // Final details / publish form state
  const [titleInput, setTitleInput] = useState('');
  const [category, setCategory] = useState('Urbano');
  const [caption, setCaption] = useState('');
  const [videoAudience, setVideoAudience] = useState<VideoAudience>('everyone');
  const [externalLink, setExternalLink] = useState('');
  const [linkInputOpen, setLinkInputOpen] = useState(false);
  const [moreOptionsOpen, setMoreOptionsOpen] = useState(false);
  const [allowDownloadOpt, setAllowDownloadOpt] = useState(true);

  // Live settings & 3 LIVE modes state
  const [liveSourceMode, setLiveSourceMode] = useState<LiveSourceMode>('camera');
  const [liveTitle, setLiveTitle] = useState('');
  const [liveSettings, setLiveSettings] = useState<LiveSettings>(DEFAULT_LIVE_SETTINGS);
  const [enhanceEnabled, setEnhanceEnabled] = useState(false);
  const [liveOverlaySheet, setLiveOverlaySheet] = useState<LiveOverlaySheet>('none');
  const [gameOrientation, setGameOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [gameTag, setGameTag] = useState('Garena Free Fire');
  const [customGameTagInput, setCustomGameTagInput] = useState('');
  const [gamePipCamera, setGamePipCamera] = useState(false);
  const [shareDualCamActive, setShareDualCamActive] = useState(false);
  const [screenCaptureActive, setScreenCaptureActive] = useState(false);
  const [studioCreds, setStudioCreds] = useState<LiveStudioIngestCredentials | null>(null);
  const [studioCredsLoading, setStudioCredsLoading] = useState(false);
  const [studioStatus, setStudioStatus] = useState<'waiting' | 'active'>('waiting');
  const [studioActiveStreamId, setStudioActiveStreamId] = useState<string | null>(null);
  const [showStreamKey, setShowStreamKey] = useState(false);
  const [copiedField, setCopiedField] = useState<'rtmp' | 'key' | null>(null);
  const [fanClubTitleDraft, setFanClubTitleDraft] = useState('');
  const [fanClubPerkDraft, setFanClubPerkDraft] = useState('');
  const [battleSearchOpen, setBattleSearchOpen] = useState(false);
  const [battleQuery, setBattleQuery] = useState('');
  const [battleCandidates, setBattleCandidates] = useState<LiveBattleCandidate[]>([]);
  const [battleLoading, setBattleLoading] = useState(false);
  const [liveShareOpen, setLiveShareOpen] = useState(false);
  const [avatarImgError, setAvatarImgError] = useState(false);

  useEffect(() => {
    setAvatarImgError(false);
  }, [currentUser?.avatarUrl]);

  // Recording / Media state
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [activeDeviceId, setActiveDeviceId] = useState<string | undefined>(undefined);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordedFile, setRecordedFile] = useState<File | null>(null);
  const [recordedPreviewUrl, setRecordedPreviewUrl] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const pipVideoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const screenPreviewRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const handedOffStreamRef = useRef(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const galleryFileInputRef = useRef<HTMLInputElement | null>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const createdObjectUrlsRef = useRef<string[]>([]);

  const followersCount = currentUser?.followersCount ?? 0;
  const canGoLive = followersCount >= MIN_LIVE_FOLLOWERS;
  const followerProgressPct = Math.min(100, Math.round((followersCount / MIN_LIVE_FOLLOWERS) * 100));
  const clipDurationSec = cameraCaptureMode === 'photo' ? 15 : cameraCaptureMode;

  const activeSound =
    SOUND_TRACKS.find((s) => s.id === selectedSoundId) || SOUND_TRACKS[0];

  // Restore saved metadata draft if available
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        titleInput?: string;
        caption?: string;
        category?: string;
        videoAudience?: VideoAudience;
      };
      if (parsed.titleInput) setTitleInput(parsed.titleInput);
      if (parsed.caption) setCaption(parsed.caption);
      if (parsed.category) setCategory(parsed.category);
      if (parsed.videoAudience) setVideoAudience(parsed.videoAudience);
    } catch {
      // ignore invalid draft
    }
  }, []);

  // Load device gallery cache + permitted directory + creator/feed videos + covers
  useEffect(() => {
    let active = true;

    const toGalleryItemFromFile = (
      id: string,
      file: File,
      durationSec?: number
    ): GalleryMediaItem | null => {
      const lower = file.name.toLowerCase();
      const isVideo =
        file.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|m4v)$/i.test(lower);
      const isImage =
        file.type.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif|heic)$/i.test(lower);
      if (!isVideo && !isImage) return null;

      const objUrl = URL.createObjectURL(file);
      createdObjectUrlsRef.current.push(objUrl);

      return {
        id,
        kind: isVideo ? 'video' : 'photo',
        url: objUrl,
        file,
        durationSec: isVideo ? durationSec || 15 : undefined,
        title: file.name,
        isObjectUrl: true,
      };
    };

    const basePhotos: GalleryMediaItem[] = [];
    if (currentUser?.coverUrls?.length) {
      currentUser.coverUrls.forEach((url, idx) => {
        basePhotos.push({
          id: `cover-${idx}-${url}`,
          kind: 'photo',
          url,
          title: `Portada ${idx + 1}`,
        });
      });
    }
    if (currentUser?.avatarUrl) {
      basePhotos.push({
        id: `avatar-${currentUser.avatarUrl}`,
        kind: 'photo',
        url: currentUser.avatarUrl,
        title: 'Foto de perfil',
      });
    }

    (async () => {
      const [savedDeviceRows, dirFiles, feedRes, profileRes] = await Promise.all([
        loadSavedDeviceMedia(),
        readSavedDirectoryIfPermitted(),
        api.getFeed('para-ti').catch(() => ({ videos: [] as VideoItem[] })),
        currentUser?.handle
          ? api.getProfile(currentUser.handle).catch(() => null)
          : Promise.resolve(null),
      ]);

      if (!active) return;

      const deviceItems: GalleryMediaItem[] = [];
      const seenFileSig = new Set<string>();

      for (const row of savedDeviceRows) {
        const sig = `${row.file.name}:${row.file.size}:${row.file.lastModified}`;
        if (seenFileSig.has(sig)) continue;
        const item = toGalleryItemFromFile(row.id, row.file, row.durationSec);
        if (item) {
          seenFileSig.add(sig);
          deviceItems.push(item);
        }
      }

      for (const file of dirFiles) {
        const sig = `${file.name}:${file.size}:${file.lastModified}`;
        if (seenFileSig.has(sig)) continue;
        const item = toGalleryItemFromFile(`dir-${sig}`, file);
        if (item) {
          seenFileSig.add(sig);
          deviceItems.push(item);
        }
      }

      const remoteVideosMap = new Map<string, VideoItem>();
      if (profileRes?.videos) {
        profileRes.videos.forEach((v) => remoteVideosMap.set(v.id, v));
      }
      feedRes.videos.forEach((v) => {
        if (!remoteVideosMap.has(v.id)) remoteVideosMap.set(v.id, v);
      });

      const remoteVideoItems: GalleryMediaItem[] = Array.from(remoteVideosMap.values()).map(
        (v) => ({
          id: `vid-${v.id}`,
          kind: 'video',
          url: v.videoUrl,
          durationSec: v.durationSec || 15,
          title: v.caption || 'Video',
        })
      );

      setGalleryItems((prev) => {
        const inSessionPicked = prev.filter((p) => p.id.startsWith('local-'));
        const existingIds = new Set(inSessionPicked.map((p) => p.id));
        const merged = [...inSessionPicked];
        for (const item of [...deviceItems, ...remoteVideoItems, ...basePhotos]) {
          if (!existingIds.has(item.id)) {
            existingIds.add(item.id);
            merged.push(item);
          }
        }
        return merged;
      });
    })();

    return () => {
      active = false;
    };
  }, [currentUser?.id, currentUser?.handle]);

  useEffect(() => {
    return () => {
      createdObjectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      createdObjectUrlsRef.current = [];
    };
  }, []);

  const stopCameraStream = () => {
    if (streamRef.current && !handedOffStreamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  const stopScreenStream = () => {
    if (screenStreamRef.current && !handedOffStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    setScreenCaptureActive(false);
  };

  useEffect(() => {
    return () => {
      stopScreenStream();
    };
  }, []);

  const loadCamera = async (
    targetFacing: 'user' | 'environment',
    explicitDeviceId?: string,
    isMountedCheck?: () => boolean,
    resolution: LiveResolution = liveSettings.resolution
  ) => {
    const needsCamera =
      stage === 'capture' &&
      (mode === 'clip' ||
        (mode === 'live' &&
          (liveSourceMode === 'camera' || (liveSourceMode === 'mobile_game' && gamePipCamera))));
    if (!needsCamera) return;
    stopCameraStream();
    const res = await requestCameraStream(targetFacing, {
      audio: true,
      deviceId: explicitDeviceId,
      resolution: mode === 'live' ? resolution : '720',
    });
    if (isMountedCheck && !isMountedCheck()) {
      res.stream?.getTracks().forEach((t) => t.stop());
      return;
    }
    if (!res.stream) {
      setCameraError(res.errorMessage || 'No se pudo iniciar la cámara.');
      return;
    }
    streamRef.current = res.stream;
    setCameraError(null);
    if (mode === 'live' && liveSourceMode === 'mobile_game') {
      attachStreamToVideo(pipVideoPreviewRef.current, res.stream, true);
    } else {
      attachStreamToVideo(videoPreviewRef.current, res.stream, true);
    }
  };

  useEffect(() => {
    let active = true;
    const needsCamera =
      stage === 'capture' &&
      (mode === 'clip' ||
        (mode === 'live' &&
          (liveSourceMode === 'camera' || (liveSourceMode === 'mobile_game' && gamePipCamera))));

    if (!needsCamera) {
      stopCameraStream();
    } else {
      loadCamera(facingMode, activeDeviceId, () => active, liveSettings.resolution);
    }

    return () => {
      active = false;
      if (countdownTimerRef.current !== null) {
        window.clearInterval(countdownTimerRef.current);
        countdownTimerRef.current = null;
      }
      if (!handedOffStreamRef.current) {
        stopCameraStream();
      }
    };
  }, [
    facingMode,
    activeDeviceId,
    stage,
    mode,
    liveSourceMode,
    gamePipCamera,
    liveSettings.resolution,
  ]);

  useEffect(() => {
    if (screenCaptureActive && screenStreamRef.current && screenPreviewRef.current) {
      attachStreamToVideo(screenPreviewRef.current, screenStreamRef.current, true);
    }
  }, [screenCaptureActive, liveSourceMode]);

  useEffect(() => {
    if (!currentUser || !canGoLive) return;
    api
      .getLiveSettings()
      .then((res) => {
        setLiveSettings(res.settings);
        setFanClubTitleDraft(res.settings.fanClubTitle || '');
        setFanClubPerkDraft(res.settings.fanClubPerk || '');
      })
      .catch(() => {});
  }, [currentUser?.id, canGoLive]);

  // LIVE Studio (PC / OBS / Mux): fetch RTMP URL + Stream Key & listen for webhook/status updates
  useEffect(() => {
    if (!currentUser || mode !== 'live' || liveSourceMode !== 'studio') return;
    let active = true;
    setStudioCredsLoading(true);
    api
      .getOrCreateStudioKeys(false)
      .then((res) => {
        if (!active) return;
        setStudioCreds(res.credentials);
        setStudioStatus(res.credentials.status === 'active' ? 'active' : 'waiting');
        setStudioActiveStreamId(res.credentials.activeStreamId ?? null);
      })
      .catch(() => {
        if (active) {
          onNotifyToast?.('No se pudieron cargar las claves de LIVE Studio.');
        }
      })
      .finally(() => {
        if (active) setStudioCredsLoading(false);
      });

    const unsub = subscribeWs?.((msg) => {
      if (msg.type === 'studio:status') {
        const nextSt = msg.status === 'active' ? 'active' : 'waiting';
        setStudioStatus(nextSt);
        if (typeof msg.streamId === 'string') {
          setStudioActiveStreamId(msg.streamId);
        }
        if (nextSt === 'active') {
          onNotifyToast?.('🔴 ¡Conexión OBS/Mux detectada! Tu LIVE Studio está En vivo.');
        }
      }
    });

    const pollTimer = window.setInterval(() => {
      api
        .getStudioStatus()
        .then((st) => {
          if (!active) return;
          setStudioStatus(st.status === 'active' ? 'active' : 'waiting');
          if (st.activeStreamId !== undefined) {
            setStudioActiveStreamId(st.activeStreamId ?? null);
          }
        })
        .catch(() => {});
    }, 5000);

    return () => {
      active = false;
      unsub?.();
      window.clearInterval(pollTimer);
    };
  }, [currentUser?.id, mode, liveSourceMode, subscribeWs, onNotifyToast]);

  useEffect(() => {
    if (!isRecording) return;
    const id = window.setInterval(() => {
      setRecordSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRecording]);

  useEffect(() => {
    if (isRecording && recordSeconds >= clipDurationSec) {
      stopRecording();
    }
  }, [isRecording, recordSeconds, clipDurationSec]);

  useEffect(() => {
    if (!battleSearchOpen || !canGoLive) return;
    let active = true;
    setBattleLoading(true);
    api
      .searchBattleUsers(battleQuery)
      .then((res) => {
        if (active) setBattleCandidates(res.users);
      })
      .catch(() => {
        if (active) setBattleCandidates([]);
      })
      .finally(() => {
        if (active) setBattleLoading(false);
      });
    return () => {
      active = false;
    };
  }, [battleSearchOpen, battleQuery, canGoLive]);

  useEffect(() => {
    return () => {
      if (recordedPreviewUrl) {
        URL.revokeObjectURL(recordedPreviewUrl);
      }
    };
  }, [recordedPreviewUrl]);

  const filteredGalleryItems = useMemo(() => {
    if (publishTab === 'videos') {
      return galleryItems.filter((item) => item.kind === 'video');
    }
    if (publishTab === 'fotos') {
      return galleryItems.filter((item) => item.kind === 'photo');
    }
    return galleryItems;
  }, [galleryItems, publishTab]);

  const filteredSounds = useMemo(() => {
    let list = SOUND_TRACKS;
    if (soundTab === 'favoritos') {
      list = list.filter((s) => favoriteSoundIds.includes(s.id));
    } else if (soundTab === 'popular' || soundTab === 'para-ti') {
      list = list.filter((s) => s.category === soundTab || s.id === 'orig');
    }
    if (soundSearchQuery.trim()) {
      const q = soundSearchQuery.trim().toLowerCase();
      list = list.filter(
        (s) => s.title.toLowerCase().includes(q) || s.artist.toLowerCase().includes(q)
      );
    }
    return list;
  }, [soundTab, favoriteSoundIds, soundSearchQuery]);

  const openEditorWithItems = (items: GalleryMediaItem[]) => {
    if (items.length === 0) return;
    setEditorItems(items);
    setEditorActiveIdx(0);
    setError(null);
    setStage('editor');
  };

  const capturePhotoFromCamera = () => {
    const videoEl = videoPreviewRef.current;
    if (!videoEl || videoEl.videoWidth === 0) {
      setError('Espera un segundo a que inicie la cámara.');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = videoEl.videoWidth;
    canvas.height = videoEl.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (facingMode === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `viroklipz_foto_${Date.now()}.jpg`, {
          type: 'image/jpeg',
        });
        const url = URL.createObjectURL(file);
        createdObjectUrlsRef.current.push(url);
        const item: GalleryMediaItem = {
          id: `cam-photo-${Date.now()}`,
          kind: 'photo',
          url,
          file,
          title: 'Foto de cámara',
          isObjectUrl: true,
        };
        setGalleryItems((prev) => [item, ...prev]);
        openEditorWithItems([item]);
      },
      'image/jpeg',
      0.92
    );
  };

  const startActualRecording = () => {
    if (cameraCaptureMode === 'photo') {
      capturePhotoFromCamera();
      return;
    }
    if (!streamRef.current || typeof MediaRecorder === 'undefined') {
      setMode('publish');
      return;
    }
    chunksRef.current = [];
    const candidates = ['video/webm;codecs=vp9', 'video/webm', 'video/mp4'];
    const supported = candidates.find((t) => MediaRecorder.isTypeSupported(t));
    const recorder = supported
      ? new MediaRecorder(streamRef.current, { mimeType: supported })
      : new MediaRecorder(streamRef.current);
    const outType = supported?.startsWith('video/mp4') ? 'video/mp4' : 'video/webm';
    const outExt = outType === 'video/mp4' ? 'mp4' : 'webm';

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: outType });
      const file = new File([blob], `viroklipz_${Date.now()}.${outExt}`, { type: outType });
      const url = URL.createObjectURL(blob);
      createdObjectUrlsRef.current.push(url);
      setIsRecording(false);
      openEditorWithItems([
        {
          id: `cam-vid-${Date.now()}`,
          kind: 'video',
          url,
          file,
          durationSec: Math.max(1, recordSeconds),
          title: 'Clip grabado',
          isObjectUrl: true,
        },
      ]);
    };
    recorderRef.current = recorder;
    setSoundSheetOpen(false);
    setRecordSeconds(0);
    setIsRecording(true);
    recorder.start(250);
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const cancelCountdown = () => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setCountdown(null);
  };

  const handleRecordPress = () => {
    if (isRecording) {
      stopRecording();
      return;
    }
    if (!streamRef.current) {
      setMode('publish');
      return;
    }
    setSoundSheetOpen(false);
    if (timerEnabled) {
      cancelCountdown();
      setCountdown(3);
      let cur = 3;
      countdownTimerRef.current = window.setInterval(() => {
        cur -= 1;
        if (cur <= 0) {
          cancelCountdown();
          startActualRecording();
        } else {
          setCountdown(cur);
        }
      }, 1000);
    } else {
      startActualRecording();
    }
  };

  const preparePublishDetailsFromEditor = async () => {
    if (editorItems.length === 0 || preparingMedia) return;
    setPreparingMedia(true);
    setError(null);
    try {
      const videos = editorItems.filter((i) => i.kind === 'video');
      const photos = editorItems.filter((i) => i.kind === 'photo');

      let finalFile: File;
      let finalDuration = 15;

      if (videos.length > 0 && photos.length === 0) {
        finalFile = await resolveVideoItemToFile(videos[0]);
        finalDuration = videos[0].durationSec || 15;
      } else if (photos.length > 0) {
        const rendered = await renderPhotosToVideoFile(photos.slice(0, 8), cropFill);
        finalFile = rendered.file;
        finalDuration = rendered.durationSec;
      } else {
        throw new Error('Selecciona al menos una foto o video válido.');
      }

      if (recordedPreviewUrl) URL.revokeObjectURL(recordedPreviewUrl);
      setRecordedFile(finalFile);
      setRecordedPreviewUrl(URL.createObjectURL(finalFile));
      setRecordSeconds(finalDuration);
      setStage('details');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'No se pudo preparar tu publicación.';
      setError(msg);
      onNotifyToast?.(msg);
    } finally {
      setPreparingMedia(false);
    }
  };

  const getAcceptForTab = (tab: PublishTab) =>
    tab === 'videos'
      ? 'video/*,video/mp4,video/quicktime,video/webm'
      : tab === 'fotos'
      ? 'image/jpeg,image/png,image/webp,image/*'
      : 'video/*,image/*';

  const openDevicePicker = (tab: PublishTab = publishTab) => {
    const input = galleryFileInputRef.current;
    if (!input) return;
    input.accept = getAcceptForTab(tab);
    input.click();
  };

  const importPickedFiles = (pickedFiles: File[]) => {
    if (pickedFiles.length === 0) return;

    const newItems: GalleryMediaItem[] = [];
    const entriesToPersist: StoredDeviceMedia[] = [];
    const now = Date.now();

    for (const file of pickedFiles) {
      const lower = file.name.toLowerCase();
      const isVideo =
        file.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|m4v)$/i.test(lower);
      const isImage =
        file.type.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif|heic)$/i.test(lower);
      if (!isVideo && !isImage) continue;

      const objUrl = URL.createObjectURL(file);
      createdObjectUrlsRef.current.push(objUrl);

      const id = `local-${now}-${Math.random().toString(36).slice(2, 7)}`;
      const item: GalleryMediaItem = {
        id,
        kind: isVideo ? 'video' : 'photo',
        url: objUrl,
        file,
        durationSec: isVideo ? 15 : undefined,
        title: file.name,
        isObjectUrl: true,
      };
      newItems.push(item);
      entriesToPersist.push({
        id,
        kind: item.kind,
        file,
        durationSec: item.durationSec,
        addedAt: now,
      });

      if (isVideo) {
        const probe = document.createElement('video');
        probe.preload = 'metadata';
        probe.src = objUrl;
        probe.onloadedmetadata = () => {
          if (Number.isFinite(probe.duration) && probe.duration > 0) {
            const dur = Math.round(probe.duration);
            setGalleryItems((prev) =>
              prev.map((g) => (g.id === item.id ? { ...g, durationSec: dur } : g))
            );
            void updateDeviceMediaDuration(item.id, dur);
          }
        };
      }
    }

    if (newItems.length === 0) {
      setError('Selecciona videos (MP4, WebM) o fotos (JPG, PNG, WebP).');
      return;
    }

    setError(null);
    void saveDeviceMediaEntries(entriesToPersist);
    setGalleryItems((prev) => [...newItems, ...prev]);

    if (stage === 'editor') {
      setEditorItems((prev) => [...prev, ...newItems]);
      onNotifyToast?.(`Se agregaron ${newItems.length} archivos al editor.`);
      return;
    }

    setSelectedMediaIds((prev) => [
      ...prev,
      ...newItems.map((n) => n.id).filter((id) => !prev.includes(id)),
    ]);
    if (newItems.length > 1) {
      setMultiSelect(true);
    }
    onNotifyToast?.(
      newItems.length === 1
        ? 'Archivo cargado en la galería.'
        : `Se cargaron ${newItems.length} archivos de tu galería.`
    );
  };

  const handleGalleryFilesPicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const pickedFiles = Array.from(e.target.files || []);
    e.target.value = '';
    importPickedFiles(pickedFiles);
  };

  const handleLinkDeviceFolder = async () => {
    setGalleryFilterMenuOpen(false);
    try {
      const files = await pickAndReadDirectoryFiles();
      if (files.length === 0) {
        onNotifyToast?.('No se encontraron fotos o videos compatibles en esa carpeta.');
        return;
      }
      importPickedFiles(files);
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      openDevicePicker(publishTab);
    }
  };

  const handleTileTap = (item: GalleryMediaItem) => {
    if (preparingMedia) return;
    if (multiSelect) {
      setSelectedMediaIds((prev) =>
        prev.includes(item.id) ? prev.filter((id) => id !== item.id) : [...prev, item.id]
      );
      return;
    }
    openEditorWithItems([item]);
  };

  const handleToggleTileSelectCircle = (e: React.MouseEvent, item: GalleryMediaItem) => {
    e.stopPropagation();
    if (!multiSelect) {
      setMultiSelect(true);
      setSelectedMediaIds((prev) => (prev.includes(item.id) ? prev : [...prev, item.id]));
      return;
    }
    setSelectedMediaIds((prev) =>
      prev.includes(item.id) ? prev.filter((id) => id !== item.id) : [...prev, item.id]
    );
  };

  const handleSaveDraft = () => {
    try {
      localStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          titleInput,
          caption,
          category,
          videoAudience,
          savedAt: new Date().toISOString(),
        })
      );
      onNotifyToast?.('Borrador guardado en tu dispositivo.');
      onClose();
    } catch {
      onNotifyToast?.('No se pudo guardar el borrador.');
    }
  };

  const handlePublishClip = async () => {
    if (!recordedFile || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const combinedCaption = [
        titleInput.trim(),
        caption.trim(),
        editorOverlayText.trim(),
        externalLink.trim() ? `🔗 ${externalLink.trim()}` : '',
      ]
        .filter(Boolean)
        .join(' · ')
        .slice(0, 220);

      const fd = new FormData();
      fd.append('video', recordedFile);
      fd.append('caption', combinedCaption || 'Nuevo clip en ViroKlipz');
      fd.append('audioTitle', activeSound.title);
      fd.append('category', category);
      fd.append('audience', videoAudience);
      fd.append('durationSec', String(recordSeconds || clipDurationSec));
      const res = await api.uploadVideo(fd);
      localStorage.removeItem(DRAFT_STORAGE_KEY);
      onVideoPublished(res.video);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo publicar el video.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFlipCamera = async () => {
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    const currentDeviceId = streamRef.current?.getVideoTracks()[0]?.getSettings?.().deviceId;
    const devices = await listVideoInputDevices();
    const matchedId = pickVideoDeviceForFacing(nextFacing, devices, currentDeviceId);
    setFacingMode(nextFacing);
    setActiveDeviceId(matchedId);
    onNotifyToast?.(
      nextFacing === 'environment' ? 'Cámara trasera activada.' : 'Cámara frontal activada.'
    );
  };

  const buildGamingFallbackStream = async (): Promise<MediaStream | null> => {
    const canvas = document.createElement('canvas');
    const isLandscape = gameOrientation === 'landscape';
    canvas.width = isLandscape ? 1280 : 720;
    canvas.height = isLandscape ? 720 : 1280;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#070916';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      grad.addColorStop(0, '#0F172A');
      grad.addColorStop(1, '#05291E');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#00F0B5';
      ctx.font = 'bold 42px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(liveSourceMode === 'studio' ? 'VIROKLIPZ LIVE STUDIO' : `#${gameTag}`, canvas.width / 2, canvas.height / 2 - 16);
      ctx.fillStyle = '#FFEFF2';
      ctx.font = '600 26px sans-serif';
      ctx.fillText(liveTitle.trim() || 'Transmisión en vivo', canvas.width / 2, canvas.height / 2 + 34);
    }
    const stream = canvas.captureStream ? canvas.captureStream(15) : null;
    if (!stream) return null;
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      mic.getAudioTracks().forEach((t) => stream.addTrack(t));
    } catch {
      // microphone optional
    }
    return stream;
  };

  const requestScreenCapture = async (silentOnUnsupported = false): Promise<MediaStream | null> => {
    if (
      screenStreamRef.current &&
      screenStreamRef.current.getVideoTracks().some((t) => t.readyState === 'live')
    ) {
      return screenStreamRef.current;
    }

    const mediaDevices = navigator.mediaDevices as MediaDevices & {
      getDisplayMedia?: (constraints?: MediaStreamConstraints) => Promise<MediaStream>;
    };
    if (!mediaDevices || typeof mediaDevices.getDisplayMedia !== 'function') {
      // TODO: When packaged as a native mobile app (e.g., Flutter / React Native / Capacitor),
      // integrate a native screen-recording plugin (flutter_screen_recording / MediaProjection / ReplayKit).
      if (!silentOnUnsupported) {
        onNotifyToast?.(
          'Tu dispositivo móvil no permite captura de pantalla directa en navegador; se usará modo juego/cámara en vivo.'
        );
      }
      return null;
    }

    try {
      const displayStream = await mediaDevices.getDisplayMedia({
        video: {
          frameRate: { ideal: 30 },
        },
        audio: true,
      });

      if (displayStream.getAudioTracks().length === 0) {
        try {
          const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
          mic.getAudioTracks().forEach((t) => displayStream.addTrack(t));
        } catch {
          // mic optional
        }
      }

      const vTrack = displayStream.getVideoTracks()[0];
      if (vTrack) {
        vTrack.onended = () => {
          screenStreamRef.current = null;
          setScreenCaptureActive(false);
        };
      }

      screenStreamRef.current = displayStream;
      setScreenCaptureActive(true);
      setError(null);
      attachStreamToVideo(screenPreviewRef.current, displayStream, true);
      onNotifyToast?.('Captura de pantalla conectada correctamente.');
      return displayStream;
    } catch (err) {
      if (!silentOnUnsupported) {
        const msg =
          err instanceof DOMException && err.name === 'NotAllowedError'
            ? 'Permiso de pantalla cancelado.'
            : 'No se pudo capturar la pantalla en este dispositivo.';
        onNotifyToast?.(msg);
      }
      return null;
    }
  };

  const handleShareLiveSetup = async () => {
    const url = window.location.href;
    const text = `Únete a mi LIVE en ViroKlipz: ${liveTitle || 'En vivo ahora'}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'ViroKlipz LIVE', text, url });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    await navigator.clipboard?.writeText(url).catch(() => {});
    onNotifyToast?.('Enlace del LIVE copiado para compartir.');
  };

  const handleToggleDualCamShare = async () => {
    const next = !shareDualCamActive;
    setShareDualCamActive(next);
    if (next) {
      const pairUrl = `${window.location.origin}/?studio=cam&host=${encodeURIComponent(
        currentUser?.handle || 'viroklipz'
      )}`;
      await navigator.clipboard?.writeText(pairUrl).catch(() => {});
      onNotifyToast?.('Enlace de cámara compartida copiado.');
    } else {
      onNotifyToast?.('Cámara compartida desactivada.');
    }
  };

  const handleStartLive = async (forcedMode?: LiveSourceMode) => {
    const activeSource = forcedMode || liveSourceMode;
    if (!canGoLive) {
      setError('Necesitas al menos 1,000 seguidores para iniciar una transmisión en vivo.');
      return;
    }
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      let broadcastStream: MediaStream | null = null;
      let broadcastFacing: 'user' | 'environment' = facingMode;
      let broadcastCategory = category;
      let broadcastGameCategory: string | null = null;

      if (activeSource === 'camera') {
        if (!streamRef.current) {
          await loadCamera(facingMode, activeDeviceId, undefined, liveSettings.resolution);
        }
        broadcastStream = streamRef.current;
      } else {
        // Modo Juegos Móviles OR LIVE Studio (Web/PWA screen share via getDisplayMedia)
        broadcastFacing = 'environment'; // never mirror screen or game text
        if (activeSource === 'mobile_game') {
          broadcastCategory = gameTag;
          broadcastGameCategory = gameTag;
        } else {
          broadcastCategory = 'LIVE Studio';
        }
        const capturedScreen = await requestScreenCapture(false);
        if (capturedScreen) {
          broadcastStream = capturedScreen;
        } else if (activeSource === 'mobile_game' && gamePipCamera && streamRef.current) {
          broadcastStream = streamRef.current;
          broadcastFacing = facingMode;
        } else {
          broadcastStream = await buildGamingFallbackStream();
        }
      }

      const trimmedTitle = liveTitle.trim().slice(0, 60);
      await api.saveLiveSettings(liveSettings).catch(() => {});
      const res = await api.startLive(trimmedTitle, broadcastCategory, {
        ...liveSettings,
        liveTitle: trimmedTitle,
        gameCategory: broadcastGameCategory,
      });
      handedOffStreamRef.current = true;
      onLiveStarted(res.stream, broadcastStream, broadcastFacing);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar la transmisión.');
    } finally {
      setSubmitting(false);
    }
  };

  const baseFilterCss = FILTERS[filterIndex].css;
  const enhanceCss = enhanceEnabled ? 'brightness(1.08) contrast(1.06) saturate(1.14)' : '';
  const combinedFilterCss = [
    baseFilterCss === 'none' ? '' : baseFilterCss,
    enhanceCss,
  ]
    .filter(Boolean)
    .join(' ') || 'none';
  const currentFilter = FILTERS[filterIndex];
  const recordingCaptureMode =
    stage === 'capture' && mode === 'clip' && (isRecording || countdown !== null);

  const audienceOptions: Array<{ value: LiveAudience; label: string }> = [
    { value: 'everyone', label: 'Todo el mundo' },
    { value: 'followers', label: 'Solo seguidores' },
    { value: 'followers_superfan', label: 'Seguidores / Súper fan' },
  ];

  const cycleLiveAudience = () => {
    const idx = audienceOptions.findIndex((o) => o.value === liveSettings.audience);
    const next = audienceOptions[(idx + 1) % audienceOptions.length];
    setLiveSettings((prev) => ({ ...prev, audience: next.value }));
    onNotifyToast?.(`Audiencia LIVE: ${next.label}`);
  };

  const currentAudienceLabel =
    audienceOptions.find((o) => o.value === liveSettings.audience)?.label || 'Todo el mundo';

  const appendTokenToCaption = (token: string) => {
    setCaption((prev) => {
      const trimmed = prev.trimEnd();
      if (!trimmed) return `${token} `;
      if (token.length > 1 && trimmed.toLowerCase().includes(token.toLowerCase())) return prev;
      return `${trimmed} ${token}`;
    });
  };

  const SoundPickerModal = soundSheetOpen && (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex flex-col justify-end">
      <div
        className="w-full max-w-xl mx-auto rounded-t-3xl bg-[#0F1224] border-t border-[#00F0B5]/30 text-[#FFEFF2] shadow-2xl flex flex-col max-h-[68dvh]"
        role="dialog"
        aria-label="Seleccionar sonido"
      >
        <div className="flex items-center justify-center pt-2.5 pb-1">
          <span className="w-10 h-1 rounded-full bg-white/25" aria-hidden="true" />
        </div>

        {/* Sound Tabs + Search */}
        <div className="px-4 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-4 overflow-x-auto">
            {(
              [
                { id: 'popular', label: 'Popular' },
                { id: 'para-ti', label: 'Para ti' },
                { id: 'favoritos', label: 'Favoritos' },
                { id: 'recientes', label: 'Recientes' },
              ] as const
            ).map((t) => {
              const active = soundTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSoundTab(t.id)}
                  className={`relative py-2.5 text-xs sm:text-sm font-bold whitespace-nowrap transition-colors ${
                    active ? 'text-[#00F0B5]' : 'text-[#A8AAC0] hover:text-[#FFEFF2]'
                  }`}
                >
                  <span>{t.label}</span>
                  {active && (
                    <span
                      className="absolute inset-x-0 bottom-0 h-[2.5px] rounded-full bg-[#00F0B5]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setSoundSearchOpen((prev) => !prev)}
              aria-label="Buscar sonido"
              className="w-9 h-9 rounded-full text-[#FFEFF2] hover:bg-white/10 flex items-center justify-center"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setSoundSheetOpen(false)}
              aria-label="Cerrar sonidos"
              className="w-9 h-9 rounded-full text-[#FFEFF2] hover:bg-white/10 flex items-center justify-center"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {soundSearchOpen && (
          <div className="px-4 pt-2.5">
            <input
              type="search"
              value={soundSearchQuery}
              onChange={(e) => setSoundSearchQuery(e.target.value)}
              placeholder="Buscar música o artista..."
              className="w-full rounded-xl bg-[#15182C] border border-white/15 px-3.5 py-2 text-xs text-[#FFEFF2] placeholder:text-[#A8AAC0] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5]"
            />
          </div>
        )}

        {/* Tracks List */}
        <div className="flex-1 overflow-y-auto px-4 py-2 divide-y divide-white/5">
          {filteredSounds.map((track) => {
            const isSelected = track.id === selectedSoundId;
            const isFav = favoriteSoundIds.includes(track.id);
            return (
              <div
                key={track.id}
                onClick={() => {
                  setSelectedSoundId(track.id);
                  setSoundSheetOpen(false);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedSoundId(track.id);
                    setSoundSheetOpen(false);
                  }
                }}
                className="py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-white/5 rounded-xl px-1.5 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 border ${
                      isSelected
                        ? 'bg-[#00F0B5] text-[#05291E] border-[#00F0B5]'
                        : 'bg-[#15182C] text-[#00F0B5] border-white/10'
                    }`}
                  >
                    <Music className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-bold truncate ${
                        isSelected ? 'text-[#00F0B5]' : 'text-[#FFEFF2]'
                      }`}
                    >
                      {track.title}
                    </p>
                    <p className="text-xs text-[#A8AAC0] truncate">
                      {track.artist} · {track.postsLabel} · {track.duration}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFavoriteSoundIds((prev) =>
                      prev.includes(track.id)
                        ? prev.filter((id) => id !== track.id)
                        : [...prev, track.id]
                    );
                  }}
                  aria-label="Guardar sonido en favoritos"
                  className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                    isFav ? 'text-[#00F0B5]' : 'text-[#A8AAC0] hover:text-white'
                  }`}
                >
                  <Bookmark
                    className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              </div>
            );
          })}
        </div>

        {/* Bottom Volume & Sound Bar */}
        <div className="px-5 py-3 border-t border-white/10 bg-[#070916] pb-[max(0.9rem,env(safe-area-inset-bottom))] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#00F0B5]">
            <Music className="w-4 h-4" aria-hidden="true" />
            <span>Sonido</span>
          </div>
          <div className="flex items-center gap-2.5 flex-1 max-w-xs">
            <Volume2 className="w-4 h-4 text-[#00F0B5] shrink-0" aria-hidden="true" />
            <input
              type="range"
              min={0}
              max={100}
              value={soundVolume}
              onChange={(e) => setSoundVolume(Number(e.target.value))}
              aria-label="Volumen de sonido"
              className="w-full accent-[#00F0B5]"
            />
            <span className="text-xs font-mono text-[#FFEFF2] w-9 text-right tabular-nums">
              {soundVolume}%
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  const BottomModeSwitcher = (
    <nav
      aria-label="Cambiar modo de estudio"
      className="shrink-0 bg-[#070916] border-t border-white/10 px-6 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center justify-center gap-8 sm:gap-12 z-30"
    >
      {(
        [
          { id: 'publish', label: 'PUBLICAR' },
          { id: 'clip', label: 'CREAR' },
          { id: 'live', label: 'LIVE' },
        ] as const
      ).map((tab) => {
        const active = mode === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setError(null);
              setBattleSearchOpen(false);
              setGalleryFilterMenuOpen(false);
              setStage('capture');
              setMode(tab.id);
            }}
            aria-current={active ? 'page' : undefined}
            className={`relative py-1.5 px-2 text-xs sm:text-sm tracking-wide transition-colors ${
              active ? 'font-extrabold text-[#00F0B5]' : 'font-semibold text-[#A8AAC0] hover:text-[#FFEFF2]'
            }`}
          >
            <span>{tab.label}</span>
            {active && (
              <span
                className="absolute left-1/2 -translate-x-1/2 -bottom-0.5 w-6 h-0.5 rounded-full bg-[#00F0B5]"
                aria-hidden="true"
              />
            )}
          </button>
        );
      })}
    </nav>
  );

  /* SCREEN D: PUBLISH DETAILS / PREVIEW (Image 7 with Green Buttons) */
  if (stage === 'details' && recordedFile && recordedPreviewUrl) {
    const audienceLabel =
      videoAudience === 'everyone'
        ? 'Todo el mundo puede ver esta publicación'
        : videoAudience === 'followers'
        ? 'Solo seguidores pueden ver esta publicación'
        : 'Solo fans pueden ver esta publicación';

    return (
      <div className="video-stage-dark flex-1 min-h-0 h-full w-full bg-[#070916] text-[#E2E4FC] flex flex-col overflow-hidden">
        <header className="shrink-0 bg-[#070916] border-b border-white/10 px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setStage('editor')}
            aria-label="Volver al editor"
            className="w-10 h-10 rounded-full bg-[#15182C] border border-white/10 text-[#FFEFF2] flex items-center justify-center hover:bg-[#1E223A]"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>

          <span className="font-[Instrument_Sans] text-base sm:text-lg font-bold text-[#FFEFF2]">
            Vista previa
          </span>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-10 h-10 rounded-full bg-[#15182C] border border-white/10 text-[#FFEFF2] flex items-center justify-center hover:bg-[#1E223A]"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </header>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4 max-w-2xl w-full mx-auto flex flex-col gap-4">
          {error && (
            <div
              role="alert"
              className="px-4 py-2.5 rounded-xl bg-[#A70138]/40 border border-[#FF6E84] text-xs sm:text-sm text-[#FFB2B9]"
            >
              {error}
            </div>
          )}

          {/* Top Cover Thumbnail + Add Clip Tile */}
          <div className="flex items-start gap-3">
            <div className="relative w-24 h-32 rounded-xl overflow-hidden bg-[#15182C] border border-white/15 shrink-0">
              <video
                src={recordedPreviewUrl}
                muted
                playsInline
                autoPlay
                loop
                style={{ filter: currentFilter.css }}
                className="w-full h-full object-cover"
              />
              <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#070916]/85 text-[10px] font-bold text-[#00F0B5]">
                Portada
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setStage('capture');
                setMode('publish');
              }}
              aria-label="Cambiar o agregar video"
              className="w-24 h-32 rounded-xl bg-[#15182C] border border-dashed border-white/25 hover:border-[#00F0B5] text-[#FFEFF2] flex flex-col items-center justify-center gap-1.5 transition-colors shrink-0"
            >
              <Plus className="w-6 h-6 text-[#00F0B5]" aria-hidden="true" />
              <span className="text-[11px] text-[#A8AAC0]">Cambiar</span>
            </button>
          </div>

          {/* Title & Description */}
          <div className="flex flex-col gap-2 border-b border-white/10 pb-3">
            <input
              type="text"
              maxLength={80}
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              placeholder="Agrega un título llamativo"
              className="w-full bg-transparent text-base font-bold text-[#FFEFF2] placeholder:text-[#A8AAC0]/80 focus:outline-none py-1"
            />
            <textarea
              rows={3}
              maxLength={180}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Una descripción llamativa permite conseguir más visitas..."
              className="w-full bg-transparent text-sm text-[#E2E4FC] placeholder:text-[#A8AAC0]/70 focus:outline-none resize-none"
            />

            {/* #, @, Hashtag suggestions */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => appendTokenToCaption('#')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#15182C] border border-white/10 text-xs font-bold text-[#00F0B5] hover:bg-[#1E223B]"
              >
                <Hash className="w-3.5 h-3.5" aria-hidden="true" />
                <span>#</span>
              </button>
              <button
                type="button"
                onClick={() => appendTokenToCaption('@')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#15182C] border border-white/10 text-xs font-bold text-[#00F0B5] hover:bg-[#1E223B]"
              >
                <span>@</span>
              </button>
              {['#viral', '#musica', '#baile'].map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => appendTokenToCaption(tag)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#15182C] border border-white/10 text-xs font-semibold text-[#E2E4FC] hover:text-[#00F0B5]"
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          {/* Options List Rows */}
          <div className="flex flex-col divide-y divide-white/10">
            <button
              type="button"
              onClick={() => setLinkInputOpen((prev) => !prev)}
              className="py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/5 px-1 rounded-lg"
            >
              <span className="flex items-center gap-3 text-sm font-semibold text-[#FFEFF2]">
                <Link2 className="w-4 h-4 text-[#00F0B5]" aria-hidden="true" />
                <span>{externalLink ? externalLink : 'Agregar enlace'}</span>
              </span>
              <ChevronRight className="w-4 h-4 text-[#A8AAC0]" aria-hidden="true" />
            </button>

            {linkInputOpen && (
              <div className="py-2.5 px-1">
                <input
                  type="text"
                  value={externalLink}
                  onChange={(e) => setExternalLink(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-xl bg-[#15182C] border border-white/15 px-3.5 py-2 text-xs text-[#FFEFF2] placeholder:text-[#A8AAC0] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5]"
                />
              </div>
            )}

            <button
              type="button"
              onClick={() =>
                setVideoAudience((prev) =>
                  prev === 'everyone' ? 'followers' : prev === 'followers' ? 'fans' : 'everyone'
                )
              }
              className="py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/5 px-1 rounded-lg"
            >
              <span className="flex items-center gap-3 text-sm font-semibold text-[#FFEFF2]">
                <Globe className="w-4 h-4 text-[#00F0B5]" aria-hidden="true" />
                <span>{audienceLabel}</span>
              </span>
              <ChevronRight className="w-4 h-4 text-[#A8AAC0]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setMoreOptionsOpen((prev) => !prev)}
              className="py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/5 px-1 rounded-lg"
            >
              <span className="flex items-center gap-3 text-sm font-semibold text-[#FFEFF2]">
                <SlidersHorizontal className="w-4 h-4 text-[#00F0B5]" aria-hidden="true" />
                <span>Más opciones ({category})</span>
              </span>
              <ChevronRight className="w-4 h-4 text-[#A8AAC0]" aria-hidden="true" />
            </button>

            {moreOptionsOpen && (
              <div className="py-3 px-2 flex flex-col gap-3 bg-[#0F1224] rounded-xl my-1">
                <div className="flex flex-wrap items-center gap-2">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                        category === cat
                          ? 'bg-[#00F0B5] text-[#05291E]'
                          : 'bg-[#15182C] text-[#A8AAC0] hover:text-[#FFEFF2]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <label className="flex items-center justify-between gap-2 text-xs text-[#FFEFF2]">
                  <span>Permitir descargas</span>
                  <input
                    type="checkbox"
                    checked={allowDownloadOpt}
                    onChange={(e) => setAllowDownloadOpt(e.target.checked)}
                    className="accent-[#00F0B5] w-4 h-4"
                  />
                </label>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Borradores + Green Publicar */}
        <footer className="shrink-0 bg-[#070916] border-t border-white/10 px-4 sm:px-6 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] flex items-center gap-3 max-w-2xl w-full mx-auto">
          <button
            type="button"
            onClick={handleSaveDraft}
            className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-full bg-[#15182C] border border-white/15 text-[#FFEFF2] text-sm font-bold hover:bg-[#1E223A]"
          >
            <FolderArchive className="w-4 h-4 text-[#00F0B5]" aria-hidden="true" />
            <span>Borradores</span>
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={handlePublishClip}
            className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-[#00F0B5] text-[#05291E] text-sm font-extrabold hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-60 shadow-lg"
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            <span>{submitting ? 'Publicando...' : 'Publicar'}</span>
          </button>
        </footer>
      </div>
    );
  }

  /* SCREEN B: IN-APP MEDIA EDITOR (Image 5 with Sound Pill, Tools Rail, Green Siguiente) */
  if (stage === 'editor' && editorItems.length > 0) {
    const activeItem = editorItems[Math.min(editorActiveIdx, editorItems.length - 1)];

    return (
      <div className="video-stage-dark relative flex-1 min-h-0 h-full w-full bg-[#070916] text-[#FFEFF2] flex flex-col overflow-hidden select-none">
        <input
          ref={galleryFileInputRef}
          type="file"
          multiple
          accept="video/*,image/*"
          onChange={handleGalleryFilesPicked}
          className="hidden"
        />

        {/* Media Preview Stage */}
        <div className="relative flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden bg-[#070916]">
          {activeItem.kind === 'video' ? (
            <video
              key={activeItem.id}
              src={activeItem.url}
              autoPlay
              loop
              playsInline
              controls={false}
              muted={soundVolume === 0}
              style={{ filter: currentFilter.css }}
              className={`w-full h-full bg-[#070916] ${
                cropFill ? 'object-cover' : 'object-contain'
              }`}
            />
          ) : (
            <img
              src={activeItem.url}
              alt={activeItem.title}
              referrerPolicy="no-referrer"
              style={{ filter: currentFilter.css }}
              className={`w-full h-full bg-[#070916] ${
                cropFill ? 'object-cover' : 'object-contain'
              }`}
            />
          )}

          {editorOverlayText && (
            <div className="absolute inset-x-6 top-1/2 -translate-y-1/2 z-20 flex justify-center pointer-events-none">
              <span className="px-4 py-2 rounded-2xl bg-[#070916]/80 border border-[#00F0B5]/60 text-base sm:text-xl font-bold text-[#FFEFF2] text-center shadow-xl">
                {editorOverlayText}
              </span>
            </div>
          )}

          {/* Top Bar: Back + Sound Pill */}
          <header className="absolute inset-x-0 top-0 z-20 px-3 sm:px-5 pt-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setStage('capture')}
              aria-label="Volver"
              className="w-10 h-10 rounded-full bg-[#070916]/70 backdrop-blur-md border border-white/15 text-[#FFEFF2] flex items-center justify-center hover:bg-[#15182C]"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setSoundSheetOpen(true)}
              className="min-h-[38px] inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#070916]/75 backdrop-blur-md border border-[#00F0B5]/40 text-xs sm:text-sm font-semibold text-[#FFEFF2] hover:bg-[#15182C]"
            >
              <Music className="w-4 h-4 text-[#00F0B5] shrink-0" aria-hidden="true" />
              <span className="max-w-[160px] truncate">{activeSound.title}</span>
              {selectedSoundId !== 'orig' && (
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedSoundId('orig');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.stopPropagation();
                      setSelectedSoundId('orig');
                    }
                  }}
                  className="text-[#A8AAC0] hover:text-white"
                  aria-label="Quitar música"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              )}
            </button>

            <div className="w-10" aria-hidden="true" />
          </header>

          {/* Right-Edge Editor Tool Rail */}
          <div className="absolute top-16 right-3 sm:right-5 z-20 flex flex-col items-center gap-3.5">
            <button
              type="button"
              onClick={() => setTextModalOpen((prev) => !prev)}
              aria-label="Agregar texto"
              className="flex flex-col items-center gap-1"
            >
              <span
                className={`w-10 h-10 rounded-full backdrop-blur-md border flex items-center justify-center ${
                  editorOverlayText
                    ? 'bg-[#00F0B5] border-[#00F0B5] text-[#05291E]'
                    : 'bg-[#070916]/70 border-white/15 text-[#FFEFF2]'
                }`}
              >
                <Type className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="text-[10px] font-semibold drop-shadow">Texto</span>
            </button>

            <button
              type="button"
              onClick={() => setFilterIndex((prev) => (prev + 1) % FILTERS.length)}
              aria-label="Cambiar filtro"
              className="flex flex-col items-center gap-1"
            >
              <span className="w-10 h-10 rounded-full bg-[#070916]/70 backdrop-blur-md border border-white/15 flex items-center justify-center text-[#00F0B5]">
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="text-[10px] font-semibold drop-shadow">{currentFilter.label}</span>
            </button>

            <button
              type="button"
              onClick={() => setCropFill((prev) => !prev)}
              aria-label="Ajustar encuadre"
              className="flex flex-col items-center gap-1"
            >
              <span className="w-10 h-10 rounded-full bg-[#070916]/70 backdrop-blur-md border border-white/15 flex items-center justify-center text-[#00F0B5]">
                <Crop className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="text-[10px] font-semibold drop-shadow">
                {cropFill ? 'Lleno' : 'Ajustar'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSoundSheetOpen(true)}
              aria-label="Sonidos"
              className="flex flex-col items-center gap-1"
            >
              <span className="w-10 h-10 rounded-full bg-[#070916]/70 backdrop-blur-md border border-white/15 flex items-center justify-center text-[#00F0B5]">
                <Music className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="text-[10px] font-semibold drop-shadow">Sonido</span>
            </button>
          </div>

          {textModalOpen && (
            <div className="absolute inset-x-4 top-20 z-30 max-w-sm mx-auto rounded-2xl bg-[#0F1224]/95 border border-[#00F0B5]/50 p-3 flex items-center gap-2 shadow-2xl">
              <input
                type="text"
                maxLength={50}
                value={editorOverlayText}
                onChange={(e) => setEditorOverlayText(e.target.value)}
                placeholder="Escribe texto sobre el clip..."
                className="flex-1 bg-[#15182C] rounded-xl px-3 py-2 text-xs text-[#FFEFF2] placeholder:text-[#A8AAC0] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setTextModalOpen(false)}
                className="px-3 py-2 rounded-xl bg-[#00F0B5] text-[#05291E] text-xs font-bold"
              >
                Listo
              </button>
            </div>
          )}
        </div>

        {/* Bottom Clips Strip + Siguiente Button */}
        <footer className="shrink-0 bg-[#070916] border-t border-white/10 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] flex flex-col gap-3">
          <div className="flex items-center justify-center gap-2 overflow-x-auto">
            {editorItems.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setEditorActiveIdx(idx)}
                className={`w-11 h-11 rounded-lg overflow-hidden border-2 shrink-0 ${
                  idx === editorActiveIdx ? 'border-[#00F0B5]' : 'border-white/20'
                }`}
              >
                {item.kind === 'video' ? (
                  <video src={item.url} muted playsInline className="w-full h-full object-cover" />
                ) : (
                  <img
                    src={item.url}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                )}
              </button>
            ))}

            <button
              type="button"
              onClick={() => openDevicePicker('todo')}
              aria-label="Agregar más fotos o videos"
              className="w-11 h-11 rounded-lg bg-[#15182C] border border-white/20 text-[#00F0B5] flex items-center justify-center shrink-0 hover:bg-[#1E223A]"
            >
              <Plus className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center gap-3 max-w-xl w-full mx-auto">
            <button
              type="button"
              onClick={() => setStage('capture')}
              className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-full bg-[#15182C] border border-white/15 text-[#FFEFF2] text-sm font-bold hover:bg-[#1E223A]"
            >
              <span>Galería</span>
            </button>

            <button
              type="button"
              disabled={preparingMedia}
              onClick={() => void preparePublishDetailsFromEditor()}
              className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-[#00F0B5] text-[#05291E] text-sm font-extrabold hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-60"
            >
              {preparingMedia ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Preparando...</span>
                </>
              ) : (
                <span>Siguiente</span>
              )}
            </button>
          </div>
        </footer>

        {SoundPickerModal}
      </div>
    );
  }

  /* SCREEN A: PUBLICAR GALLERY PICKER (Todo | Vídeos | Fotos + Cámara + Selección múltiple + Green Siguiente) */
  if (mode === 'publish') {
    const selectedItems = galleryItems.filter((item) => selectedMediaIds.includes(item.id));

    return (
      <div className="video-stage-dark flex-1 min-h-0 h-full w-full bg-[#070916] text-[#E2E4FC] flex flex-col overflow-hidden select-none">
        <input
          ref={galleryFileInputRef}
          type="file"
          multiple
          accept={getAcceptForTab(publishTab)}
          onChange={handleGalleryFilesPicked}
          className="hidden"
        />

        {/* Top Bar: X + Recientes ▾ + Green Siguiente */}
        <header className="relative shrink-0 bg-[#070916] px-3 sm:px-5 pt-3 pb-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-10 h-10 rounded-full text-[#FFEFF2] flex items-center justify-center hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-6 h-6" aria-hidden="true" />
          </button>

          <div className="relative flex items-center justify-center">
            <button
              type="button"
              onClick={() => setGalleryFilterMenuOpen((prev) => !prev)}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#181A28] border border-white/10 text-sm font-semibold text-[#FFEFF2] hover:bg-[#222538] transition-colors"
            >
              <span>Recientes</span>
              <ChevronDown className="w-4 h-4 text-[#00F0B5]" aria-hidden="true" />
            </button>

            {galleryFilterMenuOpen && (
              <div className="absolute top-12 left-1/2 -translate-x-1/2 z-40 w-64 rounded-2xl bg-[#15182C] border border-[#00F0B5]/40 shadow-2xl p-1.5 flex flex-col">
                <button
                  type="button"
                  onClick={() => {
                    setGalleryFilterMenuOpen(false);
                    openDevicePicker(publishTab);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl text-left text-xs font-semibold text-[#00F0B5] hover:bg-[#1E223B] flex items-center gap-2"
                >
                  <ImagePlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Abrir galería del teléfono / PC</span>
                </button>
                {canUseDirectoryPicker() && (
                  <button
                    type="button"
                    onClick={() => void handleLinkDeviceFolder()}
                    className="w-full px-3 py-2.5 rounded-xl text-left text-xs font-semibold text-[#FFEFF2] hover:bg-[#1E223B]"
                  >
                    Vincular carpeta del dispositivo
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPublishTab('todo');
                    setGalleryFilterMenuOpen(false);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl text-left text-xs font-semibold text-[#FFEFF2] hover:bg-[#1E223B]"
                >
                  Mostrar todo (Recientes)
                </button>
              </div>
            )}
          </div>

          <div className="w-24 flex items-center justify-end shrink-0">
            {selectedItems.length > 0 && (
              <button
                type="button"
                onClick={() => openEditorWithItems(selectedItems)}
                className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-[#00F0B5] text-[#05291E] text-xs font-extrabold whitespace-nowrap hover:brightness-110"
              >
                Siguiente ({selectedItems.length})
              </button>
            )}
          </div>
        </header>

        {/* Tabs: Todo | Vídeos | Fotos */}
        <div
          role="tablist"
          aria-label="Filtrar galería"
          className="shrink-0 bg-[#070916] border-b border-white/10 grid grid-cols-3"
        >
          {(
            [
              { id: 'todo', label: 'Todo' },
              { id: 'videos', label: 'Vídeos' },
              { id: 'fotos', label: 'Fotos' },
            ] as const
          ).map((tab) => {
            const active = publishTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => {
                  setPublishTab(tab.id);
                  setError(null);
                  if (tab.id === 'videos' && !galleryItems.some((i) => i.kind === 'video')) {
                    openDevicePicker('videos');
                  } else if (tab.id === 'fotos' && !galleryItems.some((i) => i.kind === 'photo')) {
                    openDevicePicker('fotos');
                  } else if (tab.id === 'todo' && galleryItems.length === 0) {
                    openDevicePicker('todo');
                  }
                }}
                className={`relative py-3 text-sm font-semibold text-center transition-colors ${
                  active ? 'text-[#00F0B5]' : 'text-[#A8AAC0] hover:text-[#FFEFF2]'
                }`}
              >
                <span>{tab.label}</span>
                {active && (
                  <span
                    className="absolute inset-x-4 bottom-0 h-[2.5px] rounded-full bg-[#00F0B5]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* 3-Column Square Media Grid */}
        <div className="relative flex-1 min-h-0 overflow-y-auto bg-[#070916] flex flex-col">
          {error && (
            <div
              role="alert"
              className="mx-3 mt-2 px-3 py-2 rounded-xl bg-[#A70138]/40 border border-[#FF6E84] text-xs text-[#FFB2B9]"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-3 gap-[2px] pb-6">
            {/* Tile 1: Cámara */}
            <button
              type="button"
              onClick={() => {
                setError(null);
                setMode('clip');
              }}
              className="aspect-square bg-[#171925] hover:bg-[#1F2233] flex flex-col items-center justify-center gap-2 transition-colors"
            >
              <Camera className="w-8 h-8 text-[#00F0B5]" aria-hidden="true" />
              <span className="text-xs sm:text-sm font-semibold text-[#FFEFF2]">Cámara</span>
            </button>

            {/* Tile 2: Galería del teléfono / PC / tablet / laptop */}
            <button
              type="button"
              onClick={() => openDevicePicker(publishTab)}
              className="aspect-square bg-[#121524] hover:bg-[#1A1E33] flex flex-col items-center justify-center gap-2 px-2 text-center transition-colors border border-white/5"
            >
              <ImagePlus className="w-7 h-7 text-[#00F0B5]" aria-hidden="true" />
              <span className="text-[11px] sm:text-xs font-semibold text-[#E2E4FC] leading-tight">
                {publishTab === 'videos'
                  ? 'Elegir vídeos'
                  : publishTab === 'fotos'
                  ? 'Elegir fotos'
                  : 'Galería'}
              </span>
            </button>

            {/* Media Tiles */}
            {filteredGalleryItems.map((item) => {
              const selectedIdx = selectedMediaIds.indexOf(item.id);
              const isSelected = selectedIdx >= 0;

              return (
                <div
                  key={item.id}
                  onClick={() => handleTileTap(item)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleTileTap(item);
                    }
                  }}
                  aria-label={item.title}
                  className="relative aspect-square bg-[#111320] overflow-hidden cursor-pointer"
                >
                  {item.kind === 'video' ? (
                    <video
                      src={item.url}
                      muted
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <img
                      src={item.url}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  )}

                  {/* Top-Right Selection Circle (Green when selected) */}
                  <button
                    type="button"
                    onClick={(e) => handleToggleTileSelectCircle(e, item)}
                    aria-label={isSelected ? 'Quitar selección' : 'Seleccionar'}
                    className={`absolute top-1.5 right-1.5 w-6 h-6 rounded-full border-2 flex items-center justify-center text-[11px] font-extrabold transition-all ${
                      isSelected
                        ? 'bg-[#00F0B5] border-[#00F0B5] text-[#05291E] scale-105'
                        : 'bg-black/35 border-white/85 text-transparent hover:border-[#00F0B5]'
                    }`}
                  >
                    {isSelected ? (
                      multiSelect ? (
                        selectedIdx + 1
                      ) : (
                        <Check className="w-3.5 h-3.5 stroke-[3]" aria-hidden="true" />
                      )
                    ) : null}
                  </button>

                  {item.kind === 'video' && (
                    <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/70 text-[11px] font-mono font-semibold text-[#FFEFF2] tabular-nums">
                      {formatDuration(item.durationSec)}
                    </span>
                  )}

                  {isSelected && (
                    <div
                      className="absolute inset-0 ring-2 ring-inset ring-[#00F0B5] bg-[#00F0B5]/15 pointer-events-none"
                      aria-hidden="true"
                    />
                  )}
                </div>
              );
            })}
          </div>

          {filteredGalleryItems.length === 0 && (
            <div className="mx-3 mb-6 p-5 rounded-2xl bg-[#101322] border border-white/10 flex flex-col items-center text-center gap-3">
              <ImagePlus className="w-8 h-8 text-[#00F0B5]" aria-hidden="true" />
              <div className="flex flex-col gap-1 max-w-xs">
                <p className="text-sm font-bold text-[#FFEFF2]">
                  {publishTab === 'videos'
                    ? 'Carga los videos de tu dispositivo'
                    : publishTab === 'fotos'
                    ? 'Carga las fotos de tu dispositivo'
                    : 'Abre la galería de tu teléfono, PC, tablet o laptop'}
                </p>
                <p className="text-xs text-[#A8AAC0]">
                  {publishTab === 'videos'
                    ? 'Todos los videos que cargues aparecerán aquí en Vídeos y Todo.'
                    : publishTab === 'fotos'
                    ? 'Selecciona una o varias fotos para editarlas y publicarlas.'
                    : 'En Todo verás fotos y videos; en Vídeos se mostrarán todos tus videos.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => openDevicePicker(publishTab)}
                className="min-h-[44px] px-6 py-2.5 rounded-full bg-[#00F0B5] text-[#05291E] text-xs sm:text-sm font-extrabold hover:brightness-110 transition-all"
              >
                {publishTab === 'videos'
                  ? 'Abrir videos del dispositivo'
                  : publishTab === 'fotos'
                  ? 'Abrir fotos del dispositivo'
                  : 'Abrir galería del dispositivo'}
              </button>
            </div>
          )}

          {/* Bottom Floating Selección múltiple Pill when nothing selected */}
          {selectedItems.length === 0 && (
            <div className="mt-auto sticky bottom-3 inset-x-0 px-3 pb-1 flex items-center justify-between gap-2 pointer-events-none">
              <button
                type="button"
                onClick={() => {
                  setMultiSelect((prev) => {
                    const next = !prev;
                    if (!next) setSelectedMediaIds([]);
                    return next;
                  });
                }}
                aria-pressed={multiSelect}
                className="pointer-events-auto min-h-[38px] inline-flex items-center gap-2 pl-2 pr-3.5 py-1.5 rounded-full bg-[#1C1E2B]/90 backdrop-blur-md border border-white/15 text-xs sm:text-sm font-semibold text-[#FFEFF2] shadow-lg hover:bg-[#252839] transition-colors"
              >
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center border transition-colors ${
                    multiSelect
                      ? 'bg-[#00F0B5] border-[#00F0B5] text-[#05291E]'
                      : 'bg-transparent border-white/70 text-transparent'
                  }`}
                >
                  <Check className="w-3.5 h-3.5 stroke-[3]" aria-hidden="true" />
                </span>
                <span>Selección múltiple</span>
              </button>
            </div>
          )}
        </div>

        {/* Image 4 Bottom Tray when items selected: Usar diseño + Selected Thumbnails + Full-width Green Siguiente (N) */}
        {selectedItems.length > 0 ? (
          <div className="shrink-0 bg-[#070916] border-t border-white/10 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] flex flex-col gap-3 z-30">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setUseDesignLayout((prev) => !prev)}
                className="inline-flex items-center gap-2 text-xs font-semibold text-[#FFEFF2]"
              >
                <span
                  className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                    useDesignLayout
                      ? 'bg-[#00F0B5] border-[#00F0B5] text-[#05291E]'
                      : 'border-white/70 text-transparent'
                  }`}
                >
                  <Check className="w-3 h-3 stroke-[3]" aria-hidden="true" />
                </span>
                <span>Usar diseño</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedMediaIds([]);
                  setMultiSelect(false);
                }}
                className="text-xs font-semibold text-[#A8AAC0] hover:text-white"
              >
                Limpiar
              </button>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {selectedItems.map((item) => (
                <div
                  key={item.id}
                  className="relative w-14 h-16 rounded-lg overflow-hidden bg-[#15182C] border border-[#00F0B5]/60 shrink-0"
                >
                  {item.kind === 'video' ? (
                    <video
                      src={item.url}
                      muted
                      playsInline
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <img
                      src={item.url}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedMediaIds((prev) => prev.filter((id) => id !== item.id))
                    }
                    aria-label="Quitar elemento"
                    className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/80 text-white flex items-center justify-center"
                  >
                    <X className="w-2.5 h-2.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => openEditorWithItems(selectedItems)}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#00F0B5] text-[#05291E] text-sm font-extrabold hover:brightness-110 active:scale-[0.98] transition-all shadow-lg"
            >
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              <span>Siguiente ({selectedItems.length})</span>
            </button>
          </div>
        ) : (
          BottomModeSwitcher
        )}
      </div>
    );
  }

  /* LIVE MODE: 3 Sub-Modes (Cámara del dispositivo | Juegos para dispositivos móviles | LIVE Studio) */
  if (mode === 'live') {
    const rtmpServerUrl = studioCreds?.rtmpUrl || 'rtmps://global-live.mux.com:443/app';
    const streamKey = studioCreds?.streamKey || 'Generando clave...';
    const copyStudioField = async (field: 'rtmp' | 'key', value: string) => {
      if (!value || value.startsWith('Generando')) return;
      await navigator.clipboard?.writeText(value).catch(() => {});
      setCopiedField(field);
      onNotifyToast?.(field === 'rtmp' ? 'URL RTMP copiada al portapapeles.' : 'Stream Key copiada al portapapeles.');
      window.setTimeout(() => {
        setCopiedField((cur) => (cur === field ? null : cur));
      }, 2200);
    };
    const handleRegenerateStudioKeys = async () => {
      if (studioCredsLoading) return;
      setStudioCredsLoading(true);
      try {
        const res = await api.getOrCreateStudioKeys(true);
        setStudioCreds(res.credentials);
        setStudioStatus(res.credentials.status === 'active' ? 'active' : 'waiting');
        onNotifyToast?.('Nueva Stream Key generada.');
      } catch {
        onNotifyToast?.('No se pudo regenerar la clave de transmisión.');
      } finally {
        setStudioCredsLoading(false);
      }
    };

    const renderLiveSubModeSwitcher = (
      <div
        role="tablist"
        aria-label="Tipo de transmisión en vivo"
        className="shrink-0 bg-[#070916]/95 border-t border-white/10 px-3 py-2 flex items-center justify-center gap-4 sm:gap-7 overflow-x-auto no-scrollbar z-30"
      >
        {(
          [
            {
              id: 'camera',
              label: 'Cámara del dispositivo',
              icon: Video,
            },
            {
              id: 'mobile_game',
              label: 'Juegos para dispositivos móviles',
              icon: Smartphone,
            },
            {
              id: 'studio',
              label: 'LIVE Studio',
              icon: Monitor,
            },
          ] as const
        ).map((sub) => {
          const active = liveSourceMode === sub.id;
          const IconComp = sub.icon;
          return (
            <button
              key={sub.id}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => {
                setError(null);
                setLiveOverlaySheet('none');
                setBattleSearchOpen(false);
                setLiveSourceMode(sub.id);
              }}
              className={`inline-flex items-center gap-1.5 py-1 px-2 rounded-full text-xs whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'font-extrabold text-[#00F0B5] bg-[#00F0B5]/12 border border-[#00F0B5]/40'
                  : 'font-semibold text-[#A8AAC0] hover:text-[#FFEFF2]'
              }`}
            >
              <IconComp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{sub.label}</span>
            </button>
          );
        })}
      </div>
    );

    const renderLiveTopHeader = (
      <header className="relative z-20 shrink-0 px-3 sm:px-5 pt-3 pb-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar LIVE"
          className="w-10 h-10 rounded-full bg-[#070916]/65 backdrop-blur-md text-[#FFEFF2] border border-white/15 flex items-center justify-center hover:bg-[#15182C] shrink-0"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>

        {liveSourceMode !== 'studio' ? (
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setLiveOverlaySheet('rewards')}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#070916]/65 backdrop-blur-md border border-white/15 text-xs font-bold text-[#FFEFF2] hover:bg-[#15182C] truncate"
            >
              <Gift className="w-3.5 h-3.5 text-[#00F0B5] shrink-0" aria-hidden="true" />
              <span className="truncate">Recompensas LIVE...</span>
            </button>

            <button
              type="button"
              onClick={() => setBattleSearchOpen(true)}
              aria-label="Metas y Batalla LIVE"
              className="w-9 h-9 rounded-full bg-[#070916]/65 backdrop-blur-md border border-white/15 text-[#00F0B5] flex items-center justify-center hover:bg-[#15182C] shrink-0"
            >
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setLiveOverlaySheet('settings')}
              aria-label="Ajustes rápidos del LIVE"
              className="w-9 h-9 rounded-full bg-[#070916]/65 backdrop-blur-md border border-white/15 text-[#FFEFF2] flex items-center justify-center hover:bg-[#15182C] shrink-0"
            >
              <Home className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="inline-flex items-center gap-2">
            <span className="font-[Instrument_Sans] text-lg font-extrabold text-[#FFEFF2] tracking-tight">
              ViroKlipz
            </span>
            <span className="px-2 py-0.5 rounded-md bg-[#00F0B5] text-[#05291E] text-xs font-extrabold">
              LIVE Studio
            </span>
          </div>
        )}

        {liveSourceMode === 'studio' && <div className="w-10 shrink-0" aria-hidden="true" />}
      </header>
    );

    return (
      <div className="video-stage-dark flex-1 min-h-0 h-full w-full bg-[#070916] text-[#E2E4FC] flex flex-col overflow-hidden select-none">
        <div className="relative flex-1 min-h-0 w-full flex flex-col overflow-hidden">
          {/* BACKGROUND LAYER PER SUB-MODE */}
          {liveSourceMode === 'camera' && (
            <>
              {!cameraError ? (
                <video
                  ref={videoPreviewRef}
                  autoPlay
                  muted
                  playsInline
                  style={{ filter: combinedFilterCss }}
                  className={`absolute inset-0 w-full h-full object-cover bg-[#070916] ${
                    facingMode === 'user' ? 'scale-x-[-1]' : ''
                  }`}
                />
              ) : (
                <div className="absolute inset-0 bg-[#0A0D1D] flex flex-col items-center justify-center text-center gap-3 px-6 pb-36">
                  <div className="w-14 h-14 rounded-full bg-[#1A1E34] border border-[#00F0B5]/40 flex items-center justify-center text-[#00F0B5]">
                    <Camera className="w-7 h-7" aria-hidden="true" />
                  </div>
                  <p className="font-[Plus_Jakarta_Sans] text-sm font-semibold text-[#FFEFF2]">
                    Cámara no disponible aún
                  </p>
                  <p className="text-xs text-[#A8AAC0] max-w-xs">{cameraError}</p>
                  <button
                    type="button"
                    onClick={() =>
                      loadCamera(facingMode, activeDeviceId, undefined, liveSettings.resolution)
                    }
                    className="min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-[#00F0B5] text-[#05291E] text-xs font-extrabold hover:brightness-110"
                  >
                    <Camera className="w-4 h-4" aria-hidden="true" />
                    <span>Reintentar cámara</span>
                  </button>
                </div>
              )}
            </>
          )}

          {liveSourceMode === 'mobile_game' && (
            <div className="absolute inset-0 bg-gradient-to-b from-[#2E251F] via-[#15131A] to-[#070916]">
              {screenCaptureActive ? (
                <video
                  ref={screenPreviewRef}
                  autoPlay
                  muted
                  playsInline
                  className={`w-full h-full ${
                    gameOrientation === 'landscape' ? 'object-contain' : 'object-cover'
                  }`}
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-center gap-2 px-6 pb-48 pointer-events-none">
                  <div className="w-14 h-14 rounded-2xl bg-[#00F0B5]/15 border border-[#00F0B5]/40 flex items-center justify-center text-[#00F0B5]">
                    <Gamepad2 className="w-7 h-7" aria-hidden="true" />
                  </div>
                  <p className="text-xs font-bold text-[#00F0B5] uppercase tracking-wider">
                    Modo Juegos Móviles · {gameOrientation === 'landscape' ? 'Paisaje (16:9)' : 'Vertical (9:16)'}
                  </p>
                  <p className="text-xs text-[#A8AAC0] max-w-xs">
                    Toca <strong className="text-[#FFEFF2]">Emitir LIVE</strong> para compartir la pantalla de tu juego.
                  </p>
                </div>
              )}

              {/* Floating PiP Camera Preview when Cámara is enabled in Mobile Games mode */}
              {gamePipCamera && (
                <div className="absolute top-16 right-3 z-20 w-24 h-32 rounded-2xl overflow-hidden bg-[#15182C] border-2 border-[#00F0B5] shadow-xl">
                  <video
                    ref={pipVideoPreviewRef}
                    autoPlay
                    muted
                    playsInline
                    className={`w-full h-full object-cover ${
                      facingMode === 'user' ? 'scale-x-[-1]' : ''
                    }`}
                  />
                  <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-[9px] font-bold text-[#00F0B5]">
                    Cámara PiP
                  </span>
                </div>
              )}
            </div>
          )}

          {liveSourceMode === 'studio' && (
            <div className="absolute inset-0 bg-gradient-to-b from-[#1A1412] via-[#0F101B] to-[#070916]" />
          )}

          {flashOn && (
            <div className="absolute inset-0 bg-white/10 pointer-events-none" aria-hidden="true" />
          )}

          {/* Scrims for readability */}
          <div
            className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#070916]/80 to-transparent pointer-events-none z-10"
            aria-hidden="true"
          />
          <div
            className="absolute inset-x-0 bottom-0 h-80 bg-gradient-to-t from-[#070916] via-[#070916]/80 to-transparent pointer-events-none z-10"
            aria-hidden="true"
          />

          {/* TOP BAR */}
          {renderLiveTopHeader}

          {/* Follower Gate Notice Banner if < 1,000 followers */}
          {!canGoLive && (
            <div className="relative z-20 mx-4 mt-1 px-3.5 py-2 rounded-xl bg-[#0F1224]/90 border border-[#00F0B5]/40 flex items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-2 text-[#E2E4FC] min-w-0">
                <Lock className="w-3.5 h-3.5 text-[#00F0B5] shrink-0" aria-hidden="true" />
                <span className="truncate">
                  Necesitas 1,000 seguidores para emitir ({followersCount.toLocaleString('es-ES')}/1,000)
                </span>
              </span>
              <span className="font-mono font-bold text-[#00F0B5] shrink-0">
                {followerProgressPct}%
              </span>
            </div>
          )}

          {/* MAIN CONTENT PER LIVE MODE */}
          {liveSourceMode === 'studio' ? (
            /* MODE 3: LIVE STUDIO (PC / OBS + Mux Webhook Status + Web Screen Broadcast) */
            <div className="relative z-20 flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 pb-4 flex flex-col items-center justify-between gap-4">
              <div className="w-full max-w-md rounded-2xl bg-[#121212]/92 border border-white/10 p-4 flex flex-col gap-3 shadow-2xl mt-2">
                {/* Connection Status Pill (Esperando conexión... -> En vivo via Mux Webhook) */}
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-extrabold border ${
                      studioStatus === 'active'
                        ? 'bg-[#00F0B5]/15 border-[#00F0B5]/60 text-[#00F0B5]'
                        : 'bg-amber-500/15 border-amber-400/40 text-amber-300'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        studioStatus === 'active'
                          ? 'bg-[#00F0B5] animate-ping'
                          : 'bg-amber-400 animate-pulse'
                      }`}
                    />
                    <span>{studioStatus === 'active' ? 'En vivo' : 'Esperando conexión...'}</span>
                  </span>

                  {studioStatus === 'active' && studioActiveStreamId ? (
                    <button
                      type="button"
                      onClick={() => onOpenLiveStream?.(studioActiveStreamId)}
                      className="px-3 py-1 rounded-full bg-[#00F0B5] text-[#05291E] text-xs font-extrabold hover:brightness-110"
                    >
                      Entrar al LIVE
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={studioCredsLoading}
                      onClick={() => void handleRegenerateStudioKeys()}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#00F0B5] hover:underline disabled:opacity-50"
                    >
                      <RotateCw className={`w-3 h-3 ${studioCredsLoading ? 'animate-spin' : ''}`} />
                      <span>Regenerar clave</span>
                    </button>
                  )}
                </div>

                {/* Studio Monitor Preview */}
                <div className="relative w-full h-32 rounded-xl bg-[#0A0D18] border border-white/10 p-2.5 flex gap-2 overflow-hidden">
                  <div className="flex-1 rounded-lg bg-[#070916] border border-white/10 relative flex items-center justify-center overflow-hidden">
                    {screenCaptureActive ? (
                      <video
                        ref={screenPreviewRef}
                        autoPlay
                        muted
                        playsInline
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-1.5 text-center px-3">
                        <Monitor className="w-7 h-7 text-[#00F0B5]" aria-hidden="true" />
                        <span className="text-[11px] font-semibold text-[#A8AAC0]">
                          {studioStatus === 'active'
                            ? 'Señal de video recibida desde OBS / Mux'
                            : 'Vista previa de PC / OBS / Pantalla'}
                        </span>
                      </div>
                    )}
                    <span className="absolute bottom-2 right-2 w-7 h-3 rounded bg-[#00F0B5]" />
                  </div>
                  <div className="w-14 rounded-lg bg-[#111425] border border-white/10 flex flex-col gap-1.5 p-1.5">
                    <span className="h-2 rounded bg-white/15 w-full" />
                    <span className="h-2 rounded bg-white/10 w-4/5" />
                    <span className="h-2 rounded bg-[#00F0B5]/30 w-full" />
                    <span className="h-2 rounded bg-white/10 w-3/4" />
                  </div>
                </div>

                <p className="text-xs text-[#A8AAC0] leading-relaxed">
                  Configura estos datos en <strong className="text-[#FFEFF2]">OBS Studio</strong> (Ajustes &gt; Emisión) o presiona{' '}
                  <strong className="text-[#00F0B5]">Transmitir</strong> para compartir tu pantalla directamente desde este navegador.
                </p>

                {/* RTMP URL + Stream Key Always Visible with Copy Buttons */}
                <div className="p-3 rounded-xl bg-[#070916] border border-[#00F0B5]/35 flex flex-col gap-2.5 text-xs">
                  <div className="flex flex-col gap-1">
                    <span className="text-[11px] font-semibold text-[#A8AAC0]">URL RTMP</span>
                    <div className="flex items-center justify-between gap-2 bg-[#12162A] border border-white/10 rounded-lg px-2.5 py-1.5">
                      <span className="font-mono text-[11px] text-[#00F0B5] truncate flex-1">
                        {studioCredsLoading && !studioCreds ? 'Cargando URL...' : rtmpServerUrl}
                      </span>
                      <button
                        type="button"
                        onClick={() => void copyStudioField('rtmp', rtmpServerUrl)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#00F0B5]/15 text-[#00F0B5] font-bold hover:bg-[#00F0B5]/25 shrink-0"
                      >
                        {copiedField === 'rtmp' ? (
                          <>
                            <Check className="w-3 h-3" aria-hidden="true" />
                            <span>Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" aria-hidden="true" />
                            <span>Copiar</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-[#A8AAC0]">Stream Key</span>
                      <button
                        type="button"
                        onClick={() => setShowStreamKey((v) => !v)}
                        className="inline-flex items-center gap-1 text-[10px] text-[#A8AAC0] hover:text-white"
                      >
                        {showStreamKey ? (
                          <>
                            <EyeOff className="w-3 h-3" aria-hidden="true" />
                            <span>Ocultar</span>
                          </>
                        ) : (
                          <>
                            <Eye className="w-3 h-3" aria-hidden="true" />
                            <span>Mostrar</span>
                          </>
                        )}
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2 bg-[#12162A] border border-white/10 rounded-lg px-2.5 py-1.5">
                      <span className="font-mono text-[11px] text-[#FFEFF2] truncate flex-1">
                        {studioCredsLoading && !studioCreds
                          ? 'Generando clave...'
                          : showStreamKey
                          ? streamKey
                          : `${streamKey.slice(0, 8)}••••••••••••`}
                      </span>
                      <button
                        type="button"
                        onClick={() => void copyStudioField('key', streamKey)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#00F0B5]/15 text-[#00F0B5] font-bold hover:bg-[#00F0B5]/25 shrink-0"
                      >
                        {copiedField === 'key' ? (
                          <>
                            <Check className="w-3 h-3" aria-hidden="true" />
                            <span>Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" aria-hidden="true" />
                            <span>Copiar</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Quick Studio Actions: Transmitir (Web Screen Share) + Compartir cámara */}
              <div className="w-full max-w-md flex flex-col items-center gap-4 mt-auto">
                <div className="flex items-center justify-center gap-10">
                  <button
                    type="button"
                    onClick={() => void requestScreenCapture(false)}
                    className="flex flex-col items-center gap-1.5 text-[#FFEFF2]"
                  >
                    <span
                      className={`w-12 h-12 rounded-2xl border flex items-center justify-center transition-colors ${
                        screenCaptureActive
                          ? 'bg-[#00F0B5] border-[#00F0B5] text-[#05291E]'
                          : 'bg-[#15182C]/90 border-white/15 text-[#FFEFF2] hover:border-[#00F0B5]'
                      }`}
                    >
                      <Cast className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-semibold">
                      {screenCaptureActive ? 'Pantalla lista' : 'Transmitir'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleToggleDualCamShare()}
                    className="flex flex-col items-center gap-1.5 text-[#FFEFF2]"
                  >
                    <span
                      className={`w-12 h-12 rounded-2xl border flex items-center justify-center transition-colors ${
                        shareDualCamActive
                          ? 'bg-[#00F0B5] border-[#00F0B5] text-[#05291E]'
                          : 'bg-[#15182C]/90 border-white/15 text-[#FFEFF2] hover:border-[#00F0B5]'
                      }`}
                    >
                      <MonitorSmartphone className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-semibold">Compartir c...</span>
                  </button>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="w-full px-3.5 py-2 rounded-xl bg-[#A70138]/90 border border-[#FF6E84] text-xs text-[#FFEFF2] text-center"
                  >
                    {error}
                  </div>
                )}

                {screenCaptureActive ? (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleStartLive('studio')}
                    className="w-full min-h-[52px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#00F0B5] text-[#05291E] text-sm sm:text-base font-extrabold shadow-xl hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-60"
                  >
                    <Radio className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{submitting ? 'Iniciando LIVE Studio...' : 'Emitir LIVE Studio ahora'}</span>
                  </button>
                ) : (
                  <a
                    href="https://obsproject.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-h-[52px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#00F0B5] text-[#05291E] text-sm sm:text-base font-extrabold shadow-xl hover:brightness-110 active:scale-[0.98] transition-all"
                  >
                    <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Obtener enlace de descarga</span>
                  </a>
                )}
              </div>
            </div>
          ) : (
            /* MODE 1 (Cámara del dispositivo) & MODE 2 (Juegos para dispositivos móviles) */
            <div className="relative z-20 flex-1 min-h-0 flex flex-col justify-end px-3 sm:px-5 pb-3 gap-3">
              {/* Active Battle / Status Chips */}
              {liveSettings.battleOpponentHandle && (
                <div className="w-fit px-3 py-1 rounded-full bg-[#070916]/80 border border-[#00F0B5]/60 text-xs text-[#FFEFF2] flex items-center gap-2">
                  <Swords className="w-3.5 h-3.5 text-[#00F0B5]" aria-hidden="true" />
                  <span>
                    Batalla vs <strong className="text-[#00F0B5]">@{liveSettings.battleOpponentHandle}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setLiveSettings((prev) => ({
                        ...prev,
                        battleOpponentId: null,
                        battleOpponentHandle: null,
                        battleOpponentDisplayName: null,
                      }))
                    }
                    aria-label="Quitar rival"
                    className="text-[#FF6E84] hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              {/* Tool Row for Cámara del dispositivo: Girar, Club de fans, Ajustes, Compartir */}
              {liveSourceMode === 'camera' ? (
                <div className="w-full max-w-sm mx-auto grid grid-cols-4 gap-x-2 text-center">
                  <button
                    type="button"
                    onClick={handleFlipCamera}
                    className="flex flex-col items-center gap-1 text-[#FFEFF2]"
                  >
                    <span className="w-11 h-11 rounded-full bg-[#070916]/55 backdrop-blur-md border border-white/10 flex items-center justify-center hover:border-[#00F0B5] transition-colors">
                      <SwitchCamera className="w-5 h-5 text-[#FFEFF2]" aria-hidden="true" />
                    </span>
                    <span className="text-[11px] font-semibold">Girar</span>
                  </button>

                  <button
                    type="button"
                    onClick={cycleLiveAudience}
                    className="flex flex-col items-center gap-1 text-[#FFEFF2]"
                  >
                    <span
                      className={`w-11 h-11 rounded-full backdrop-blur-md border flex items-center justify-center transition-colors ${
                        liveSettings.audience === 'followers_superfan'
                          ? 'bg-[#00F0B5] border-[#00F0B5] text-[#05291E]'
                          : 'bg-[#070916]/55 border-white/10 text-[#FFEFF2] hover:border-[#00F0B5]'
                      }`}
                    >
                      <Heart className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <span className="text-[11px] font-semibold truncate max-w-full">
                      Club de fans
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setLiveOverlaySheet('settings')}
                    className="flex flex-col items-center gap-1 text-[#FFEFF2]"
                  >
                    <span className="w-11 h-11 rounded-full bg-[#070916]/55 backdrop-blur-md border border-white/10 flex items-center justify-center hover:border-[#00F0B5] transition-colors">
                      <Settings className="w-5 h-5 text-[#FFEFF2]" aria-hidden="true" />
                    </span>
                    <span className="text-[11px] font-semibold">Ajustes</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setLiveShareOpen(true)}
                    className="flex flex-col items-center gap-1 text-[#FFEFF2]"
                  >
                    <span className="w-11 h-11 rounded-full bg-[#070916]/55 backdrop-blur-md border border-white/10 flex items-center justify-center hover:border-[#00F0B5] transition-colors">
                      <Share2 className="w-5 h-5 text-[#FFEFF2]" aria-hidden="true" />
                    </span>
                    <span className="text-[11px] font-semibold">Compartir</span>
                  </button>
                </div>
              ) : (
                /* MODE 2 TOOL GRID: Juegos para dispositivos móviles — solo Girar cámara, Club de fans y Ajustes */
                <div className="w-full max-w-xs mx-auto grid grid-cols-3 gap-x-3 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      if (!gamePipCamera) {
                        setGamePipCamera(true);
                      }
                      void handleFlipCamera();
                    }}
                    className="flex flex-col items-center gap-1 text-[#FFEFF2]"
                  >
                    <span
                      className={`w-11 h-11 rounded-full backdrop-blur-md border flex items-center justify-center transition-colors ${
                        gamePipCamera
                          ? 'bg-[#00F0B5] border-[#00F0B5] text-[#05291E]'
                          : 'bg-[#070916]/55 border-white/10 text-[#FFEFF2] hover:border-[#00F0B5]'
                      }`}
                    >
                      <SwitchCamera className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <span className="text-[11px] font-semibold">Girar cámara</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setLiveOverlaySheet('fan_club')}
                    className="flex flex-col items-center gap-1 text-[#FFEFF2]"
                  >
                    <span
                      className={`w-11 h-11 rounded-full backdrop-blur-md border flex items-center justify-center transition-colors ${
                        liveSettings.audience === 'followers_superfan'
                          ? 'bg-[#00F0B5] border-[#00F0B5] text-[#05291E]'
                          : 'bg-[#070916]/55 border-white/10 text-[#FFEFF2] hover:border-[#00F0B5]'
                      }`}
                    >
                      <Heart className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <span className="text-[11px] font-semibold truncate max-w-full">
                      Club de fans
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setLiveOverlaySheet('settings')}
                    className="flex flex-col items-center gap-1 text-[#FFEFF2]"
                  >
                    <span className="w-11 h-11 rounded-full bg-[#070916]/55 backdrop-blur-md border border-white/10 flex items-center justify-center hover:border-[#00F0B5] transition-colors">
                      <Settings className="w-5 h-5 text-[#FFEFF2]" aria-hidden="true" />
                    </span>
                    <span className="text-[11px] font-semibold">Ajustes</span>
                  </button>
                </div>
              )}

              {/* Bottom Title Card + Green Emitir LIVE Button */}
              <div className="w-full max-w-md mx-auto p-3.5 rounded-2xl bg-[#111424]/85 backdrop-blur-md border border-white/15 flex flex-col gap-3 shadow-2xl">
                {error && (
                  <div
                    role="alert"
                    className="px-3 py-2 rounded-xl bg-[#A70138]/90 border border-[#FF6E84] text-xs text-[#FFEFF2] text-center"
                  >
                    {error}
                  </div>
                )}

                {liveSourceMode === 'camera' ? (
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#1A1E34] border border-white/15 overflow-hidden flex items-center justify-center shrink-0">
                      {currentUser?.avatarUrl && !avatarImgError ? (
                        <img
                          src={currentUser.avatarUrl}
                          alt={currentUser.displayName}
                          referrerPolicy="no-referrer"
                          onError={() => setAvatarImgError(true)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Video className="w-5 h-5 text-[#00F0B5]" aria-hidden="true" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <input
                        id="live-title-input"
                        type="text"
                        maxLength={60}
                        value={liveTitle}
                        onChange={(e) => setLiveTitle(e.target.value)}
                        placeholder="Añade un título a tu LIVE..."
                        aria-label="Título del directo"
                        className="w-full bg-transparent text-[#FFEFF2] placeholder:text-[#A8AAC0] text-sm font-bold focus:outline-none"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    <input
                      id="live-title-input"
                      type="text"
                      maxLength={60}
                      value={liveTitle}
                      onChange={(e) => setLiveTitle(e.target.value)}
                      placeholder="Título de tu partida en vivo..."
                      aria-label="Título del directo de juegos"
                      className="w-full bg-transparent text-[#FFEFF2] placeholder:text-[#A8AAC0] text-sm font-bold focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setLiveOverlaySheet('game_tag')}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00F0B5] hover:underline w-fit"
                    >
                      <Hash className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{gameTag}</span>
                      <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleStartLive()}
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#00F0B5] text-[#05291E] text-sm sm:text-base font-extrabold shadow-xl hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-60"
                >
                  <Radio className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{submitting ? 'Iniciando LIVE...' : 'Emitir LIVE'}</span>
                </button>
              </div>
            </div>
          )}

          {/* IN-APP SHEETS FOR LIVE TOOLS (Recompensas, Ajustes, Servicio+, Juego #, Studio Download) */}
          {liveOverlaySheet !== 'none' && (
            <div className="absolute inset-0 z-30 bg-[#070916]/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
              <div className="w-full max-w-md rounded-2xl bg-[#0F1224] border border-[#00F0B5]/35 p-4 flex flex-col gap-3.5 shadow-2xl max-h-[75dvh] overflow-y-auto">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-extrabold text-[#FFEFF2]">
                    {liveOverlaySheet === 'rewards' && 'Recompensas LIVE'}
                    {liveOverlaySheet === 'settings' && 'Ajustes de transmisión'}
                    {liveOverlaySheet === 'welcome' && 'Servicio+ · Mensaje de bienvenida'}
                    {liveOverlaySheet === 'game_tag' && 'Elegir juego en vivo'}
                    {liveOverlaySheet === 'fan_club' && 'Club de fans · Beneficios'}
                    {liveOverlaySheet === 'studio_download' && 'ViroKlipz LIVE Studio'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setLiveOverlaySheet('none')}
                    aria-label="Cerrar panel"
                    className="w-8 h-8 rounded-full bg-[#15182C] text-[#FFEFF2] flex items-center justify-center"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                {liveOverlaySheet === 'rewards' && (
                  <div className="flex flex-col gap-2.5 text-xs text-[#E2E4FC]">
                    <div className="p-3 rounded-xl bg-[#15182C] border border-white/10 flex items-center justify-between">
                      <span>Audiencia actual</span>
                      <strong className="text-[#00F0B5]">{currentAudienceLabel}</strong>
                    </div>
                    <div className="p-3 rounded-xl bg-[#15182C] border border-white/10 flex items-center justify-between">
                      <span>Seguidores verificados</span>
                      <strong className="text-[#00F0B5] font-mono">
                        {followersCount.toLocaleString('es-ES')}
                      </strong>
                    </div>
                    <div className="p-3 rounded-xl bg-[#15182C] border border-white/10 flex items-center justify-between">
                      <span>Regalos activos</span>
                      <strong className="text-[#00F0B5]">Guiño, Rosa, Corona VIP</strong>
                    </div>
                  </div>
                )}

                {liveOverlaySheet === 'settings' && (
                  <div className="flex flex-col gap-3 text-xs text-[#E2E4FC]">
                    <div className="flex items-center justify-between gap-2">
                      <span>Calidad de transmisión</span>
                      <div className="flex items-center gap-1.5">
                        {(['720', '1080'] as const).map((resOpt) => (
                          <button
                            key={resOpt}
                            type="button"
                            onClick={() =>
                              setLiveSettings((prev) => ({ ...prev, resolution: resOpt }))
                            }
                            className={`px-3 py-1.5 rounded-lg font-mono font-bold ${
                              liveSettings.resolution === resOpt
                                ? 'bg-[#00F0B5] text-[#05291E]'
                                : 'bg-[#15182C] text-[#A8AAC0]'
                            }`}
                          >
                            {resOpt}p
                          </button>
                        ))}
                      </div>
                    </div>

                    {liveSourceMode === 'mobile_game' && (
                      <div className="flex items-center justify-between gap-2">
                        <span>Orientación de pantalla</span>
                        <div className="flex items-center gap-1.5">
                          {(
                            [
                              { id: 'portrait', label: 'Vertical' },
                              { id: 'landscape', label: 'Paisaje' },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setGameOrientation(opt.id)}
                              className={`px-3 py-1.5 rounded-lg font-bold ${
                                gameOrientation === opt.id
                                  ? 'bg-[#00F0B5] text-[#05291E]'
                                  : 'bg-[#15182C] text-[#A8AAC0]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2">
                      <span>Flash de cámara</span>
                      <button
                        type="button"
                        onClick={() => setFlashOn((prev) => !prev)}
                        className={`px-3 py-1.5 rounded-lg font-bold inline-flex items-center gap-1 ${
                          flashOn
                            ? 'bg-[#00F0B5] text-[#05291E]'
                            : 'bg-[#15182C] text-[#A8AAC0]'
                        }`}
                      >
                        {flashOn ? <Zap className="w-3.5 h-3.5" /> : <ZapOff className="w-3.5 h-3.5" />}
                        <span>{flashOn ? 'Activo' : 'Apagado'}</span>
                      </button>
                    </div>

                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <span>Favoritos del público</span>
                      <input
                        type="checkbox"
                        checked={liveSettings.audienceFavorites}
                        onChange={(e) => {
                          const nextVal = e.target.checked;
                          setLiveSettings((prev) => {
                            const updated = { ...prev, audienceFavorites: nextVal };
                            void api.saveLiveSettings(updated).catch(() => {});
                            return updated;
                          });
                        }}
                        className="accent-[#00F0B5] w-4 h-4"
                      />
                    </label>

                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <span>Alerta VIP Donador</span>
                      <input
                        type="checkbox"
                        checked={liveSettings.vipDonorAlert}
                        onChange={(e) => {
                          const nextVal = e.target.checked;
                          setLiveSettings((prev) => {
                            const updated = { ...prev, vipDonorAlert: nextVal };
                            void api.saveLiveSettings(updated).catch(() => {});
                            return updated;
                          });
                        }}
                        className="accent-[#00F0B5] w-4 h-4"
                      />
                    </label>
                  </div>
                )}

                {liveOverlaySheet === 'welcome' && (
                  <div className="flex flex-col gap-3">
                    <textarea
                      rows={3}
                      maxLength={100}
                      value={liveSettings.welcomeBanner}
                      onChange={(e) =>
                        setLiveSettings((prev) => ({ ...prev, welcomeBanner: e.target.value }))
                      }
                      placeholder="Ej. ¡Bienvenidos al directo! Dejen su like 💚"
                      className="w-full rounded-xl bg-[#15182C] border border-white/15 px-3 py-2 text-xs text-[#FFEFF2] placeholder:text-[#A8AAC0] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setLiveOverlaySheet('none');
                        onNotifyToast?.('Mensaje de bienvenida guardado.');
                      }}
                      className="min-h-[42px] rounded-full bg-[#00F0B5] text-[#05291E] text-xs font-extrabold"
                    >
                      Guardar mensaje
                    </button>
                  </div>
                )}

                {liveOverlaySheet === 'game_tag' && (
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap gap-2">
                      {MOBILE_GAME_TAGS.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => {
                            setGameTag(tag);
                            setLiveOverlaySheet('none');
                          }}
                          className={`px-3 py-1.5 rounded-full text-xs font-bold ${
                            gameTag === tag
                              ? 'bg-[#00F0B5] text-[#05291E]'
                              : 'bg-[#15182C] text-[#E2E4FC]'
                          }`}
                        >
                          # {tag}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={28}
                        value={customGameTagInput}
                        onChange={(e) => setCustomGameTagInput(e.target.value)}
                        placeholder="Otro juego..."
                        className="flex-1 rounded-xl bg-[#15182C] border border-white/15 px-3 py-2 text-xs text-[#FFEFF2] placeholder:text-[#A8AAC0]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (customGameTagInput.trim()) {
                            setGameTag(customGameTagInput.trim());
                            setCustomGameTagInput('');
                          }
                          setLiveOverlaySheet('none');
                        }}
                        className="px-4 py-2 rounded-xl bg-[#00F0B5] text-[#05291E] text-xs font-extrabold"
                      >
                        Aplicar
                      </button>
                    </div>
                  </div>
                )}

                {liveOverlaySheet === 'fan_club' && (
                  <div className="flex flex-col gap-3 text-xs text-[#E2E4FC]">
                    <div className="flex flex-col gap-1.5">
                      <span className="font-semibold text-[#A8AAC0]">Acceso al LIVE</span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {audienceOptions.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() =>
                              setLiveSettings((prev) => ({ ...prev, audience: opt.value }))
                            }
                            className={`px-2 py-2 rounded-xl font-bold text-center border transition-colors ${
                              liveSettings.audience === opt.value
                                ? 'bg-[#00F0B5] border-[#00F0B5] text-[#05291E]'
                                : 'bg-[#15182C] border-white/10 text-[#E2E4FC]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-col gap-1">
                      <label htmlFor="fan-club-title" className="font-semibold text-[#A8AAC0]">
                        Nombre de insignia del Club de fans
                      </label>
                      <input
                        id="fan-club-title"
                        type="text"
                        maxLength={40}
                        value={fanClubTitleDraft}
                        onChange={(e) => setFanClubTitleDraft(e.target.value)}
                        placeholder="Ej. Escuadrón VIP"
                        className="w-full rounded-xl bg-[#15182C] border border-white/15 px-3 py-2 text-xs text-[#FFEFF2] placeholder:text-[#A8AAC0] focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <label htmlFor="fan-club-perk" className="font-semibold text-[#A8AAC0]">
                        Beneficio exclusivo para miembros
                      </label>
                      <input
                        id="fan-club-perk"
                        type="text"
                        maxLength={120}
                        value={fanClubPerkDraft}
                        onChange={(e) => setFanClubPerkDraft(e.target.value)}
                        placeholder="Ej. Partidas privadas + insignia destacada en el chat"
                        className="w-full rounded-xl bg-[#15182C] border border-white/15 px-3 py-2 text-xs text-[#FFEFF2] placeholder:text-[#A8AAC0] focus:outline-none"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const updated: LiveSettings = {
                          ...liveSettings,
                          fanClubTitle: fanClubTitleDraft.trim(),
                          fanClubPerk: fanClubPerkDraft.trim(),
                        };
                        setLiveSettings(updated);
                        void api.saveLiveSettings(updated).catch(() => {});
                        setLiveOverlaySheet('none');
                        onNotifyToast?.('Beneficios del Club de fans guardados.');
                      }}
                      className="min-h-[44px] rounded-full bg-[#00F0B5] text-[#05291E] text-xs font-extrabold hover:brightness-110"
                    >
                      Guardar beneficios de fans
                    </button>
                  </div>
                )}

                {liveOverlaySheet === 'studio_download' && (
                  <div className="flex flex-col gap-3 text-xs text-[#E2E4FC]">
                    <p className="text-[#A8AAC0] leading-relaxed">
                      Descarga <strong className="text-[#FFEFF2]">OBS Studio</strong> para transmitir desde tu PC/Mac con tus claves RTMP, o inicia una transmisión directa compartiendo tu pantalla:
                    </p>
                    <a
                      href="https://obsproject.com/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] rounded-full bg-[#00F0B5] text-[#05291E] text-xs font-extrabold inline-flex items-center justify-center gap-2"
                    >
                      <ExternalLink className="w-4 h-4" aria-hidden="true" />
                      <span>Ir a obsproject.com</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setLiveOverlaySheet('none');
                        void handleStartLive('studio');
                      }}
                      className="min-h-[42px] rounded-full bg-[#15182C] border border-white/15 text-[#FFEFF2] text-xs font-bold"
                    >
                      Transmitir pantalla ahora
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* BATTLE OPPONENT SEARCH MODAL */}
          {battleSearchOpen && (
            <div className="absolute inset-0 z-30 bg-[#070916]/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
              <div className="w-full max-w-md rounded-2xl bg-[#0F1224] border border-[#00F0B5]/35 p-4 flex flex-col gap-3 shadow-2xl">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-sm font-bold text-[#FFEFF2]">
                    <Swords className="w-4 h-4 text-[#00F0B5]" aria-hidden="true" />
                    <span>Interactúa y elige rival de batalla</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setBattleSearchOpen(false)}
                    aria-label="Cerrar búsqueda de batalla"
                    className="w-8 h-8 rounded-full bg-[#15182C] flex items-center justify-center text-[#FFEFF2]"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="relative flex items-center">
                  <Search
                    className="w-4 h-4 text-[#A8AAC0] absolute left-3 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={battleQuery}
                    onChange={(e) => setBattleQuery(e.target.value)}
                    placeholder="Buscar usuario en vivo o creador..."
                    aria-label="Buscar usuario para batalla"
                    className="w-full bg-[#070916] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/60 rounded-full pl-9 pr-4 py-2 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5]"
                  />
                </div>

                <div className="max-h-52 overflow-y-auto divide-y divide-[#44475A]/30 rounded-xl bg-[#070916] border border-[#44475A]/40">
                  {battleLoading ? (
                    <div className="p-4 text-center text-xs text-[#A8AAC0]">
                      Buscando usuarios...
                    </div>
                  ) : battleCandidates.length === 0 ? (
                    <div className="p-4 text-center text-xs text-[#A8AAC0]">
                      No se encontraron otros usuarios disponibles.
                    </div>
                  ) : (
                    battleCandidates.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => {
                          setLiveSettings((prev) => ({
                            ...prev,
                            battleOpponentId: u.id,
                            battleOpponentHandle: u.handle,
                            battleOpponentDisplayName: u.displayName,
                          }));
                          setBattleSearchOpen(false);
                        }}
                        className="w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 hover:bg-[#1A1E34] transition-colors"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Users className="w-4 h-4 text-[#00F0B5] shrink-0" aria-hidden="true" />
                          <span className="text-xs font-semibold text-[#FFEFF2] truncate">
                            @{u.handle}
                          </span>
                        </div>
                        <span className="text-[11px] text-[#A8AAC0] shrink-0">
                          {u.isLiveNow ? (
                            <span className="text-[#00F0B5] font-bold">EN VIVO</span>
                          ) : (
                            `${u.followersCount} seg.`
                          )}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 3 LIVE MODES BAR + MAIN MODE BAR */}
        {renderLiveSubModeSwitcher}
        {BottomModeSwitcher}

        {liveShareOpen && (
          <LiveShareUsersView
            currentUser={currentUser}
            liveTitle={liveTitle}
            onClose={() => setLiveShareOpen(false)}
            onShareExternalLink={handleShareLiveSetup}
            onJoinLiveStream={
              onOpenLiveStream
                ? (streamId) => {
                    setLiveShareOpen(false);
                    onOpenLiveStream(streamId);
                  }
                : undefined
            }
            onBattleAccepted={(opponent) => {
              setLiveSettings((prev) => ({
                ...prev,
                battleOpponentId: opponent.id,
                battleOpponentHandle: opponent.handle,
                battleOpponentDisplayName: opponent.displayName,
              }));
            }}
            subscribeWs={subscribeWs}
            onNotifyToast={onNotifyToast}
          />
        )}
      </div>
    );
  }

  /* SCREEN E: CREAR / CÁMARA (Image 8 with Agregar sonido pill, tools rail, 60s/15s/FOTO, green shutter) */
  return (
    <div className="video-stage-dark flex-1 min-h-0 h-full w-full bg-[#070916] text-[#E2E4FC] flex flex-col overflow-hidden select-none">
      <input
        ref={galleryFileInputRef}
        type="file"
        multiple
        accept="video/*,image/*"
        onChange={handleGalleryFilesPicked}
        className="hidden"
      />

      <div className="relative flex-1 min-h-0 w-full overflow-hidden">
        {!cameraError ? (
          <video
            ref={videoPreviewRef}
            autoPlay
            muted
            playsInline
            style={{ filter: currentFilter.css }}
            className={`absolute inset-0 w-full h-full object-cover bg-[#070916] ${
              facingMode === 'user' ? 'scale-x-[-1]' : ''
            }`}
          />
        ) : (
          <div className="absolute inset-0 bg-[#0A0D1D] flex flex-col items-center justify-center text-center gap-3 px-6">
            <div className="w-16 h-16 rounded-full bg-[#1A1E34] border border-[#00F0B5]/40 flex items-center justify-center text-[#00F0B5]">
              <Camera className="w-8 h-8" aria-hidden="true" />
            </div>
            <p className="font-[Plus_Jakarta_Sans] text-base font-semibold text-[#FFEFF2]">
              Cámara no disponible aún
            </p>
            <p className="text-xs sm:text-sm text-[#A8AAC0] max-w-xs">{cameraError}</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => loadCamera(facingMode, activeDeviceId, undefined, '720')}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-[#00F0B5] text-[#05291E] text-xs font-extrabold hover:brightness-110"
              >
                <Camera className="w-4 h-4" aria-hidden="true" />
                <span>Reintentar cámara</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('publish')}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-[#15182C] border border-white/15 text-[#FFEFF2] text-xs font-semibold hover:bg-[#1E223A]"
              >
                <span>Ir a galería</span>
              </button>
            </div>
          </div>
        )}

        {flashOn && (
          <div className="absolute inset-0 bg-white/10 pointer-events-none" aria-hidden="true" />
        )}

        {!recordingCaptureMode && (
          <>
            <div
              className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#070916]/80 to-transparent pointer-events-none z-10"
              aria-hidden="true"
            />
            <div
              className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#070916]/90 via-[#070916]/45 to-transparent pointer-events-none z-10"
              aria-hidden="true"
            />
          </>
        )}

        {/* Top Bar (hidden while recording or countdown) */}
        {!recordingCaptureMode && (
          <header className="absolute inset-x-0 top-0 z-20 px-3 sm:px-6 pt-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar cámara"
              className="w-10 h-10 rounded-full bg-[#070916]/65 backdrop-blur-md text-[#FFEFF2] border border-white/15 flex items-center justify-center hover:bg-[#15182C]"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setSoundSheetOpen(true)}
              className="min-h-[38px] inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#070916]/70 backdrop-blur-md border border-[#00F0B5]/40 text-xs sm:text-sm font-semibold text-[#FFEFF2] hover:bg-[#15182C]"
            >
              <Music className="w-4 h-4 text-[#00F0B5]" aria-hidden="true" />
              <span className="max-w-[160px] truncate">
                {selectedSoundId === 'orig' ? 'Agregar sonido...' : activeSound.title}
              </span>
            </button>

            <div className="w-10" aria-hidden="true" />
          </header>
        )}

        {/* Right-Edge Camera Tools (hidden while recording or countdown) */}
        {!recordingCaptureMode && (
          <div className="absolute top-16 right-3 sm:right-6 z-20 flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={handleFlipCamera}
              aria-label="Voltear cámara"
              className="flex flex-col items-center gap-1 text-[#FFEFF2]"
            >
              <span className="w-10 h-10 rounded-full bg-[#070916]/65 backdrop-blur-md border border-white/15 flex items-center justify-center hover:bg-[#15182C]">
                <SwitchCamera className="w-4 h-4 text-[#00F0B5]" aria-hidden="true" />
              </span>
              <span className="text-[10px] font-semibold drop-shadow">Voltear</span>
            </button>

            <button
              type="button"
              onClick={() => setFlashOn((prev) => !prev)}
              aria-label="Flash"
              className="flex flex-col items-center gap-1 text-[#FFEFF2]"
            >
              <span
                className={`w-10 h-10 rounded-full backdrop-blur-md border flex items-center justify-center ${
                  flashOn
                    ? 'bg-[#00F0B5] text-[#05291E] border-[#00F0B5]'
                    : 'bg-[#070916]/65 text-[#FFEFF2] border-white/15 hover:bg-[#15182C]'
                }`}
              >
                {flashOn ? (
                  <Zap className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <ZapOff className="w-4 h-4" aria-hidden="true" />
                )}
              </span>
              <span className="text-[10px] font-semibold drop-shadow">Flash</span>
            </button>

            <button
              type="button"
              onClick={() => setTimerEnabled((prev) => !prev)}
              aria-label="Temporizador 3 segundos"
              className="flex flex-col items-center gap-1 text-[#FFEFF2]"
            >
              <span
                className={`w-10 h-10 rounded-full backdrop-blur-md border flex items-center justify-center ${
                  timerEnabled
                    ? 'bg-[#00F0B5] border-[#00F0B5] text-[#05291E]'
                    : 'bg-[#070916]/65 border-white/15 text-[#FFEFF2] hover:bg-[#15182C]'
                }`}
              >
                <Timer className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="text-[10px] font-semibold drop-shadow">3s</span>
            </button>

            <button
              type="button"
              onClick={() => setFilterIndex((prev) => (prev + 1) % FILTERS.length)}
              aria-label="Cambiar filtro"
              className="flex flex-col items-center gap-1 text-[#FFEFF2]"
            >
              <span className="w-10 h-10 rounded-full bg-[#070916]/65 backdrop-blur-md border border-white/15 flex items-center justify-center hover:bg-[#15182C]">
                <Sparkles className="w-4 h-4 text-[#00F0B5]" aria-hidden="true" />
              </span>
              <span className="text-[10px] font-semibold drop-shadow">{currentFilter.label}</span>
            </button>
          </div>
        )}

        {/* Countdown Overlay */}
        {countdown !== null && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-6 bg-black/45">
            <span className="font-[Instrument_Sans] text-7xl font-bold text-[#00F0B5] tabular-nums pointer-events-none">
              {countdown}
            </span>
            <button
              type="button"
              onClick={cancelCountdown}
              className="min-h-[44px] px-6 py-2 rounded-full bg-[#15182C] border border-[#00F0B5]/50 text-xs sm:text-sm font-semibold text-[#FFEFF2] hover:bg-[#1A1E34]"
            >
              Cancelar
            </button>
          </div>
        )}

        {/* Recording Active Overlay (all surrounding buttons hidden) */}
        {isRecording && (
          <>
            <div className="absolute inset-x-0 top-0 h-1.5 bg-[#15182C] z-20">
              <div
                className="h-full bg-[#00F0B5] transition-all duration-300"
                style={{
                  width: `${Math.min(100, Math.round((recordSeconds / clipDurationSec) * 100))}%`,
                }}
              />
            </div>
            <div className="absolute top-4 left-4 z-20 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#00F0B5] text-[#05291E] text-xs font-mono font-extrabold tabular-nums shadow-lg">
              <span className="w-2 h-2 rounded-full bg-[#05291E] animate-pulse" />
              <span>
                00:{String(recordSeconds).padStart(2, '0')} / {clipDurationSec}s
              </span>
            </div>
            <div className="absolute inset-x-0 bottom-7 z-20 flex items-center justify-center px-4 pb-[env(safe-area-inset-bottom)]">
              <button
                type="button"
                onClick={stopRecording}
                className="min-h-[54px] inline-flex items-center justify-center gap-2.5 px-7 py-3 rounded-full bg-[#00F0B5] text-[#05291E] text-sm font-extrabold shadow-lg hover:brightness-110 transition-all"
              >
                <Square className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
                <span>Detener ({recordSeconds}s / {clipDurationSec}s)</span>
              </button>
            </div>
          </>
        )}

        {/* Bottom Mode Strip (60s, 20s, 15s, 10s, FOTO) + Green Shutter Button (hidden while recording) */}
        {!recordingCaptureMode && (
          <div className="absolute inset-x-0 bottom-4 z-20 px-4 flex flex-col items-center gap-4">
            {error && (
              <div
                role="alert"
                className="max-w-sm w-full px-3 py-2 rounded-xl bg-[#A70138]/90 border border-[#FF6E84] text-xs text-[#FFEFF2] text-center"
              >
                {error}
              </div>
            )}

            <div
              role="radiogroup"
              aria-label="Modo de cámara"
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#070916]/65 backdrop-blur-md border border-white/10"
            >
              {CAMERA_MODES.map((m) => {
                const active = cameraCaptureMode === m.value;
                return (
                  <button
                    key={String(m.value)}
                    type="button"
                    onClick={() => setCameraCaptureMode(m.value)}
                    className={`px-3 py-1 rounded-full text-xs font-extrabold transition-colors ${
                      active
                        ? 'bg-[#00F0B5] text-[#05291E]'
                        : 'text-[#E2E4FC] hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-center gap-8 w-full max-w-xs">
              <button
                type="button"
                onClick={() => setMode('publish')}
                aria-label="Abrir galería en la aplicación"
                className="w-11 h-11 rounded-xl bg-[#070916]/75 backdrop-blur-md border border-[#00F0B5]/50 text-[#00F0B5] flex items-center justify-center hover:bg-[#15182C] overflow-hidden"
              >
                {galleryItems[0] ? (
                  galleryItems[0].kind === 'video' ? (
                    <video
                      src={galleryItems[0].url}
                      muted
                      playsInline
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <img
                      src={galleryItems[0].url}
                      alt="Galería"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  )
                ) : (
                  <ImagePlus className="w-5 h-5" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={handleRecordPress}
                aria-label={
                  cameraCaptureMode === 'photo'
                    ? 'Tomar foto'
                    : `Grabar ${clipDurationSec} segundos`
                }
                className="w-[76px] h-[76px] rounded-full border-4 border-[#00F0B5] p-1.5 flex items-center justify-center shadow-2xl active:scale-95 transition-transform bg-black/20"
              >
                <span className="w-full h-full rounded-full bg-[#00F0B5] flex items-center justify-center text-[#05291E]">
                  {cameraCaptureMode === 'photo' ? (
                    <Camera className="w-6 h-6" aria-hidden="true" />
                  ) : (
                    <Video className="w-6 h-6" aria-hidden="true" />
                  )}
                </span>
              </button>

              <div className="w-11 h-11" aria-hidden="true" />
            </div>
          </div>
        )}
      </div>

      {!recordingCaptureMode && BottomModeSwitcher}
      {SoundPickerModal}
    </div>
  );
};
