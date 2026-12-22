export function WeightDecaySvg() {
  return (
    <svg viewBox="0 0 320 120" width="100%" role="img" aria-label="Свежие замеры весят больше старых">
      <rect x="0" y="0" width="320" height="120" rx="8" fill="#f2f5f9" />
      {[0, 1, 2, 3, 4].map((i) => (
        <line key={i} x1="30" y1={20 + i * 20} x2="310" y2={20 + i * 20} stroke="#dde3ec" strokeWidth="1" />
      ))}
      <path
        d="M30 20 C 80 30, 120 60, 170 80 S 260 100, 310 104"
        fill="none"
        stroke="#1f5fd0"
        strokeWidth="2.5"
      />
      <circle cx="46" cy="22" r="6" fill="#2fb26d" />
      <circle cx="120" cy="52" r="5" fill="#e8a13c" />
      <circle cx="200" cy="88" r="4.5" fill="#d64545" />
      <text x="46" y="14" textAnchor="middle" fontSize="10" fill="#444">
        сегодня
      </text>
      <text x="120" y="44" textAnchor="middle" fontSize="10" fill="#444">
        ~7 дней
      </text>
      <text x="200" y="80" textAnchor="middle" fontSize="10" fill="#444">
        ~30 дней
      </text>
      <text x="170" y="114" textAnchor="middle" fontSize="10" fill="#666">
        вес замера падает с возрастом
      </text>
    </svg>
  );
}
