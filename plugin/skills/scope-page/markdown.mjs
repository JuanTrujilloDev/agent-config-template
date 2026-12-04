const cellsOf = line => line.replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(cell => cell.trim().replace(/\\\|/g, '|'));
const isSeparator = row => row.every(cell => /^[-: ]*$/.test(cell));

function rowsFrom(lines, start) {
  const end = lines.findIndex((line, i) => i > start && !line.startsWith('|'));
  return lines.slice(start, end < 0 ? undefined : end).map(cellsOf).filter(row => !isSeparator(row));
}

export function tablesIn(markdown) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n').map(line => line.trim());
  const starts = lines.map((line, i) => (line.startsWith('|') && !lines[i - 1]?.startsWith('|') ? i : -1)).filter(i => i >= 0);
  return starts.map(start => rowsFrom(lines, start));
}
