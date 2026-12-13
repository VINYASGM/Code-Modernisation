---
source_file: ".antigravity/scripts/branch-guard.js"
type: "code"
community: "Community 4"
location: "L1"
tags:
  - graphify/code
  - graphify/EXTRACTED
  - community/Community_4
---

# branch-guard.js

## Connections
- [[ACTION_CHECKERS]] - `contains` [EXTRACTED]
- [[GIT_GLOBAL_VALUE_FLAGS]] - `contains` [EXTRACTED]
- [[PROTECTED_BRANCHES]] - `contains` [EXTRACTED]
- [[SAFE_ENV_TEMPLATES]] - `contains` [EXTRACTED]
- [[SENSITIVE_PATH_PATTERNS]] - `contains` [EXTRACTED]
- [[checkGitAdd()]] - `contains` [EXTRACTED]
- [[checkGitBranch()]] - `contains` [EXTRACTED]
- [[checkGitCommit()]] - `contains` [EXTRACTED]
- [[checkGitPush()]] - `contains` [EXTRACTED]
- [[checkGitReset()]] - `contains` [EXTRACTED]
- [[checkPushDelete()]] - `contains` [EXTRACTED]
- [[checkPushRefspec()]] - `contains` [EXTRACTED]
- [[extractGitInvocation()]] - `contains` [EXTRACTED]
- [[findSensitiveFiles()]] - `indirect_call` [INFERRED]
- [[findTrackedSensitiveFiles()]] - `indirect_call` [INFERRED]
- [[getCurrentGitBranch()]] - `contains` [EXTRACTED]
- [[getDelimiterLength()]] - `contains` [EXTRACTED]
- [[getGitFileList()]] - `contains` [EXTRACTED]
- [[hasAnyCommits()]] - `contains` [EXTRACTED]
- [[inspectCommand()]] - `indirect_call` [INFERRED]
- [[isForcePushFlag()]] - `contains` [EXTRACTED]
- [[isProtectedBranch()]] - `indirect_call` [INFERRED]
- [[isSensitiveFile()]] - `indirect_call` [INFERRED]
- [[main()]] - `contains` [EXTRACTED]
- [[open-pr-on-goal.js]] - `imports_from` [EXTRACTED]
- [[path]] - `contains` [EXTRACTED]
- [[splitShellCommands()]] - `indirect_call` [INFERRED]
- [[{ execSync, execFileSync }]] - `contains` [EXTRACTED]

#graphify/code #graphify/EXTRACTED #community/Community_4