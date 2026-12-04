// Errors raised by wallets, extensions and in-app browsers, not by our code.
// Keep each pattern narrow so real app errors still report.
const NOISE_MESSAGES = [
  /window\.ethereum\.selectedAddress/,
  /Failed to connect to MetaMask/,
  /SCDynimacBridge/,
  /__firefox__|chrome\.runtime|extension context invalidated/i,
];

const NOISE_SCRIPTS = [/-extension:|__firefox__/, /\/executors\/\d+\.js/];

const matches = (patterns: RegExp[], text: string) =>
  patterns.some((pattern) => pattern.test(text));

/**
 * @param message the error message
 * @param sources stack trace or frame file names
 */
export function isThirdPartyNoise(message: string, sources = ""): boolean {
  return matches(NOISE_MESSAGES, message) || matches(NOISE_SCRIPTS, sources);
}
