import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Bell,
  Bookmark,
  Camera,
  Check,
  ChevronRight,
  Clapperboard,
  Copy,
  Crown,
  Download,
  Edit3,
  Eye,
  FileText,
  Globe,
  Headset,
  Heart,
  ImagePlus,
  LayoutGrid,
  Link2,
  LogOut,
  Menu,
  MessageCircle,
  Palette,
  Plus,
  QrCode,
  Repeat2,
  ShieldCheck,
  Star,
  Trash2,
  Trophy,
  User,
  UserPlus,
  Users,
  Wallet,
  X,
  KeyRound,
  MailCheck,
  RefreshCw,
  Share2,
  Sparkles,
} from 'lucide-react';
import { api, setAuthToken } from '../lib/api';
import { getDistributionStageMeta } from '../lib/videoDistribution';
import {
  getAllLiveLevelMilestones,
  getLiveLevelFromXp,
  MAX_LIVE_LEVEL,
} from '../lib/liveLevels';
import type {
  BioStyleConfig,
  FollowUserSummary,
  NotificationItem,
  StudioMetricsResponse,
  StudioVideoMetric,
  UserCertificateBundle,
  UserPublic,
  VideoItem,
} from '../types';
import { AdminModerationView } from './AdminModerationView';
import { AdminSupportView } from './AdminSupportView';
import { BrandLogo } from './BrandLogo';
import type { WsSignalEvent } from './LiveBroadcastStage';
import { ProfileNotificationsView } from './ProfileNotificationsView';
import { ProfileQrView } from './ProfileQrView';
import { TermsConditionsView } from './TermsConditionsView';
import { VerifiedBadge } from './VerifiedBadge';
import { WalletView } from './WalletView';

const BIO_COLOR_SWATCHES = [
  { hex: '#111827', name: 'Negro' },
  { hex: '#D81B60', name: 'Magenta' },
  { hex: '#059669', name: 'Esmeralda' },
  { hex: '#D97706', name: 'Ámbar' },
  { hex: '#0284C7', name: 'Azul neón' },
  { hex: '#EC4899', name: 'Rosa' },
  { hex: '#6366F1', name: 'Morado' },
  { hex: '#EA580C', name: 'Naranja' },
];

const VIDEO_BORDER_SWATCHES = [
  { hex: '#FFFFFF', name: 'Blanco' },
  { hex: '#111827', name: 'Negro' },
  { hex: '#6366F1', name: 'Morado' },
  { hex: '#0284C7', name: 'Azul neón' },
  { hex: '#D81B60', name: 'Rosa neón' },
  { hex: '#D97706', name: 'Ámbar' },
  { hex: '#059669', name: 'Verde esmeralda' },
  { hex: '#EA580C', name: 'Naranja neón' },
];

const QUICK_BIO_TAGS = [
  'Creador de clips',
  'Música & beats',
  'Bailes y retos',
  'Humor diario',
  'Vlogs & viajes',
  'Gaming & highlights',
  'Arte y diseño',
];

const COUNTRY_FLAGS = [
  { flag: '🇻🇪', name: 'Venezuela' },
  { flag: '🇲🇽', name: 'México' },
  { flag: '🇨🇴', name: 'Colombia' },
  { flag: '🇪🇸', name: 'España' },
  { flag: '🇦🇷', name: 'Argentina' },
  { flag: '🇺🇸', name: 'EE. UU.' },
  { flag: '🇨🇱', name: 'Chile' },
  { flag: '🇵🇪', name: 'Perú' },
  { flag: '🇪🇨', name: 'Ecuador' },
  { flag: '🇩🇴', name: 'Rep. Dom.' },
  { flag: '🇵🇦', name: 'Panamá' },
  { flag: '🇧🇷', name: 'Brasil' },
];

function resolveSurfaceColor(hex: string | null | undefined, darkSurface: boolean): string | undefined {
  if (!hex) return undefined;
  if (darkSurface && hex.toUpperCase() === '#111827') {
    return '#FFEFF2';
  }
  return hex;
}

function renderStyledBio(
  text: string,
  bioStyle?: BioStyleConfig | null,
  darkSurface = false
): React.ReactNode {
  if (!text) return null;
  if (!bioStyle) return text;
  if (bioStyle.mode === 'words') {
    const tokens = text.split(/(\s+)/);
    let wordIdx = 0;
    return tokens.map((token, idx) => {
      if (/^\s+$/.test(token)) {
        return <React.Fragment key={`sp-${idx}`}>{token}</React.Fragment>;
      }
      const currentWordIdx = wordIdx;
      wordIdx += 1;
      const rawColor = bioStyle.wordColors?.[String(currentWordIdx)];
      const color = resolveSurfaceColor(rawColor, darkSurface);
      if (!color) {
        return <React.Fragment key={`wd-${idx}`}>{token}</React.Fragment>;
      }
      return (
        <span key={`wd-${idx}`} style={{ color }} className="font-bold">
          {token}
        </span>
      );
    });
  }
  const color = resolveSurfaceColor(bioStyle.globalColor, darkSurface);
  if (color) {
    return <span style={{ color }}>{text}</span>;
  }
  return text;
}

