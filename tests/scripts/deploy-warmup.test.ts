import { existsSync, readFileSync } from "fs";
import path from "path";

const script = readFileSync(
  path.join(process.cwd(), "scripts/remote-deploy.sh"),
  "utf8",
);

describe("deploy image warm-up", () => {
  const images = script.match(/^for img in (.+); do$/m)![1].split(" ");

  it.each(images)("%s exists in public/ and can be optimized", (image) => {
    expect(existsSync(path.join(process.cwd(), "public", image))).toBe(true);
    expect(image.endsWith(".svg")).toBe(false);
  });
});
