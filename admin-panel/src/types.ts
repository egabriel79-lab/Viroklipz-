export interface UserPublic {
  id: string;
  email?: string;
  handle: string;
  displayName: string;
  avatarUrl: string | null;
  isVerified?: boolean;
  isAdmin?: boolean;
  createdAt: string;
}

export interface AdminReportItem {
  id: string;
  streamId: string;
  streamTitle: string;
  streamIsActive: boolean;
  creatorId: string;
  creatorHandle: string;
  creatorDisplayName: string;
  creatorSuspended: boolean;
  reporterId: string;
  reporterHandle: string;
  reason: string;
  status: 'open' | 'resolved';
  createdAt: string;
}

export interface AdminMinorAccountItem {
  id: string;
  handle: string;
  displayName: string;
  email: string;
  isSuspended: boolean;
  guardianVerified: boolean;
  guardianApproval: {
    firstName: string;
    lastName: string;
    idNumber: string;
    consent: boolean;
    approvedAt: string;
  } | null;
  createdAt: string;
}

export interface WithdrawalRequestItem {
  id: string;
  userId: string;
  userHandle?: string;
  userDisplayName?: string;
  amountUsd: number;
  method: string;
  destination: string;
  accountHolderName: string;
  status: 'pending' | 'paid' | 'rejected';
  adminNote?: string;
  createdAt: string;
  processedAt?: string;
}

export type SupportTicketCategory = 'general' | 'account' | 'wallet' | 'live' | 'report';
export type SupportTicketStatus = 'open' | 'answered' | 'closed';

export interface SupportTicketMessage {
  id: string;
  senderRole: 'user' | 'admin';
  senderId: string;
  senderName: string;
  body: string;
  createdAt: string;
}

export interface SupportTicketItem {
  id: string;
  userId: string;
  userHandle: string;
  userDisplayName: string;
  userEmail: string;
  category: SupportTicketCategory;
  subject: string;
  status: SupportTicketStatus;
  unreadByUser: boolean;
  unreadByAdmin: boolean;
  messages: SupportTicketMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface ProductionHealthStatus {
  sqliteWal: boolean;
  ffmpegAvailable: boolean;
  stripeConfigured: boolean;
  emailConfigured: boolean;
  turnConfigured: boolean;
  webPushConfigured: boolean;
  cloudStorageConfigured: boolean;
  persistentSessionSecret: boolean;
  tlsCertificateReady?: boolean;
  ecdsaSigningReady?: boolean;
}

export interface PlatformCertificatesSummary {
  tlsReady: boolean;
  ecdsaSigningReady: boolean;
  persistentSessionSecret: boolean;
  rootCa: {
    subject: string;
    serialNumber: string;
    fingerprintSha256: string;
    validFrom: string;
    validTo: string;
  };
  serverTls: {
    subject: string;
    issuer: string;
    serialNumber: string;
    fingerprintSha256: string;
    validFrom: string;
    validTo: string;
  };
  signingAuthority: {
    algorithm: 'ECDSA-P256-SHA256';
    keyFingerprintSha256: string;
  };
}
