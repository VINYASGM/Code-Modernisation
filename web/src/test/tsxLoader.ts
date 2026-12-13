import fs from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

function isNodeModulesUrl(url: string | undefined): boolean {
  if (!url) return false;
  return url.includes('/node_modules/') || url.includes('\\node_modules\\');
}

function stripQueryAndHash(url: string): string {
  const q = url.indexOf('?');
  const h = url.indexOf('#');
  const cut = q === -1 ? h : h === -1 ? q : Math.min(q, h);
  return cut === -1 ? url : url.slice(0, cut);
}

function resolveRelativeTsOrTsx(specifier: string, parentURL: string): string | null {
  const parentPath = fileURLToPath(stripQueryAndHash(parentURL));
  const parentDir = path.dirname(parentPath);
  const baseTarget = path.resolve(parentDir, specifier);

  const candidates = [
    baseTarget,
    `${baseTarget}.ts`,
    `${baseTarget}.tsx`,
    path.join(baseTarget, 'index.ts'),
    path.join(baseTarget, 'index.tsx'),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return pathToFileURL(candidate).href;
    }
  }
  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (isNodeModulesUrl(context.parentURL)) {
      return nextResolve(specifier, context);
    }

    const cleanSpecifier = stripQueryAndHash(specifier);
    if (cleanSpecifier.endsWith('.css')) {
      const resolvedCssUrl = context.parentURL
        ? new URL(specifier, context.parentURL).href
        : pathToFileURL(path.resolve(process.cwd(), cleanSpecifier)).href;
      return {
        url: resolvedCssUrl,
        shortCircuit: true,
      };
    }

    if (
      context.parentURL &&
      (specifier.startsWith('./') || specifier.startsWith('../'))
    ) {
      const resolvedUrl = resolveRelativeTsOrTsx(cleanSpecifier, context.parentURL);
      if (resolvedUrl) {
        return {
          url: resolvedUrl,
          shortCircuit: true,
        };
      }
    }

    return nextResolve(specifier, context);
  },

  load(url, context, nextLoad) {
    if (isNodeModulesUrl(url)) {
      return nextLoad(url, context);
    }

    const cleanUrl = stripQueryAndHash(url);

    if (cleanUrl.endsWith('.css')) {
      return {
        format: 'module',
        shortCircuit: true,
        source: 'export default {};',
      };
    }

    if (cleanUrl.endsWith('.tsx')) {
      const filePath = fileURLToPath(cleanUrl);
      const source = fs.readFileSync(filePath, 'utf8');
      const transpiled = ts.transpileModule(source, {
        fileName: filePath,
        compilerOptions: {
          jsx: ts.JsxEmit.ReactJSX,
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2022,
          moduleResolution: ts.ModuleResolutionKind.Bundler,
          esModuleInterop: true,
          allowImportingTsExtensions: true,
          verbatimModuleSyntax: false,
        },
      });
      return {
        format: 'module',
        shortCircuit: true,
        source: transpiled.outputText,
      };
    }

    return nextLoad(url, context);
  },
});
