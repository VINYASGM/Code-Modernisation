import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  RepairAttemptRecord,
  StagedFile,
  VerificationReceiptData,
  VerificationSummary,
} from '../../web/src/engine/types.ts';
import { buildVerificationReceipt } from '../../web/src/engine/verification.ts';
import type { ServerConfig } from '../config.ts';
import type { Ed25519SignatureEnvelope, SignedVerificationReceipt } from '../types.ts';
import { computeNodeSha256Hex } from './buildParity.ts';

function canonicalizeJsonValue(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => (item === undefined ? 'null' : canonicalizeJsonValue(item))).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  const parts: string[] = [];
  for (const key of keys) {
    const val = record[key];
    if (val === undefined) continue;
    parts.push(`${JSON.stringify(key)}:${canonicalizeJsonValue(val)}`);
  }
  return `{${parts.join(',')}}`;
}

function canonicalReceiptPayload(receipt: Omit<VerificationReceiptData, 'ed25519'>): string {
  return canonicalizeJsonValue(receipt);
}

async function loadOrCreateEd25519Keys(config: ServerConfig): Promise<{
  publicKeyPem: string;
  privateKeyPem: string;
  fingerprint: string;
}> {
  const keysDir = path.join(config.dataDir, 'keys');
  const privPath = path.join(keysDir, 'ed25519-private.pem');
  const pubPath = path.join(keysDir, 'ed25519-public.pem');

  try {
    const [privateKeyPem, publicKeyPem] = await Promise.all([
      fs.readFile(privPath, 'utf8'),
      fs.readFile(pubPath, 'utf8'),
    ]);
    const fingerprint = crypto
      .createHash('sha256')
      .update(publicKeyPem, 'utf8')
      .digest('hex')
      .slice(0, 16);
    return { publicKeyPem, privateKeyPem, fingerprint };
  } catch {
    await fs.mkdir(keysDir, { recursive: true });
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', {
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    await Promise.all([
      fs.writeFile(privPath, privateKey, { encoding: 'utf8', mode: 0o600 }),
      fs.writeFile(pubPath, publicKey, 'utf8'),
    ]);
    const fingerprint = crypto
      .createHash('sha256')
      .update(publicKey, 'utf8')
      .digest('hex')
      .slice(0, 16);
    return { publicKeyPem: publicKey, privateKeyPem: privateKey, fingerprint };
  }
}

export function buildServerReceipt(params: {
  runId: string;
  projectName: string;
  sourceFile: StagedFile;
  copybookFile: StagedFile | null;
  goCode: string;
  verification: VerificationSummary;
  repairHistory: RepairAttemptRecord[];
  maxAttemptsAllowed: number;
  executionEnvironment?: string;
}): VerificationReceiptData {
  const effectiveCopybook: StagedFile = params.copybookFile ?? {
    id: 'cpy-none',
    name: 'NONE',
    kind: 'cpy',
    content: '',
    sizeBytes: 0,
    sha256: computeNodeSha256Hex(''),
    shortSha: computeNodeSha256Hex('').slice(0, 10),
    sourceOrigin: 'user-upload',
  };

  const receipt = buildVerificationReceipt({
    runId: params.runId,
    projectName: params.projectName,
    sourceFile: params.sourceFile,
    copybookFile: effectiveCopybook,
    goCode: params.goCode,
    verification: params.verification,
    repairHistory: params.repairHistory,
    maxAttemptsAllowed: params.maxAttemptsAllowed,
    repairExhausted:
      params.verification.failed > 0 && params.repairHistory.length >= params.maxAttemptsAllowed,
  });

  if (params.executionEnvironment) {
    receipt.executionEnvironment = params.executionEnvironment;
  }

  return receipt;
}

export async function signReceiptWithEd25519(params: {
  receipt: VerificationReceiptData;
  config: ServerConfig;
  signerIdentity?: string;
}): Promise<SignedVerificationReceipt> {
  const { publicKeyPem, privateKeyPem, fingerprint } = await loadOrCreateEd25519Keys(params.config);
  const { ed25519: _ignored, ...unsignedBody } = params.receipt;
  const canonical = canonicalReceiptPayload(unsignedBody);
  const payloadSha256 = computeNodeSha256Hex(canonical);
  const signatureBytes = crypto.sign(null, Buffer.from(canonical, 'utf8'), privateKeyPem);
  const signedAt = new Date().toISOString();
  const signerIdentity = params.signerIdentity?.trim() || 'coldboot-backend-ed25519-local';

  const envelope: Ed25519SignatureEnvelope = {
    algorithm: 'Ed25519',
    signedAt,
    signerIdentity,
    publicKeyPem,
    publicKeyFingerprint: `sha256:${fingerprint}`,
    payloadSha256,
    signatureBase64: signatureBytes.toString('base64'),
  };

  return {
    ...unsignedBody,
    ed25519: {
      capabilityStatus: 'Implemented',
      signatureStatus: 'SIGNED',
      signerIdentity,
      publicKeyFingerprint: `sha256:${fingerprint}`,
      verificationNote:
        'Receipt payload signed over canonical JSON with server Ed25519 keypair.',
      signature: envelope,
    },
  };
}

export function verifySignedReceipt(signedReceipt: SignedVerificationReceipt): {
  valid: boolean;
  reason: string;
  payloadSha256Matches: boolean;
  signatureVerified: boolean;
} {
  try {
    const { ed25519, ...unsignedBody } = signedReceipt;
    if (!ed25519 || ed25519.signatureStatus !== 'SIGNED' || !ed25519.signature) {
      return {
        valid: false,
        reason: 'Receipt is not signed with Ed25519.',
        payloadSha256Matches: false,
        signatureVerified: false,
      };
    }

    const canonical = canonicalReceiptPayload(unsignedBody);
    const actualSha = computeNodeSha256Hex(canonical);
    const payloadSha256Matches = actualSha === ed25519.signature.payloadSha256;

    const expectedFingerprint = `sha256:${crypto
      .createHash('sha256')
      .update(ed25519.signature.publicKeyPem, 'utf8')
      .digest('hex')
      .slice(0, 16)}`;
    const fingerprintMatches =
      ed25519.signature.publicKeyFingerprint === expectedFingerprint &&
      ed25519.publicKeyFingerprint === expectedFingerprint &&
      ed25519.signerIdentity === ed25519.signature.signerIdentity;

    const sigBuffer = Buffer.from(ed25519.signature.signatureBase64, 'base64');
    const signatureVerified = crypto.verify(
      null,
      Buffer.from(canonical, 'utf8'),
      ed25519.signature.publicKeyPem,
      sigBuffer
    );

    const valid = payloadSha256Matches && signatureVerified && fingerprintMatches;
    return {
      valid,
      reason: valid
        ? 'Ed25519 signature and canonical payload SHA-256 verified.'
        : !payloadSha256Matches
        ? 'Canonical payload SHA-256 mismatch (receipt modified after signing).'
        : !signatureVerified
        ? 'Ed25519 cryptographic signature verification failed.'
        : 'Signer identity or public-key fingerprint mismatch (receipt metadata modified).',
      payloadSha256Matches,
      signatureVerified,
    };
  } catch (err: unknown) {
    return {
      valid: false,
      reason: err instanceof Error ? err.message : 'Verification error',
      payloadSha256Matches: false,
      signatureVerified: false,
    };
  }
}
