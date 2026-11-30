import { afterEach, describe, expect, it } from "vitest";
import { cp, mkdtemp, mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, relative } from "node:path";

import { loadSourceData } from "../scripts/data-source";
import { loadCoverageReviewData } from "../scripts/coverage-review";
import { generateData } from "../scripts/generate-data";
import { buildGeneratedArtifacts } from "../src/data/artifacts";
import type { CrownlineData } from "../src/domain/types";
import { createBoundaryFixture } from "./helpers/boundaryFixtures";

const data: CrownlineData = await loadSourceData();
const coverageReview = await loadCoverageReviewData();
const temporaryRoots: string[] = [];

async function createTemporaryRoot(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "crownline-data-source-"));
  temporaryRoots.push(root);
  return root;
}

async function writeJson(path: string, value: unknown): Promise<void> {
  await mkdir(join(path, ".."), { recursive: true });
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

async function writeSourceTree(root: string, value: CrownlineData = data): Promise<string[]> {
  await writeJson(join(root, "core.json"), {
    schemaVersion: value.schemaVersion,
    chronologyPolicy: value.chronologyPolicy
  });
  await writeJson(join(root, "timeline-sections", "china.json"), value.timelineSections);
  await writeJson(join(root, "regions", "regions.json"), value.regions);
  await writeJson(join(root, "sources", "sources.json"), value.sources);
  await writeJson(join(root, "relationships", "relationships.json"), value.relationships);
  await writeJson(join(root, "events", "events.json"), value.events);
  await writeJson(join(root, "geography", "geographic-snapshots.json"), value.geographicSnapshots);
  await writeJson(join(root, "boundaries", "boundary-snapshots.json"), value.boundarySnapshots);
  await writeJson(join(root, "coverage", "coverage-review.json"), coverageReview);
  await cp(join(process.cwd(), "src/data/source/reviews"), join(root, "reviews"), {
    recursive: true
  });

  const sectionEntityIds = new Set(value.timelineSections.flatMap(({ entityIds }) => entityIds));
  const firstPolityByPersonId = new Map<string, string>();
  value.reigns.forEach(({ personId, polityId }) => {
    if (!firstPolityByPersonId.has(personId)) firstPolityByPersonId.set(personId, polityId);
  });
  const paths: string[] = [];
  for (const [index, entity] of value.entities.entries()) {
    const directory = sectionEntityIds.has(entity.id) ? "china" : "world";
    const path = join(root, "entities", directory, `${entity.id}.json`);
    paths.push(path);
    await writeJson(path, {
      order: (index + 1) * 10,
      entities: [entity],
      persons: value.persons.filter(({ id }) => firstPolityByPersonId.get(id) === entity.id),
      reigns: value.reigns.filter(({ polityId }) => polityId === entity.id),
      reignVacancies: value.reignVacancies.filter(({ polityId }) => polityId === entity.id)
    });
  }
  return paths;
}

async function readJson(path: string): Promise<unknown> {
  return JSON.parse(await readFile(path, "utf8"));
}

afterEach(async () => {
  await Promise.all(temporaryRoots.splice(0).map((root) => rm(root, { recursive: true })));
});

describe("源数据分片", () => {
  it("仅复制源文件的全新检出也能生成数据，不依赖本地空目录", async () => {
    const root = await createTemporaryRoot();
    const sourceRoot = join(root, "source");
    const originalRoot = join(process.cwd(), "src/data/source");
    const files = await readdir(originalRoot, { recursive: true, withFileTypes: true });
    for (const file of files) {
      if (!file.isFile()) continue;
      const originalPath = join(file.parentPath, file.name);
      const targetPath = join(sourceRoot, relative(originalRoot, originalPath));
      await mkdir(join(targetPath, ".."), { recursive: true });
      await cp(originalPath, targetPath);
    }

    const toolOutputRoot = join(root, "tool-output");
    const publicOutputRoot = join(root, "public-output");
    await generateData({ sourceRoot, toolOutputRoot, publicOutputRoot });

    expect(await readJson(join(toolOutputRoot, "crownline-data.json"))).toEqual(data);
    expect(await readJson(join(publicOutputRoot, "boundaries.json"))).toEqual(
      buildGeneratedArtifacts(data).boundaries
    );
  });

  it("按显式顺序无损聚合完整数据", async () => {
    const sourceRoot = await createTemporaryRoot();
    await writeSourceTree(sourceRoot);

    expect(await loadSourceData(sourceRoot)).toEqual(data);
  });

  it("拒绝文件名与主实体 ID 不一致的分片", async () => {
    const sourceRoot = await createTemporaryRoot();
    const [firstPath] = await writeSourceTree(sourceRoot);
    if (!firstPath) throw new Error("测试分片缺失");
    await rename(firstPath, join(firstPath, "..", `wrong-${basename(firstPath)}`));

    await expect(loadSourceData(sourceRoot)).rejects.toThrow("文件名必须与主实体 ID 一致");
  });

  it("拒绝重复的实体顺序", async () => {
    const sourceRoot = await createTemporaryRoot();
    const [, secondPath] = await writeSourceTree(sourceRoot);
    if (!secondPath) throw new Error("测试分片不足");
    const fragment = (await readJson(secondPath)) as Record<string, unknown>;
    await writeJson(secondPath, { ...fragment, order: 10 });

    await expect(loadSourceData(sourceRoot)).rejects.toThrow("order 10 重复");
  });

  it("生成完整工具数据、首屏索引、独立地理数据和实体详情", async () => {
    const root = await createTemporaryRoot();
    const sourceRoot = join(root, "source");
    const toolOutputRoot = join(root, "tool-output");
    const publicOutputRoot = join(root, "public-output");
    await writeSourceTree(sourceRoot);

    const summary = await generateData({ sourceRoot, toolOutputRoot, publicOutputRoot });

    expect(summary).toMatchObject({
      entities: 171,
      details: 171,
      geographicSnapshots: data.geographicSnapshots.length,
      boundarySnapshots: data.boundarySnapshots.length
    });
    expect(summary.persons).toBe(data.persons.length);
    expect(summary.reigns).toBe(data.reigns.length);
    expect(await readJson(join(toolOutputRoot, "crownline-data.json"))).toEqual(data);
    expect(await readJson(join(toolOutputRoot, "coverage-report.json"))).toMatchObject({
      reportVersion: 4,
      dataSchemaVersion: 5,
      totals: { entities: 171, polities: 168 },
      topLevelRegions: expect.arrayContaining([
        expect.objectContaining({ regionId: "region-central-asia", directPolityCount: 8 }),
        expect.objectContaining({ regionId: "region-central-africa", directPolityCount: 2 }),
        expect.objectContaining({ regionId: "region-oceania", directPolityCount: 2 })
      ])
    });
    expect(await readJson(join(publicOutputRoot, "index.json"))).toMatchObject({
      schemaVersion: 5
    });
    expect(await readJson(join(publicOutputRoot, "geography.json"))).toEqual(
      buildGeneratedArtifacts(data).geography
    );
    expect(await readJson(join(publicOutputRoot, "boundaries.json"))).toEqual(
      buildGeneratedArtifacts(data).boundaries
    );
    expect(await readJson(join(publicOutputRoot, "details", "polity-cn-tang.json"))).toMatchObject({
      entityId: "polity-cn-tang"
    });
  });

  it("坏数据不会替换上一套公开产物", async () => {
    const root = await createTemporaryRoot();
    const sourceRoot = join(root, "source");
    const toolOutputRoot = join(root, "tool-output");
    const publicOutputRoot = join(root, "public-output");
    await writeSourceTree(sourceRoot);
    await writeJson(join(publicOutputRoot, "sentinel.json"), { stable: true });
    await writeJson(join(sourceRoot, "core.json"), {
      schemaVersion: 2,
      chronologyPolicy: data.chronologyPolicy
    });

    await expect(generateData({ sourceRoot, toolOutputRoot, publicOutputRoot })).rejects.toThrow(
      "历史数据校验失败"
    );
    expect(await readJson(join(publicOutputRoot, "sentinel.json"))).toEqual({ stable: true });
  });

  it("重复生成的独立疆域产物保持字节级确定性", async () => {
    const root = await createTemporaryRoot();
    const sourceRoot = join(root, "source");
    const toolOutputRoot = join(root, "tool-output");
    const publicOutputRoot = join(root, "public-output");
    await writeSourceTree(sourceRoot);

    await generateData({ sourceRoot, toolOutputRoot, publicOutputRoot });
    const first = await readFile(join(publicOutputRoot, "boundaries.json"), "utf8");
    await generateData({ sourceRoot, toolOutputRoot, publicOutputRoot });
    const second = await readFile(join(publicOutputRoot, "boundaries.json"), "utf8");

    expect(second).toBe(first);
  });

  it("无效覆盖审查数据会阻止生成", async () => {
    const root = await createTemporaryRoot();
    const sourceRoot = join(root, "source");
    const toolOutputRoot = join(root, "tool-output");
    const publicOutputRoot = join(root, "public-output");
    await writeSourceTree(sourceRoot);
    await writeJson(join(sourceRoot, "coverage", "coverage-review.json"), {
      entries: [
        {
          entityId: "polity-missing",
          dimension: "localNames",
          status: "pending-review",
          note: "待审查。"
        }
      ]
    });

    await expect(generateData({ sourceRoot, toolOutputRoot, publicOutputRoot })).rejects.toThrow(
      "覆盖审查文件校验失败"
    );
  });

  it("未经批准的疆域阻止生成且保留原有工具与浏览器产物", async () => {
    const root = await createTemporaryRoot();
    const sourceRoot = join(root, "source");
    const toolOutputRoot = join(root, "tool-output");
    const publicOutputRoot = join(root, "public-output");
    const fixture = createBoundaryFixture();
    await writeSourceTree(sourceRoot, {
      ...data,
      boundarySnapshots: fixture.boundarySnapshots,
      sources: [...data.sources, ...fixture.sources]
    });
    await writeJson(join(toolOutputRoot, "sentinel.json"), { stable: true });
    await writeJson(join(publicOutputRoot, "sentinel.json"), { stable: true });
    await expect(generateData({ sourceRoot, toolOutputRoot, publicOutputRoot })).rejects.toThrow(
      "BOUNDARY_EVIDENCE_APPROVAL_REQUIRED"
    );
    expect(await readJson(join(toolOutputRoot, "sentinel.json"))).toEqual({ stable: true });
    expect(await readJson(join(publicOutputRoot, "sentinel.json"))).toEqual({ stable: true });
  });

  it("并发生成不会冲突", async () => {
    const root = await createTemporaryRoot();
    const sourceRoot = join(root, "source");
    const toolOutputRoot = join(root, "tool-output");
    const publicOutputRoot = join(root, "public-output");
    await writeSourceTree(sourceRoot);

    const summaries = await Promise.all(
      Array.from({ length: 4 }, () =>
        generateData({ sourceRoot, toolOutputRoot, publicOutputRoot })
      )
    );

    expect(summaries.every((summary) => summary.entities === summaries[0]?.entities)).toBe(true);
    expect(await readJson(join(toolOutputRoot, "crownline-data.json"))).toEqual(data);
  });
});
