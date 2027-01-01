export const CATEGORIES = [
  'Laptop',
  'Battery',
  'SSD',
  'HDD',
  'RAM',
  'Monitor',
  'Desktop',
  'Keyboard',
  'Mouse',
  'Printer',
  'Scanner',
  'Router',
  'Other',
];

export const ITEM_CONDITIONS = [
  'New',
  'Replacement',
  'Refurbish',
  'Old',
  'Return',
];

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

export const WARRANTY_STATUSES = [
  'Active',
  'Warranty Expired',
  'Pending',
];

export function calculateWarrantyClient(deliveryDate, warrantyPeriod) {
  const months = WARRANTY_PERIOD_MONTHS[warrantyPeriod];
  if (!deliveryDate || !months) {
    return { expiryDate: '', status: 'Pending' };
  }
  const m = String(deliveryDate).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return { expiryDate: '', status: 'Pending' };

  const year = Number(m[1]);
  const monthIdx = Number(m[2]) - 1;
  const day = Number(m[3]);

  const total = year * 12 + monthIdx + months;
  const targetYear = Math.floor(total / 12);
  const targetMonth = total % 12;
  const leap = (targetYear % 4 === 0 && targetYear % 100 !== 0) || targetYear % 400 === 0;
  const dim = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][targetMonth];
  const targetDay = Math.min(day, dim);

  const expiryDate = `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  return {
    expiryDate,
    status: expiryDate >= today ? 'Active' : 'Warranty Expired',
  };
}

export function conditionBadgeClass(condition) {
  switch (condition) {
    case 'New':
      return 'bg-sky-50/90 text-sky-700 border-sky-200/80';
    case 'Replacement':
      return 'bg-indigo-50/90 text-indigo-700 border-indigo-200/80';
    case 'Refurbish':
      return 'bg-purple-50/90 text-purple-700 border-purple-200/80';
    case 'Old':
      return 'bg-gray-100/90 text-gray-700 border-gray-200/80';
    case 'Return':
      return 'bg-amber-50/90 text-amber-700 border-amber-200/80';
    default:
      return 'bg-gray-100/90 text-gray-700 border-gray-200/80';
  }
}

export function formatINR(amount) {
  if (amount === null || amount === undefined || amount === '') return '—';
  const num = Number(amount);
  if (!Number.isFinite(num)) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatDDMMYYYY(iso) {
  if (!iso || typeof iso !== 'string') return '—';
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

export function warrantyBadgeClass(status) {
  switch (status) {
    case 'Active':
      return 'bg-emerald-50/95 text-emerald-700 border-emerald-200';
    case 'Warranty Expired':
    case 'Expired':
      return 'bg-red-50/95 text-red-700 border-red-200';
    case 'Pending':
    default:
      return 'bg-amber-50/95 text-amber-700 border-amber-200';
  }
}
