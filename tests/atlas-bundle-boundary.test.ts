import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const REPO_ROOT = resolve(import.meta.dirname, "..");

describe("文明图谱分包与懒加载边界", () => {
  it("App.tsx 必须通过 React.lazy 按需加载 AtlasView，时间轴首屏不静态引入图谱或 MapLibre", () => {
    const appSource = readFileSync(resolve(REPO_ROOT, "src/app/App.tsx"), "utf8");
    const staticImports = [
      ...appSource.matchAll(/^\s*import\s+[\s\S]*?from\s+["']([^"']+)["']/gm)
    ].map((match) => match[1] ?? "");

    expect(staticImports.some((spec) => /AtlasView|maplibre-gl|atlasWebGL/i.test(spec))).toBe(
      false
    );
    expect(appSource).toMatch(
      /lazy\(\(\)\s*=>\s*import\(\s*["']\.\.\/components\/atlas\/AtlasView["']/
    );
    expect(appSource).toMatch(/<Suspense\b/);
  });

  it("browseState.ts 不得在运行时静态引入 maplibre-gl 或重型 atlas 模块", () => {
    const browseStateSource = readFileSync(resolve(REPO_ROOT, "src/domain/browseState.ts"), "utf8");
    const nonTypeImports = [
      ...browseStateSource.matchAll(/^\s*import\s+(?!type\b)[\s\S]*?from\s+["']([^"']+)["']/gm)
    ].map((match) => match[1] ?? "");
    const dynamicImports = [...browseStateSource.matchAll(/import\(\s*["']([^"']+)["']\s*\)/g)].map(
      (match) => match[1] ?? ""
    );

    expect(
      [...nonTypeImports, ...dynamicImports].some((spec) => /maplibre|atlas/i.test(spec))
    ).toBe(false);
  });

  it("styles.css 不得静态引入 atlas.css 或 map.css，atlas.css 由懒加载的 AtlasView 按需加载", () => {
    const stylesSource = readFileSync(resolve(REPO_ROOT, "src/styles/styles.css"), "utf8");
    expect(stylesSource).not.toMatch(/@import\s+["']\.\/atlas\.css["']/);
    expect(stylesSource).not.toMatch(/@import\s+["']\.\/map\.css["']/);

    const atlasViewSource = readFileSync(
      resolve(REPO_ROOT, "src/components/atlas/AtlasView.tsx"),
      "utf8"
    );
    expect(atlasViewSource).toMatch(/import\s+["']\.\.\/\.\.\/styles\/atlas\.css["']/);
  });
});
