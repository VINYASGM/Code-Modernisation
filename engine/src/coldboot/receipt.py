"""Verification receipt builder and RFC 8785 JCS + Ed25519 signing/verification."""

from __future__ import annotations

import base64
import hashlib
from pathlib import Path
from typing import Literal

import rfc8785
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import (
    Ed25519PrivateKey,
    Ed25519PublicKey,
)

from .build_parity import sha256_hex
from .config import EngineConfig
from .models import (
    Ed25519SignatureEnvelope,
    ReceiptArtefacts,
    ReceiptEd25519Block,
    ReceiptRepairProvenance,
    ReceiptVerificationBlock,
    RepairAttemptRecord,
    StagedFile,
    VerificationReceiptData,
    VerificationSummary,
)
from .store import utc_now_iso


def canonical_receipt_payload(receipt: VerificationReceiptData) -> bytes:
    """Serialize unsigned receipt payload using RFC 8785 JCS."""
    body = receipt.model_dump(mode="json", exclude={"ed25519"})
    return rfc8785.dumps(body)


def _load_or_create_ed25519_keys(config: EngineConfig) -> tuple[str, str, str]:
    keys_dir = Path(config.data_dir) / "keys"
    priv_path = keys_dir / "ed25519-private.pem"
    pub_path = keys_dir / "ed25519-public.pem"

    if priv_path.exists() and pub_path.exists():
        priv_pem = priv_path.read_text(encoding="utf-8")
        pub_pem = pub_path.read_text(encoding="utf-8")
    else:
        keys_dir.mkdir(parents=True, exist_ok=True)
        private_key = Ed25519PrivateKey.generate()
        priv_pem = private_key.private_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PrivateFormat.PKCS8,
            encryption_algorithm=serialization.NoEncryption(),
        ).decode("utf-8")
        pub_pem = (
            private_key.public_key()
            .public_bytes(
                encoding=serialization.Encoding.PEM,
                format=serialization.PublicFormat.SubjectPublicKeyInfo,
            )
            .decode("utf-8")
        )
        priv_path.write_text(priv_pem, encoding="utf-8")
        pub_path.write_text(pub_pem, encoding="utf-8")

    fingerprint = hashlib.sha256(pub_pem.encode("utf-8")).hexdigest()[:16]
    return pub_pem, priv_pem, fingerprint


def build_receipt(
    run_id: str,
    project_name: str,
    source_file: StagedFile,
    copybook_file: StagedFile | None,
    go_code: str,
    verification: VerificationSummary,
    repair_history: list[RepairAttemptRecord],
    max_attempts_allowed: int = 3,
    execution_environment: str = "Python Control Plane · Dual-Oracle Reference Harness",
) -> VerificationReceiptData:
    effective_cpy = copybook_file or StagedFile(
        id="cpy-none",
        name="NONE",
        kind="cpy",
        content="",
        sizeBytes=0,
        sha256=sha256_hex(""),
        shortSha=sha256_hex("")[:10],
        sourceOrigin="user-upload",
    )

    repair_exhausted = (
        verification.failed > 0 and len(repair_history) >= max_attempts_allowed
    )
    status: Literal["VERIFIED_SCOPED", "FAILED_MISMATCHES", "REPAIR_EXHAUSTED"]
    if verification.failed == 0 and verification.total > 0:
        status = "VERIFIED_SCOPED"
    elif repair_exhausted:
        status = "REPAIR_EXHAUSTED"
    else:
        status = "FAILED_MISMATCHES"

    return VerificationReceiptData(
        runId=run_id,
        projectName=project_name,
        generatedAt=utc_now_iso(),
        languagePair="COBOL -> Go",
        executionEnvironment=execution_environment,
        status=status,
        artefacts=ReceiptArtefacts(
            sourceFile=source_file.name,
            sourceSha256=source_file.sha256,
            copybookFile=effective_cpy.name,
            copybookSha256=effective_cpy.sha256,
            targetFile="loanacc.go",
            targetRevision=verification.revision,
            targetSha256=sha256_hex(go_code),
        ),
        verification=ReceiptVerificationBlock(
            vectorsExecuted=verification.total,
            matches=verification.passed,
            mismatches=verification.failed,
            passRatio=f"{verification.passed}/{verification.total} ({verification.passRatioPercent:.1f}%)",
            comparisonPolicy=verification.comparisonPolicy,
            scopeNote=verification.scopeStatement,
        ),
        repairProvenance=ReceiptRepairProvenance(
            maxAttemptsAllowed=max_attempts_allowed,
            attemptsUsed=len(repair_history),
            history=repair_history,
        ),
        ed25519=ReceiptEd25519Block(
            capabilityStatus="Planned",
            signatureStatus="UNSIGNED",
            signerIdentity="Not configured",
            publicKeyFingerprint="— (No signing key provisioned)",
            verificationNote="Receipt is intentionally unsigned until Ed25519 signing is requested.",
        ),
    )


