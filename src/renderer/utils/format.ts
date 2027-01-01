export function formatDzd(amount: number): string {
  return `${Math.round(amount).toLocaleString('en-US')} دج`;
}

export function formatTime(iso: string): string {
  if (!iso) return '';
  return iso.slice(11, 16);
}

export function formatDate(iso: string): string {
  if (!iso) return '';
  return iso.slice(0, 10);
}
