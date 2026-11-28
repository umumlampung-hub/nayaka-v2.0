import { AppSettings, Driver, Equipment, Loan, User, Vehicle } from '../types/nayaka';
import { formatTanggalId } from '../utils/dateWib';

export function normalizePhoneForWa(rawPhone: string): string {
  const digits = (rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return '62' + digits.slice(1);
  if (digits.startsWith('62')) return digits;
  return '62' + digits;
}

export function buildWaLink(phone: string, message: string): string {
  const clean = normalizePhoneForWa(phone);
  return `https://wa.me/${clean}?text=${encodeURIComponent(message)}`;
}

export function buildAdminNewLoanWaLink(
  settings: AppSettings,
  loan: Loan,
  pemohonNama: string,
  unitNama: string,
  assetSummary: string
): string {
  const msg = [
    `*NAYAKA — Permohonan Peminjaman Baru*`,
    `Yth. ${settings.waAdminName},`,
    ``,
    `Terdapat permohonan peminjaman aset baru:`,
    `- Pemohon: ${pemohonNama} (${unitNama})`,
    `- Tanggal: ${formatTanggalId(loan.tanggal, true)}`,
    `- Waktu: ${loan.waktuMulai} – ${loan.waktuSelesai} WIB`,
    `- Aset Dimohon: ${assetSummary}`,
    `- Tujuan: ${loan.tujuanDaerah}`,
    `- Keperluan: ${loan.alasanPenggunaan}`,
    ``,
    `Mohon tindak lanjut persetujuan melalui aplikasi NAYAKA.`,
  ].join('\n');

  return buildWaLink(settings.waAdminPhone, msg);
}

export function buildApplicantDecisionWaLink(
  applicant: User | undefined,
  loan: Loan,
  vehicle: Vehicle | undefined,
  equipments: Equipment[],
  driver: Driver | undefined
): string | null {
  if (!applicant?.noHp) return null;
  const statusLabel = loan.status === 'DISETUJUI' ? 'DISETUJUI' : loan.status === 'DITOLAK' ? 'DITOLAK' : loan.status;
  const lines = [
    `*NAYAKA — Pembaruan Status Peminjaman*`,
    `Yth. ${applicant.nama},`,
    ``,
    `Permohonan peminjaman Anda berstatus: *${statusLabel}*`,
    `- Tanggal: ${formatTanggalId(loan.tanggal, true)} (${loan.waktuMulai}–${loan.waktuSelesai} WIB)`,
    `- Tujuan: ${loan.tujuanDaerah}`,
  ];
  if (vehicle) lines.push(`- Kendaraan: ${vehicle.nama} (${vehicle.nopol})`);
  if (equipments.length > 0) lines.push(`- Peralatan: ${equipments.map((e) => e.nama).join(', ')}`);
  if (driver) lines.push(`- Pengemudi: ${driver.nama} (${driver.noHp})`);
  if (loan.catatanApproval) lines.push(`- Catatan Pengelola: ${loan.catatanApproval}`);

  return buildWaLink(applicant.noHp, lines.join('\n'));
}

export function buildDriverAssignmentWaLink(
  driver: Driver | undefined,
  loan: Loan,
  vehicle: Vehicle | undefined,
  pemohonNama: string
): string | null {
  if (!driver?.noHp) return null;
  const msg = [
    `*NAYAKA — Penugasan Perjalanan Dinas*`,
    `Yth. Bpk. ${driver.nama},`,
    ``,
    `Anda mendapat penugasan pengemudi:`,
    `- Tanggal: ${formatTanggalId(loan.tanggal, true)}`,
    `- Jam: ${loan.waktuMulai} – ${loan.waktuSelesai} WIB`,
    `- Kendaraan: ${vehicle ? `${vehicle.nama} (${vehicle.nopol})` : '-'}`,
    `- Penumpang / Pemohon: ${pemohonNama} (${loan.jumlahPenumpang} orang)`,
    `- Tujuan: ${loan.tujuanDaerah}`,
    `- Keperluan: ${loan.alasanPenggunaan}`,
    ``,
    `Silakan konfirmasi kesiapan & catat odometer di menu Pengemudi NAYAKA.`,
  ].join('\n');

  return buildWaLink(driver.noHp, msg);
}
