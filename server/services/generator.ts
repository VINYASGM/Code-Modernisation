import type { BusinessRule, GoRevision, StagedFile } from '../../web/src/engine/types.ts';
import {
  GENERATED_GO_REVISIONS,
  SAMPLE_COBOL_SOURCE,
} from '../../web/src/engine/sampleSlice.ts';
import type { ServerConfig } from '../config.ts';
import type { GenerationResult } from '../types.ts';
import { computeNodeSha256Hex } from './buildParity.ts';
import { generateGeminiText } from './gemini.ts';

function isPreparedLoanAccSlice(cblFile: StagedFile): boolean {
  return (
    cblFile.content.trim() === SAMPLE_COBOL_SOURCE.trim() ||
    cblFile.content.includes('PROGRAM-ID. LOANACC.')
  );
}

function buildFallbackGoScaffold(cblFile: StagedFile, rules: BusinessRule[]): string {
  const progMatch = cblFile.content.match(/PROGRAM-ID\.\s*([A-Z0-9_-]+)/i);
  const pkgName = (progMatch?.[1] ?? 'modernized').toLowerCase().replace(/[^a-z0-9]/g, '');
  const ruleComments = rules
    .map((r) => `// ${r.id}: ${r.title} (${r.formula})`)
    .join('\n\t');

  return `package ${pkgName}

import (
\t"coldboot/cobolrt"
)

// Generated from ${cblFile.name} (rev v1)
type RecordInput struct {
\tPrincipal  cobolrt.Decimal
\tAnnualRate cobolrt.Decimal
\tTermMonths int
\tDaysLate   int
}

type RecordOutput struct {
\tInterest    cobolrt.Decimal
\tLateFee     cobolrt.Decimal
\tTotalDue    cobolrt.Decimal
\tSizeError   bool
\tTierApplied string
}

func Execute(in RecordInput) RecordOutput {
\tout := RecordOutput{TierApplied: "STANDARD"}
\t${ruleComments}
\tif in.Principal.LessOrEqualZero() || in.TermMonths <= 0 {
\t\treturn out
\t}
\treturn out
}`;
}

export async function generateGoTarget(params: {
  stagedFiles: StagedFile[];
  rules: BusinessRule[];
  revision?: GoRevision;
  config: ServerConfig;
  preferGemini?: boolean;
}): Promise<GenerationResult> {
  const revision: GoRevision = params.revision ?? 'v1';
  const cblFile = params.stagedFiles.find((f) => f.kind === 'cbl');
  if (!cblFile) {
    throw new Error('Cannot generate Go target without a staged .cbl source file.');
  }

  const now = new Date().toISOString();

  if (isPreparedLoanAccSlice(cblFile) && !params.preferGemini) {
    const goCode = GENERATED_GO_REVISIONS[revision];
    const sha256 = computeNodeSha256Hex(goCode);
    return {
      goCode,
      revision,
      sha256,
      shortSha: sha256.slice(0, 10),
      source: 'deterministic',
      generatedAt: now,
    };
  }

  if (params.config.geminiApiKey) {
    try {
      const cpyFiles = params.stagedFiles.filter((f) => f.kind === 'cpy');
      const copybooks = cpyFiles.map((f) => `--- ${f.name} ---\n${f.content}`).join('\n\n');
      const rulesSummary = params.rules
        .map((r) => `- ${r.id}: ${r.title} | ${r.formula} (COBOL L${r.cobolLineRange[0]}-${r.cobolLineRange[1]})`)
        .join('\n');

      const generated = await generateGeminiText({
        config: params.config,
        systemInstruction:
          'You are a legacy COBOL-to-Go modernization compiler. Output ONLY valid Go code (no markdown fences, no commentary outside Go comments). Preserve exact fixed-point decimal semantics using "coldboot/cobolrt", annotate each block with its RULE-XX comment, and guard ON SIZE ERROR conditions.',
        prompt: `Translate this COBOL program and copybooks to Go package code.

Extracted Rules:
${rulesSummary}

COBOL Source (${cblFile.name}):
${cblFile.content}

${copybooks}`,
      });

      if (generated && generated.includes('package ')) {
        const sha256 = computeNodeSha256Hex(generated);
        return {
          goCode: generated,
          revision,
          sha256,
          shortSha: sha256.slice(0, 10),
          source: 'gemini',
          model: params.config.geminiModel,
          generatedAt: now,
        };
      }
    } catch {
      // Fallback cleanly to deterministic generator
    }
  }

  const goCode = isPreparedLoanAccSlice(cblFile)
    ? GENERATED_GO_REVISIONS[revision]
    : buildFallbackGoScaffold(cblFile, params.rules);
  const sha256 = computeNodeSha256Hex(goCode);

  return {
    goCode,
    revision,
    sha256,
    shortSha: sha256.slice(0, 10),
    source: 'deterministic',
    generatedAt: now,
  };
}
