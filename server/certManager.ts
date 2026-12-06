import { execFileSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { ViroSqliteStore } from './sqliteStore.ts';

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
    certificatePem: string;
  };
  signingAuthority: {
    algorithm: 'ECDSA-P256-SHA256';
    publicKeyPem: string;
    keyFingerprintSha256: string;
  };
}

export interface UserDigitalCertificatePayload {
  serialNumber: string;
  userId: string;
  email: string;
  handle: string;
  issuer: string;
  algorithm: 'ECDSA-P256-SHA256';
  issuedAt: string;
  expiresAt: string;
  tokenVersion: number;
}

export interface UserDigitalCertificateBundle extends UserDigitalCertificatePayload {
  signature: string;
  signatureValid: boolean;
  fingerprintSha256: string;
  publicKeyPem: string;
  rootCaFingerprintSha256: string;
  tlsFingerprintSha256: string;
}

interface CertStorePaths {
  certsDir: string;
  caKeyPath: string;
  caCertPath: string;
  serverKeyPath: string;
  serverCsrPath: string;
  serverCertPath: string;
  serverExtPath: string;
  signingPrivPath: string;
  signingPubPath: string;
}

function resolvePaths(dataDir: string): CertStorePaths {
  const certsDir = path.resolve(dataDir, 'certs');
  return {
    certsDir,
    caKeyPath: path.resolve(certsDir, 'root-ca.key'),
    caCertPath: path.resolve(certsDir, 'root-ca.crt'),
    serverKeyPath: path.resolve(certsDir, 'server.key'),
    serverCsrPath: path.resolve(certsDir, 'server.csr'),
    serverCertPath: path.resolve(certsDir, 'server.crt'),
    serverExtPath: path.resolve(certsDir, 'server-ext.cnf'),
    signingPrivPath: path.resolve(certsDir, 'signing-private.pem'),
    signingPubPath: path.resolve(certsDir, 'signing-public.pem'),
  };
}

function setRestrictedPermissions(filePath: string) {
  try {
    fs.chmodSync(filePath, 0o600);
  } catch {
    // ignore chmod restrictions on non-posix filesystems
  }
}

function ensureX509Certificates(paths: CertStorePaths): {
  rootCaPem: string;
  serverCertPem: string;
} {
  fs.mkdirSync(paths.certsDir, { recursive: true });

  const hasCa = fs.existsSync(paths.caKeyPath) && fs.existsSync(paths.caCertPath);
  const hasServer = fs.existsSync(paths.serverKeyPath) && fs.existsSync(paths.serverCertPath);

  if (!hasCa || !hasServer) {
    // 1. Root CA (ECDSA P-256, 10 years)
    if (!hasCa) {
      execFileSync(
        'openssl',
        ['ecparam', '-name', 'prime256v1', '-genkey', '-noout', '-out', paths.caKeyPath],
        { stdio: 'pipe' }
      );
      setRestrictedPermissions(paths.caKeyPath);
      execFileSync(
        'openssl',
        [
          'req',
          '-x509',
          '-new',
          '-nodes',
          '-key',
          paths.caKeyPath,
          '-sha256',
          '-days',
          '3650',
          '-subj',
          '/C=US/O=ViroKlipz/OU=Platform Trust Authority/CN=ViroKlipz Root CA',
          '-out',
          paths.caCertPath,
        ],
        { stdio: 'pipe' }
      );
    }

    // 2. Server TLS X.509 Certificate signed by Root CA (365 days)
    execFileSync(
      'openssl',
      ['ecparam', '-name', 'prime256v1', '-genkey', '-noout', '-out', paths.serverKeyPath],
      { stdio: 'pipe' }
    );
    setRestrictedPermissions(paths.serverKeyPath);

    execFileSync(
      'openssl',
      [
        'req',
        '-new',
        '-key',
        paths.serverKeyPath,
        '-subj',
        '/C=US/O=ViroKlipz/OU=Live & Clips Edge/CN=viroklipz.app',
        '-out',
        paths.serverCsrPath,
      ],
      { stdio: 'pipe' }
    );

    const extConfig = [
      'authorityKeyIdentifier=keyid,issuer',
      'basicConstraints=CA:FALSE',
      'keyUsage = digitalSignature, keyEncipherment',
      'extendedKeyUsage = serverAuth, clientAuth',
      'subjectAltName = @alt_names',
      '[alt_names]',
      'DNS.1 = viroklipz.app',
      'DNS.2 = *.viroklipz.app',
      'DNS.3 = *.run.app',
      'DNS.4 = localhost',
      'IP.1 = 127.0.0.1',
    ].join('\n');
    fs.writeFileSync(paths.serverExtPath, extConfig, 'utf8');

    execFileSync(
      'openssl',
      [
        'x509',
        '-req',
        '-in',
        paths.serverCsrPath,
        '-CA',
        paths.caCertPath,
        '-CAkey',
        paths.caKeyPath,
        '-CAcreateserial',
        '-out',
        paths.serverCertPath,
        '-days',
        '365',
        '-sha256',
        '-extfile',
        paths.serverExtPath,
      ],
      { stdio: 'pipe' }
    );

    try {
      fs.unlinkSync(paths.serverCsrPath);
      fs.unlinkSync(paths.serverExtPath);
    } catch {
      // ignore cleanup error
    }
  }

  return {
    rootCaPem: fs.readFileSync(paths.caCertPath, 'utf8'),
    serverCertPem: fs.readFileSync(paths.serverCertPath, 'utf8'),
  };
}

