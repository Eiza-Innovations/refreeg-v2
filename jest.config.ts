/**
 * Jest configuration for unit tests only.
 * E2E tests use Playwright: run with `pnpm run test:e2e`.
 *
 * Run unit tests with: `pnpm run test` (do not use `bun test`).
 * https://jestjs.io/docs/configuration
 */
import type { Config } from "jest";
import nextJest from "next/jest.js";
import path from "node:path";

const rootDir = process.cwd();

const createJestConfig = nextJest({
  dir: "./",
});

const config: Config = {
  clearMocks: true,
  collectCoverage: true,
  collectCoverageFrom: [
    "lib/health/**/*.ts",
    "!lib/health/types.ts",
    "lib/utils.ts",
    "app/api/health/**/*.ts",
    "!**/*.d.ts",
  ],
  coverageDirectory: "coverage",
  coveragePathIgnorePatterns: ["/node_modules/", "/e2e/"],
  coverageThreshold: {
    global: {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },

    "app/api/health/route.ts": {
      statements: 83,
    },
    "app/api/health/database/route.ts": {
      statements: 83,
    },
  },
  moduleFileExtensions: ["ts", "tsx", "js", "jsx", "json"],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/$1",
    "^next-auth$": "<rootDir>/__mocks__/next-auth.ts",
    "^next-auth/react$": "<rootDir>/__mocks__/next-auth-react.ts",
    "^next/navigation$": "<rootDir>/__mocks__/next-navigation.ts",
    "^nextjs-toploader/app$": "<rootDir>/__mocks__/next-navigation.ts",
    "^next/cache$": "<rootDir>/__mocks__/next-cache.ts",
    "^server-only$": "<rootDir>/__mocks__/styleMock.js",
    "\\.(css|less|scss|sass)$": "<rootDir>/__mocks__/styleMock.js",
  },
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  testEnvironment: "jsdom",
  testMatch: ["**/__tests__/**/*.[jt]s?(x)", "**/tests/**/*.test.[jt]s?(x)"],
  testPathIgnorePatterns: ["/node_modules/", "/e2e/"],
  transform: {
    "^.+\\.(ts|tsx|js|jsx)$": [
      "babel-jest",
      { configFile: path.resolve(rootDir, "babel.jest.config.js") },
    ],
  },
};

const esmPackages = [
  "@tanstack/react-table",
  "@tanstack/table-core",
  "@auth/prisma-adapter",
  "@auth/core",
  "next-auth",
];

const jestConfig = createJestConfig(config);

export default async () => {
  const resolved = await jestConfig();
  resolved.transformIgnorePatterns = [
    `/node_modules/(?!.pnpm)(?!(${esmPackages.join("|")})/)`,
    `/node_modules/.pnpm/(?!(${esmPackages.map((name) => name.replace("/", "\\+")).join("|")})@)`,
    "^.+\\.module\\.(css|sass|scss)$",
  ];
  return resolved;
};
