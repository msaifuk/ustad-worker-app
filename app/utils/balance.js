// Turns the server's /commission/me answer into what the worker sees.
// Kept free of React so it can be tested on its own.

export const pkr = (n) => 'PKR ' + Math.round(Number(n) || 0).toLocaleString('en-US');

// Returns null when there is nothing to show yet.
export function balanceView(b) {
  if (!b || typeof b.owed !== 'number') return null;
  const owed = Math.max(0, b.owed);
  const limit = Number(b.limit) || 0;

  if (b.blocked) {
    return {
      tone: 'danger',
      headline: `${pkr(owed)} baqi hai`,
      note: `Nai jobs ruki hui hain kyunke baqi raqam ${pkr(limit)} se zyada hai. ` +
            'Ustad ko payment karein, phir jobs dobara milengi.',
    };
  }
  if (owed <= 0) {
    return { tone: 'ok', headline: 'Sab clear hai ✅', note: 'Aap par Ustad ka koi hissa baqi nahi.' };
  }
  if (limit > 0 && owed >= limit * 0.75) {
    return {
      tone: 'warn',
      headline: `${pkr(owed)} baqi hai`,
      note: `${pkr(limit)} tak pohanchne par nai jobs ruk jayengi. Jaldi payment kar dein.`,
    };
  }
  return {
    tone: 'normal',
    headline: `${pkr(owed)} baqi hai`,
    note: 'Yeh har job par Ustad ka hissa (commission) hai. Ustad ko payment karte rahein.',
  };
}

const METHOD_NAMES = { cash: 'Cash', jazzcash: 'JazzCash', easypaisa: 'Easypaisa', bank: 'Bank', other: 'Other' };

export function paymentLine(p) {
  const d = new Date(p.created_at);
  const date = isNaN(d) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return `${date} · ${pkr(p.amount)} · ${METHOD_NAMES[p.method] || p.method || ''}`.replace(/^ · /, '');
}
