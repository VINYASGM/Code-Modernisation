import { useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileCheck2,
  KeyRound,
  Loader2,
  Lock,
  ShieldAlert,
} from 'lucide-react';
import type { SignedVerificationReceipt, VerificationReceiptData } from '../engine/types';
import { ShadowSkeleton } from './ShadowSkeleton';

interface VerificationReceiptProps {
  receipt: VerificationReceiptData | SignedVerificationReceipt;
  expanded: boolean;
  signing?: boolean;
  verifyingSignature?: boolean;
  signatureVerification?: {
    valid: boolean;
    reason: string;
    payloadSha256Matches: boolean;
    signatureVerified: boolean;
  } | null;
  onSignReceipt?: () => void;
  onVerifySignature?: () => void;
  signerIdentity?: string;
  onSignerIdentityChange?: (value: string) => void;
  onToggleExpanded: () => void;
  onJumpToWorkspace: () => void;
  onJumpToVerification: () => void;
}

export function VerificationReceipt({
  receipt,
  expanded,
  signing = false,
  verifyingSignature = false,
  signatureVerification = null,
  onSignReceipt,
  onVerifySignature,
  signerIdentity = '',
  onSignerIdentityChange,
  onToggleExpanded,
  onJumpToWorkspace,
  onJumpToVerification,
}: VerificationReceiptProps) {
  const [copied, setCopied] = useState(false);
  const [downloadedPdf, setDownloadedPdf] = useState(false);

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(receipt, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadPdf = () => {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 40;
    const maxWidth = pageWidth - margin * 2;
    let y = margin;

    // Header band
    doc.setFillColor(17, 17, 17);
    doc.rect(margin, y, maxWidth, 34, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(252, 211, 7);
    doc.text('ColdBoot', margin + 12, y + 21);
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(11);
    doc.text('VERIFICATION RECEIPT (JSON EXPORT)', margin + 92, y + 21);
    y += 50;

    // Metadata summary
    doc.setTextColor(17, 17, 17);
    doc.setFont('courier', 'bold');
    doc.setFontSize(9);
    const metaLines = [
      `Run ID: ${receipt.runId}   |   Status: ${receipt.status}   |   Language Pair: ${receipt.languagePair}`,
      `Pass Ratio: ${receipt.verification.passRatio}   |   Target Revision: ${receipt.artefacts.targetRevision}   |   Signing: ${receipt.ed25519.signatureStatus} (${receipt.ed25519.capabilityStatus})`,
      `Generated At: ${receipt.generatedAt}`,
    ];
    for (const line of metaLines) {
      const wrapped = doc.splitTextToSize(line, maxWidth);
      doc.text(wrapped, margin, y);
      y += wrapped.length * 12;
    }

    y += 4;
    doc.setDrawColor(17, 17, 17);
    doc.setLineWidth(1);
    doc.line(margin, y, pageWidth - margin, y);
    y += 16;

    // Section title
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('RECEIPT PAYLOAD (JSON)', margin, y);
    y += 14;

    // Paginated formatted JSON body
    doc.setFont('courier', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    const jsonText = JSON.stringify(receipt, null, 2);
    const wrappedJsonLines = doc.splitTextToSize(jsonText, maxWidth);
    const lineHeight = 11.5;

    for (const line of wrappedJsonLines) {
      if (y + lineHeight > pageHeight - margin - 18) {
        doc.addPage();
        y = margin;
      }
      doc.text(line, margin, y);
      y += lineHeight;
    }

    // Footer page numbers
    const pageCount = doc.getNumberOfPages();
    doc.setFont('courier', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    for (let i = 1; i <= pageCount; i += 1) {
      doc.setPage(i);
      doc.text(
        `ColdBoot Verification Receipt · ${receipt.runId} (${receipt.artefacts.targetRevision}) · Page ${i} of ${pageCount}`,
        margin,
        pageHeight - 22
      );
    }

    const safeRunId = receipt.runId.replace(/[^a-zA-Z0-9_-]/g, '');
    doc.save(`coldboot-receipt-${safeRunId}-${receipt.artefacts.targetRevision}.pdf`);
    setDownloadedPdf(true);
    setTimeout(() => setDownloadedPdf(false), 2000);
  };

  const isPassed = receipt.status === 'VERIFIED_SCOPED';

  return (
    <section
      id="region-r6-receipt"
      aria-label="R6 Verification Receipt"
      className="vf-panel overflow-hidden scroll-mt-28"
    >
      {/* Receipt Header */}
      <div className="px-4 sm:px-5 py-3 border-b-2 border-[#111111] bg-slate-50 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <FileCheck2 className="w-4 h-4 text-[#111111] shrink-0" aria-hidden="true" />
          <h2 className="text-sm sm:text-base font-extrabold text-[#111111] tracking-tight">
            R6 · Verification Receipt
          </h2>
          <span className="font-mono text-xs text-slate-600">
            {receipt.runId} · {receipt.verification.passRatio} · Signing:{' '}
            {receipt.ed25519.signatureStatus} ({receipt.ed25519.capabilityStatus})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            data-testid="receipt-status-label"
            className={`font-mono text-xs font-extrabold px-2.5 py-1 border-2 inline-flex items-center gap-1.5 ${
              isPassed
                ? 'bg-[#DCFCE7] text-[#14532D] border-[#15803D]'
                : 'bg-[#FEE2E2] text-[#991B1B] border-[#DC2626]'
            }`}
          >
            {isPassed ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                VERIFIED (SCOPED TO {receipt.verification.vectorsExecuted} VECTORS)
              </>
            ) : (
              <>
                <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                FAILED — MISMATCHES REMAINING
              </>
            )}
          </span>

          <button
            type="button"
            onClick={handleDownloadPdf}
            className="vf-btn vf-btn-secondary text-xs font-mono px-3 py-1"
          >
            {downloadedPdf ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                <span>Downloaded PDF</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download PDF</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleCopyJson}
            className="vf-btn vf-btn-secondary text-xs font-mono px-3 py-1"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                <span>Copied JSON</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Copy JSON</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleExpanded}
            aria-expanded={expanded}
            className="vf-btn vf-btn-secondary text-xs font-mono px-3 py-1"
          >
            <span>{expanded ? 'Collapse' : 'Inspect Receipt'}</span>
            {expanded ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="p-5 bg-white space-y-5">
          {/* Top 3 structured evidence columns */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Run Identity */}
            <div className="border-2 border-[#111111] p-4 bg-slate-50 space-y-2">
              <div className="font-mono text-xs font-extrabold text-[#111111]">
                RUN IDENTITY
              </div>
              <dl className="space-y-1.5 font-mono text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Run ID</dt>
                  <dd className="font-bold text-[#111111]">{receipt.runId}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Language Pair</dt>
                  <dd className="font-bold text-[#111111]">{receipt.languagePair}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Timestamp</dt>
                  <dd className="text-slate-800 truncate">{receipt.generatedAt}</dd>
                </div>
                <div className="pt-1 border-t border-slate-200">
                  <dt className="text-slate-500">Environment</dt>
                  <dd className="font-sans text-xs text-slate-700 mt-0.5">
                    {receipt.executionEnvironment}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Artefact Identity */}
            <div className="border-2 border-[#111111] p-4 bg-slate-50 space-y-2">
              <div className="font-mono text-xs font-extrabold text-[#111111]">
                ARTEFACT IDENTITY (SHA-256)
              </div>
              <dl className="space-y-2 font-mono text-xs">
                <div>
                  <dt className="text-slate-500">{receipt.artefacts.sourceFile}</dt>
                  <dd className="text-[#111111] break-all text-[11px]">
                    {receipt.artefacts.sourceSha256}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">{receipt.artefacts.copybookFile}</dt>
                  <dd className="text-[#111111] break-all text-[11px]">
                    {receipt.artefacts.copybookSha256}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">
                    {receipt.artefacts.targetFile} ({receipt.artefacts.targetRevision})
                  </dt>
                  <dd className="text-[#1D4ED8] break-all text-[11px] font-semibold">
                    {receipt.artefacts.targetSha256}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Verification Result */}
            <div className="border-2 border-[#111111] p-4 bg-slate-50 space-y-2">
              <div className="font-mono text-xs font-extrabold text-[#111111]">
                VERIFICATION RESULT &amp; EVIDENCE LINKS
              </div>
              <dl className="space-y-1.5 font-mono text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Vectors Executed</dt>
                  <dd className="font-bold">{receipt.verification.vectorsExecuted}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Matches / Mismatches</dt>
                  <dd className="font-bold">
                    <span className="text-[#15803D]">{receipt.verification.matches}</span> /{' '}
                    <span
                      className={
                        receipt.verification.mismatches > 0 ? 'text-[#DC2626]' : 'text-slate-700'
                      }
                    >
                      {receipt.verification.mismatches}
                    </span>
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Repair Attempts</dt>
                  <dd className="font-bold">
                    {receipt.repairProvenance.attemptsUsed}/
                    {receipt.repairProvenance.maxAttemptsAllowed}
                  </dd>
                </div>
              </dl>
              <p className="text-[11px] text-slate-600 leading-snug pt-1 border-t border-slate-200">
                {receipt.verification.scopeNote}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={onJumpToVerification}
                  className="vf-btn vf-btn-secondary text-[11px] font-mono px-2.5 py-1"
                >
                  View 30 Vectors
                </button>
                <button
                  type="button"
                  onClick={onJumpToWorkspace}
                  className="vf-btn vf-btn-secondary text-[11px] font-mono px-2.5 py-1"
                >
                  View Rule Mappings
                </button>
              </div>
            </div>
          </div>

          {/* Future Capability #5: Ed25519 Cryptographic Signing (Honestly Unsigned / Planned) */}
          <div
            data-testid="ed25519-signing-section"
            className="border-2 border-[#111111] p-4 bg-slate-50 space-y-4"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                  <KeyRound className="w-4 h-4 text-[#111111]" aria-hidden="true" />
                  <strong className="text-[#111111]">
                    Ed25519 Cryptographic Signing Extension
                  </strong>
                  <span aria-hidden="true">·</span>
                  <span className="font-bold text-slate-700">
                    Signature Status: {receipt.ed25519.signatureStatus}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="text-slate-600">
                    Capability Status: {receipt.ed25519.capabilityStatus}
                  </span>
                </div>
                <div className="font-mono text-xs text-slate-600">
                  Public-key fingerprint: <strong>{receipt.ed25519.publicKeyFingerprint}</strong> · Signer:{' '}
                  {receipt.ed25519.signerIdentity}
                </div>
                <p className="text-xs text-slate-700">{receipt.ed25519.verificationNote}</p>
                {signatureVerification && (
                  <p
                    className={`font-mono text-xs font-bold ${
                      signatureVerification.valid ? 'text-[#15803D]' : 'text-[#DC2626]'
                    }`}
                  >
                    {signatureVerification.reason}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onSignerIdentityChange && receipt.ed25519.signatureStatus !== 'SIGNED' && (
                  <label className="flex items-center gap-1.5 font-mono text-xs text-slate-700">
                    <span className="sr-only">Signer identity</span>
                    <input
                      data-testid="signer-identity-input"
                      type="text"
                      value={signerIdentity}
                      onChange={(e) => onSignerIdentityChange(e.target.value)}
                      placeholder="Signer identity (optional)"
                      disabled={signing || verifyingSignature}
                      className="font-mono text-xs border-2 border-[#111111] px-2 py-1.5 bg-white text-[#111111] disabled:opacity-60 w-56"
                    />
                  </label>
                )}
                {onSignReceipt && receipt.ed25519.signatureStatus !== 'SIGNED' && (
                  <button
                    type="button"
                    onClick={onSignReceipt}
                    disabled={signing || verifyingSignature}
                    aria-busy={signing ? 'true' : undefined}
                    className="vf-btn vf-btn-primary text-xs font-mono px-3.5 py-2"
                  >
                    {signing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{signing ? 'Signing...' : 'Sign with Ed25519'}</span>
                  </button>
                )}

                {onVerifySignature && receipt.ed25519.signatureStatus === 'SIGNED' ? (
                  <button
                    type="button"
                    onClick={onVerifySignature}
                    disabled={verifyingSignature || signing}
                    aria-busy={verifyingSignature ? 'true' : undefined}
                    className="vf-btn vf-btn-success text-xs font-mono px-3.5 py-2"
                  >
                    {verifyingSignature ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{verifyingSignature ? 'Verifying...' : 'Verify Signature'}</span>
                  </button>
                ) : (
                  !onSignReceipt && (
                    <button
                      type="button"
                      disabled
                      className="vf-btn vf-btn-secondary text-xs font-mono px-3.5 py-2"
                      title="Ed25519 signing requires backend connection"
                    >
                      <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Verify Signature (Offline)</span>
                    </button>
                  )
                )}
              </div>
            </div>

            {(signing || verifyingSignature) && (
              <ShadowSkeleton
                variant="receipt"
                label={
                  signing
                    ? 'Signing verification receipt with Ed25519...'
                    : 'Verifying Ed25519 receipt signature...'
                }
              />
            )}
          </div>
        </div>
      )}
    </section>
  );
}
