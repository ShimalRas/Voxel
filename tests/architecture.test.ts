import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { createEngineRuntime } from '../src/engine/core/EngineRuntime';
import { compatibilityConfig } from './fixtures/fantasyScenario';

function imports(file: string, runtimeOnly: boolean): string[] {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  const result: string[] = [];
  function visit(node: ts.Node): void {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      if (!node.moduleSpecifier || !ts.isStringLiteral(node.moduleSpecifier)) return;
      if (runtimeOnly) {
        if (ts.isImportDeclaration(node) && node.importClause) {
          if (node.importClause.isTypeOnly) return;
          const bindings = node.importClause.namedBindings;
          if (!node.importClause.name && bindings && ts.isNamedImports(bindings) &&
            bindings.elements.every((element) => element.isTypeOnly)) return;
        }
        if (ts.isExportDeclaration(node)) {
          if (node.isTypeOnly) return;
          if (node.exportClause && ts.isNamedExports(node.exportClause) &&
            node.exportClause.elements.every((element) => element.isTypeOnly)) return;
        }
      }
      result.push(node.moduleSpecifier.text);
    } else if (ts.isCallExpression(node) && node.arguments.length === 1 &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        ts.isIdentifier(node.expression) && node.expression.text === 'require') &&
      ts.isStringLiteral(node.arguments[0])) {
      result.push(node.arguments[0].text);
    } else if (ts.isImportEqualsDeclaration(node) &&
      (!runtimeOnly || !node.isTypeOnly) && ts.isExternalModuleReference(node.moduleReference) &&
      node.moduleReference.expression && ts.isStringLiteral(node.moduleReference.expression)) {
      result.push(node.moduleReference.expression.text);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return result;
}

function runtimeGraph(entry: string) {
  const visited = new Set<string>(), packages = new Set<string>();
  function visit(file: string) {
    if (visited.has(file)) return;
    visited.add(file);
    for (const specifier of imports(file, true)) {
      if (!specifier.startsWith('.')) { packages.add(specifier); continue; }
      const resolved = ts.resolveModuleName(specifier, file, {
        moduleResolution: ts.ModuleResolutionKind.Bundler, module: ts.ModuleKind.ESNext,
      }, ts.sys).resolvedModule;
      if (!resolved) throw new Error(`Unresolved import ${specifier} from ${file}`);
      visit(resolved.resolvedFileName);
    }
  }
  visit(path.resolve(entry));
  return { files: [...visited].map((file) => path.relative(process.cwd(), file).replaceAll('\\', '/')), packages: [...packages] };
}

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? sourceFiles(file) : /\.tsx?$/.test(file) ? [file] : [];
  });
}

describe('Engine architecture boundaries', () => {
  it('never imports applications or UI stores from engine modules, including type imports', () => {
    const violations: string[] = [];
    for (const file of sourceFiles('src/engine')) for (const specifier of imports(file, false)) {
      const resolved = path.resolve(path.dirname(file), specifier).replaceAll('\\', '/');
      if (/\/(apps|studio|stores)\//.test(resolved) || /^(react|zustand|react-dom)(\/|$)/.test(specifier)) {
        violations.push(`${file}: ${specifier}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it.each(['src/engine/index.ts', 'src/engine/core/EngineRuntime.ts'])(
    'keeps the headless runtime import graph free of Fantasy and graphical implementations: %s', (entry) => {
      const graph = runtimeGraph(entry);
      expect(graph.packages.filter((name) => /^(three|react|react-dom|zustand)(\/|$)/.test(name))).toEqual([]);
      const prohibited = /^src\/plugins\/|\/(apps|studio|civilization|magic|godmode|behaviors)\/|EntitySpecies\.ts$|EntityStats\.ts$|(?:SceneRenderer|EntityRenderer|EffectsRenderer|ThreeRenderAdapter)\.ts$/;
      expect(graph.files.filter((file) => prohibited.test(file))).toEqual([]);
    },
  );

  it('initializes isolated, zero-DOM runtimes with independent default registry definitions', () => {
    expect(typeof document).toBe('undefined');
    const a = createEngineRuntime({ config: compatibilityConfig() });
    const b = createEngineRuntime({ config: compatibilityConfig() });
    try {
      expect(a.getSnapshot().entityCount).toBe(0);
      expect(a.getSnapshot().enabledPlugins).toHaveLength(0);
      expect(a.voxelRegistry).not.toBe(b.voxelRegistry);
      expect(a.voxelRegistry.get(1)).not.toBe(b.voxelRegistry.get(1));
      a.voxelRegistry.register({ ...a.voxelRegistry.get(1)!, collision: 'none', solid: false });
      expect(a.worldQuery.isOccupied(0, 16, 0).occupied).toBe(false);
      expect(b.worldQuery.isOccupied(0, 16, 0).occupied).toBe(true);
      expect(() => Object.assign(b.voxelRegistry.get(1)!, { collision: 'none' })).toThrow();
    } finally { a.dispose(); b.dispose(); }
  });
});
