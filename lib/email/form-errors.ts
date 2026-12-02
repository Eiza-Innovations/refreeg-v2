/** First error at or below a path, since list items report as `path.3`. */
export const errorUnder = (
  errors: Partial<Record<string, string>>,
  path: string,
) => Object.entries(errors).find(([key]) => key.startsWith(path))?.[1];
