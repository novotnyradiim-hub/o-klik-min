const unconfirmed = 'Dostupnost zatím nepotvrzena';

export function availabilitySummary(item) {
  const info = item.availabilityInfo;
  const existing = item.availability?.trim();
  if (info?.summary) {
    return info.uncertain && !info.summary.includes('nepotvrzena') ? `${info.summary} ${unconfirmed}.` : info.summary;
  }
  if (!existing) return unconfirmed;
  return /neověřen|nepotvrzen|není jasn|není potvrzen|nezveřejnil|nebyl zveřejněn|není uveden|dostupnost.+ověř/i.test(existing)
    ? `${unconfirmed}. ${existing}` : existing;
}

export const availabilityLabel = (item) => item.availabilityInfo?.label || '';
