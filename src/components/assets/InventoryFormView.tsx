import React, { useMemo, useState } from 'react';
import { Car, Laptop, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useNayaka } from '../../context/NayakaContext';
import { AssetCondition, Equipment, EquipmentCategory, Vehicle } from '../../types/nayaka';
import { formatTanggalId } from '../../utils/dateWib';
import { canManageEquipment, canManageVehicles } from '../../utils/rbac';
import { paginateItems, TablePagination } from '../common/TablePagination';

export const InventoryFormView: React.FC = () => {
  const { currentUser, data, saveVehicle, deleteVehicle, saveEquipment, deleteEquipment, setActiveMenu } =
    useNayaka();

  const allowVeh = canManageVehicles(currentUser);
  const allowEq = canManageEquipment(currentUser);

  const [tab, setTab] = useState<'KENDARAAN' | 'PERALATAN'>(allowVeh ? 'KENDARAAN' : 'PERALATAN');
  const [vehiclePage, setVehiclePage] = useState(1);
  const [equipmentPage, setEquipmentPage] = useState(1);

  const {
    pagedItems: pagedVehicles,
    safePage: safeVehiclePage,
    totalPages: totalVehiclePages,
  } = useMemo(() => paginateItems(data.vehicles, vehiclePage), [data.vehicles, vehiclePage]);

  const {
    pagedItems: pagedEquipment,
    safePage: safeEquipmentPage,
    totalPages: totalEquipmentPages,
  } = useMemo(() => paginateItems(data.equipment, equipmentPage), [data.equipment, equipmentPage]);

  // Vehicle form
  const [editVehId, setEditVehId] = useState<string | undefined>(undefined);
  const [vKode, setVKode] = useState('');
  const [vNama, setVNama] = useState('');
  const [vNopol, setVNopol] = useState('');
  const [vJenis, setVJenis] = useState('MPV Operasional');
  const [vKapasitas, setVKapasitas] = useState(6);
  const [vTahun, setVTahun] = useState(2024);
  const [vKondisi, setVKondisi] = useState<AssetCondition>('BAIK');
  const [vOdometer, setVOdometer] = useState<number>(0);
  const [vIntervalServis, setVIntervalServis] = useState<number>(5000);
  const [vLastServiceKm, setVLastServiceKm] = useState<number>(0);
  const [vLastServiceDate, setVLastServiceDate] = useState<string>('');
  const [vStnkDue, setVStnkDue] = useState<string>('');

  // Equipment form
  const [editEqId, setEditEqId] = useState<string | undefined>(undefined);
  const [eKode, setEKode] = useState('');
  const [eNama, setENama] = useState('');
  const [eKategori, setEKategori] = useState<EquipmentCategory>('LAPTOP');
  const [eSpek, setESpek] = useState('');
  const [eSerial, setESerial] = useState('');
  const [eKondisi, setEKondisi] = useState<AssetCondition>('BAIK');

  const resetVeh = () => {
    setEditVehId(undefined);
    setVKode('');
    setVNama('');
    setVNopol('');
    setVJenis('MPV Operasional');
    setVKapasitas(6);
    setVTahun(2024);
    setVKondisi('BAIK');
    setVOdometer(0);
    setVIntervalServis(5000);
    setVLastServiceKm(0);
    setVLastServiceDate('');
    setVStnkDue('');
  };

  const resetEq = () => {
    setEditEqId(undefined);
    setEKode('');
    setENama('');
    setEKategori('LAPTOP');
    setESpek('');
    setESerial('');
    setEKondisi('BAIK');
  };

  const loadVehForEdit = (v: Vehicle) => {
    setEditVehId(v.id);
    setVKode(v.kode);
    setVNama(v.nama);
    setVNopol(v.nopol);
    setVJenis(v.jenis);
    setVKapasitas(v.kapasitas);
    setVTahun(v.tahun);
    setVKondisi(v.kondisi);
    setVOdometer(Number(v.odometerSaatIni) || 0);
    setVIntervalServis(Number(v.intervalServisKm) || 5000);
    setVLastServiceKm(Number(v.lastServiceKm) || 0);
    setVLastServiceDate(v.lastServiceDate || '');
    setVStnkDue(v.stnkJatuhTempo || '');
  };

  const loadEqForEdit = (e: Equipment) => {
    setEditEqId(e.id);
    setEKode(e.kode);
    setENama(e.nama);
    setEKategori(e.kategori);
    setESpek(e.spesifikasi);
    setESerial(e.serialNumber);
    setEKondisi(e.kondisi);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E5EAF1] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="font-display text-xl font-bold text-[#092653] dark:text-white">
            Rekam Mobil Dinas & Peralatan Elektronik Baru
          </h1>
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            Pengelolaan inventaris armada kendaraan, laptop, kamera, dan proyektor
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActiveMenu('peminjaman')}
          aria-label="Tutup form inventaris"
          className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Sub-Tabs sesuai kewenangan */}
      <div className="flex gap-2">
        {allowVeh && (
          <button
            type="button"
            onClick={() => setTab('KENDARAAN')}
            className={`inline-flex h-10 items-center gap-2 rounded-xl px-4 text-xs font-semibold ${
              tab === 'KENDARAAN'
                ? 'bg-[#092653] text-white'
                : 'border border-[#E5EAF1] bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            <Car className="h-4 w-4 text-[#D9AA43]" />
            <span>Kendaraan Dinas ({data.vehicles.length})</span>
          </button>
        )}
        {allowEq && (
          <button
            type="button"
            onClick={() => setTab('PERALATAN')}
            className={`inline-flex h-10 items-center gap-2 rounded-xl px-4 text-xs font-semibold ${
              tab === 'PERALATAN'
                ? 'bg-[#092653] text-white'
                : 'border border-[#E5EAF1] bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            <Laptop className="h-4 w-4 text-[#D9AA43]" />
            <span>Peralatan Elektronik ({data.equipment.length})</span>
          </button>
        )}
      </div>

      {tab === 'KENDARAAN' && allowVeh && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await saveVehicle({
                id: editVehId,
                kode: vKode || `KND-${String(data.vehicles.length + 1).padStart(3, '0')}`,
                nama: vNama,
                nopol: vNopol.toUpperCase(),
                jenis: vJenis,
                kapasitas: vKapasitas,
                tahun: vTahun,
                kondisi: vKondisi,
                statusOperasional: vKondisi === 'BAIK' ? 'TERSEDIA' : 'MAINTENANCE',
                odometerSaatIni: vOdometer,
                intervalServisKm: vIntervalServis > 0 ? vIntervalServis : 5000,
                lastServiceKm: vLastServiceKm,
                lastServiceDate: vLastServiceDate || undefined,
                stnkJatuhTempo: vStnkDue || undefined,
              });
              resetVeh();
            }}
            className="space-y-3 rounded-2xl border border-[#E5EAF1] bg-white p-5 text-xs lg:col-span-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-[#092653] dark:text-white">
                {editVehId ? 'Edit Data Kendaraan' : 'Rekam Kendaraan Baru'}
              </h2>
              {editVehId && (
                <button type="button" onClick={resetVeh} className="text-slate-400 hover:text-slate-700">
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-medium">Kode Aset</label>
                <input
                  type="text"
                  value={vKode}
                  onChange={(e) => setVKode(e.target.value)}
                  placeholder="KND-005"
                  className="h-9 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium">No. Polisi *</label>
                <input
                  type="text"
                  required
                  value={vNopol}
                  onChange={(e) => setVNopol(e.target.value)}
                  placeholder="BE 1234 AZ"
                  className="h-9 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono uppercase dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block font-medium">Nama / Tipe Kendaraan *</label>
              <input
                type="text"
                required
                value={vNama}
                onChange={(e) => setVNama(e.target.value)}
                placeholder="Toyota Innova Reborn"
                className="h-9 w-full rounded-xl border border-[#E5EAF1] px-3 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block font-medium">Jenis</label>
                <input
                  type="text"
                  value={vJenis}
                  onChange={(e) => setVJenis(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#E5EAF1] px-2.5 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium">Kapasitas</label>
                <input
                  type="number"
                  min={1}
                  value={vKapasitas}
                  onChange={(e) => setVKapasitas(Number(e.target.value))}
                  className="h-9 w-full rounded-xl border border-[#E5EAF1] px-2.5 font-mono dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium">Tahun</label>
                <input
                  type="number"
                  min={2005}
                  max={2030}
                  value={vTahun}
                  onChange={(e) => setVTahun(Number(e.target.value))}
                  className="h-9 w-full rounded-xl border border-[#E5EAF1] px-2.5 font-mono dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block font-medium">Kondisi</label>
              <select
                value={vKondisi}
                onChange={(e) => setVKondisi(e.target.value as AssetCondition)}
                className="h-9 w-full rounded-xl border border-[#E5EAF1] px-3 dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="BAIK">Baik (Siap Operasional)</option>
                <option value="PERAWATAN">Perawatan</option>
                <option value="RUSAK">Rusak</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-medium">Odometer Saat Ini (km)</label>
                <input
                  type="number"
                  min={0}
                  value={vOdometer}
                  onChange={(e) => setVOdometer(Number(e.target.value))}
                  placeholder="Contoh: 24500"
                  className="h-9 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium">Interval Servis Berkala</label>
                <select
                  value={vIntervalServis}
                  onChange={(e) => setVIntervalServis(Number(e.target.value))}
                  className="h-9 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value={5000}>Kelipatan 5.000 km</option>
                  <option value={10000}>Kelipatan 10.000 km</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-medium">Odometer Servis Terakhir (km)</label>
                <input
                  type="number"
                  min={0}
                  value={vLastServiceKm}
                  onChange={(e) => setVLastServiceKm(Number(e.target.value))}
                  placeholder="Contoh: 20000"
                  className="h-9 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium">Jatuh Tempo Pajak / STNK</label>
                <input
                  type="date"
                  value={vStnkDue}
                  onChange={(e) => setVStnkDue(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={resetVeh}
                className="h-9 rounded-xl border border-[#092653] px-4 font-semibold text-[#092653]"
              >
                Batal
              </button>
              <button
                type="submit"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#092653] px-4 font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{editVehId ? 'Simpan Perubahan' : 'Simpan Kendaraan'}</span>
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-[#E5EAF1] pb-3 dark:border-slate-800">
              <div>
                <h2 className="font-display text-sm font-bold text-[#092653] dark:text-white">
                  Daftar Kendaraan Dinas
                </h2>
                <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                  Menampilkan {data.vehicles.length} unit kendaraan (10 item per halaman)
                </p>
              </div>
              <TablePagination
                page={safeVehiclePage}
                totalPages={totalVehiclePages}
                onPageChange={setVehiclePage}
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5EAF1] text-[#64748B] dark:border-slate-800">
                    <th className="py-2 pr-3 font-medium">Kode</th>
                    <th className="py-2 pr-3 font-medium">Kendaraan & Nopol</th>
                    <th className="py-2 pr-3 font-medium">Servis & STNK</th>
                    <th className="py-2 pr-3 font-medium">Kondisi</th>
                    <th className="py-2 font-medium">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
                  {pagedVehicles.map((v) => (
                  <tr key={v.id}>
                    <td className="py-2.5 pr-3 font-mono font-semibold text-[#092653] dark:text-[#D9AA43]">
                      {v.kode}
                    </td>
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-slate-900 dark:text-white">{v.nama}</p>
                      <p className="font-mono text-[11px] text-slate-500">
                        {v.nopol} · {v.jenis} · {v.tahun}
                      </p>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                      <p>
                        Odo {Number(v.odometerSaatIni || 0).toLocaleString('id-ID')} km · /{' '}
                        {Number(v.intervalServisKm || 5000).toLocaleString('id-ID')} km
                      </p>
                      <p className="text-[#64748B] dark:text-slate-400">
                        STNK: {v.stnkJatuhTempo ? formatTanggalId(v.stnkJatuhTempo) : '-'}
                      </p>
                    </td>
                    <td className="py-2.5 pr-3 font-medium">{v.kondisi}</td>
                    <td className="py-2.5">
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => loadVehForEdit(v)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteVehicle(v.id)}
                          className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'PERALATAN' && allowEq && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await saveEquipment({
                id: editEqId,
                kode: eKode || `ELK-${String(data.equipment.length + 1).padStart(3, '0')}`,
                nama: eNama,
                kategori: eKategori,
                spesifikasi: eSpek,
                serialNumber: eSerial,
                kondisi: eKondisi,
                statusOperasional: eKondisi === 'BAIK' ? 'TERSEDIA' : 'MAINTENANCE',
              });
              resetEq();
            }}
            className="space-y-3 rounded-2xl border border-[#E5EAF1] bg-white p-5 text-xs lg:col-span-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-[#092653] dark:text-white">
                {editEqId ? 'Edit Peralatan Elektronik' : 'Rekam Peralatan Elektronik Baru'}
              </h2>
              {editEqId && (
                <button type="button" onClick={resetEq} className="text-slate-400 hover:text-slate-700">
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-medium">Kode Aset</label>
                <input
                  type="text"
                  value={eKode}
                  onChange={(e) => setEKode(e.target.value)}
                  placeholder="ELK-007"
                  className="h-9 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium">Kategori *</label>
                <select
                  value={eKategori}
                  onChange={(e) => setEKategori(e.target.value as EquipmentCategory)}
                  className="h-9 w-full rounded-xl border border-[#E5EAF1] px-3 dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="LAPTOP">Laptop</option>
                  <option value="KAMERA">Kamera</option>
                  <option value="PROYEKTOR">Proyektor</option>
                  <option value="LAINNYA">Lainnya</option>
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block font-medium">Nama Peralatan *</label>
              <input
                type="text"
                required
                value={eNama}
                onChange={(e) => setENama(e.target.value)}
                placeholder="Contoh: Laptop Dell Latitude 7440"
                className="h-9 w-full rounded-xl border border-[#E5EAF1] px-3 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium">Spesifikasi Ringkas</label>
              <input
                type="text"
                value={eSpek}
                onChange={(e) => setESpek(e.target.value)}
                placeholder="Intel Core i7, RAM 16GB"
                className="h-9 w-full rounded-xl border border-[#E5EAF1] px-3 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-medium">Nomor Seri</label>
                <input
                  type="text"
                  value={eSerial}
                  onChange={(e) => setESerial(e.target.value)}
                  placeholder="SN-..."
                  className="h-9 w-full rounded-xl border border-[#E5EAF1] px-3 font-mono dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium">Kondisi</label>
                <select
                  value={eKondisi}
                  onChange={(e) => setEKondisi(e.target.value as AssetCondition)}
                  className="h-9 w-full rounded-xl border border-[#E5EAF1] px-3 dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="BAIK">Baik</option>
                  <option value="PERAWATAN">Perawatan</option>
                  <option value="RUSAK">Rusak</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={resetEq}
                className="h-9 rounded-xl border border-[#092653] px-4 font-semibold text-[#092653]"
              >
                Batal
              </button>
              <button
                type="submit"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#092653] px-4 font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{editEqId ? 'Simpan Perubahan' : 'Simpan Peralatan'}</span>
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-[#E5EAF1] bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-[#E5EAF1] pb-3 dark:border-slate-800">
              <div>
                <h2 className="font-display text-sm font-bold text-[#092653] dark:text-white">
                  Daftar Peralatan Elektronik
                </h2>
                <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                  Menampilkan {data.equipment.length} unit peralatan (10 item per halaman)
                </p>
              </div>
              <TablePagination
                page={safeEquipmentPage}
                totalPages={totalEquipmentPages}
                onPageChange={setEquipmentPage}
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5EAF1] text-[#64748B] dark:border-slate-800">
                    <th className="py-2 pr-3 font-medium">Kode</th>
                    <th className="py-2 pr-3 font-medium">Peralatan</th>
                    <th className="py-2 pr-3 font-medium">Kategori & Kondisi</th>
                    <th className="py-2 font-medium">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5EAF1] dark:divide-slate-800">
                  {pagedEquipment.map((eq) => (
                  <tr key={eq.id}>
                    <td className="py-2.5 pr-3 font-mono font-semibold text-[#092653] dark:text-[#D9AA43]">
                      {eq.kode}
                    </td>
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-slate-900 dark:text-white">{eq.nama}</p>
                      <p className="text-[11px] text-slate-500">{eq.spesifikasi}</p>
                    </td>
                    <td className="py-2.5 pr-3">
                      {eq.kategori} · {eq.kondisi}
                    </td>
                    <td className="py-2.5">
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => loadEqForEdit(eq)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteEquipment(eq.id)}
                          className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
