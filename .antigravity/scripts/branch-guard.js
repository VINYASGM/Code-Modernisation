#!/usr/bin/env node
/**
 * branch-guard.js
 * Antigravity PreToolUse Hook Handler
 * 
 * Enforces branch locking and sensitive-file policies on git operations:
 * - Prevents direct pushes, branch deletions, and force pushes to protected branches.
 * - Prevents direct commits on protected branches.
 * - Prevents staging, committing, or pushing sensitive/unwanted files (.env, keys, caches, temp tests, prd.json).
 */

const { execSync, execFileSync } = require('child_process');
const path = require('path');

const PROTECTED_BRANCHES = ['main', 'master', 'production', 'prod', 'release', 'releases', 'stable'];

const GIT_GLOBAL_VALUE_FLAGS = new Set([
  '-C', '-c', '--git-dir', '--work-tree', '--namespace', '--exec-path', '--super-prefix', '--config-env'
]);

const SAFE_ENV_TEMPLATES = new Set(['.env.example', '.env.template', '.env.sample']);

const SENSITIVE_PATH_PATTERNS = [
  /(^|\/)\.env($|\.)/i,
  /\.(pem|key|p12|pfx|jks|keystore|secret)$/i,
  /(^|\/)[^/]*credentials[^/]*\.json$/i,
  /(^|\/)secrets(\/|$)/i,
  /(^|\/)(\.antigravity\/\.cache|graphify-out|node_modules|coverage|\.nyc_output)(\/|$)/i,
  /(^|\/)tests\/(temp|temp-[^/]+)(\/|$)/i,
  /(^|\/)tests\/test-prd\.json$/i,
  /\.local\.test\.[^/]+$/i,
  /(^|\/)prd\.json$/i,
  /\.(bak|tmp|orig|log)$/i,
  /\.obsidian\/(workspace[^/]*\.json|cache)$/i
];

