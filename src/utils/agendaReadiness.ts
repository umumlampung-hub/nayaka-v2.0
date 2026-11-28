import { Agenda, Loan } from '../types/nayaka';
import { sanitizeExternalUrl } from './crypto';

export interface ReadinessCheckItem {
  key: 'lokasi' | 'materi' | 'kendaraan';
  label: string;
  ok: boolean;
  detail: string;
}

export interface AgendaReadinessSummary {
  readyCount: number;
  totalCount: number;
  isReady: boolean;
  statusLabel: 'Siap' | 'Perlu Kelengkapan';
  missingLabels: string[];
  items: ReadinessCheckItem[];
}

export function evaluateAgendaReadiness(agenda: Agenda, loans: Loan[]): AgendaReadinessSummary {
  const lokasiTrim = agenda.lokasi.trim();
  const isVirtual =
    lokasiTrim.toLowerCase().includes('virtual') ||
    lokasiTrim.toLowerCase().includes('zoom') ||
    lokasiTrim.toLowerCase().includes('online');
  const safeMeeting = sanitizeExternalUrl(agenda.tautanMeeting);
  const safeMateri = sanitizeExternalUrl(agenda.tautanMateri);

  const lokasiOk = isVirtual ? !!safeMeeting : !!lokasiTrim;
  const lokasiDetail = isVirtual
    ? safeMeeting
      ? 'Tautan meeting tersedia'
      : 'Tautan virtual meeting belum dilampirkan'
    : lokasiTrim
    ? lokasiTrim
    : 'Lokasi rapat belum diisi';

  const materiOk = !!safeMateri;
  const materiDetail = safeMateri ? 'Bahan rapat tersedia' : 'Tautan materi belum dilampirkan';

  const items: ReadinessCheckItem[] = [
    { key: 'lokasi', label: isVirtual ? 'Tautan Virtual' : 'Lokasi/Ruang', ok: lokasiOk, detail: lokasiDetail },
    { key: 'materi', label: 'Bahan Rapat', ok: materiOk, detail: materiDetail },
  ];

  if (agenda.butuhMobilDinas) {
    const linked = agenda.linkedLoanId ? loans.find((l) => l.id === agenda.linkedLoanId) : undefined;
    const kendaraanOk = !!linked && ['DISETUJUI', 'BERJALAN', 'SELESAI'].includes(linked.status) && !!linked.vehicleId;
    const kendaraanDetail = !linked
      ? 'Belum terhubung ke peminjaman mobil dinas'
      : kendaraanOk
      ? 'Mobil dinas siap & disetujui'
      : `Status peminjaman: ${linked.status}`;
    items.push({
      key: 'kendaraan',
      label: 'Mobil Dinas',
      ok: kendaraanOk,
      detail: kendaraanDetail,
    });
  }

  const readyCount = items.filter((i) => i.ok).length;
  const totalCount = items.length;
  const missingLabels = items.filter((i) => !i.ok).map((i) => i.label);

  return {
    readyCount,
    totalCount,
    isReady: readyCount === totalCount,
    statusLabel: readyCount === totalCount ? 'Siap' : 'Perlu Kelengkapan',
    missingLabels,
    items,
  };
}
