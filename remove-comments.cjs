const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { createRequire } = require("node:module");

const root = execFileSync("git", ["rev-parse", "--show-toplevel"], {
  encoding: "utf8",
}).trim();
const req = createRequire(path.join(root, "package.json"));
const babelJestRequire = createRequire(req.resolve("babel-jest"));
const babelCoreRequire = createRequire(babelJestRequire.resolve("@babel/core"));
const parser = babelCoreRequire("@babel/parser");
const postcss = req("postcss");
const write = process.argv.includes("--write");
const files = execFileSync("git", ["ls-files", "-z"], {
  cwd: root,
  maxBuffer: 32 * 1024 * 1024,
})
  .toString()
  .split("\0")
  .filter(Boolean);
const excluded =
  /(^|\/)(node_modules|\.next|dist|build|coverage|vendor|generated|\.git)(\/|$)|(^|\/)(next-env\.d\.ts|.*\.min\.js|.*\.min\.css)$/;
const functional =
  /@|eslint|biome|oxlint|prettier|istanbul|c8\s+ignore|v8\s+ignore|webpack|turbopack|vite-ignore|rollup|sourceMappingURL|sourceURL|license|copyright|SPDX|\bPURE\b|NO_SIDE_EFFECTS|jsxImportSource|jsxRuntime|^\s*[/!*#]|<reference\b|<amd-/i;
function keep(value) {
  return functional.test(value);
}
function blank(value) {
  return value.replace(/[^\r\n\u2028\u2029]/g, " ");
}
function parse(text, file) {
  const ts = /\.[cm]?tsx?$/.test(file);
  const jsx = /\.[jt]sx$/.test(file) || !ts;
  return parser.parse(text, {
    sourceType: "unambiguous",
    plugins: [
      ...(ts ? ["typescript"] : []),
      ...(jsx ? ["jsx"] : []),
      "decorators-legacy",
    ],
    allowReturnOutsideFunction: true,
  });
}
let changed = 0,
  removed = 0,
  preserved = 0,
  failures = 0;
for (const file of files) {
  if (excluded.test(file) || !/\.(?:[cm]?[jt]s|[jt]sx|css)$/.test(file))
    continue;
  const full = path.join(root, file);
  if (!fs.existsSync(full) || !fs.lstatSync(full).isFile()) continue;
  const original = fs.readFileSync(full, "utf8");
  try {
    let output = original,
      count = 0;
    if (file.endsWith(".css")) {
      const ast = postcss.parse(original, { from: file });
      const ranges = [];
      ast.walkComments((node) => {
        if (
          keep(node.text) ||
          original.slice(
            node.source.start.offset,
            node.source.start.offset + 3,
          ) === "/*!"
        ) {
          preserved++;
          return;
        }
        ranges.push([node.source.start.offset, node.source.end.offset + 1]);
      });
      // PostCSS end offsets are exclusive in current versions; locate the actual closing delimiter.
      for (const [start] of ranges.sort((a, b) => b[0] - a[0])) {
        const end = original.indexOf("*/", start + 2) + 2;
        if (end <= start) throw new Error("Invalid CSS comment range");
        output =
          output.slice(0, start) +
          blank(output.slice(start, end)) +
          output.slice(end);
        count++;
      }
      postcss.parse(output, { from: file });
    } else {
      const ast = parse(original, file);
      for (const c of [...ast.comments].reverse()) {
        if (keep(c.value)) {
          preserved++;
          continue;
        }
        output =
          output.slice(0, c.start) +
          blank(output.slice(c.start, c.end)) +
          output.slice(c.end);
        count++;
      }
      parse(output, file);
    }
    if (output !== original) {
      changed++;
      removed += count;
      if (write) fs.writeFileSync(full, output, "utf8");
      console.log(`${write ? "Updated" : "Would update"} ${file} (${count})`);
    }
  } catch (e) {
    failures++;
    console.error(`Skipped ${file}: ${e.message}`);
  }
}
console.log(
  `${write ? "Updated" : "Would update"} ${changed} files; ${removed} comments removed/planned; ${preserved} protected; ${failures} skipped due to errors.`,
);
if (failures) process.exitCode = 1;