function ensureSigningKeyPair(paths: CertStorePaths): {
  privateKeyPem: string;
  publicKeyPem: string;
} {
  fs.mkdirSync(paths.certsDir, { recursive: true });
  if (fs.existsSync(paths.signingPrivPath) && fs.existsSync(paths.signingPubPath)) {
    return {
      privateKeyPem: fs.readFileSync(paths.signingPrivPath, 'utf8'),
      publicKeyPem: fs.readFileSync(paths.signingPubPath, 'utf8'),
    };
  }
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', {
    namedCurve: 'prime256v1',
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  fs.writeFileSync(paths.signingPrivPath, privateKey, { encoding: 'utf8', mode: 0o600 });
  setRestrictedPermissions(paths.signingPrivPath);
  fs.writeFileSync(paths.signingPubPath, publicKey, 'utf8');
  return { privateKeyPem: privateKey, publicKeyPem: publicKey };
}

export class PlatformCertManager {
  private readonly signingPrivatePem: string;
  private readonly signingPublicPem: string;
  private readonly signingKeyFingerprint: string;
  private readonly rootCaPem: string;
  private readonly serverCertPem: string;
  private readonly rootCaX509: crypto.X509Certificate;
  private readonly serverX509: crypto.X509Certificate;
  public readonly sessionSecret: string;

  constructor(dataDir: string, sqliteStore: ViroSqliteStore) {
    const paths = resolvePaths(dataDir);

    // 1. Ensure persistent X.509 Root CA + Server TLS Certificate
    const x509 = ensureX509Certificates(paths);
    this.rootCaPem = x509.rootCaPem;
    this.serverCertPem = x509.serverCertPem;
    this.rootCaX509 = new crypto.X509Certificate(this.rootCaPem);
    this.serverX509 = new crypto.X509Certificate(this.serverCertPem);

    // Persist public non-secret fingerprints in SQLite metadata for auditability
    sqliteStore.setMeta('cert_root_ca_fp256', this.rootCaX509.fingerprint256);
    sqliteStore.setMeta('cert_server_tls_fp256', this.serverX509.fingerprint256);

    // 2. Ensure persistent ECDSA P-256 Digital Signing Keypair
    const signing = ensureSigningKeyPair(paths);
    this.signingPrivatePem = signing.privateKeyPem;
    this.signingPublicPem = signing.publicKeyPem;
    this.signingKeyFingerprint = crypto
      .createHash('sha256')
      .update(this.signingPublicPem)
      .digest('hex')
      .toUpperCase()
      .match(/.{1,2}/g)!
      .join(':');

    // 3. Ensure persistent 256-bit HMAC Session Secret (env var or persisted SQLite secret)
    const envSecret = process.env.SESSION_SECRET?.trim();
    if (envSecret && envSecret.length >= 16) {
      this.sessionSecret = envSecret;
    } else {
      let persisted = sqliteStore.getMeta('session_secret');
      if (!persisted || persisted.length < 32) {
        persisted = crypto.randomBytes(32).toString('hex');
        sqliteStore.setMeta('session_secret', persisted);
      }
      this.sessionSecret = persisted;
    }
  }