interface ProfileViewProps {
  currentUser: UserPublic | null;
  viewingHandle: string | null;
  onBackToSelf: () => void;
  onUserUpdated: (user: UserPublic) => void;
  onSyncCurrentUser: (updater: (prev: UserPublic) => UserPublic) => void;
  onOpenProfile: (handle: string) => void;
  onLogout: () => void;
  onAccountDeleted: () => void;
  onOpenStudio: () => void;
  onSelectVideo: (video: VideoItem) => void;
  onRequireAuth: () => void;
  onNotifyToast: (msg: string) => void;
  refreshSignal: number;
  openStudioSignal?: number;
  notifications?: NotificationItem[];
  unreadCount?: number;
  onNotificationsUpdated?: (list: NotificationItem[], unread: number) => void;
  subscribeWs?: (handler: (msg: WsSignalEvent) => void) => () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  currentUser,
  viewingHandle,
  onBackToSelf,
  onUserUpdated,
  onSyncCurrentUser,
  onOpenProfile,
  onLogout,
  onAccountDeleted,
  onOpenStudio,
  onSelectVideo,
  onRequireAuth,
  onNotifyToast,
  refreshSignal,
  openStudioSignal = 0,
  notifications = [],
  unreadCount = 0,
  onNotificationsUpdated,
  subscribeWs,
}) => {
  const targetHandle = viewingHandle || currentUser?.handle || null;
  const isSelf = Boolean(currentUser && (!viewingHandle || viewingHandle === currentUser.handle));

  const [profile, setProfile] = useState<UserPublic | null>(currentUser);
  const [isFollowing, setIsFollowing] = useState(false);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [likedVideos, setLikedVideos] = useState<VideoItem[]>([]);
  const [savedVideos, setSavedVideos] = useState<VideoItem[]>([]);
  const [downloadedVideos, setDownloadedVideos] = useState<VideoItem[]>([]);
  const [activeTab, setActiveTab] = useState<'videos' | 'likes' | 'saved' | 'downloads'>('videos');
  const [loading, setLoading] = useState(false);

  // Full-screen subviews
  const [editOpen, setEditOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [supportUnreadCount, setSupportUnreadCount] = useState(0);
  const [followListMode, setFollowListMode] = useState<'followers' | 'following' | null>(null);
  const [levelModalOpen, setLevelModalOpen] = useState(false);

  // Email verification & password change controls in Settings
  const [verifyCodeInput, setVerifyCodeInput] = useState('');
  const [verifyStepSent, setVerifyStepSent] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [passwordPanelOpen, setPasswordPanelOpen] = useState(false);
  const [curPasswordInput, setCurPasswordInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);

  // Individual Digital Security Certificate state
  const [certPanelOpen, setCertPanelOpen] = useState(false);
  const [userCert, setUserCert] = useState<UserCertificateBundle | null>(null);
  const [certLoading, setCertLoading] = useState(false);
  const [certRotating, setCertRotating] = useState(false);

  // Viroklipz Studio metrics state
  const [studioMetrics, setStudioMetrics] = useState<StudioMetricsResponse | null>(null);
  const [studioLoading, setStudioLoading] = useState(false);
  const [studioError, setStudioError] = useState<string | null>(null);

  // Followers / Following lists state
  const [followUsers, setFollowUsers] = useState<FollowUserSummary[]>([]);
  const [followListLoading, setFollowListLoading] = useState(false);

  // Delete account confirmation state
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  // Edit profile state
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editHandle, setEditHandle] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editWebsiteUrl, setEditWebsiteUrl] = useState('');
  const [editCountryFlag, setEditCountryFlag] = useState<string>('🇻🇪');
  const [flagPickerOpen, setFlagPickerOpen] = useState(false);
  const [editBioStyle, setEditBioStyle] = useState<BioStyleConfig>({
    mode: 'words',
    globalColor: null,
    wordColors: {},
  });
  const [selectedWordIdx, setSelectedWordIdx] = useState<number>(0);
  const [editVideoBorderColor, setEditVideoBorderColor] = useState<string>('#0284C7');
  const [editCoverIdx, setEditCoverIdx] = useState(0);
  const [studioToggleBusyId, setStudioToggleBusyId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const tabsSectionRef = useRef<HTMLElement | null>(null);
  const coverTouchStartX = useRef<number | null>(null);

  const [coverSlotTarget, setCoverSlotTarget] = useState<number | null>(null);
  const [confirmDeleteCoverIdx, setConfirmDeleteCoverIdx] = useState<number | null>(null);
  const [coverTrackIdx, setCoverTrackIdx] = useState(0);
  const [coverNoAnim, setCoverNoAnim] = useState(false);

  const coverList =
    profile?.coverUrls && profile.coverUrls.length > 0
      ? profile.coverUrls.slice(0, 3)
      : profile?.coverUrl
      ? [profile.coverUrl]
      : [];
  const coverSlides = coverList.length > 1 ? [...coverList, coverList[0]] : coverList;
  const activeCoverDot = coverList.length > 0 ? coverTrackIdx % coverList.length : 0;

  useEffect(() => {
    setEditOpen(false);
    setConfirmDeleteCoverIdx(null);
    setSettingsOpen(false);
    setTermsOpen(false);
    setStudioOpen(false);
    setQrOpen(false);
    setNotificationsOpen(false);
    setWalletOpen(false);
    setAdminOpen(false);
    setSupportOpen(false);
    setFollowListMode(null);
    setLevelModalOpen(false);
    setDeleteConfirmOpen(false);
  }, [targetHandle]);

  useEffect(() => {
    if (!currentUser || !isSelf) return;
    let active = true;
    api
      .getSupportTickets()
      .then((res) => {
        if (active) setSupportUnreadCount(res.unreadCount || 0);
      })
      .catch(() => {
        // non-fatal
      });
    return () => {
      active = false;
    };
  }, [currentUser?.id, isSelf, settingsOpen]);

  useEffect(() => {
    setCoverNoAnim(true);
    setCoverTrackIdx(0);
  }, [targetHandle, coverList.length]);

  useEffect(() => {
    if (coverList.length <= 1) return;
    const timer = window.setInterval(() => {
      setCoverNoAnim(false);
      setCoverTrackIdx((prev) => (prev >= coverList.length ? 1 : prev + 1));
    }, 3500);
    return () => window.clearInterval(timer);
  }, [coverList.length]);

  useEffect(() => {
    if (!targetHandle) {
      setProfile(null);
      setVideos([]);
      setLikedVideos([]);
      setSavedVideos([]);
      setDownloadedVideos([]);
      return;
    }
    let active = true;
    setLoading(true);
    api
      .getProfile(targetHandle)
      .then((res) => {
        if (!active) return;
        setProfile(res.profile);
        setIsFollowing(res.isFollowing);
        setVideos(res.videos);
        setLikedVideos(res.likedVideos);
        setSavedVideos(res.savedVideos || []);
        setDownloadedVideos(res.downloadedVideos);
        if (isSelf && res.profile) {
          onUserUpdated(res.profile);
        }
      })
      .catch(() => {
        if (active && isSelf && currentUser) {
          setProfile(currentUser);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [targetHandle, refreshSignal, currentUser?.id]);

  useEffect(() => {
    if (!subscribeWs || !targetHandle) return;
    return subscribeWs((msg) => {
      if (msg.type === 'user:saved-videos' && isSelf) {
        api
          .getProfile(targetHandle)
          .then((res) => {
            setSavedVideos(res.savedVideos || []);
          })
          .catch(() => {});
      }
    });
  }, [subscribeWs, targetHandle, isSelf]);

  const openEditModal = () => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const baseUser = profile || currentUser;
    setEditDisplayName(baseUser.displayName || '');
    setEditHandle(baseUser.handle || '');
    setEditBio(baseUser.bio || '');
    setEditWebsiteUrl(baseUser.websiteUrl || '');
    setEditCountryFlag(baseUser.countryFlag || '🇻🇪');
    setEditBioStyle(
      baseUser.bioStyle
        ? {
            mode: baseUser.bioStyle.mode === 'words' ? 'words' : 'all',
            globalColor: baseUser.bioStyle.globalColor || null,
            wordColors: { ...(baseUser.bioStyle.wordColors || {}) },
          }
        : { mode: 'words', globalColor: null, wordColors: {} }
    );
    setEditVideoBorderColor(baseUser.videoBorderColor || '#0284C7');
    setSelectedWordIdx(0);
    setEditCoverIdx(0);
    setFlagPickerOpen(false);
    setConfirmDeleteCoverIdx(null);
    setEditError(null);
    setEditOpen(true);
  };

  const handleOpenStudioMetrics = async () => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setStudioOpen(true);
    setStudioLoading(true);
    setStudioError(null);
    try {
      const data = await api.getStudioMetrics();
      setStudioMetrics(data);
    } catch (err) {
      setStudioError(
        err instanceof Error ? err.message : 'No se pudieron cargar las métricas de Studio.'
      );
    } finally {
      setStudioLoading(false);
    }
  };

  useEffect(() => {
    if (openStudioSignal > 0 && currentUser && (!viewingHandle || viewingHandle === currentUser.handle)) {
      handleOpenStudioMetrics();
    }
  }, [openStudioSignal]);

  const handleOpenFollowList = async (mode: 'followers' | 'following') => {
    const handle = profile?.handle || targetHandle;
    if (!handle) return;
    setFollowListMode(mode);
    setFollowListLoading(true);
    setFollowUsers([]);
    try {
      const res =
        mode === 'followers'
          ? await api.getFollowers(handle)
          : await api.getFollowing(handle);
      setFollowUsers(res.users);
    } catch {
      onNotifyToast('No se pudo cargar la lista de usuarios.');
    } finally {
      setFollowListLoading(false);
    }
  };

  const handleToggleFollowInList = async (target: FollowUserSummary) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (target.user.id === currentUser.id) return;
    const wasFollowing = target.isFollowing;
    try {
      const res = await api.toggleFollow(target.user.id);
      setFollowUsers((prev) =>
        prev.map((item) =>
          item.user.id === target.user.id
            ? {
                ...item,
                isFollowing: res.isFollowing,
                user: { ...item.user, followersCount: res.followersCount },
              }
            : item
        )
      );
      if (res.isFollowing !== wasFollowing) {
        const delta = res.isFollowing ? 1 : -1;
        onSyncCurrentUser((u) => ({
          ...u,
          followingCount: Math.max(0, (u.followingCount ?? 0) + delta),
        }));
        if (isSelf) {
          setProfile((prev) =>
            prev
              ? { ...prev, followingCount: Math.max(0, (prev.followingCount ?? 0) + delta) }
              : prev
          );
        }
      }
      onNotifyToast(
        res.isFollowing
          ? `Ahora sigues a @${target.user.handle}`
          : `Dejaste de seguir a @${target.user.handle}`
      );
    } catch {
      onNotifyToast('No se pudo actualizar el seguimiento.');
    }
  };

  const handleJumpToLikes = () => {
    setActiveTab('likes');
    window.setTimeout(() => {
      tabsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = editDisplayName.trim();
    const cleanHandle = editHandle.trim().replace(/^@/, '');
    if (!cleanName) {
      setEditError('El nombre visible no puede quedar vacío.');
      return;
    }
    if (cleanHandle.length < 3) {
      setEditError('El usuario (@) debe tener al menos 3 caracteres.');
      return;
    }
    setSaving(true);
    setEditError(null);
    try {
      const res = await api.updateProfile({
        displayName: cleanName,
        handle: cleanHandle,
        bio: editBio.trim(),
        websiteUrl: editWebsiteUrl.trim(),
        countryFlag: editCountryFlag || null,
        bioStyle: editBioStyle,
        videoBorderColor: editVideoBorderColor || null,
      });
      setProfile(res.user);
      onUserUpdated(res.user);
      setConfirmDeleteCoverIdx(null);
      setFlagPickerOpen(false);
      setEditOpen(false);
      onNotifyToast('Perfil guardado correctamente.');
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Error al actualizar el perfil.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStudioVideoVisibility = async (mv: StudioVideoMetric) => {
    if (studioToggleBusyId) return;
    const currentlyStopped = mv.distributionStage === 'dead' || Boolean(mv.manuallyStopped);
    const nextVisible = currentlyStopped;
    setStudioToggleBusyId(mv.id);
    try {
      const res = await api.setVideoVisibility(mv.id, nextVisible);
      setStudioMetrics((prev) =>
        prev
          ? {
              ...prev,
              videos: prev.videos.map((item) =>
                item.id === mv.id
                  ? {
                      ...item,
                      distributionStage: res.distributionStage,
                      manuallyStopped: res.manuallyStopped,
                    }
                  : item
              ),
            }
          : prev
      );
      onNotifyToast(
        nextVisible
          ? 'Tu video volverá a mostrarse en el feed.'
          : 'Se dejó de mostrar este video en el feed.'
      );
    } catch (err) {
      onNotifyToast(
        err instanceof Error ? err.message : 'No se pudo actualizar la visibilidad del video.'
      );
    } finally {
      setStudioToggleBusyId(null);
    }
  };

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !isSelf) return;
    try {
      const res = await api.uploadAvatar(file);
      setProfile(res.user);
      onUserUpdated(res.user);
      onNotifyToast('Foto de perfil guardada.');
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'No se pudo subir la foto.');
    }
  };

  const openCoverPicker = (slotIndex: number | null = null) => {
    setConfirmDeleteCoverIdx(null);
    setCoverSlotTarget(slotIndex);
    coverInputRef.current?.click();
  };

  const handleCoverSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 3);
    e.target.value = '';
    if (files.length === 0 || !isSelf) {
      setCoverSlotTarget(null);
      return;
    }
    try {
      const res = await api.uploadCover(files, coverSlotTarget ?? undefined);
      setProfile(res.user);
      onUserUpdated(res.user);
      onNotifyToast(
        files.length > 1
          ? `Se guardaron ${files.length} portadas.`
          : 'Portada de perfil guardada.'
      );
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'No se pudo subir la portada.');
    } finally {
      setCoverSlotTarget(null);
    }
  };

  const handleDeleteCover = async (index: number) => {
    if (!isSelf) return;
    try {
      const res = await api.deleteCover(index);
      setProfile(res.user);
      onUserUpdated(res.user);
      setConfirmDeleteCoverIdx(null);
      onNotifyToast('Portada eliminada.');
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'No se pudo eliminar la portada.');
    }
  };

  const handleCoverTransitionEnd = () => {
    if (coverList.length > 1 && coverTrackIdx >= coverList.length) {
      setCoverNoAnim(true);
      setCoverTrackIdx(0);
    }
  };

  const handleShareProfile = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `ViroKlipz — @${profile?.handle || 'usuario'}`,
          url,
        });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    await navigator.clipboard?.writeText(url).catch(() => {});
    onNotifyToast('Enlace del perfil copiado.');
  };

  const handleToggleFollow = async () => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!profile || profile.id === currentUser.id) return;
    const wasFollowing = isFollowing;
    try {
      const res = await api.toggleFollow(profile.id);
      setIsFollowing(res.isFollowing);
      setProfile((prev) => (prev ? { ...prev, followersCount: res.followersCount } : prev));
      if (res.isFollowing !== wasFollowing) {
        const delta = res.isFollowing ? 1 : -1;
        onSyncCurrentUser((u) => ({
          ...u,
          followingCount: Math.max(0, (u.followingCount ?? 0) + delta),
        }));
      }
      onNotifyToast(
        res.isFollowing
          ? `Ahora sigues a @${profile.handle}`
          : `Dejaste de seguir a @${profile.handle}`
      );
    } catch {
      onNotifyToast('No se pudo actualizar el seguimiento.');
    }
  };

  const handleDeleteVideo = async (videoId: string) => {
    try {
      const res = await api.deleteVideo(videoId);
      setVideos((prev) => prev.filter((v) => v.id !== videoId));
      setLikedVideos((prev) => prev.filter((v) => v.id !== videoId));
      setDownloadedVideos((prev) => prev.filter((v) => v.id !== videoId));
      if (typeof res.likesReceivedCount === 'number') {
        const nextLikes = res.likesReceivedCount;
        setProfile((prev) => (prev ? { ...prev, likesReceivedCount: nextLikes } : prev));
        onSyncCurrentUser((u) => ({ ...u, likesReceivedCount: nextLikes }));
      }
      onNotifyToast('Video eliminado.');
    } catch {
      onNotifyToast('No se pudo eliminar el video.');
    }
  };

  const handleDeleteAccount = async () => {
    if (!currentUser || deletingAccount) return;
    setDeletingAccount(true);
    try {
      await api.deleteAccount();
      setDeleteConfirmOpen(false);
      setSettingsOpen(false);
      onAccountDeleted();
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'No se pudo eliminar la cuenta.');
    } finally {
      setDeletingAccount(false);
    }
  };

  if (!targetHandle) {
    return (
      <div className="flex-1 flex flex-col min-h-full bg-[#070916]">
        <header className="bg-[#070916] border-b border-[#44475A]/40 px-5 lg:px-8 py-4 flex items-center justify-between">
          <span className="font-[Instrument_Sans] text-lg font-bold text-[#FFEFF2]">@usuario</span>
        </header>
        <main className="flex-1 flex flex-col items-center justify-center text-center gap-4 px-5 py-16">
          <div className="w-20 h-20 rounded-full bg-[#1A1E34] border-2 border-[#44475A] flex items-center justify-center text-[#A8AAC0]">
            <User className="w-9 h-9" aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-1">
            <h1 className="font-[Instrument_Sans] text-xl font-bold text-[#FFEFF2]">
              Tu perfil de creador
            </h1>
            <p className="text-sm text-[#A8AAC0] max-w-sm">
              Inicia sesión o crea una cuenta para subir clips, transmitir en vivo y guardar tus descargas.
            </p>
          </div>
          <button
            type="button"
            onClick={onRequireAuth}
            className="min-h-[44px] px-6 py-2.5 rounded-full bg-[#AB1C69] text-[#FFEFF2] text-sm font-semibold hover:bg-[#FF6DAF] hover:text-[#4B002A] transition-colors"
          >
            Iniciar sesión o registrarse
          </button>
        </main>
      </div>
    );
  }

  const displayedList =
    activeTab === 'videos'
      ? videos
      : activeTab === 'likes'
      ? likedVideos
      : activeTab === 'saved'
      ? savedVideos
      : downloadedVideos;

  const liveLevelProgress = getLiveLevelFromXp(profile?.liveXp ?? 0);
  const liveMilestones = getAllLiveLevelMilestones();

  const formatStudioStat = (n: number): string => {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
    return String(n);
  };

  const getStageBadge = (stage: string) => getDistributionStageMeta(stage);

  /* FULL-SCREEN VIROKLIPZ STUDIO METRICS SCREEN */
  if (studioOpen && currentUser && isSelf) {
    const topCountries = studioMetrics?.topCountries || [
      { code: 'VE', name: 'Venezuela', flag: '🇻🇪', percent: 42, color: '#6366F1' },
      { code: 'MX', name: 'México', flag: '🇲🇽', percent: 24, color: '#00C875' },
      { code: 'CO', name: 'Colombia', flag: '🇨🇴', percent: 16, color: '#F59E0B' },
      { code: 'ES', name: 'España', flag: '🇪🇸', percent: 11, color: '#06B6D4' },
      { code: 'AR', name: 'Argentina', flag: '🇦🇷', percent: 7, color: '#A78BFA' },
    ];

    return (
      <div className="flex-1 flex flex-col min-h-full bg-[#F5F7FB] text-slate-900">
        <header className="sticky top-0 z-20 bg-white border-b border-slate-200/80 px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setStudioOpen(false)}
              aria-label="Volver al perfil"
              className="w-10 h-10 rounded-full text-slate-700 flex items-center justify-center hover:bg-slate-100 transition-colors shrink-0"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <Star className="w-5 h-5 text-[#6366F1] fill-[#6366F1] shrink-0" aria-hidden="true" />
              <h1 className="font-[Instrument_Sans] text-lg sm:text-[22px] leading-tight font-bold text-slate-900 truncate">
                Viroklipz Studio
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setStudioOpen(false);
              openEditModal();
            }}
            className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold text-[#5B5BF7] hover:bg-indigo-50 transition-colors whitespace-nowrap shrink-0"
          >
            Editar perfil
          </button>
        </header>

        <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-5 pb-12 flex flex-col gap-6">
          {studioLoading ? (
            <div className="flex-1 flex items-center justify-center py-16 text-sm text-slate-500">
              Cargando métricas de Viroklipz Studio...
            </div>
          ) : studioError ? (
            <div className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
              {studioError}
            </div>
          ) : studioMetrics ? (
            <>
              {/* RESUMEN GENERAL */}
              <section aria-label="Resumen general" className="flex flex-col gap-3">
                <h2 className="text-[11px] font-extrabold tracking-[0.08em] text-slate-500 uppercase">
                  RESUMEN GENERAL
                </h2>

                <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
                  <div className="p-3 sm:p-4 rounded-2xl bg-white border border-slate-200/80 shadow-[0_2px_10px_rgba(15,23,42,0.03)] flex flex-col gap-2">
                    <div className="flex items-center gap-1.5 text-slate-500 min-w-0">
                      <Eye className="w-4 h-4 text-[#0EA5E9] shrink-0" aria-hidden="true" />
                      <span className="text-[11px] sm:text-xs font-semibold truncate">Vistas</span>
                    </div>
                    <span className="font-mono text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums">
                      {formatStudioStat(studioMetrics.summary.totalViews)}
                    </span>
                  </div>

                  <div className="p-3 sm:p-4 rounded-2xl bg-white border border-slate-200/80 shadow-[0_2px_10px_rgba(15,23,42,0.03)] flex flex-col gap-2">
                    <div className="flex items-center gap-1.5 text-slate-500 min-w-0">
                      <Heart className="w-4 h-4 text-[#EC4899] shrink-0" aria-hidden="true" />
                      <span className="text-[11px] sm:text-xs font-semibold truncate">Me Gusta</span>
                    </div>
                    <span className="font-mono text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums">
                      {formatStudioStat(studioMetrics.summary.totalLikes)}
                    </span>
                  </div>

                  <div className="p-3 sm:p-4 rounded-2xl bg-white border border-slate-200/80 shadow-[0_2px_10px_rgba(15,23,42,0.03)] flex flex-col gap-2">
                    <div className="flex items-center gap-1.5 text-slate-500 min-w-0">
                      <Bookmark className="w-4 h-4 text-[#6366F1] shrink-0" aria-hidden="true" />
                      <span className="text-[11px] sm:text-xs font-semibold truncate">Guardados</span>
                    </div>
                    <span className="font-mono text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums">
                      {formatStudioStat(studioMetrics.summary.totalSaves)}
                    </span>
                  </div>
                </div>
              </section>

              {/* RENDIMIENTO POR VIDEO */}
              <section aria-label="Rendimiento por video" className="flex flex-col gap-3">
                <h2 className="text-[11px] font-extrabold tracking-[0.08em] text-slate-500 uppercase">
                  RENDIMIENTO POR VIDEO
                </h2>

                {studioMetrics.videos.length === 0 ? (
                  <div className="p-7 rounded-2xl bg-white border border-slate-200/80 text-center flex flex-col items-center gap-2.5 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
                    <Clapperboard className="w-8 h-8 text-slate-400" aria-hidden="true" />
                    <p className="text-sm font-bold text-slate-900">
                      Todavía no has publicado videos
                    </p>
                    <p className="text-xs text-slate-500 max-w-xs">
                      Publica tu primer clip para ver su rendimiento de vistas, me gusta, guardados y repeticiones.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setStudioOpen(false);
                        onOpenStudio();
                      }}
                      className="mt-1 min-h-[40px] px-4 py-2 rounded-full bg-[#6366F1] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#4F46E5] transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Crear video</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    {studioMetrics.videos.map((mv) => {
                      const matchedVideo = videos.find((item) => item.id === mv.id);
                      const isStopped = mv.distributionStage === 'dead' || Boolean(mv.manuallyStopped);
                      const isBusy = studioToggleBusyId === mv.id;
                      const stageBadge = getStageBadge(mv.distributionStage);
                      return (
                        <div
                          key={mv.id}
                          className="p-3.5 sm:p-4 rounded-2xl bg-white border border-slate-200/80 shadow-[0_2px_10px_rgba(15,23,42,0.03)] flex items-center gap-3.5"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              if (matchedVideo) {
                                setStudioOpen(false);
                                onSelectVideo(matchedVideo);
                              }
                            }}
                            aria-label={`Abrir video ${mv.caption}`}
                            className="w-16 h-20 rounded-xl overflow-hidden bg-slate-100 border border-slate-200/70 shrink-0"
                          >
                            <video
                              src={mv.videoUrl}
                              muted
                              playsInline
                              preload="metadata"
                              className="w-full h-full object-cover"
                            />
                          </button>

                          <div className="flex-1 min-w-0 flex flex-col gap-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-sm sm:text-base font-bold text-slate-900 truncate">
                                {mv.caption || 'Sin descripción'}
                              </p>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleToggleStudioVideoVisibility(mv)}
                                title={stageBadge.label}
                                className={`min-h-[32px] px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors disabled:opacity-60 ${
                                  isStopped
                                    ? 'bg-indigo-50 text-[#5B5BF7] hover:bg-indigo-100'
                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                }`}
                              >
                                {isBusy
                                  ? 'Actualizando...'
                                  : isStopped
                                  ? 'Mostrar en feed'
                                  : 'Deja de mostrarlo'}
                              </button>
                            </div>

                            <div className="flex flex-wrap items-center gap-3.5 text-xs sm:text-sm font-mono font-semibold text-slate-600 tabular-nums">
                              <span className="inline-flex items-center gap-1.5">
                                <Eye className="w-4 h-4 text-[#0EA5E9]" aria-hidden="true" />
                                {formatStudioStat(mv.viewsCount)}
                              </span>
                              <span className="inline-flex items-center gap-1.5">
                                <Heart className="w-4 h-4 text-[#EC4899]" aria-hidden="true" />
                                {formatStudioStat(mv.likesCount)}
                              </span>
                              <span className="inline-flex items-center gap-1.5">
                                <Bookmark className="w-4 h-4 text-[#6366F1]" aria-hidden="true" />
                                {formatStudioStat(mv.savesCount)}
                              </span>
                              <span className="inline-flex items-center gap-1.5">
                                <Share2 className="w-4 h-4 text-[#F59E0B]" aria-hidden="true" />
                                {formatStudioStat((mv.sharesCount ?? 0) + (mv.downloadsCount ?? 0))}
                              </span>
                              <span className="inline-flex items-center gap-1.5">
                                <Repeat2 className="w-4 h-4 text-[#10B981]" aria-hidden="true" />
                                {formatStudioStat(mv.replaysCount ?? 0)}
                              </span>
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-sans font-bold ${stageBadge.cls}`}>
                                <Sparkles className="w-3 h-3" aria-hidden="true" />
                                {stageBadge.label} · {mv.engagementScore ?? 0} pts
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* PRINCIPALES PAÍSES */}
              <section aria-label="Principales países" className="flex flex-col gap-3">
                <div className="flex items-center gap-1.5">
                  <Globe className="w-4 h-4 text-[#0EA5E9]" aria-hidden="true" />
                  <h2 className="text-[11px] font-extrabold tracking-[0.08em] text-slate-500 uppercase">
                    PRINCIPALES PAÍSES
                  </h2>
                </div>

                <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-[0_2px_10px_rgba(15,23,42,0.03)] flex flex-col gap-4">
                  {topCountries.map((country) => (
                    <div key={country.code} className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-800">
                          <span aria-hidden="true">{country.flag}</span>
                          <span>{country.name}</span>
                        </span>
                        <span className="font-mono text-sm font-bold text-slate-700 tabular-nums">
                          {country.percent}%
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${Math.min(100, Math.max(0, country.percent))}%`,
                            backgroundColor: country.color,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </>
          ) : null}
        </main>
      </div>
    );
  }

  /* FULL-SCREEN FOLLOWERS / FOLLOWING LIST */
  if (followListMode) {
    return (
      <div className="flex-1 flex flex-col min-h-full bg-[#070916]">
        <header className="bg-[#070916] border-b border-[#44475A]/40 px-4 sm:px-6 lg:px-8 py-3.5 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setFollowListMode(null)}
            aria-label="Volver al perfil"
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#15182C] border border-[#44475A]/50 text-xs sm:text-sm font-semibold text-[#FFEFF2] hover:bg-[#1A1E34] transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Perfil</span>
          </button>
          <h1 className="font-[Instrument_Sans] text-lg sm:text-[22px] leading-tight font-bold text-[#FFEFF2] truncate">
            {followListMode === 'followers' ? 'Seguidores' : 'Siguiendo'} · @
            {profile?.handle || targetHandle}
          </h1>
        </header>

        <main className="flex-1 max-w-2xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col gap-3">
          {followListLoading ? (
            <div className="flex-1 flex items-center justify-center py-16 text-sm text-[#A8AAC0]">
              Cargando usuarios...
            </div>
          ) : followUsers.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 py-16">
              <Users className="w-9 h-9 text-[#A8AAC0]" aria-hidden="true" />
              <p className="font-[Plus_Jakarta_Sans] text-base font-bold text-[#FFEFF2]">
                {followListMode === 'followers'
                  ? 'Aún no tiene seguidores'
                  : 'Aún no sigue a ninguna cuenta'}
              </p>
              <p className="text-sm text-[#A8AAC0]">
                {followListMode === 'followers'
                  ? 'Cuando otros usuarios sigan este canal aparecerán aquí.'
                  : 'Los creadores que sigas aparecerán en esta lista.'}
              </p>
            </div>
          ) : (
            <div className="flex flex-col divide-y divide-[#44475A]/30 rounded-2xl bg-[#0F1224] border border-[#44475A]/40 overflow-hidden">
              {followUsers.map((item) => (
                <div
                  key={item.user.id}
                  className="px-4 py-3.5 flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setFollowListMode(null);
                      onOpenProfile(item.user.handle);
                    }}
                    className="flex items-center gap-3 min-w-0 text-left flex-1"
                  >
                    <div className="w-11 h-11 rounded-full bg-[#1A1E34] border border-[#44475A]/60 overflow-hidden flex items-center justify-center shrink-0">
                      {item.user.avatarUrl ? (
                        <img
                          src={item.user.avatarUrl}
                          alt={item.user.displayName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User className="w-5 h-5 text-[#A8AAC0]" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#FFEFF2] truncate flex items-center gap-1">
                        <span className="truncate">{item.user.displayName}</span>
                        {(item.user.isVerified || item.user.handle.toLowerCase() === 'viroklipz') && (
                          <VerifiedBadge size="xs" />
                        )}
                      </p>
                      <p className="text-xs text-[#A8AAC0] truncate">
                        @{item.user.handle} · {item.user.followersCount.toLocaleString('es-ES')}{' '}
                        seguidores
                      </p>
                    </div>
                  </button>

                  {currentUser?.id !== item.user.id && (
                    <button
                      type="button"
                      onClick={() => handleToggleFollowInList(item)}
                      className={`min-h-[36px] px-4 py-1.5 rounded-full text-xs font-semibold shrink-0 transition-colors ${
                        item.isFollowing
                          ? 'bg-[#15182C] border border-[#00F0B5] text-[#00F0B5]'
                          : 'bg-[#AB1C69] text-[#FFEFF2] hover:bg-[#FF6DAF] hover:text-[#4B002A]'
                      }`}
                    >
                      {item.isFollowing ? 'Siguiendo' : 'Seguir'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </main>
      </div>
    );
  }

  /* FULL-SCREEN QR PROFILE VIEW */
  if (qrOpen && profile) {
    return (
      <ProfileQrView
        profile={profile}
        onBack={() => setQrOpen(false)}
        onNotifyToast={onNotifyToast}
      />
    );
  }

  /* FULL-SCREEN PROFILE NOTIFICATIONS VIEW */
  if (notificationsOpen && currentUser && isSelf) {
    return (
      <ProfileNotificationsView
        notifications={notifications}
        unreadCount={unreadCount}
        onBack={() => setNotificationsOpen(false)}
        onNotificationsUpdated={(list, unread) => onNotificationsUpdated?.(list, unread)}
        onOpenProfile={onOpenProfile}
        onNotifyToast={onNotifyToast}
      />
    );
  }

  /* FULL-SCREEN WALLET ("MI SALDO") VIEW */
  if (walletOpen && currentUser && isSelf) {
    return (
      <WalletView
        currentUser={currentUser}
        onBack={() => setWalletOpen(false)}
        onUserUpdated={onUserUpdated}
        onNotifyToast={onNotifyToast}
        subscribeWs={subscribeWs}
      />
    );
  }

  /* FULL-SCREEN ADMIN & MODERATION PANEL */
  if (adminOpen && currentUser && isSelf) {
    return (
      <AdminModerationView
        onBack={() => setAdminOpen(false)}
        onUserUpdated={onUserUpdated}
        onNotifyToast={onNotifyToast}
        subscribeWs={subscribeWs}
      />
    );
  }

  /* FULL-SCREEN USER-TO-ADMIN SUPPORT VIEW */
  if (supportOpen && currentUser && isSelf) {
    return (
      <AdminSupportView
        currentUser={currentUser}
        onBack={() => setSupportOpen(false)}
        onNotifyToast={onNotifyToast}
        onUnreadCountChanged={setSupportUnreadCount}
        subscribeWs={subscribeWs}
      />
    );
  }

  /* FULL-SCREEN TERMS & CONDITIONS VIEW */
  if (termsOpen && isSelf) {
    return <TermsConditionsView backLabel="Menú" onBack={() => setTermsOpen(false)} />;
  }

  /* FULL-SCREEN LIGHT STUDIO EDIT PROFILE */
  if (editOpen && currentUser && isSelf) {
    const safeCoverIdx = coverList.length > 0 ? Math.min(editCoverIdx, coverList.length - 1) : 0;
    const activeCoverUrl = coverList[safeCoverIdx] || null;
    const cleanHandlePreview =
      editHandle.trim().replace(/^@/, '') || profile?.handle || currentUser.handle;
    const profileShareUrl = `${window.location.origin}/?u=${encodeURIComponent(cleanHandlePreview)}`;
    const bioWords = editBio.trim() ? editBio.trim().split(/\s+/) : [];
    const safeWordIdx = bioWords.length > 0 ? Math.min(selectedWordIdx, bioWords.length - 1) : 0;
    const activeBorderMeta =
      VIDEO_BORDER_SWATCHES.find(
        (b) => b.hex.toUpperCase() === (editVideoBorderColor || '').toUpperCase()
      ) || VIDEO_BORDER_SWATCHES[3];

    const applyBioColorSwatch = (hex: string) => {
      if (editBioStyle.mode === 'all') {
        setEditBioStyle((prev) => ({ ...prev, globalColor: hex }));
        return;
      }
      if (bioWords.length === 0) return;
      setEditBioStyle((prev) => ({
        ...prev,
        wordColors: {
          ...(prev.wordColors || {}),
          [String(safeWordIdx)]: hex,
        },
      }));
    };

    const appendBioTag = (tag: string) => {
      const base = editBio.trimEnd();
      const next = base ? `${base} · ${tag}` : tag;
      setEditBio(next.slice(0, 160));
    };

    return (
      <div className="flex-1 flex flex-col min-h-full bg-[#F5F7FB] text-slate-900">
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200/80 px-4 sm:px-6 py-3.5 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <button
            type="button"
            onClick={() => setEditOpen(false)}
            className="justify-self-start min-h-[38px] px-1 py-1 text-[15px] font-medium text-slate-700 hover:text-slate-900 transition-colors"
          >
            Volver
          </button>

          <h1 className="font-[Instrument_Sans] text-[17px] font-bold text-slate-900 text-center whitespace-nowrap">
            Editar perfil
          </h1>

          <button
            type="button"
            onClick={() => openCoverPicker(null)}
            className="justify-self-end min-h-[38px] px-1 py-1 text-[15px] font-semibold text-[#5B5BF7] hover:text-[#4F46E5] transition-colors whitespace-nowrap"
          >
            Agregar fondo
          </button>
        </header>

        <main className="flex-1 max-w-xl w-full mx-auto px-4 sm:px-6 pt-4 pb-16 flex flex-col gap-5">
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleAvatarSelected}
            className="hidden"
          />
          <input
            ref={coverInputRef}
            type="file"
            multiple={coverSlotTarget === null}
            accept="image/jpeg,image/png,image/webp"
            onChange={handleCoverSelected}
            className="hidden"
          />

          {/* Banner / Cover Card with Cambiar & Eliminar fondo pills */}
          <div className="relative w-full h-36 sm:h-44 rounded-2xl overflow-hidden bg-gradient-to-br from-[#0F172A] via-[#13182E] to-[#090D1D] border border-slate-200/80 shadow-[0_2px_10px_rgba(15,23,42,0.06)] flex items-center justify-center">
            {activeCoverUrl ? (
              <img
                src={activeCoverUrl}
                alt={`Portada ${safeCoverIdx + 1}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="flex flex-col items-center justify-center gap-1 opacity-75 select-none pointer-events-none">
                <BrandLogo />
                <span className="text-xs font-semibold text-white/60">
                  Portada de perfil
                </span>
              </div>
            )}

            <div className="absolute inset-0 bg-black/25 pointer-events-none" />

            <div className="relative z-10 flex items-center gap-3 px-3">
              <button
                type="button"
                onClick={() => openCoverPicker(coverList.length > 0 ? safeCoverIdx : null)}
                className="min-h-[40px] px-5 py-2 rounded-xl bg-black/65 backdrop-blur-sm border border-white/15 text-white text-xs sm:text-sm font-semibold hover:bg-black/80 transition-colors whitespace-nowrap"
              >
                Cambiar
              </button>
              <button
                type="button"
                disabled={coverList.length === 0}
                onClick={() => {
                  if (coverList.length > 0) {
                    void handleDeleteCover(safeCoverIdx);
                  }
                }}
                className="min-h-[40px] px-5 py-2 rounded-xl bg-black/65 backdrop-blur-sm border border-white/15 text-white text-xs sm:text-sm font-semibold hover:bg-rose-600/85 transition-colors disabled:opacity-45 whitespace-nowrap"
              >
                Eliminar fondo
              </button>
            </div>

            {coverList.length > 1 && (
              <div className="absolute bottom-2.5 inset-x-0 flex items-center justify-center gap-1.5 z-10">
                {coverList.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`Seleccionar fondo ${idx + 1}`}
                    onClick={() => setEditCoverIdx(idx)}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === safeCoverIdx ? 'w-5 bg-white' : 'w-1.5 bg-white/50'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Centered Avatar + Flag Badge + Cambiar foto button */}
          <div className="flex flex-col items-center gap-3 pt-1">
            <div className="relative">
              <div className="w-24 h-24 rounded-full bg-slate-900 border-4 border-white shadow-[0_6px_20px_rgba(15,23,42,0.12)] overflow-hidden flex items-center justify-center text-slate-300">
                {profile?.avatarUrl ? (
                  <img
                    src={profile.avatarUrl}
                    alt={profile.displayName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-9 h-9" aria-hidden="true" />
                )}
              </div>

              <button
                type="button"
                onClick={() => setFlagPickerOpen((prev) => !prev)}
                aria-label="Cambiar bandera del país"
                className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-white border-2 border-white shadow-md flex items-center justify-center text-lg leading-none hover:scale-105 transition-transform"
              >
                {editCountryFlag || '🌎'}
              </button>
            </div>

            {flagPickerOpen && (
              <div className="w-full p-3 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-wrap items-center justify-center gap-2">
                {COUNTRY_FLAGS.map((c) => (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => {
                      setEditCountryFlag(c.flag);
                      setFlagPickerOpen(false);
                    }}
                    className={`min-h-[36px] px-2.5 py-1 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                      editCountryFlag === c.flag
                        ? 'bg-indigo-50 border-[#5B5BF7] text-[#4F46E5]'
                        : 'bg-[#F3F4F8] border-transparent text-slate-700 hover:bg-slate-200/70'
                    }`}
                  >
                    <span className="text-base leading-none">{c.flag}</span>
                    <span>{c.name}</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setEditCountryFlag('');
                    setFlagPickerOpen(false);
                  }}
                  className="min-h-[36px] px-2.5 py-1 rounded-xl text-xs font-semibold bg-slate-100 text-slate-600 hover:bg-slate-200"
                >
                  Sin bandera
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2 rounded-xl bg-white border border-slate-200/90 shadow-[0_2px_8px_rgba(15,23,42,0.04)] text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
            >
              <Camera className="w-4 h-4 text-[#0284C7]" aria-hidden="true" />
              <span>Cambiar foto</span>
            </button>
          </div>

          {editError && (
            <div className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-xs sm:text-sm text-rose-700 font-medium">
              {editError}
            </div>
          )}

          <form onSubmit={handleSaveProfile} className="flex flex-col gap-5">
            {/* Identity & Profile URL Card */}
            <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-[0_2px_10px_rgba(15,23,42,0.03)] flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="edit-name" className="text-sm font-bold text-slate-800">
                  Nombre
                </label>
                <input
                  id="edit-name"
                  type="text"
                  required
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  className="w-full bg-[#F3F4F8] text-slate-900 rounded-xl px-4 py-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#6366F1]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="edit-handle" className="text-sm font-bold text-slate-800">
                  Nombre de usuario
                </label>
                <div className="w-full bg-[#F3F4F8] rounded-xl px-4 py-3 flex items-center gap-1.5 focus-within:ring-2 focus-within:ring-[#6366F1]">
                  <span className="text-sm font-semibold text-slate-400 select-none">@</span>
                  <input
                    id="edit-handle"
                    type="text"
                    required
                    value={editHandle}
                    onChange={(e) => setEditHandle(e.target.value.replace(/^@/, ''))}
                    className="w-full bg-transparent text-slate-900 text-sm font-medium focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2.5">
                <span className="text-sm font-bold text-slate-800 shrink-0">
                  URL del perfil
                </span>
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs sm:text-sm text-slate-500 truncate max-w-[190px] sm:max-w-[260px]">
                    {profileShareUrl}
                  </span>
                  <button
                    type="button"
                    aria-label="Copiar URL del perfil"
                    onClick={() => {
                      navigator.clipboard?.writeText(profileShareUrl).catch(() => {});
                      onNotifyToast('URL del perfil copiada.');
                    }}
                    className="w-8 h-8 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 flex items-center justify-center transition-colors shrink-0"
                  >
                    <Copy className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            {/* INFORMACIÓN BÁSICA */}
            <section className="flex flex-col gap-3">
              <h2 className="text-[11px] font-extrabold tracking-[0.08em] text-slate-500 uppercase px-1">
                INFORMACIÓN BÁSICA
              </h2>

              <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-[0_2px_10px_rgba(15,23,42,0.03)] flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="edit-bio" className="text-sm font-bold text-slate-800">
                      Biografía
                    </label>
                    <span className="font-mono text-xs font-medium text-slate-400 tabular-nums">
                      {editBio.length} / 160
                    </span>
                  </div>
                  <textarea
                    id="edit-bio"
                    rows={3}
                    maxLength={160}
                    value={editBio}
                    onChange={(e) => setEditBio(e.target.value)}
                    placeholder="Cuéntale a la comunidad qué creas..."
                    className="w-full bg-[#F3F4F8] text-slate-900 rounded-xl px-4 py-3 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#6366F1] resize-none"
                  />
                </div>

                {/* Live Bio Preview Box */}
                <div className="rounded-xl border border-slate-200/80 bg-[#F9FAFC] p-3.5 flex flex-col gap-1.5">
                  <span className="text-[11px] font-extrabold tracking-[0.06em] text-slate-500 uppercase">
                    VISTA PREVIA EN TU PERFIL
                  </span>
                  <p className="text-sm font-medium text-slate-900 leading-relaxed break-words">
                    {editBio.trim()
                      ? renderStyledBio(editBio, editBioStyle, false)
                      : 'Tu biografía aparecerá aquí...'}
                  </p>
                </div>

                {/* Color de la biografía */}
                <div className="flex flex-col gap-3 pt-1">
                  <div className="flex items-center gap-2">
                    <Palette className="w-4 h-4 text-[#6366F1]" aria-hidden="true" />
                    <span className="text-sm font-bold text-slate-800">
                      Color de la biografía
                    </span>
                  </div>

                  <div className="inline-flex p-1 rounded-xl bg-[#F3F4F8] border border-slate-200/70 w-fit">
                    <button
                      type="button"
                      onClick={() =>
                        setEditBioStyle((prev) => ({ ...prev, mode: 'all' }))
                      }
                      className={`min-h-[34px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                        editBioStyle.mode === 'all'
                          ? 'bg-white text-slate-900 shadow-sm font-bold'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      Todo el texto
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setEditBioStyle((prev) => ({ ...prev, mode: 'words' }))
                      }
                      className={`min-h-[34px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                        editBioStyle.mode === 'words'
                          ? 'bg-white text-slate-900 shadow-sm font-bold'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      Por palabras
                    </button>
                  </div>

                  {editBioStyle.mode === 'words' && (
                    <div className="rounded-xl border border-slate-200/80 bg-[#FAFBFD] p-3.5 flex flex-col gap-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-slate-600">
                          Toca una palabra para darle color:
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setEditBioStyle((prev) => ({
                              ...prev,
                              globalColor: null,
                              wordColors: {},
                            }))
                          }
                          className="text-xs font-bold text-[#EC266E] hover:underline shrink-0"
                        >
                          Restablecer
                        </button>
                      </div>

                      {bioWords.length === 0 ? (
                        <p className="text-xs text-slate-400">
                          Escribe tu biografía arriba para colorear palabras.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {bioWords.map((word, idx) => {
                            const assignedColor = editBioStyle.wordColors?.[String(idx)];
                            const isSelected = idx === safeWordIdx;
                            return (
                              <button
                                key={`${word}-${idx}`}
                                type="button"
                                onClick={() => setSelectedWordIdx(idx)}
                                style={{
                                  color: assignedColor || '#1E293B',
                                  borderColor: isSelected
                                    ? assignedColor || '#0284C7'
                                    : assignedColor || '#CBD5E1',
                                }}
                                className={`min-h-[32px] px-3 py-1 rounded-full bg-white text-xs font-bold transition-all ${
                                  isSelected ? 'border-2 shadow-sm' : 'border'
                                }`}
                              >
                                {word}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* 8 Color Swatches */}
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    {BIO_COLOR_SWATCHES.map((swatch) => {
                      const activeHex =
                        editBioStyle.mode === 'all'
                          ? editBioStyle.globalColor
                          : editBioStyle.wordColors?.[String(safeWordIdx)];
                      const isActive =
                        (activeHex || '').toUpperCase() === swatch.hex.toUpperCase();
                      return (
                        <button
                          key={swatch.hex}
                          type="button"
                          aria-label={`Color de biografía ${swatch.name}`}
                          onClick={() => applyBioColorSwatch(swatch.hex)}
                          style={{ backgroundColor: swatch.hex }}
                          className={`w-10 h-10 rounded-full border border-slate-200 transition-transform ${
                            isActive
                              ? 'ring-2 ring-offset-2 ring-[#6366F1] scale-105'
                              : 'hover:scale-105'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Quick Bio Tag Chips */}
                <div className="flex flex-wrap gap-2 pt-1">
                  {QUICK_BIO_TAGS.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => appendBioTag(tag)}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#F3F4F8] hover:bg-slate-200/80 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap"
                    >
                      + {tag}
                    </button>
                  ))}
                </div>

                {/* Borde de videos */}
                <div className="pt-4 border-t border-slate-100 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-800">
                      Borde de videos
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      {activeBorderMeta.name}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    {VIDEO_BORDER_SWATCHES.map((swatch) => {
                      const isActive =
                        (editVideoBorderColor || '').toUpperCase() === swatch.hex.toUpperCase();
                      return (
                        <button
                          key={swatch.hex}
                          type="button"
                          aria-label={`Borde ${swatch.name}`}
                          onClick={() => setEditVideoBorderColor(swatch.hex)}
                          style={{ backgroundColor: swatch.hex }}
                          className={`w-10 h-10 rounded-full border border-slate-300 transition-transform ${
                            isActive
                              ? 'ring-2 ring-offset-2 ring-[#6366F1] scale-105'
                              : 'hover:scale-105'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Enlace personal */}
                <div className="pt-2 flex flex-col gap-1.5">
                  <label htmlFor="edit-link" className="text-sm font-bold text-slate-800">
                    Enlace personal
                  </label>
                  <input
                    id="edit-link"
                    type="text"
                    value={editWebsiteUrl}
                    onChange={(e) => setEditWebsiteUrl(e.target.value)}
                    placeholder="https://viroklipz.vercel.app/"
                    className="w-full bg-[#F3F4F8] text-slate-900 placeholder:text-slate-400 rounded-xl px-4 py-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#6366F1]"
                  />
                </div>
              </div>
            </section>

            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[52px] py-3.5 px-6 rounded-2xl bg-[#EC266E] hover:bg-[#D81B60] text-white text-[15px] font-bold shadow-[0_6px_18px_rgba(236,38,110,0.28)] active:scale-[0.99] transition-all disabled:opacity-60"
            >
              {saving ? 'Guardando cambios...' : 'Guardar cambios'}
            </button>
          </form>
        </main>
      </div>
    );
  }

  /* FULL-SCREEN NON-FLOATING PROFILE HAMBURGER MENU */
  if (settingsOpen && currentUser && isSelf) {
    return (
      <div className="flex-1 flex flex-col min-h-full bg-[#070916]">
        <header className="bg-[#070916] border-b border-[#44475A]/40 px-4 sm:px-6 lg:px-8 py-3.5 flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setDeleteConfirmOpen(false);
              setSettingsOpen(false);
            }}
            aria-label="Volver al perfil"
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#15182C] border border-[#44475A]/50 text-xs sm:text-sm font-semibold text-[#FFEFF2] hover:bg-[#1A1E34] transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Perfil</span>
          </button>
          <h1 className="font-[Instrument_Sans] text-lg sm:text-[22px] leading-tight font-bold text-[#FFEFF2]">
            Menú de perfil
          </h1>
        </header>

        <main className="flex-1 max-w-2xl w-full mx-auto px-5 lg:px-8 py-6 sm:py-8 flex flex-col gap-3.5">
          <div className="p-4 rounded-2xl bg-[#0F1224] border border-[#44475A]/50 flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-full bg-[#1A1E34] border border-[#44475A] overflow-hidden flex items-center justify-center shrink-0">
              {profile?.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.displayName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-6 h-6 text-[#A8AAC0]" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <p className="font-[Plus_Jakarta_Sans] text-base font-bold text-[#FFEFF2] truncate">
                {profile?.displayName || currentUser.displayName}
              </p>
              <p className="text-xs text-[#A8AAC0] truncate">
                @{profile?.handle || currentUser.handle}
                {currentUser.email ? ` · ${currentUser.email}` : ''}
              </p>
            </div>
          </div>

          {/* Mi saldo (directamente debajo de la tarjeta del usuario) */}
          <button
            type="button"
            onClick={() => setWalletOpen(true)}
            className="min-h-[54px] w-full px-5 py-3.5 rounded-2xl bg-[#0F1224] border border-[#00F0B5]/35 text-[#FFEFF2] text-sm font-semibold flex items-center justify-between gap-3 hover:bg-[#1A1E34] transition-colors text-left"
          >
            <span className="flex items-center gap-3 min-w-0">
              <Wallet className="w-5 h-5 text-[#00F0B5] shrink-0" aria-hidden="true" />
              <span>Mi saldo</span>
            </span>
            <span className="flex items-center gap-2 shrink-0">
              <span className="px-2.5 py-0.5 rounded-full bg-[#15182C] border border-[#00F0B5]/40 font-mono text-xs font-bold text-[#00F0B5] tabular-nums">
                ${((currentUser.walletBalanceUsd ?? 0) + (currentUser.donationBalanceUsd ?? 0)).toFixed(2)} USD
              </span>
              <ChevronRight className="w-4 h-4 text-[#A8AAC0]" aria-hidden="true" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSettingsOpen(false);
              openEditModal();
            }}
            className="min-h-[52px] w-full px-5 py-3.5 rounded-2xl bg-[#0F1224] border border-[#44475A]/50 text-[#FFEFF2] text-sm font-semibold flex items-center justify-between gap-3 hover:bg-[#1A1E34] transition-colors text-left"
          >
            <span className="flex items-center gap-3">
              <Edit3 className="w-5 h-5 text-[#00F0B5] shrink-0" aria-hidden="true" />
              <span>Editar perfil</span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#A8AAC0]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => {
              setSettingsOpen(false);
              setQrOpen(true);
            }}
            className="min-h-[52px] w-full px-5 py-3.5 rounded-2xl bg-[#0F1224] border border-[#44475A]/50 text-[#FFEFF2] text-sm font-semibold flex items-center justify-between gap-3 hover:bg-[#1A1E34] transition-colors text-left"
          >
            <span className="flex items-center gap-3">
              <QrCode className="w-5 h-5 text-[#00F0B5] shrink-0" aria-hidden="true" />
              <span>Compartir perfil</span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#A8AAC0]" aria-hidden="true" />
          </button>

          {/* Verificación de correo electrónico */}
          <div className="p-4 rounded-2xl bg-[#0F1224] border border-[#44475A]/50 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2.5 text-sm font-semibold text-[#FFEFF2]">
                <MailCheck className="w-5 h-5 text-[#00F0B5] shrink-0" aria-hidden="true" />
                <span>Verificación de correo</span>
              </span>
              {currentUser.emailVerified ? (
                <span className="px-2.5 py-0.5 rounded-full bg-[#00F0B5]/20 border border-[#00F0B5]/45 text-[11px] font-bold text-[#00F0B5] inline-flex items-center gap-1">
                  <Check className="w-3 h-3" aria-hidden="true" />
                  <span>Verificado</span>
                </span>
              ) : (
                <button
                  type="button"
                  disabled={verifyBusy}
                  onClick={async () => {
                    if (verifyBusy) return;
                    setVerifyBusy(true);
                    try {
                      const res = await api.requestEmailVerification();
                      if (res.alreadyVerified) {
                        onUserUpdated({ ...currentUser, emailVerified: true });
                        onNotifyToast('Tu correo ya está verificado.');
                      } else {
                        setVerifyStepSent(true);
                        onNotifyToast('Código de verificación enviado a tu correo.');
                      }
                    } catch (err) {
                      onNotifyToast(
                        err instanceof Error ? err.message : 'No se pudo enviar el código.'
                      );
                    } finally {
                      setVerifyBusy(false);
                    }
                  }}
                  className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-[#00F0B5] text-[#052E24] text-xs font-extrabold disabled:opacity-60"
                >
                  {verifyBusy ? 'Enviando...' : verifyStepSent ? 'Reenviar código' : 'Verificar correo'}
                </button>
              )}
            </div>

            {!currentUser.emailVerified && verifyStepSent && (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={verifyCodeInput}
                  onChange={(e) => setVerifyCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Código de 6 dígitos"
                  aria-label="Código de verificación de correo"
                  className="flex-1 bg-[#15182C] text-[#FFEFF2] font-mono tracking-widest border border-[#44475A]/60 rounded-xl px-3 py-2 text-xs focus:outline-none"
                />
                <button
                  type="button"
                  disabled={verifyBusy || verifyCodeInput.length < 6}
                  onClick={async () => {
                    setVerifyBusy(true);
                    try {
                      const res = await api.confirmEmailVerification(verifyCodeInput);
                      onUserUpdated(res.user);
                      setVerifyStepSent(false);
                      setVerifyCodeInput('');
                      onNotifyToast('¡Correo electrónico verificado!');
                    } catch (err) {
                      onNotifyToast(
                        err instanceof Error ? err.message : 'Código incorrecto o expirado.'
                      );
                    } finally {
                      setVerifyBusy(false);
                    }
                  }}
                  className="min-h-[38px] px-4 py-2 rounded-xl bg-[#00F0B5] text-[#052E24] text-xs font-extrabold disabled:opacity-50"
                >
                  Confirmar
                </button>
              </div>
            )}
          </div>

          {/* Cambiar contraseña */}
          <div className="rounded-2xl bg-[#0F1224] border border-[#44475A]/50 overflow-hidden">
            <button
              type="button"
              onClick={() => setPasswordPanelOpen((v) => !v)}
              className="min-h-[52px] w-full px-5 py-3.5 text-[#FFEFF2] text-sm font-semibold flex items-center justify-between gap-3 hover:bg-[#1A1E34] transition-colors text-left"
            >
              <span className="flex items-center gap-3">
                <KeyRound className="w-5 h-5 text-[#00F0B5] shrink-0" aria-hidden="true" />
                <span>Cambiar contraseña</span>
              </span>
              <ChevronRight
                className={`w-4 h-4 text-[#A8AAC0] transition-transform ${
                  passwordPanelOpen ? 'rotate-90' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {passwordPanelOpen && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (passwordBusy) return;
                  if (newPasswordInput.length < 8) {
                    onNotifyToast('La nueva contraseña debe tener al menos 8 caracteres.');
                    return;
                  }
                  setPasswordBusy(true);
                  try {
                    const res = await api.changePassword({
                      currentPassword: curPasswordInput,
                      newPassword: newPasswordInput,
                    });
                    if (res.token) {
                      setAuthToken(res.token);
                    }
                    setCurPasswordInput('');
                    setNewPasswordInput('');
                    setPasswordPanelOpen(false);
                    onNotifyToast('Contraseña actualizada y sesión protegida.');
                  } catch (err) {
                    onNotifyToast(
                      err instanceof Error ? err.message : 'No se pudo cambiar la contraseña.'
                    );
                  } finally {
                    setPasswordBusy(false);
                  }
                }}
                className="px-5 pb-4 pt-1 flex flex-col gap-2.5 border-t border-[#44475A]/30"
              >
                <input
                  type="password"
                  required
                  value={curPasswordInput}
                  onChange={(e) => setCurPasswordInput(e.target.value)}
                  placeholder="Contraseña actual"
                  className="w-full bg-[#15182C] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/60 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPasswordInput}
                  onChange={(e) => setNewPasswordInput(e.target.value)}
                  placeholder="Nueva contraseña (mín. 8 caracteres)"
                  className="w-full bg-[#15182C] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/60 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={passwordBusy}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-[#00F0B5] text-[#052E24] text-xs font-extrabold disabled:opacity-60"
                >
                  {passwordBusy ? 'Guardando...' : 'Actualizar contraseña'}
                </button>
              </form>
            )}
          </div>

          {/* Certificado Digital Individual de Cuenta */}
          <div className="rounded-2xl bg-[#0F1224] border border-[#00F0B5]/35 overflow-hidden">
            <button
              type="button"
              onClick={async () => {
                const next = !certPanelOpen;
                setCertPanelOpen(next);
                if (next && !userCert && !certLoading) {
                  setCertLoading(true);
                  try {
                    const res = await api.getMyCertificate();
                    setUserCert(res.certificate);
                  } catch (err) {
                    onNotifyToast(
                      err instanceof Error
                        ? err.message
                        : 'No se pudo cargar el certificado.'
                    );
                  } finally {
                    setCertLoading(false);
                  }
                }
              }}
              className="min-h-[52px] w-full px-5 py-3.5 text-[#FFEFF2] text-sm font-semibold flex items-center justify-between gap-3 hover:bg-[#1A1E34] transition-colors text-left"
            >
              <span className="flex items-center gap-3 min-w-0">
                <ShieldCheck className="w-5 h-5 text-[#00F0B5] shrink-0" aria-hidden="true" />
                <span className="truncate">Certificado digital individual</span>
              </span>
              <span className="flex items-center gap-2 shrink-0">
                <span className="px-2 py-0.5 rounded-full bg-[#00F0B5]/15 border border-[#00F0B5]/40 text-[10px] font-bold text-[#00F0B5]">
                  ECDSA P-256
                </span>
                <ChevronRight
                  className={`w-4 h-4 text-[#A8AAC0] transition-transform ${
                    certPanelOpen ? 'rotate-90' : ''
                  }`}
                  aria-hidden="true"
                />
              </span>
            </button>

            {certPanelOpen && (
              <div className="px-5 pb-4 pt-3 border-t border-[#44475A]/30 flex flex-col gap-3">
                {certLoading ? (
                  <p className="text-xs text-[#A8AAC0]">Verificando certificados criptográficos...</p>
                ) : userCert ? (
                  <>
                    <div className="p-3 rounded-xl bg-[#15182C] border border-[#44475A]/50 flex flex-col gap-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#A8AAC0]">Titular individual</span>
                        <span className="font-semibold text-[#FFEFF2] truncate">
                          {userCert.email}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#A8AAC0]">Estado de firma</span>
                        <span className="font-bold text-[#00F0B5] inline-flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {userCert.signatureValid ? 'Válido · X.509 + ECDSA' : 'Verificando'}
                          </span>
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#A8AAC0]">N.º de serie</span>
                        <span className="font-mono text-[11px] text-[#E2E4FC] truncate">
                          {userCert.serialNumber}
                        </span>
                      </div>
                      <div className="flex flex-col gap-0.5 pt-1 border-t border-[#44475A]/30">
                        <span className="text-[10px] uppercase tracking-wide text-[#A8AAC0]">
                          Huella SHA-256 del certificado
                        </span>
                        <span className="font-mono text-[10px] text-[#00F0B5] break-all">
                          {userCert.fingerprintSha256}
                        </span>
                      </div>
                      <div className="flex flex-col gap-0.5 pt-1 border-t border-[#44475A]/30">
                        <span className="text-[10px] uppercase tracking-wide text-[#A8AAC0]">
                          Huella TLS / SSL del servidor
                        </span>
                        <span className="font-mono text-[10px] text-[#A8AAC0] break-all">
                          {userCert.tlsFingerprintSha256}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const blob = new Blob([JSON.stringify(userCert, null, 2)], {
                            type: 'application/json',
                          });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `viroklipz-cert-${userCert.handle}.json`;
                          a.click();
                          URL.revokeObjectURL(url);
                          onNotifyToast('Certificado digital descargado.');
                        }}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#00F0B5] text-[#052E24] text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Descargar certificado</span>
                      </button>
                      <button
                        type="button"
                        disabled={certRotating}
                        onClick={async () => {
                          if (certRotating) return;
                          setCertRotating(true);
                          try {
                            const res = await api.rotateMyCertificate();
                            setAuthToken(res.token);
                            onUserUpdated(res.user);
                            setUserCert(res.certificate);
                            onNotifyToast('Certificado renovado y sesiones anteriores cerradas.');
                          } catch (err) {
                            onNotifyToast(
                              err instanceof Error
                                ? err.message
                                : 'No se pudo renovar el certificado.'
                            );
                          } finally {
                            setCertRotating(false);
                          }
                        }}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#15182C] border border-[#44475A]/60 text-[#FFEFF2] text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#1A1E34] disabled:opacity-60"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${certRotating ? 'animate-spin' : ''}`}
                          aria-hidden="true"
                        />
                        <span>{certRotating ? 'Renovando...' : 'Renovar certificado'}</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-[#A8AAC0]">
                    No se pudo verificar el certificado en este momento.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Panel de Moderación y Producción */}
          <button
            type="button"
            onClick={() => setAdminOpen(true)}
            className="min-h-[52px] w-full px-5 py-3.5 rounded-2xl bg-[#0F1224] border border-[#44475A]/50 text-[#FFEFF2] text-sm font-semibold flex items-center justify-between gap-3 hover:bg-[#1A1E34] transition-colors text-left"
          >
            <span className="flex items-center gap-3">
              <ShieldCheck className="w-5 h-5 text-[#00F0B5] shrink-0" aria-hidden="true" />
              <span>Moderación y Producción</span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#A8AAC0]" aria-hidden="true" />
          </button>

          {/* Términos de uso y privacidad */}
          <button
            type="button"
            onClick={() => setTermsOpen(true)}
            className="min-h-[52px] w-full px-5 py-3.5 rounded-2xl bg-[#0F1224] border border-[#44475A]/50 text-[#FFEFF2] text-sm font-semibold flex items-center justify-between gap-3 hover:bg-[#1A1E34] transition-colors text-left"
          >
            <span className="flex items-center gap-3">
              <FileText className="w-5 h-5 text-[#00F0B5] shrink-0" aria-hidden="true" />
              <span>Términos de uso y privacidad</span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#A8AAC0]" aria-hidden="true" />
          </button>

          {/* Administración (comunicación directa con los administradores de ViroKlipz) */}
          <button
            type="button"
            onClick={() => setSupportOpen(true)}
            className="min-h-[54px] w-full px-5 py-3.5 rounded-2xl bg-[#0F1224] border border-[#00F0B5]/35 text-[#FFEFF2] text-sm font-semibold flex items-center justify-between gap-3 hover:bg-[#1A1E34] transition-colors text-left"
          >
            <span className="flex items-center gap-3 min-w-0">
              <Headset className="w-5 h-5 text-[#00F0B5] shrink-0" aria-hidden="true" />
              <span className="flex flex-col leading-tight min-w-0">
                <span>Administración</span>
                <span className="text-[11px] font-normal text-[#A8AAC0] truncate">
                  Comunícate con los administradores de ViroKlipz
                </span>
              </span>
            </span>
            <span className="flex items-center gap-2 shrink-0">
              {supportUnreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-[#00F0B5] text-[#052E24] text-[10px] font-extrabold">
                  {supportUnreadCount}
                </span>
              )}
              <ChevronRight className="w-4 h-4 text-[#A8AAC0]" aria-hidden="true" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSettingsOpen(false);
              onLogout();
            }}
            className="min-h-[52px] w-full px-5 py-3.5 rounded-2xl bg-[#15182C] border border-[#44475A]/50 text-[#FFEFF2] text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#1A1E34] transition-colors mt-1"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>Cerrar sesión</span>
          </button>

          {/* Eliminar cuenta with inline confirmation */}
          {!deleteConfirmOpen ? (
            <button
              type="button"
              onClick={() => setDeleteConfirmOpen(true)}
              className="min-h-[52px] w-full px-5 py-3.5 rounded-2xl bg-[#A70138] text-[#FFEFEF] text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#F74B6D] transition-colors"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              <span>Eliminar cuenta</span>
            </button>
          ) : (
            <div className="p-4 rounded-2xl bg-[#A70138]/25 border border-[#FF6E84] flex flex-col gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-[#FF6E84] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="flex flex-col gap-1">
                  <p className="text-sm font-bold text-[#FFEFF2]">
                    ¿Eliminar tu cuenta permanentemente?
                  </p>
                  <p className="text-xs text-[#E2E4FC]">
                    Se borrarán tu perfil, videos subidos, comentarios, seguidores y mensajes. Esta acción no se puede deshacer.
                  </p>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  disabled={deletingAccount}
                  onClick={handleDeleteAccount}
                  className="min-h-[44px] flex-1 px-4 py-2 rounded-xl bg-[#A70138] text-[#FFEFEF] text-xs font-bold hover:bg-[#F74B6D] disabled:opacity-60"
                >
                  {deletingAccount ? 'Eliminando...' : 'Sí, eliminar mi cuenta'}
                </button>
                <button
                  type="button"
                  disabled={deletingAccount}
                  onClick={() => setDeleteConfirmOpen(false)}
                  className="min-h-[44px] sm:w-32 px-4 py-2 rounded-xl bg-[#15182C] border border-[#44475A] text-xs font-semibold text-[#FFEFF2]"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </main>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-full bg-[#070916]">
      <input
        ref={avatarInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleAvatarSelected}
        className="hidden"
      />
      <input
        ref={coverInputRef}
        type="file"
        multiple={coverSlotTarget === null}
        accept="image/jpeg,image/png,image/webp"
        onChange={handleCoverSelected}
        className="hidden"
      />

      {/* Top Header: Edit Pencil (Left) + @handle | QR + Add Friend + Hamburger (Right) */}
      <header className="bg-[#070916] px-4 sm:px-6 lg:px-8 pt-3.5 pb-2 flex items-center justify-between gap-3 max-w-5xl w-full mx-auto">
        <div className="flex items-center gap-2.5 min-w-0">
          {isSelf ? (
            <button
              type="button"
              onClick={openEditModal}
              aria-label="Editar perfil"
              className="w-10 h-10 rounded-xl bg-[#15182C] border border-[#44475A]/50 text-[#FFEFF2] flex items-center justify-center hover:bg-[#1A1E34] shrink-0"
            >
              <Edit3 className="w-4 h-4" aria-hidden="true" />
            </button>
          ) : (
            currentUser && (
              <button
                type="button"
                onClick={onBackToSelf}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#15182C] border border-[#44475A]/50 text-xs font-semibold text-[#00F0B5] hover:bg-[#1A1E34] shrink-0"
              >
                Mi perfil
              </button>
            )
          )}

          <span className="font-[Instrument_Sans] text-base sm:text-xl font-bold text-[#FFEFF2] truncate inline-flex items-center gap-1.5 min-w-0">
            <span className="truncate">@{profile?.handle || targetHandle}</span>
            {(profile?.isVerified ||
              (profile?.handle || targetHandle).toLowerCase() === 'viroklipz') && (
              <VerifiedBadge size="sm" />
            )}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (profile) {
                setQrOpen(true);
              } else {
                handleShareProfile();
              }
            }}
            aria-label="Código QR del perfil"
            className="w-10 h-10 rounded-xl bg-[#15182C] border border-[#44475A]/50 text-[#FFEFF2] flex items-center justify-center hover:bg-[#1A1E34]"
          >
            <QrCode className="w-4 h-4" aria-hidden="true" />
          </button>

          {isSelf ? (
            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              aria-label="Notificaciones"
              className="relative w-10 h-10 rounded-xl bg-[#15182C] border border-[#44475A]/50 text-[#FFEFF2] flex items-center justify-center hover:bg-[#1A1E34]"
            >
              <Bell className="w-4 h-4" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF2E93] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleToggleFollow}
              aria-label={isFollowing ? 'Siguiendo' : 'Seguir'}
              className="w-10 h-10 rounded-xl bg-[#15182C] border border-[#44475A]/50 text-[#FFEFF2] flex items-center justify-center hover:bg-[#1A1E34]"
            >
              <UserPlus className="w-4 h-4" aria-hidden="true" />
            </button>
          )}

          {isSelf && (
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Menú del perfil"
              className="w-10 h-10 rounded-xl bg-[#15182C] border border-[#44475A]/50 text-[#FFEFF2] flex items-center justify-center hover:bg-[#1A1E34]"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-2 pb-8 flex flex-col gap-5">
        {/* Banner Card + Overlapping Round Avatar + Interactive Stats Row */}
        <section className="flex flex-col">
          {/* Cover Banner Carousel (up to 3 images sliding right-to-left) */}
          <div
            onTouchStart={(e) => {
              coverTouchStartX.current = e.touches[0].clientX;
            }}
            onTouchEnd={(e) => {
              if (coverTouchStartX.current === null || coverList.length <= 1) return;
              const diff = e.changedTouches[0].clientX - coverTouchStartX.current;
              coverTouchStartX.current = null;
              if (diff < -35) {
                setCoverNoAnim(false);
                setCoverTrackIdx((prev) => (prev >= coverList.length ? 1 : prev + 1));
              } else if (diff > 35) {
                setCoverNoAnim(false);
                setCoverTrackIdx((prev) => (prev <= 0 ? coverList.length - 1 : prev - 1));
              }
            }}
            className="video-stage-dark relative w-full h-36 sm:h-48 lg:h-52 rounded-2xl overflow-hidden bg-gradient-to-br from-[#1A1E34] via-[#0F1224] to-[#0A0D1D] border border-[#44475A]/40 flex items-center justify-center"
          >
            {coverSlides.length > 0 ? (
              <div
                onTransitionEnd={handleCoverTransitionEnd}
                className={`w-full h-full flex ${
                  coverNoAnim ? 'transition-none' : 'transition-transform duration-700 ease-in-out'
                }`}
                style={{
                  transform: `translateX(-${Math.min(coverTrackIdx, coverSlides.length - 1) * 100}%)`,
                }}
              >
                {coverSlides.map((url, idx) => (
                  <img
                    key={`${url}-${idx}`}
                    src={url}
                    alt={`Portada ${(idx % coverList.length) + 1} de @${profile?.handle || targetHandle}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full shrink-0 object-cover"
                  />
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center gap-1 opacity-90 select-none pointer-events-none">
                <BrandLogo />
                <span className="font-[Instrument_Sans] text-2xl sm:text-3xl font-bold tracking-tight text-[#FFEFF2]/25">
                  @{profile?.handle || targetHandle}
                </span>
              </div>
            )}

            <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#070916]/70 to-transparent pointer-events-none" />

            <div
              className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-[#070916]/75 border border-[#44475A]/40 flex items-center gap-1.5"
              aria-label="Indicador de portadas"
            >
              {(coverList.length > 0 ? coverList : ['empty-0', 'empty-1']).map((_, idx) => {
                const isActive = coverList.length > 0 ? idx === activeCoverDot : idx === 0;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={coverList.length <= 1}
                    aria-label={`Ver portada ${idx + 1}`}
                    onClick={() => {
                      if (coverList.length > 1) {
                        setCoverNoAnim(false);
                        setCoverTrackIdx(idx);
                      }
                    }}
                    className={`h-1.5 rounded-full transition-all ${
                      isActive ? 'w-3.5 bg-[#FFEFF2]' : 'w-1.5 bg-[#A8AAC0]/70'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {/* Overlapping Avatar (Left) + Interactive Horizontal Stats (Right) */}
          <div className="flex items-end justify-between gap-3 px-1 sm:px-3">
            <div className="relative -mt-11 sm:-mt-14 shrink-0">
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-[#1A1E34] border-4 border-[#070916] overflow-hidden flex items-center justify-center text-[#A8AAC0] shadow-lg">
                {profile?.avatarUrl ? (
                  <img
                    src={profile.avatarUrl}
                    alt={profile.displayName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-10 h-10" aria-hidden="true" />
                )}
              </div>

              {profile?.countryFlag && (
                <span
                  aria-label="País del creador"
                  className="absolute bottom-0.5 left-0.5 w-7 h-7 rounded-full bg-[#070916] border-2 border-[#070916] flex items-center justify-center text-base leading-none shadow-md pointer-events-none"
                >
                  {profile.countryFlag}
                </span>
              )}

              {isSelf && (
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  aria-label="Cambiar foto de perfil"
                  className="absolute bottom-0.5 right-0.5 w-7 h-7 rounded-full bg-[#AB1C69] text-[#FFEFF2] border-2 border-[#070916] flex items-center justify-center hover:bg-[#FF6DAF] hover:text-[#4B002A]"
                >
                  <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="flex-1 grid grid-cols-3 gap-1 sm:gap-2 pt-2.5 pb-1 max-w-md">
              <button
                type="button"
                onClick={handleJumpToLikes}
                className="flex flex-col items-center text-center rounded-xl py-1 px-1 hover:bg-[#15182C] transition-colors"
              >
                <span className="font-mono text-base sm:text-lg font-bold text-[#FFEFF2] tabular-nums">
                  {(profile?.likesReceivedCount ?? 0).toLocaleString('es-ES')}
                </span>
                <span className="text-[11px] sm:text-xs text-[#A8AAC0]">Me gusta</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenFollowList('followers')}
                className="flex flex-col items-center text-center rounded-xl py-1 px-1 hover:bg-[#15182C] transition-colors"
              >
                <span className="font-mono text-base sm:text-lg font-bold text-[#FFEFF2] tabular-nums">
                  {(profile?.followersCount ?? 0).toLocaleString('es-ES')}
                </span>
                <span className="text-[11px] sm:text-xs text-[#A8AAC0]">Seguidores</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenFollowList('following')}
                className="flex flex-col items-center text-center rounded-xl py-1 px-1 hover:bg-[#15182C] transition-colors"
              >
                <span className="font-mono text-base sm:text-lg font-bold text-[#FFEFF2] tabular-nums">
                  {(profile?.followingCount ?? 0).toLocaleString('es-ES')}
                </span>
                <span className="text-[11px] sm:text-xs text-[#A8AAC0]">Siguiendo</span>
              </button>
            </div>
          </div>

          {/* Creator Name + Verified + Lv Badge + @handle + Bio + Link */}
          <div className="flex flex-col gap-1.5 px-1 sm:px-3 pt-3">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-[Instrument_Sans] text-xl sm:text-2xl font-bold text-[#FFEFF2] tracking-tight">
                {profile?.displayName || 'Nuevo creador'}
              </h1>
              {(profile?.isVerified || profile?.handle.toLowerCase() === 'viroklipz') && (
                <VerifiedBadge size="md" />
              )}
              <button
                type="button"
                onClick={() => setLevelModalOpen(true)}
                aria-label={`Nivel LIVE ${liveLevelProgress.level} de ${MAX_LIVE_LEVEL}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#15182C] border border-[#00F0B5]/50 text-[11px] font-bold text-[#FFEFF2] hover:bg-[#1A1E34] transition-colors"
              >
                <Trophy className="w-3 h-3 text-[#00F0B5]" aria-hidden="true" />
                <span>Lv. {liveLevelProgress.level}</span>
              </button>
            </div>

            <span className="text-xs sm:text-sm text-[#A8AAC0]">
              @{profile?.handle || targetHandle}
            </span>

            <p className="text-sm text-[#E2E4FC] max-w-prose pt-1 break-words">
              {profile?.bio
                ? renderStyledBio(profile.bio, profile.bioStyle, true)
                : 'Añade una biografía para presentar tu canal.'}
            </p>

            {profile?.websiteUrl && (
              <a
                href={
                  profile.websiteUrl.startsWith('http')
                    ? profile.websiteUrl
                    : `https://${profile.websiteUrl}`
                }
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#00F0B5] hover:underline w-fit pt-0.5"
              >
                <Link2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{profile.websiteUrl}</span>
              </a>
            )}
          </div>

          {/* Compact Viroklipz Studio Button / Follow Button */}
          <div className="px-1 sm:px-3 pt-3.5">
            {isSelf ? (
              <button
                type="button"
                onClick={handleOpenStudioMetrics}
                className="w-fit min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#15182C] border border-[#44475A]/60 text-[#FFEFF2] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#1A1E34] transition-colors"
              >
                <Star className="w-3.5 h-3.5 text-[#00F0B5] fill-current" aria-hidden="true" />
                <span>Viroklipz Studio</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleToggleFollow}
                className={`w-fit min-h-[40px] px-6 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                  isFollowing
                    ? 'bg-[#15182C] text-[#00F0B5] border border-[#00F0B5]'
                    : 'bg-[#AB1C69] text-[#FFEFF2] hover:bg-[#FF6DAF] hover:text-[#4B002A]'
                }`}
              >
                <span>{isFollowing ? 'Siguiendo' : 'Seguir'}</span>
              </button>
            )}
          </div>

          {/* Highlights / Moments Row (+ Nuevo + Recent Video Circles) */}
          {(isSelf || videos.length > 0) && (
            <div className="px-1 sm:px-3 pt-4 flex items-start gap-4 overflow-x-auto pb-1">
              {isSelf && (
                <button
                  type="button"
                  onClick={onOpenStudio}
                  className="flex flex-col items-center gap-1.5 shrink-0 w-[68px]"
                >
                  <span className="w-16 h-16 rounded-full border-2 border-dashed border-[#44475A] bg-[#0F1224] flex items-center justify-center text-[#A8AAC0] hover:border-[#00F0B5] hover:text-[#00F0B5] transition-colors">
                    <Plus className="w-6 h-6" aria-hidden="true" />
                  </span>
                  <span className="text-[11px] font-medium text-[#E2E4FC] truncate max-w-[68px]">
                    + Nuevo
                  </span>
                </button>
              )}

              {videos.slice(0, 6).map((v) => (
                <button
                  key={`moment-${v.id}`}
                  type="button"
                  onClick={() => onSelectVideo(v)}
                  className="flex flex-col items-center gap-1.5 shrink-0 w-[68px]"
                >
                  <span className="w-16 h-16 rounded-full p-[2.5px] bg-gradient-to-tr from-[#00F0B5] to-[#FF2E93] flex items-center justify-center">
                    <span className="w-full h-full rounded-full bg-[#070916] p-[2px] overflow-hidden flex items-center justify-center">
                      <video
                        src={v.videoUrl}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full rounded-full object-cover"
                      />
                    </span>
                  </span>
                  <span className="text-[11px] font-medium text-[#E2E4FC] truncate max-w-[68px]">
                    {v.caption || 'Momento'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Preserved Profile Tabs: Videos | Me gusta | Guardados | Descargas */}
        <section ref={tabsSectionRef} className="flex-1 flex flex-col gap-4">
          <div
            role="tablist"
            aria-label="Secciones de perfil"
            className="grid grid-cols-4 lg:flex lg:gap-8 border-b border-[#44475A]/40"
          >
            <button
              role="tab"
              aria-selected={activeTab === 'videos'}
              type="button"
              onClick={() => setActiveTab('videos')}
              className={`pb-3 flex items-center justify-center gap-1.5 text-xs lg:text-sm font-semibold transition-colors ${
                activeTab === 'videos'
                  ? 'text-[#FFEFF2] border-b-2 border-[#FF2E93]'
                  : 'text-[#A8AAC0] hover:text-[#FFEFF2]'
              }`}
            >
              <LayoutGrid className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Videos</span>
            </button>
            <button
              role="tab"
              aria-selected={activeTab === 'likes'}
              type="button"
              onClick={() => setActiveTab('likes')}
              className={`pb-3 flex items-center justify-center gap-1.5 text-xs lg:text-sm font-semibold transition-colors ${
                activeTab === 'likes'
                  ? 'text-[#FFEFF2] border-b-2 border-[#FF2E93]'
                  : 'text-[#A8AAC0] hover:text-[#FFEFF2]'
              }`}
            >
              <Heart className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Me gusta</span>
            </button>
            <button
              role="tab"
              aria-selected={activeTab === 'saved'}
              type="button"
              onClick={() => setActiveTab('saved')}
              className={`pb-3 flex items-center justify-center gap-1.5 text-xs lg:text-sm font-semibold transition-colors ${
                activeTab === 'saved'
                  ? 'text-[#FFEFF2] border-b-2 border-[#00F0B5]'
                  : 'text-[#A8AAC0] hover:text-[#FFEFF2]'
              }`}
            >
              <Bookmark className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Guardados</span>
            </button>
            <button
              role="tab"
              aria-selected={activeTab === 'downloads'}
              type="button"
              onClick={() => setActiveTab('downloads')}
              className={`pb-3 flex items-center justify-center gap-1.5 text-xs lg:text-sm font-semibold transition-colors ${
                activeTab === 'downloads'
                  ? 'text-[#FFEFF2] border-b-2 border-[#FF2E93]'
                  : 'text-[#A8AAC0] hover:text-[#FFEFF2]'
              }`}
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Descargas</span>
            </button>
          </div>

          {loading ? (
            <div className="flex-1 flex items-center justify-center py-12 text-sm text-[#A8AAC0]">
              Cargando clips...
            </div>
          ) : displayedList.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 py-12">
              <Clapperboard className="w-9 h-9 text-[#A8AAC0]" aria-hidden="true" />
              <span className="font-[Plus_Jakarta_Sans] text-base font-bold text-[#FFEFF2]">
                {activeTab === 'videos'
                  ? 'Sin videos publicados'
                  : activeTab === 'likes'
                  ? 'Sin me gusta todavía'
                  : activeTab === 'saved'
                  ? 'Sin videos guardados'
                  : 'Sin descargas guardadas'}
              </span>
              <span className="text-sm text-[#A8AAC0]">
                {activeTab === 'videos'
                  ? 'Tus clips aparecerán aquí cuando subas el primero.'
                  : activeTab === 'likes'
                  ? 'Los clips que te gusten aparecerán aquí.'
                  : activeTab === 'saved'
                  ? 'Toca el marcador en cualquier clip para guardarlo aquí.'
                  : 'Los clips que descargues aparecerán aquí.'}
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-4">
              {displayedList.map((v) => (
                <div
                  key={v.id}
                  style={
                    profile?.videoBorderColor
                      ? {
                          borderColor: profile.videoBorderColor,
                          borderWidth: '2px',
                        }
                      : undefined
                  }
                  className="video-stage-dark relative aspect-[9/16] rounded-xl sm:rounded-2xl overflow-hidden bg-[#0F1224] border border-[#44475A]/50 flex flex-col justify-end"
                >
                  <button
                    type="button"
                    onClick={() => onSelectVideo(v)}
                    className="absolute inset-0 w-full h-full text-left"
                  >
                    <video
                      src={v.videoUrl}
                      muted
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#070916] via-transparent to-transparent" />
                  </button>

                  <div className="relative z-10 p-2 sm:p-3 flex items-center justify-between text-[11px] sm:text-xs text-[#FFEFF2] pointer-events-none">
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Heart className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#FF2E93]" aria-hidden="true" />
                      {v.likesCount}
                    </span>
                  </div>

                  {isSelf && activeTab === 'videos' && (
                    <button
                      type="button"
                      onClick={() => handleDeleteVideo(v.id)}
                      aria-label="Eliminar video"
                      className="absolute top-2 right-2 z-20 w-8 h-8 rounded-full bg-[#070916]/85 border border-[#44475A] text-[#FFEFF2] flex items-center justify-center hover:bg-[#A70138] hover:text-white"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Nivel LIVE 0-50 Modal */}
      {levelModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setLevelModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-[#15182C] border-t sm:border border-white/10 p-5 pb-7 flex flex-col gap-4 max-h-[82vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trophy className="w-5 h-5 text-[#00F0B5]" aria-hidden="true" />
                <h2 className="text-base font-bold text-white">
                  Nivel LIVE (0 – {MAX_LIVE_LEVEL})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setLevelModalOpen(false)}
                aria-label="Cerrar niveles"
                className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-[#0B0E1E] border border-white/10 p-4 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span
                    className="text-xs font-bold uppercase tracking-wide"
                    style={{ color: liveLevelProgress.accentHex }}
                  >
                    {liveLevelProgress.tierTitle}
                  </span>
                  <p className="text-xl font-extrabold text-white tabular-nums">
                    Nivel {liveLevelProgress.level}{' '}
                    <span className="text-xs font-medium text-[#A8AAC0]">
                      / {MAX_LIVE_LEVEL}
                    </span>
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold text-[#00F0B5] tabular-nums">
                    {liveLevelProgress.xp.toLocaleString('es-ES')} XP
                  </p>
                  <p className="text-[11px] text-[#A8AAC0]">
                    {liveLevelProgress.nextLevelMinXp !== null
                      ? `Faltan ${liveLevelProgress.xpRemaining.toLocaleString('es-ES')} XP para Nv. ${
                          liveLevelProgress.level + 1
                        }`
                      : '¡Nivel máximo alcanzado!'}
                  </p>
                </div>
              </div>

              <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#00F0B5] to-[#FF2E93] transition-all duration-300"
                  style={{ width: `${liveLevelProgress.progressPercent}%` }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                <div className="rounded-xl bg-white/5 px-3 py-2 flex items-center justify-between">
                  <span className="text-[#A8AAC0]">Tap-Tap</span>
                  <span className="font-bold text-white tabular-nums">
                    {(profile?.liveTapsCount ?? 0).toLocaleString('es-ES')} (+1 XP)
                  </span>
                </div>
                <div className="rounded-xl bg-white/5 px-3 py-2 flex items-center justify-between">
                  <span className="text-[#A8AAC0]">Regalos</span>
                  <span className="font-bold text-[#FFB84D] tabular-nums">
                    {(profile?.liveGiftsCount ?? 0).toLocaleString('es-ES')} (+25–150)
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-1.5 overflow-y-auto pr-1">
              <p className="text-xs font-semibold text-[#A8AAC0] mb-1">
                Progresión por regalos y tap-tap en LIVE (Nivel 0 al 50)
              </p>
              {liveMilestones.map((m) => {
                const unlocked = liveLevelProgress.level >= m.level;
                const isCurrent = liveLevelProgress.level === m.level;
                return (
                  <div
                    key={m.level}
                    className={`flex items-center justify-between px-3 py-2 rounded-xl border text-xs ${
                      isCurrent
                        ? 'bg-[#00F0B5]/15 border-[#00F0B5] text-white'
                        : unlocked
                        ? 'bg-white/5 border-white/10 text-white/90'
                        : 'bg-black/25 border-white/5 text-white/50'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-14 font-bold tabular-nums shrink-0"
                        style={{ color: unlocked ? m.accentHex : undefined }}
                      >
                        Nv. {m.level}
                      </span>
                      <span className="truncate font-medium">{m.tierTitle}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-[11px] tabular-nums">
                        {m.minXp.toLocaleString('es-ES')} XP
                      </span>
                      {unlocked && (
                        <Check className="w-3.5 h-3.5 text-[#00F0B5]" aria-hidden="true" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
