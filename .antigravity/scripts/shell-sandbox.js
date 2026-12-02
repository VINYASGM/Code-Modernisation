#!/usr/bin/env node
/**
 * shell-sandbox.js
 * Antigravity PreToolUse Hook Handler
 * 
 * Enforces sandboxing and execution safety policies for shell actions:
 * - Blocks destructive filesystem actions (format, recursive root deletes, disk partitioning).
 * - Blocks destructive registry modifications, privilege escalation, and piped script executions.
 * - Restricts execution working directory to declared workspace paths.
 * - Prompts for confirmation on system-wide package changes.
 */

const os = require('os');
const path = require('path');

// Patterns strictly prohibited from running autonomously
const BLOCKED_COMMAND_PATTERNS = [
  // Drive formatting and partitioning
  { pattern: /\bformat\s+[a-z]:/i, description: 'Drive formatting utility' },
  { pattern: /\bdiskpart\b/i, description: 'Low-level disk partitioner' },
  { pattern: /\bbcdedit\b/i, description: 'Boot configuration data editor' },

  // Dangerous recursive deletions targeting system/root drives (bounded to avoid ReDoS)
  { pattern: /\b(?:rmdir|rd)\b[^;|&]*\/[sqSQ][^;|&]*\s+[a-zA-Z]:\\?$/i, description: 'Recursive wipe of drive root' },
  { pattern: /\b(?:rmdir|rd)\b[^;|&]*\/[sqSQ][^;|&]*(?:\\|\/|\b)(?:windows|system32|program\s+files)\b/i, description: 'System directory deletion' },
  { pattern: /\bdel\b[^;|&]*\/[sfqSFQ][^;|&]*\s+[a-zA-Z]:\\(?:\*|\*\.\*)?$/i, description: 'Recursive wipe of drive root files' },
  { pattern: /\brm\b[^;|&]*(?:-[a-zA-Z]*r|--recursive)[^;|&]*\s+(?:[\/~]|[a-zA-Z]:[\\\/]?|\$HOME)(?:\s|$|[;|&*])/i, description: 'Recursive deletion of root or home directory' },

  // Windows Registry modification/destruction
  { pattern: /\breg\s+(?:delete|add)\s+hk(?:lm|cu|cr|u|cc)/i, description: 'Windows Registry alteration' },

  // Privilege escalation
  { pattern: /\brunas\s+\/user:(?:administrator|admin|system)/i, description: 'Administrative privilege escalation' },

  // Obfuscated or piped execution
  { pattern: /\bpowershell(?:\.exe)?\b[^;|&]*-(?:enc|encodedcommand)\b/i, description: 'Encoded PowerShell command' },
  { pattern: /\b(?:curl|wget|iwr|irm|Invoke-WebRequest|Invoke-RestMethod)\b[^|]*\|\s*(?:iex|Invoke-Expression|bash|sh|pwsh|powershell(?:\.exe)?|cmd(?:\.exe)?)\b/i, description: 'Unchecked network-to-shell pipe execution' }
];

// Patterns that require explicit interactive user confirmation
const ASK_CONFIRMATION_PATTERNS = [
  { pattern: /\bnpm\s+(?:install|i|add)\s+(?:-g|--global)\b/i, description: 'Global npm package installation' },
  { pattern: /\b(?:choco|winget)\s+install\b/i, description: 'Machine-wide package installation' },
  { pattern: /\bpip\s+install\s+(?:--user|--break-system-packages)\b/i, description: 'System Python package installation' }
];

function isWindowsPath(p) {
  return /^[a-zA-Z]:[\\/]/.test(p) || p.startsWith('\\\\');
}

function isSubPath(target, parent, pathImpl, caseInsensitive) {
  let normTarget = pathImpl.resolve(target);
  let normParent = pathImpl.resolve(parent);
  if (caseInsensitive) {
    normTarget = normTarget.toLowerCase();
    normParent = normParent.toLowerCase();
  }
  const prefix = normParent.endsWith(pathImpl.sep) ? normParent : normParent + pathImpl.sep;
  return normTarget === normParent || normTarget.startsWith(prefix);
}

function isPathWithinWorkspace(targetPath, workspacePaths) {
  if (!targetPath || !workspacePaths || !workspacePaths.length) return true;

  const targetIsWin = isWindowsPath(targetPath);
  return workspacePaths.some(ws => {
    const wsIsWin = isWindowsPath(ws);
    if (targetIsWin !== wsIsWin) return false;
    if (targetIsWin) return isSubPath(targetPath, ws, path.win32, true);
    return isSubPath(targetPath, ws, path, process.platform === 'win32');
  });
}

function isAuthorizedScratchDir(cwd) {
  if (isWindowsPath(cwd) && process.platform !== 'win32') {
    return false;
  }

  if (isSubPath(cwd, os.tmpdir(), path, process.platform === 'win32')) {
    return true;
  }

  const slashNormalized = path.resolve(cwd).replace(/\\/g, '/').toLowerCase();
  return (
    slashNormalized.includes('/.gemini/antigravity/brain') ||
    slashNormalized.includes('/antigravity-ide/brain')
  );
}

function evaluateCommand(commandLine, cwd, workspacePaths) {
  if (!commandLine || typeof commandLine !== 'string') {
    return { decision: 'allow' };
  }

  // 1. Check workspace containment
  if (cwd && workspacePaths && workspacePaths.length > 0) {
    if (!isPathWithinWorkspace(cwd, workspacePaths) && !isAuthorizedScratchDir(cwd)) {
      return {
        decision: 'deny',
        reason: `Working directory '${cwd}' is outside the authorized project workspace boundary.`
      };
    }
  }

  // 2. Check strict blacklist
  for (const entry of BLOCKED_COMMAND_PATTERNS) {
    if (entry.pattern.test(commandLine)) {
      return {
        decision: 'deny',
        reason: `Blocked by shell sandbox: ${entry.description} [matched: ${entry.pattern}]`
      };
    }
  }

  // 3. Check interactive confirmation requirements
  for (const entry of ASK_CONFIRMATION_PATTERNS) {
    if (entry.pattern.test(commandLine)) {
      return {
        decision: 'ask',
        reason: `Shell sandbox requires confirmation for: ${entry.description}`
      };
    }
  }

  return { decision: 'allow' };
}

function main() {
  let inputBuffer = '';

  process.stdin.setEncoding('utf8');
  process.stdin.on('data', chunk => {
    inputBuffer += chunk;
  });

  process.stdin.on('end', () => {
    try {
      if (!inputBuffer.trim()) {
        process.stdout.write(JSON.stringify({ decision: 'allow' }));
        return;
      }

      const payload = JSON.parse(inputBuffer);
      const toolCall = payload.toolCall || {};

      if (toolCall.name !== 'run_command') {
        process.stdout.write(JSON.stringify({ decision: 'allow' }));
        return;
      }

      const commandLine = toolCall.args ? toolCall.args.CommandLine : '';
      const cwd = toolCall.args ? toolCall.args.Cwd : process.cwd();
      const workspacePaths = payload.workspacePaths || [];

      const result = evaluateCommand(commandLine, cwd, workspacePaths);

      process.stdout.write(JSON.stringify(result));
    } catch (err) {
      process.stdout.write(JSON.stringify({
        decision: 'deny',
        reason: `shell-sandbox error: ${err.message}`
      }));
    }
  });
}

if (require.main === module) {
  main();
}

module.exports = { isPathWithinWorkspace, evaluateCommand };
