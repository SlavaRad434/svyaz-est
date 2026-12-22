export function GridColorsSvg() {
  const legend: Array<{ fill: string; label: string }> = [
    { fill: '#2fb26d', label: 'зелёный — от 80% прошли профиль' },
    { fill: '#e8a13c', label: 'жёлтый — от 50% прошли профиль' },
    { fill: '#d64545', label: 'красный — ниже 50%' },
    { fill: '#b8c0cc', label: 'серый — недостаточно данных' },
  ];
  const positions: Array<[number, number]> = [
    [0, 0],
    [1, 0],
    [2, 0],
    [0, 1],
    [1, 1],
    [2, 1],
  ];
  return (
    <svg viewBox="0 0 460 104" width="100%" role="img" aria-label="Как красятся ячейки сетки">
      <rect x="0" y="0" width="460" height="104" rx="8" fill="#f2f5f9" />
      {positions.map((position, i) => {
        const col = position[0]!;
        const row = position[1]!;
        const fill = legend[i % 4]!.fill;
        return (
          <rect
            key={i}
            x={18 + col * 56}
            y={14 + row * 36}
            width="48"
            height="28"
            rx="3"
            fill={fill}
            opacity={i === 5 ? 0.4 : 0.85}
          />
        );
      })}
      <text x="104" y="96" textAnchor="middle" fontSize="11" fill="#666">
        ячейки видимой области
      </text>
      <g fontSize="11" fill="#444">
        {legend.map((item, i) => (
          <g key={item.label}>
            <rect x="236" y={16 + i * 20} width="12" height="12" rx="2" fill={item.fill} />
            <text x="254" y={26 + i * 20}>
              {item.label}
            </text>
          </g>
        ))}
      </g>
    </svg>
  );
}
