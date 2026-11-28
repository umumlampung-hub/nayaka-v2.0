/**
 * Utilitas tanggal & waktu standar WIB (Asia/Jakarta)
 */

const WIB_TZ = 'Asia/Jakarta';

export function todayWib(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: WIB_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

export function nowWibIso(): string {
  return new Date().toISOString();
}

export function nowWibTime(): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: WIB_TZ,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date());
}

export function getGreetingWib(timeStr = nowWibTime()): string {
  const hour = Number(timeStr.slice(0, 2));
  if (Number.isNaN(hour)) return 'Selamat Datang';
  if (hour >= 4 && hour < 11) return 'Selamat Pagi';
  if (hour >= 11 && hour < 15) return 'Selamat Siang';
  if (hour >= 15 && hour < 18) return 'Selamat Sore';
  return 'Selamat Malam';
}

export function normalizeDateStr(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: WIB_TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(val);
  }
  const s = String(val).trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
    const dt = new Date(s);
    if (!Number.isNaN(dt.getTime())) {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: WIB_TZ,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(dt);
    }
    return s.slice(0, 10);
  }
  return s;
}

export function normalizeTimeStr(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: WIB_TZ,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(val);
  }
  const s = String(val).trim();
  if (!s) return '';
  const hhmm = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (hhmm) {
    return `${hhmm[1].padStart(2, '0')}:${hhmm[2]}`;
  }
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
    const dt = new Date(s);
    if (!Number.isNaN(dt.getTime())) {
      return new Intl.DateTimeFormat('en-GB', {
        timeZone: WIB_TZ,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(dt);
    }
  }
  return s;
}

export function addDaysWib(dateStr: string, days: number): string {
  const clean = normalizeDateStr(dateStr);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
  const [y, m, d] = clean.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return Number.isNaN(dt.getTime()) ? clean : dt.toISOString().slice(0, 10);
}

export function getWeekRangeMonSun(refDateStr = todayWib()): { start: string; end: string } {
  const clean = normalizeDateStr(refDateStr) || todayWib();
  const [y, m, d] = clean.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dayOfWeek = dt.getUTCDay(); // 0 = Minggu, 1 = Senin ... 6 = Sabtu
  const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const start = addDaysWib(clean, diffToMon);
  const end = addDaysWib(start, 6);
  return { start, end };
}

export function getMonthPrefix(dateStr = todayWib()): string {
  const clean = normalizeDateStr(dateStr) || todayWib();
  return clean.slice(0, 7); // YYYY-MM
}

export function expandDateRange(startDate: string, endDate: string, maxDays = 31): { dates: string[]; error?: string } {
  const cleanStart = normalizeDateStr(startDate);
  const cleanEnd = normalizeDateStr(endDate);
  if (!cleanStart) return { dates: [], error: 'Tanggal mulai wajib diisi.' };
  const targetEnd = cleanEnd && cleanEnd >= cleanStart ? cleanEnd : cleanStart;
  const dates: string[] = [];
  let cursor = cleanStart;
  while (cursor <= targetEnd) {
    dates.push(cursor);
    if (dates.length > maxDays) {
      return {
        dates: [],
        error: `Rentang tanggal maksimal adalah ${maxDays} hari berturut-turut.`,
      };
    }
    const next = addDaysWib(cursor, 1);
    if (!next || next === cursor) break;
    cursor = next;
  }
  return { dates };
}

export function timesOverlap(s1: string, e1: string, s2: string, e2: string): boolean {
  const ns1 = normalizeTimeStr(s1);
  const ne1 = normalizeTimeStr(e1);
  const ns2 = normalizeTimeStr(s2);
  const ne2 = normalizeTimeStr(e2);
  if (!ns1 || !ne1 || !ns2 || !ne2) return false;
  return ns1 < ne2 && ns2 < ne1;
}

export function durationHours(start: string, end: string): number {
  const ns = normalizeTimeStr(start);
  const ne = normalizeTimeStr(end);
  if (!ns.includes(':') || !ne.includes(':')) return 0;
  const [sh, sm] = ns.split(':').map(Number);
  const [eh, em] = ne.split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return 0;
  const diff = (eh * 60 + em - (sh * 60 + sm)) / 60;
  return diff > 0 ? Number(diff.toFixed(2)) : 0;
}

const BULAN_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const BULAN_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

const HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export function formatTanggalId(dateStr: string, withDay = false): string {
  const clean = normalizeDateStr(dateStr);
  if (!clean || !/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean || '-';
  const [y, m, d] = clean.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (Number.isNaN(dt.getTime())) return clean;
  const base = `${d} ${BULAN_ID[m - 1] ?? ''} ${y}`;
  if (!withDay) return base;
  return `${HARI_ID[dt.getUTCDay()] ?? ''}, ${base}`;
}

export function formatTanggalPendek(dateStr: string): { day: string; month: string } {
  const clean = normalizeDateStr(dateStr);
  if (!clean || !/^\d{4}-\d{2}-\d{2}$/.test(clean)) return { day: '-', month: '-' };
  const [, m, d] = clean.split('-').map(Number);
  return {
    day: String(d).padStart(2, '0'),
    month: BULAN_SHORT[m - 1] ?? '',
  };
}

export function formatBulanTahunId(ym: string): string {
  const clean = typeof ym === 'string' ? ym : String(ym ?? '');
  if (!clean.includes('-')) return clean;
  const [y, m] = clean.split('-').map(Number);
  return `${BULAN_ID[m - 1] ?? ''} ${y}`;
}

export function getMonthCalendarDays(year: number, monthIndexZeroBased: number): Array<{ dateStr: string; inCurrentMonth: boolean }> {
  const firstDay = new Date(Date.UTC(year, monthIndexZeroBased, 1));
  const startDow = firstDay.getUTCDay(); // 0=Sun..6=Sat
  const offsetToMon = startDow === 0 ? -6 : 1 - startDow;
  const gridStart = addDaysWib(`${year}-${String(monthIndexZeroBased + 1).padStart(2, '0')}-01`, offsetToMon);

  const cells: Array<{ dateStr: string; inCurrentMonth: boolean }> = [];
  const targetPrefix = `${year}-${String(monthIndexZeroBased + 1).padStart(2, '0')}`;
  for (let i = 0; i < 42; i++) {
    const dStr = addDaysWib(gridStart, i);
    cells.push({
      dateStr: dStr,
      inCurrentMonth: dStr.startsWith(targetPrefix),
    });
  }
  return cells;
}