def sign_receipt_with_ed25519(
    receipt: VerificationReceiptData,
    config: EngineConfig,
    signer_identity: str | None = None,
) -> VerificationReceiptData:
    pub_pem, priv_pem, fingerprint = _load_or_create_ed25519_keys(config)
    canonical_bytes = canonical_receipt_payload(receipt)
    payload_sha = hashlib.sha256(canonical_bytes).hexdigest()

    priv_key = serialization.load_pem_private_key(
        priv_pem.encode("utf-8"), password=None
    )
    assert isinstance(priv_key, Ed25519PrivateKey)
    sig_bytes = priv_key.sign(canonical_bytes)

    identity = (signer_identity or "").strip() or "coldboot-engine-ed25519-local"
    envelope = Ed25519SignatureEnvelope(
        signedAt=utc_now_iso(),
        signerIdentity=identity,
        publicKeyPem=pub_pem,
        publicKeyFingerprint=f"sha256:{fingerprint}",
        payloadSha256=payload_sha,
        signatureBase64=base64.b64encode(sig_bytes).decode("ascii"),
    )

    signed = receipt.model_copy(deep=True)
    signed.ed25519 = ReceiptEd25519Block(
        capabilityStatus="Implemented",
        signatureStatus="SIGNED",
        signerIdentity=identity,
        publicKeyFingerprint=f"sha256:{fingerprint}",
        verificationNote="Receipt payload signed over RFC 8785 JCS canonical JSON with Ed25519.",
        signature=envelope,
    )
    return signed


def verify_signed_receipt(signed_receipt: VerificationReceiptData) -> dict[str, object]:
    block = signed_receipt.ed25519
    if block.signatureStatus != "SIGNED" or block.signature is None:
        return {
            "valid": False,
            "reason": "Receipt is not signed with Ed25519.",
            "payloadSha256Matches": False,
            "signatureVerified": False,
        }

    canonical_bytes = canonical_receipt_payload(signed_receipt)
    actual_sha = hashlib.sha256(canonical_bytes).hexdigest()
    payload_matches = actual_sha == block.signature.payloadSha256

    sig_verified = False
    fingerprint_matches = False
    try:
        pub_key = serialization.load_pem_public_key(
            block.signature.publicKeyPem.encode("utf-8")
        )
        assert isinstance(pub_key, Ed25519PublicKey)
        expected_fp = f"sha256:{hashlib.sha256(block.signature.publicKeyPem.encode('utf-8')).hexdigest()[:16]}"
        fingerprint_matches = (
            block.signature.publicKeyFingerprint == expected_fp
            and block.publicKeyFingerprint == expected_fp
            and block.signerIdentity == block.signature.signerIdentity
        )
        sig_bytes = base64.b64decode(block.signature.signatureBase64)
        pub_key.verify(sig_bytes, canonical_bytes)
        sig_verified = True
    except (InvalidSignature, ValueError, AssertionError):
        sig_verified = False

    valid = payload_matches and sig_verified and fingerprint_matches
    reason = (
        "Ed25519 signature and RFC 8785 canonical payload SHA-256 verified."
        if valid
        else (
            "Canonical payload SHA-256 mismatch (receipt modified after signing)."
            if not payload_matches
            else (
                "Ed25519 cryptographic signature verification failed."
                if not sig_verified
                else "Signer identity or public-key fingerprint mismatch (receipt metadata modified)."
            )
        )
    )
    return {
        "valid": valid,
        "reason": reason,
        "payloadSha256Matches": payload_matches,
        "signatureVerified": sig_verified,
    }
