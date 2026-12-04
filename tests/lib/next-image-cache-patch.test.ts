/**
 * @jest-environment node
 */
import { mkdir, mkdtemp, rm, writeFile } from "fs/promises";
import os from "os";
import path from "path";

const { ImageOptimizerCache } = require("next/dist/server/image-optimizer");

describe("patched Next image disk cache", () => {
  let distDir: string;

  async function seed(key: string, bytes: Buffer) {
    const dir = path.join(distDir, "cache", "images", key);
    await mkdir(dir, { recursive: true });
    await writeFile(
      path.join(dir, `60.${Date.now() + 60_000}.etag.up.jpg`),
      bytes,
    );
  }

  beforeAll(async () => {
    distDir = await mkdtemp(path.join(os.tmpdir(), "next-image-cache-"));
    await seed("good", Buffer.alloc(10, 1));
    await seed("empty", Buffer.alloc(0));
  });

  afterAll(() => rm(distDir, { recursive: true, force: true }));

  it("keeps serving the cache when one file is empty", async () => {
    const cache = new ImageOptimizerCache({
      distDir,
      nextConfig: {
        images: { minimumCacheTTL: 60 },
        experimental: { isrFlushToDisk: true },
      },
    });

    expect(await cache.get("empty")).toBeNull();
    expect((await cache.get("good"))?.value.buffer).toHaveLength(10);
  });
});
