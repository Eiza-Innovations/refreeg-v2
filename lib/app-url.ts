export const appUrl = () =>
  (process.env.NEXT_PUBLIC_APP_URL || "https://www.refreeg.com").replace(
    /\/+$/,
    "",
  );