  public getSummary(): PlatformCertificatesSummary {
    return {
      tlsReady: Boolean(this.serverX509.checkIssued(this.rootCaX509) || this.serverCertPem),
      ecdsaSigningReady: Boolean(this.signingPrivatePem && this.signingPublicPem),
      persistentSessionSecret: Boolean(this.sessionSecret && this.sessionSecret.length >= 32),
      rootCa: {
        subject: this.rootCaX509.subject,
        serialNumber: this.rootCaX509.serialNumber,
        fingerprintSha256: this.rootCaX509.fingerprint256,
        validFrom: this.rootCaX509.validFrom,
        validTo: this.rootCaX509.validTo,
      },
      serverTls: {
        subject: this.serverX509.subject,
        issuer: this.serverX509.issuer,
        serialNumber: this.serverX509.serialNumber,
        fingerprintSha256: this.serverX509.fingerprint256,
        validFrom: this.serverX509.validFrom,
        validTo: this.serverX509.validTo,
        certificatePem: this.serverCertPem,
      },
      signingAuthority: {
        algorithm: 'ECDSA-P256-SHA256',
        publicKeyPem: this.signingPublicPem,
        keyFingerprintSha256: this.signingKeyFingerprint,
      },
    };
  }

  public issueUserCertificate(params: {
    userId: string;
    email: string;
    handle: string;
    serialNumber: string;
    issuedAt: string;
    tokenVersion: number;
  }): UserDigitalCertificateBundle {
    const issuedMs = new Date(params.issuedAt).getTime() || Date.now();
    const expiresAt = new Date(issuedMs + 365 * 24 * 60 * 60 * 1000).toISOString();
    const payload: UserDigitalCertificatePayload = {
      serialNumber: params.serialNumber,
      userId: params.userId,
      email: params.email,
      handle: params.handle,
      issuer: 'ViroKlipz Root CA',
      algorithm: 'ECDSA-P256-SHA256',
      issuedAt: new Date(issuedMs).toISOString(),
      expiresAt,
      tokenVersion: params.tokenVersion,
    };

    const canonical = JSON.stringify(payload);
    const signer = crypto.createSign('SHA256');
    signer.update(canonical);
    signer.end();
    const signature = signer.sign(this.signingPrivatePem, 'base64url');

    const verifier = crypto.createVerify('SHA256');
    verifier.update(canonical);
    verifier.end();
    const signatureValid = verifier.verify(this.signingPublicPem, signature, 'base64url');

    const fingerprintSha256 = crypto
      .createHash('sha256')
      .update(`${canonical}.${signature}`)
      .digest('hex')
      .toUpperCase()
      .match(/.{1,2}/g)!
      .join(':');

    return {
      ...payload,
      signature,
      signatureValid,
      fingerprintSha256,
      publicKeyPem: this.signingPublicPem,
      rootCaFingerprintSha256: this.rootCaX509.fingerprint256,
      tlsFingerprintSha256: this.serverX509.fingerprint256,
    };
  }
}
