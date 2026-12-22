export function GridColorsSvg() {
  const cells: Array<{ fill: string; label: string }> = [
    { fill: '#2fb26d', label: '≥80% прошли профиль' },
    { fill: '#e8a13c', label: '≥50% прошли профиль' },
    { fill: '#d64545', label: '<50% прошли профиль' },
    { fill: '#b8c0cc', label: 'мало данных' },
  ];
  return (
    <svg viewBox="0 0 320 110" width="100%" role="img" aria-label="Пример раскраски сетки">
      <rect x="0" y="0" width="320" height="110" rx="8" fill="#f2f5f9" />
      {[
        [0, 0],
        [1, 0],
        [2, 0],
        [0, 1],
        [1, 1],
        [2, 1],
      ].map((position, i) => {
        const col = position[0]!;
        const row = position[1]!;
        const cell = cells[i % 4]!;
        return (
          <g key={i}>
            <rect
              x={20 + col * 60}
              y={18 + row * 34}
              width="52"
              height="26"
              rx="3"
              fill={cell.fill}
              opacity={i === 5 ? 0.4 : 0.85}
            />
          </g>
        );
      })}
      <g fontSize="10" fill="#444">
        <rect x="212" y="16" width="12" height="12" rx="2" fill="#2fb26d" />
        <text x="230" y="26">{cells[0]!.label}</text>
        <rect x="212" y="40" width="12" height="12" rx="2" fill="#e8a13c" />
        <text x="230" y="50">{cells[1]!.label}</text>
        <rect x="212" y="64" width="12" height="12" rx="2" fill="#d64545" />
        <text x="230" y="74">{cells[2]!.label}</text>
        <rect x="212" y="88" width="12" height="12" rx="2" fill="#b8c0cc" />
        <text x="230" y="98">{cells[3]!.label}</text>
      </g>
    </svg>
  );
}
