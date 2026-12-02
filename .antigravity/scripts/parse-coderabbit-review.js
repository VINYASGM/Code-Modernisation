#!/usr/bin/env node
/**
 * parse-coderabbit-review.js
 * CodeRabbit Review Comment Parser & prd.json Generator
 * 
 * Ingests a CodeRabbit review link, GitHub PR number, or raw review comment JSON/markdown.
 * Parses line-level review comments (complexity, security, logic bugs) and
 * outputs or updates prd.json with atomic REMEDIATION-XXX tasks for autonomous remediation.
 * 
 * Usage:
 *   node .antigravity/scripts/parse-coderabbit-review.js --input <url-or-file-or-json> [--prd prd.json]
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

function extractSeverity(text) {
  if (/\[CRITICAL\]/i.test(text)) return 'CRITICAL';
  if (/\[WARNING\]/i.test(text)) return 'WARNING';
  if (/\[SUGGESTION\]/i.test(text)) return 'SUGGESTION';
  if (/\bcritical\b/i.test(text)) return 'CRITICAL';
  return 'WARNING';
}

function extractCategory(text, defaultCategory = 'General Code Quality') {
  if (/cyclomatic\s+complexity|\bcomplexity\b/i.test(text)) return 'Cyclomatic Complexity';
  if (/security|injection|vulnerability|redos|\btoken\b/i.test(text)) return 'Security Vulnerability';
  if (/logic\s+bug|race\s+condition|null\s+dereference|\bundefined\b/i.test(text)) return 'Logic Bug';
  return defaultCategory;
}

function parseJsonComments(inputContent) {
  try {
    const data = JSON.parse(inputContent);
    let comments;
    if (Array.isArray(data)) {
      comments = data;
    } else if (Array.isArray(data.comments) || Array.isArray(data.reviews)) {
      comments = [...(data.comments || []), ...(data.reviews || [])];
    } else {
      comments = [data];
    }

    const findings = [];
    for (const c of comments) {
      const body = (c.body || c.comment || '').trim();
      if (!body) continue;

      findings.push({
        file: c.path || c.file || 'unknown',
        line: c.line || c.original_line || 1,
        severity: extractSeverity(body),
        category: extractCategory(body),
        body
      });
    }
    return findings;
  } catch {
    return null;
  }
}

function parseMarkdownComments(inputContent) {
  const findings = [];
  const commentBlocks = inputContent.split(/(?=###?\s+|_\*\*File:\*\*|\*\*\[(?:CRITICAL|WARNING|SUGGESTION)\]\*\*)/i);

  for (const block of commentBlocks) {
    const trimmed = block.trim();
    if (!trimmed || trimmed.length < 15) continue;

    const explicitFileMatch = trimmed.match(/file:\s*`?([a-zA-Z0-9_\-./\\]+\.[a-zA-Z0-9]+)(?::(\d+))?`?/i);
    const fallbackFileMatch = trimmed.match(/`([a-zA-Z0-9_\-./\\]+\.[a-zA-Z0-9]+)(?::(\d+))?`/i);
    const fileMatch = explicitFileMatch || fallbackFileMatch;

    findings.push({
      file: fileMatch ? fileMatch[1] : 'src/codebase',
      line: fileMatch && fileMatch[2] ? parseInt(fileMatch[2], 10) : 1,
      severity: extractSeverity(trimmed),
      category: extractCategory(trimmed, 'Code Quality'),
      body: trimmed
    });
  }

  return findings;
}

function parseReviewComments(inputContent) {
  const jsonFindings = parseJsonComments(inputContent);
  if (jsonFindings && jsonFindings.length > 0) {
    return jsonFindings;
  }
  return parseMarkdownComments(inputContent);
}

function getNextRemediationIndex(tasks) {
  let maxIndex = 0;
  for (const t of tasks) {
    const match = typeof t.id === 'string' && t.id.match(/^REMEDIATION-(\d+)$/);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > maxIndex) maxIndex = num;
    }
  }
  return maxIndex + 1;
}

function updatePrdWithRemediations(findings, prdPath) {
  let prd = {
    project: 'workspace-remediation',
    version: '1.0.0',
    epic: {
      title: 'CodeRabbit Review Remediation',
      description: 'Autonomous remediation pass addressing CodeRabbit PR audit findings.',
      targetPersona: 'Developer & Pair Programming Agent'
    },
    tasks: []
  };

  if (fs.existsSync(prdPath)) {
    try {
      prd = JSON.parse(fs.readFileSync(prdPath, 'utf8'));
      if (!Array.isArray(prd.tasks)) prd.tasks = [];
    } catch {
      // Use fresh template if corrupted
    }
  }

  let index = getNextRemediationIndex(prd.tasks);
  const newTasks = [];

  for (const f of findings) {
    const taskId = `REMEDIATION-${String(index++).padStart(3, '0')}`;
    const task = {
      id: taskId,
      title: `[${f.severity}] Fix ${f.category} in ${path.basename(f.file)}:${f.line}`,
      description: f.body.slice(0, 300) + (f.body.length > 300 ? '...' : ''),
      type: 'implementation',
      dependsOn: [],
      acceptanceCriteria: [
        `Resolve ${f.category} issue reported at ${f.file}:${f.line}.`,
        f.category === 'Cyclomatic Complexity'
          ? 'Refactor function so cyclomatic complexity is reduced below threshold 10.'
          : 'Write test verifying edge case or security fix.',
        'Automated test suite exits with code 0.'
      ],
      affectedComponents: [f.file],
      status: 'pending'
    };
    prd.tasks.push(task);
    newTasks.push(task);
  }

  fs.writeFileSync(prdPath, JSON.stringify(prd, null, 2), 'utf8');
  return newTasks;
}

function fetchGithubPrComments(urlOrNumber) {
  try {
    let prNumber = String(urlOrNumber).trim();
    let repo = '';

    const urlMatch = prNumber.match(/github\.com\/([a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+)\/pull\/(\d+)/i);
    if (urlMatch) {
      repo = urlMatch[1];
      prNumber = urlMatch[2];
    }

    if (!/^\d+$/.test(prNumber)) {
      return null;
    }

    const args = ['pr', 'view', prNumber];
    if (repo) {
      args.push('-R', repo);
    }
    args.push('--json', 'comments,reviews');

    return execFileSync('gh', args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 15000
    });
  } catch {
    return null;
  }
}

function main() {
  const args = process.argv.slice(2);
  let inputArg = '';
  let prdPath = path.resolve(process.cwd(), 'prd.json');

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--input' && i + 1 < args.length) {
      inputArg = args[++i];
    } else if (args[i] === '--prd' && i + 1 < args.length) {
      prdPath = path.resolve(process.cwd(), args[++i]);
    } else if (!inputArg) {
      inputArg = args[i];
    }
  }

  let content = '';

  if (!inputArg) {
    try {
      content = fs.readFileSync(0, 'utf8');
    } catch {
      console.error('Usage: node parse-coderabbit-review.js --input <url|file|text> [--prd prd.json]');
      process.exit(1);
    }
  } else if (inputArg.startsWith('http://') || inputArg.startsWith('https://') || /^\d+$/.test(inputArg)) {
    console.log(`[coderabbit-parser] Attempting to fetch comments from: ${inputArg}...`);
    const fetched = fetchGithubPrComments(inputArg);
    content = fetched || inputArg;
  } else if (fs.existsSync(inputArg)) {
    content = fs.readFileSync(inputArg, 'utf8');
  } else {
    content = inputArg;
  }

  const findings = parseReviewComments(content);

  if (findings.length === 0) {
    console.log('[coderabbit-parser] No structured CodeRabbit findings detected in input.');
    return;
  }

  console.log(`[coderabbit-parser] Detected ${findings.length} review findings:`);
  findings.forEach((f, idx) => {
    console.log(`  ${idx + 1}. [${f.severity}] ${f.category} -> ${f.file}:${f.line}`);
  });

  const generatedTasks = updatePrdWithRemediations(findings, prdPath);
  console.log(`[coderabbit-parser] Successfully generated ${generatedTasks.length} tasks in ${path.basename(prdPath)}.`);
}

if (require.main === module) {
  main();
}

module.exports = { parseReviewComments, updatePrdWithRemediations, fetchGithubPrComments };
