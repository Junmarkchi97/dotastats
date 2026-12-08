// Country flag as an image. Emoji flags don't render on Windows (they show as two
// letters), so the SVGs come from flagcdn.com instead.

const regions = new Intl.DisplayNames(["en"], { type: "region" });

export function countryName(code: string) {
  try {
    return regions.of(code.toUpperCase()) ?? code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
}

/** `code` is an ISO 3166 two-letter country code, either case. Renders nothing for anything else. */
export function Flag({ code, height = 14 }: { code: string | null | undefined; height?: number }) {
  if (!code || !/^[a-z]{2}$/i.test(code)) return null;
  const name = countryName(code);
  return (
    <img
      className="flag"
      src={`https://flagcdn.com/${code.toLowerCase()}.svg`}
      alt={name}
      title={name}
      width={Math.round((height * 4) / 3)}
      height={height}
      loading="lazy"
      decoding="async"
    />
  );
}
