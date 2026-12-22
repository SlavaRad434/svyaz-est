export function YandexIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <circle cx="12" cy="12" r="12" fill="#FC3F1D" />
      <path
        d="M13.6 18.5V6.6h-2.1c-1.5 1-3 1.6-4.4 2v1.6h2.2v8.3h2.3z"
        fill="#fff"
      />
    </svg>
  );
}
