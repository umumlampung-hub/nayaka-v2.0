import React, { useMemo, useRef, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { useNayaka } from '../../context/NayakaContext';
import { addDaysWib, formatTanggalId, todayWib } from '../../utils/dateWib';

function chunkArray<T>(arr: T[], size: number): T[][] {
  if (arr.length === 0) return [[]];
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

export const ReportsPrintView: React.FC = () => {
  const { data, pushToast } = useNayaka();
  const today = todayWib();

  const [reportType, setReportType] = useState<'AGENDA' | 'PEMINJAMAN'>('AGENDA');
  const [startDate, setStartDate] = useState(addDaysWib(today, -7));
  const [endDate, setEndDate] = useState(addDaysWib(today, 14));
  const [exporting, setExporting] = useState(false);

  const printAreaRef = useRef<HTMLDivElement>(null);

  const agendaRows = useMemo(() => {
    return data.agendas
      .filter((a) => a.tanggal >= startDate && a.tanggal <= endDate && a.status !== 'DIBATALKAN')
      .sort((a, b) =>
        a.tanggal === b.tanggal
          ? a.waktuMulai.localeCompare(b.waktuMulai)
          : a.tanggal.localeCompare(b.tanggal)
      );
  }, [data.agendas, endDate, startDate]);

  const loanRows = useMemo(() => {
    return data.loans
      .filter((l) => l.tanggal >= startDate && l.tanggal <= endDate)
      .sort((a, b) =>
        a.tanggal === b.tanggal
          ? a.waktuMulai.localeCompare(b.waktuMulai)
          : a.tanggal.localeCompare(b.tanggal)
      );
  }, [data.loans, endDate, startDate]);

  const pages = useMemo(() => {
    return reportType === 'AGENDA' ? chunkArray(agendaRows, 20) : chunkArray(loanRows, 20);
  }, [agendaRows, loanRows, reportType]);

  const handleExportPdf = async () => {
    if (!printAreaRef.current) return;
    setExporting(true);
    try {
      const filename =
        reportType === 'AGENDA'
          ? `Lembar_Agenda_NAYAKA_${startDate}_${endDate}.pdf`
          : `Laporan_Peminjaman_NAYAKA_${startDate}_${endDate}.pdf`;

      const html2pdfModule = await import('html2pdf.js');
      const html2pdf = html2pdfModule.default;

      await html2pdf()
        .set({
          margin: 10,
          filename,
          image: { type: 'jpeg', quality: 0.96 },
          html2canvas: { scale: 2, useCORS: true },
          jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        })
        .from(printAreaRef.current)
        .save();

      pushToast({
        title: 'PDF Berhasil Diekspor',
        message: `Berkas ${filename} telah diunduh.`,
        variant: 'success',
      });
    } catch {
      pushToast({
        title: 'Gunakan Cetak Browser',
        message: 'Silakan gunakan tombol Cetak / Simpan sebagai PDF dari dialog browser.',
        variant: 'info',
      });
      window.print();
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toolbar Cetak & Filter (disembunyikan saat print) */}
      <div className="no-print flex flex-col justify-between gap-4 rounded-2xl border border-[#E5EAF1] bg-white p-5 lg:flex-row lg:items-center dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="font-display text-xl font-bold text-[#092653] dark:text-white">
            Cetak Lembar Agenda & Laporan Peminjaman Resmi (PDF)
          </h1>
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            Kop Surat resmi Kanwil DJPb Provinsi Lampung · Paginasi otomatis 20 baris per halaman + blok tanda tangan
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex rounded-xl bg-[#F3F5F9] p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setReportType('AGENDA')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                reportType === 'AGENDA' ? 'bg-[#092653] text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Lembar Agenda
            </button>
            <button
              type="button"
              onClick={() => setReportType('PEMINJAMAN')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                reportType === 'PEMINJAMAN' ? 'bg-[#092653] text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Laporan Peminjaman
            </button>
          </div>

          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="h-9 rounded-xl border border-[#E5EAF1] bg-white px-2.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
          />
          <span className="text-xs text-slate-400">s.d.</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="h-9 rounded-xl border border-[#E5EAF1] bg-white px-2.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
          />

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#092653] bg-white px-3.5 text-xs font-semibold text-[#092653] hover:bg-slate-50"
          >
            <Printer className="h-4 w-4" />
            <span>Cetak</span>
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={exporting}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#092653] px-4 text-xs font-semibold text-white hover:bg-[#183D6B] disabled:opacity-60"
          >
            <Download className="h-4 w-4 text-[#D9AA43]" />
            <span>{exporting ? 'Menyiapkan PDF...' : 'Ekspor PDF'}</span>
          </button>
        </div>
      </div>

      {/* Pratinjau Dokumen Resmi A4 */}
      <div ref={printAreaRef} className="space-y-6">
        {pages.map((pageItems, pageIndex) => {
          const isLastPage = pageIndex === pages.length - 1;
          return (
            <div
              key={pageIndex}
              className={`mx-auto max-w-[820px] rounded-xl border border-[#E5EAF1] bg-white p-8 text-slate-900 shadow-xs ${
                !isLastPage ? 'print-page-break' : ''
              }`}
            >
              {/* Kop Surat Kementerian Keuangan / Kanwil DJPb Provinsi Lampung */}
              <div className="border-b-2 border-slate-900 pb-3 text-center">
                <p className="text-xs font-bold tracking-wide uppercase">
                  KEMENTERIAN KEUANGAN REPUBLIK INDONESIA
                </p>
                <p className="text-xs font-bold uppercase">
                  DIREKTORAT JENDERAL PERBENDAHARAAN
                </p>
                <p className="font-display text-sm font-extrabold uppercase text-[#092653]">
                  KANTOR WILAYAH PROVINSI LAMPUNG
                </p>
                <p className="mt-0.5 text-[10px] text-slate-600">
                  Jl. Cut Meutia No. 23, Teluk Betung Utara, Bandar Lampung 35214 · Laman: djpb.kemenkeu.go.id/kanwil/lampung
                </p>
              </div>

              <div className="mt-4 text-center">
                <h2 className="font-display text-sm font-bold uppercase underline underline-offset-4">
                  {reportType === 'AGENDA'
                    ? 'LEMBAR JADWAL AGENDA PIMPINAN & ORGANISASI'
                    : 'LAPORAN PEMINJAMAN KENDARAAN DINAS & PERALATAN ELEKTRONIK'}
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Periode: {formatTanggalId(startDate)} s.d. {formatTanggalId(endDate)} · Halaman{' '}
                  {pageIndex + 1} dari {pages.length}
                </p>
              </div>

              {/* Tabel Isi */}
              <div className="mt-5">
                {reportType === 'AGENDA' ? (
                  <table className="w-full border-collapse border border-slate-300 text-[11px]">
                    <thead>
                      <tr className="bg-[#092653] text-white">
                        <th className="border border-slate-300 px-2 py-1.5 text-center">No</th>
                        <th className="border border-slate-300 px-2 py-1.5 text-left">Tanggal</th>
                        <th className="border border-slate-300 px-2 py-1.5 text-left">Waktu (WIB)</th>
                        <th className="border border-slate-300 px-2 py-1.5 text-left">Kegiatan</th>
                        <th className="border border-slate-300 px-2 py-1.5 text-left">Pimpinan</th>
                        <th className="border border-slate-300 px-2 py-1.5 text-left">Lokasi</th>
                        <th className="border border-slate-300 px-2 py-1.5 text-left">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(pageItems as typeof agendaRows).length === 0 ? (
                        <tr>
                          <td colSpan={7} className="border border-slate-300 py-6 text-center text-slate-500">
                            Tidak ada agenda dalam rentang tanggal yang dipilih.
                          </td>
                        </tr>
                      ) : (
                        (pageItems as typeof agendaRows).map((a, idx) => (
                          <tr key={a.id} className="odd:bg-white even:bg-slate-50">
                            <td className="border border-slate-300 px-2 py-1.5 text-center font-mono">
                              {pageIndex * 20 + idx + 1}
                            </td>
                            <td className="border border-slate-300 px-2 py-1.5 font-mono">
                              {formatTanggalId(a.tanggal)}
                            </td>
                            <td className="border border-slate-300 px-2 py-1.5 font-mono">
                              {a.waktuMulai}–{a.waktuSelesai}
                            </td>
                            <td className="border border-slate-300 px-2 py-1.5 font-medium">{a.judul}</td>
                            <td className="border border-slate-300 px-2 py-1.5">
                              <span>
                                {(Array.isArray(a.pimpinanIds) ? a.pimpinanIds : [])
                                  .map((id) => data.units.find((u) => u.id === id)?.kode ?? id)
                                  .join(', ')}
                              </span>
                              {a.delegatedToName && (
                                <span className="mt-0.5 block text-[10px] italic text-slate-600">
                                  Diwakilkan: {a.delegatedToName}
                                </span>
                              )}
                            </td>
                            <td className="border border-slate-300 px-2 py-1.5">{a.lokasi}</td>
                            <td className="border border-slate-300 px-2 py-1.5">{a.status}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                ) : (
                  <table className="w-full border-collapse border border-slate-300 text-[11px]">
                    <thead>
                      <tr className="bg-[#092653] text-white">
                        <th className="border border-slate-300 px-2 py-1.5 text-center">No</th>
                        <th className="border border-slate-300 px-2 py-1.5 text-left">Tanggal</th>
                        <th className="border border-slate-300 px-2 py-1.5 text-left">Pemohon</th>
                        <th className="border border-slate-300 px-2 py-1.5 text-left">Aset Dipinjam</th>
                        <th className="border border-slate-300 px-2 py-1.5 text-left">Tujuan & Keperluan</th>
                        <th className="border border-slate-300 px-2 py-1.5 text-left">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(pageItems as typeof loanRows).length === 0 ? (
                        <tr>
                          <td colSpan={6} className="border border-slate-300 py-6 text-center text-slate-500">
                            Tidak ada peminjaman dalam rentang tanggal yang dipilih.
                          </td>
                        </tr>
                      ) : (
                        (pageItems as typeof loanRows).map((l, idx) => {
                          const applicant = data.users.find((u) => u.id === l.pemohonId)?.nama ?? '-';
                          const veh = data.vehicles.find((v) => v.id === l.vehicleId);
                          const eqs = (Array.isArray(l.equipmentIds) ? l.equipmentIds : [])
                            .map((id) => data.equipment.find((e) => e.id === id)?.nama)
                            .filter(Boolean);
                          const assets = [veh ? `${veh.nama} (${veh.nopol})` : '', ...eqs]
                            .filter(Boolean)
                            .join(', ');
                          return (
                            <tr key={l.id} className="odd:bg-white even:bg-slate-50">
                              <td className="border border-slate-300 px-2 py-1.5 text-center font-mono">
                                {pageIndex * 20 + idx + 1}
                              </td>
                              <td className="border border-slate-300 px-2 py-1.5 font-mono">
                                {formatTanggalId(l.tanggal)}
                                <br />
                                {l.waktuMulai}–{l.waktuSelesai}
                              </td>
                              <td className="border border-slate-300 px-2 py-1.5">{applicant}</td>
                              <td className="border border-slate-300 px-2 py-1.5">{assets || '-'}</td>
                              <td className="border border-slate-300 px-2 py-1.5">
                                <strong>{l.tujuanDaerah}</strong> — {l.alasanPenggunaan}
                              </td>
                              <td className="border border-slate-300 px-2 py-1.5">{l.status}</td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Blok Tanda Tangan Pejabat pada halaman terakhir */}
              {isLastPage && (
                <div className="mt-10 flex justify-end">
                  <div className="w-64 text-xs">
                    <p>Bandar Lampung, {formatTanggalId(today)}</p>
                    <p className="mt-0.5 font-semibold">{data.settings.kopSignatoryTitle}</p>
                    <div className="h-16" />
                    <p className="font-bold underline">{data.settings.kopSignatoryName}</p>
                    <p className="font-mono text-[11px] text-slate-600">
                      NIP {data.settings.kopSignatoryNip}
                    </p>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
