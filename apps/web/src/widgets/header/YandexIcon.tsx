export function YandexIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <rect width="24" height="24" rx="6" fill="#FC3F1D" />
      <text
        x="12"
        y="17.5"
        textAnchor="middle"
        fontSize="14"
        fontWeight="700"
        fontFamily="-apple-system, 'Helvetica Neue', Arial, sans-serif"
        fill="#fff"
      >
        Я
      </text>
    </svg>
  );
}
