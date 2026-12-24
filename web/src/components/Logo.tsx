/** The mark of OpenVision: a cube as the pupil of an eye. The files in `docs/logo` contain the same shapes. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="6 6 52 52" className={className} aria-hidden>
      <path fill="currentColor" fillRule="evenodd" d="M6 6H32A26 26 0 0 1 58 32V58H32A26 26 0 0 1 6 32ZM32 13L48.45 22.50L48.45 41.50L32 51L15.55 41.50L15.55 22.50Z" />
      <path fill="#ff4f1f" d="M32 30.50L19.88 23.50L32 16.50L44.12 23.50ZM33.30 32.75L45.42 25.75L45.42 39.75L33.30 46.75ZM30.70 32.75L30.70 46.75L18.58 39.75L18.58 25.75Z" />
    </svg>
  );
}
