export function formatMoney(fen?: number): string {
  const value = Number(fen || 0) / 100
  return `¥${value.toFixed(2)}`
}

export function formatTime(sec?: number): string {
  if (!sec) return '-'
  const d = new Date(Number(sec) * 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