function isProtectedBranch(branchName) {
  if (!branchName) return false;
  const clean = branchName
    .trim()
    .replace(/^\+/, '')
    .replace(/^origin\//i, '')
    .replace(/^refs\/heads\//i, '');
  return PROTECTED_BRANCHES.some(b => clean.toLowerCase() === b || clean.toLowerCase().startsWith(b + '/'));
}

function isSensitiveFile(filePath) {
  if (!filePath || typeof filePath !== 'string') return false;
  const normalized = filePath.trim().replace(/^["']|["']$/g, '').replace(/\\/g, '/');
  if (!normalized) return false;

  const baseName = path.posix.basename(normalized).toLowerCase();
  if (SAFE_ENV_TEMPLATES.has(baseName)) return false;

  return SENSITIVE_PATH_PATTERNS.some(pattern => pattern.test(normalized));
}

function findSensitiveFiles(files) {
  return (files || []).filter(isSensitiveFile);
}

function getGitFileList(gitArgs, cwd) {
  try {
    const out = execFileSync('git', gitArgs, {
      cwd: cwd || process.cwd(),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 3000
    });
    return out.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  } catch {
    return [];
  }
}

function findTrackedSensitiveFiles(cwd) {
  return findSensitiveFiles(getGitFileList(['ls-files'], cwd));
}

function getCurrentGitBranch(cwd) {
  try {
    return execSync('git rev-parse --abbrev-ref HEAD', {
      cwd: cwd || process.cwd(),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 3000
    }).trim();
  } catch {
    return null;
  }
}

function hasAnyCommits(cwd) {
  try {
    execSync('git rev-parse --verify HEAD', {
      cwd: cwd || process.cwd(),
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 3000
    });
    return true;
  } catch {
    return false;
  }
}

function getDelimiterLength(str, idx, quote) {
  if (quote) return 0;
  const two = str.slice(idx, idx + 2);
  if (two === '&&' || two === '||') return 2;
  if (str[idx] === ';' || str[idx] === '|') return 1;
  return 0;
}

/**
 * Splits a shell command line on &&, ||, ;, | while respecting single and double quotes.
 */
function splitShellCommands(commandLine) {
  const parts = [];
  let current = '';
  let quote = null;

  for (let i = 0; i < commandLine.length; i++) {
    const ch = commandLine[i];
    if (ch === '\\' && quote !== "'" && i + 1 < commandLine.length) {
      current += ch + commandLine[++i];
      continue;
    }
    if ((ch === '"' || ch === "'") && (!quote || quote === ch)) {
      quote = quote ? null : ch;
      current += ch;
      continue;
    }
    const delLen = getDelimiterLength(commandLine, i, quote);
    if (delLen > 0) {
      parts.push(current);
      current = '';
      i += delLen - 1;
      continue;
    }
    current += ch;
  }
  if (current) parts.push(current);
  return parts;
}

/**
 * Extracts git subcommand action, args, and optional -C working directory override.
 */
function extractGitInvocation(subCommand, defaultCwd) {
  const match = subCommand.match(/\bgit(?:\.exe)?\s+(.*)/i);
  if (!match) return null;

  const tokens = match[1].trim().split(/\s+/).filter(Boolean);
  let effectiveCwd = defaultCwd;
  let idx = 0;

  while (idx < tokens.length && tokens[idx].startsWith('-')) {
    const flag = tokens[idx];
    if (flag === '-C' && idx + 1 < tokens.length) {
      effectiveCwd = path.resolve(effectiveCwd || process.cwd(), tokens[idx + 1]);
      idx += 2;
    } else if (GIT_GLOBAL_VALUE_FLAGS.has(flag)) {
      idx += 2;
    } else {
      idx += 1;
    }
  }

  if (idx >= tokens.length) return null;
  return {
    action: tokens[idx].toLowerCase(),
    args: tokens.slice(idx + 1),
    cwd: effectiveCwd
  };
}

function checkPushRefspec(arg) {
  const refParts = arg.split(':');
  const targetRef = refParts[refParts.length - 1];

  if (isProtectedBranch(targetRef) || isProtectedBranch(arg)) {
    return {
      allow: false,
      reason: `Direct push to protected branch '${arg}' is locked by branch-guard policy. Please push to a feature branch and open a PR.`
    };
  }
  if (arg.startsWith(':') && isProtectedBranch(arg.slice(1))) {
    return {
      allow: false,
      reason: `Deleting protected remote branch '${arg.slice(1)}' is forbidden.`
    };
  }
  return null;
}

function isForcePushFlag(arg) {
  return arg === '-f' || arg === '--force' || arg.startsWith('--force-with-lease');
}

function checkPushDelete(args, nonFlagArgs) {
  if (!args.includes('--delete') && !args.includes('-d')) return null;
  const branchArg = nonFlagArgs.find(a => a !== 'origin');
  if (branchArg && isProtectedBranch(branchArg)) {
    return { allow: false, reason: `Deleting protected branch '${branchArg}' via push --delete is forbidden.` };
  }
  return null;
}

function checkGitPush(args, cwd) {
  let isForce = false;
  const nonFlagArgs = [];

  for (const arg of args) {
    if (isForcePushFlag(arg)) {
      isForce = true;
      continue;
    }
    if (arg.startsWith('-')) continue;

    nonFlagArgs.push(arg);
    if (arg.startsWith('+') || arg.includes(':+')) isForce = true;

    const denied = checkPushRefspec(arg);
    if (denied) return denied;
  }

  const deleteDenied = checkPushDelete(args, nonFlagArgs);
  if (deleteDenied) return deleteDenied;

  if (nonFlagArgs.length < 2) {
    const currentBranch = getCurrentGitBranch(cwd);
    if (currentBranch && isProtectedBranch(currentBranch)) {
      return { allow: false, reason: `Active branch is protected ('${currentBranch}'). Direct push is locked.` };
    }
  }

  if (isForce) {
    return { allow: false, reason: 'Force-pushing is strictly prohibited by branch-guard safety policy.' };
  }

  const trackedSensitive = findTrackedSensitiveFiles(cwd);
  if (trackedSensitive.length > 0) {
    return {
      allow: false,
      reason: `Blocked push: sensitive or ignored files are tracked in Git (${trackedSensitive.join(', ')}). Untrack them first with: git rm --cached ${trackedSensitive.join(' ')}`
    };
  }

  return { allow: true };
}

function checkGitAdd(args) {
  if (args.includes('-f') || args.includes('--force')) {
    return {
      allow: false,
      reason: 'Force-staging ignored files with git add -f/--force is blocked by branch-guard policy.'
    };
  }

  const sensitiveTargets = args.filter(a => !a.startsWith('-') && isSensitiveFile(a));
  if (sensitiveTargets.length > 0) {
    return {
      allow: false,
      reason: `Staging sensitive or unwanted files (${sensitiveTargets.join(', ')}) is blocked by branch-guard policy.`
    };
  }

  return { allow: true };
}

function checkGitBranch(args) {
  const mutatingFlags = new Set(['-d', '-D', '--delete', '-m', '-M', '-f', '--force']);
  const isMutating = args.some(arg => mutatingFlags.has(arg));
  if (!isMutating) return { allow: true };

  for (const arg of args) {
    if (!arg.startsWith('-') && isProtectedBranch(arg)) {
      return { allow: false, reason: `Modifying or deleting protected branch '${arg}' is locked.` };
    }
  }
  return { allow: true };
}

function checkGitCommit(cwd) {
  if (hasAnyCommits(cwd)) {
    const currentBranch = getCurrentGitBranch(cwd);
    if (currentBranch && isProtectedBranch(currentBranch)) {
      return {
        allow: false,
        reason: `Direct commits on protected branch '${currentBranch}' are locked. Please switch to a feature branch first (e.g. 'git checkout -b feature/...').`
      };
    }
  }

  const stagedSensitive = findSensitiveFiles(getGitFileList(['diff', '--cached', '--name-only'], cwd));
  if (stagedSensitive.length > 0) {
    return {
      allow: false,
      reason: `Blocked commit: sensitive or ignored files are staged (${stagedSensitive.join(', ')}). Unstage with: git reset HEAD ${stagedSensitive.join(' ')}`
    };
  }

  return { allow: true };
}

function checkGitReset(args, cwd) {
  if (!args.includes('--hard')) return { allow: true };
  const currentBranch = getCurrentGitBranch(cwd);
  if (currentBranch && isProtectedBranch(currentBranch)) {
    return {
      allow: false,
      reason: `Hard reset on protected branch '${currentBranch}' is locked to prevent unrecoverable history loss.`
    };
  }
  return { allow: true };
}

const ACTION_CHECKERS = {
  add: (args) => checkGitAdd(args),
  stage: (args) => checkGitAdd(args),
  push: (args, cwd) => checkGitPush(args, cwd),
  branch: (args) => checkGitBranch(args),
  commit: (_args, cwd) => checkGitCommit(cwd),
  reset: (args, cwd) => checkGitReset(args, cwd)
};

function inspectCommand(commandLine, cwd) {
  if (!commandLine || typeof commandLine !== 'string') {
    return { allow: true };
  }

  const subCommands = splitShellCommands(commandLine);
  for (const rawSub of subCommands) {
    const sub = rawSub.trim();
    if (!sub) continue;

    const invocation = extractGitInvocation(sub, cwd);
    if (!invocation) continue;

    const checker = ACTION_CHECKERS[invocation.action];
    if (!checker) continue;

    const result = checker(invocation.args, invocation.cwd);
    if (!result.allow) return result;
  }

  return { allow: true };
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
      const result = inspectCommand(commandLine, cwd);

      process.stdout.write(JSON.stringify(result.allow
        ? { decision: 'allow' }
        : { decision: 'deny', reason: result.reason }
      ));
    } catch (err) {
      // In case of unexpected error, fail-safe with diagnostic
      process.stdout.write(JSON.stringify({
        decision: 'deny',
        reason: `branch-guard error: ${err.message}`
      }));
    }
  });
}

if (require.main === module) {
  main();
}

module.exports = { isProtectedBranch, isSensitiveFile, findSensitiveFiles, findTrackedSensitiveFiles, inspectCommand, splitShellCommands };
