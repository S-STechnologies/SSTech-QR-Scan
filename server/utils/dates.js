export const WARRANTY_PERIOD_MONTHS = {
  '1 Month': 1,
  '2 Months': 2,
  '3 Months': 3,
  '6 Months': 6,
  '9 Months': 9,
  '1 Year': 12,
  '2 Years': 24,
  '3 Years': 36,
};

export const WARRANTY_PERIODS = Object.keys(WARRANTY_PERIOD_MONTHS);

export function normalizeDate(input) {
  if (input === null || input === undefined || String(input).trim() === '') {
    return { value: null, error: null };
  }
  const raw = String(input).trim();

  // YYYY-MM-DD
  let m = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (isValidCalendarDate(y, mo, d)) return { value: raw, error: null };
    return { value: null, error: `Invalid date "${raw}".` };
  }

  // DD-MM-YYYY or DD/MM/YYYY
  m = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (m) {
    const d = Number(m[1]);
    const mo = Number(m[2]);
    const y = Number(m[3]);
    if (isValidCalendarDate(y, mo, d)) {
      return {
        value: `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
        error: null,
      };
    }
    return { value: null, error: `Invalid date "${raw}".` };
  }

  return { value: null, error: `Invalid date format "${raw}".` };
}

function isValidCalendarDate(y, m, d) {
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1) return false;
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const dim = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
  return d <= dim;
}

export function formatDDMMYYYY(iso) {
  if (!iso || typeof iso !== 'string') return '';
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

export function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addMonthsToISO(isoDate, months) {
  if (!isoDate || !months) return null;
  const m = String(isoDate).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const monthIdx = Number(m[2]) - 1;
  const day = Number(m[3]);

  const targetMonthTotal = year * 12 + monthIdx + months;
  const targetYear = Math.floor(targetMonthTotal / 12);
  const targetMonth = targetMonthTotal % 12;

  const leap = (targetYear % 4 === 0 && targetYear % 100 !== 0) || targetYear % 400 === 0;
  const daysInTargetMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][targetMonth];
  const targetDay = Math.min(day, daysInTargetMonth);

  return `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
}

export function calculateWarranty(deliveryDate, warrantyPeriod) {
  const cleanDate = deliveryDate && String(deliveryDate).trim() ? String(deliveryDate).trim() : null;
  const cleanPeriod = warrantyPeriod && String(warrantyPeriod).trim() ? String(warrantyPeriod).trim() : '';
  const months = WARRANTY_PERIOD_MONTHS[cleanPeriod];

  if (!cleanDate || !months) {
    return {
      warranty_end_date: null,
      warranty_status: 'Pending',
    };
  }

  const expiry = addMonthsToISO(cleanDate, months);
  if (!expiry) {
    return {
      warranty_end_date: null,
      warranty_status: 'Pending',
    };
  }

  const status = expiry >= todayISO() ? 'Active' : 'Warranty Expired';
  return {
    warranty_end_date: expiry,
    warranty_status: status,
  };
}
