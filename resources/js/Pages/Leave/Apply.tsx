import { Head, router, useForm } from '@inertiajs/react';
import {
    AlertTriangle,
    CalendarDays,
    CheckCircle2,
    Clock3,
    Info,
    Send,
    ShieldCheck,
    UserRound,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';

interface PersonOption {
    key: string;
    type: 'abk' | 'karyawan';
    id: number;
    name: string;
    category: string;
    role: string | null;
}

interface SubmittedData {
    id: number;
    name: string | null;
    type: string;
    from_date: string | null;
    to_date: string | null;
    days: number;
    status: string;
}

interface Props {
    valid: boolean;
    token: string;
    expiresAt: string | null;
    expiresAtLabel: string | null;
    expired: boolean;
    people: PersonOption[];
    leaveTypes: string[];
    jatah: number;
    usedByKey: Record<string, number>;
    submitted: SubmittedData | null;
    today: string;
}

const TYPE_HINTS: Record<string, string> = {
    Tahunan: 'Cuti tahunan berbayar sesuai saldo.',
    Sakit: 'Wajib menyertakan keterangan, mis. surat dokter.',
    Izin: 'Izin keperluan pribadi / keluarga.',
    Melahirkan: 'Cuti melahirkan.',
    'Cuti Besar': 'Cuti besar sesuai ketentuan perusahaan.',
    Unpaid: 'Cuti tanpa upah, wajib menyertakan keterangan.',
};

function formatDateId(value?: string | null): string {
    if (! value) return '-';
    const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
    if (Number.isNaN(date.getTime())) return String(value);
    return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}

function countDays(from: string, to: string): number {
    if (! from || ! to) return 0;
    const a = new Date(`${from}T00:00:00`).getTime();
    const b = new Date(`${to}T00:00:00`).getTime();
    if (! Number.isFinite(a) || ! Number.isFinite(b) || b < a) return 0;
    return Math.round((b - a) / 86400000) + 1;
}

export default function LeaveApply({
    valid,
    token,
    expiresAtLabel,
    expired,
    people,
    leaveTypes,
    jatah,
    usedByKey,
    submitted,
    today,
}: Props) {
    const [clientError, setClientError] = useState<string | null>(null);
    const form = useForm({
        employee_type: '',
        employee_id: '',
        type: 'Tahunan',
        from_date: '',
        to_date: '',
        note: '',
        file_url: '',
    });

    const crew = useMemo(() => people.filter((p) => p.type === 'abk'), [people]);
    const office = useMemo(() => people.filter((p) => p.type === 'karyawan'), [people]);
    const selectedKey = form.data.employee_type && form.data.employee_id
        ? `${form.data.employee_type}:${form.data.employee_id}`
        : '';
    const selectedPerson = people.find((p) => p.key === selectedKey) ?? null;
    const used = selectedKey ? Number(usedByKey?.[selectedKey] ?? 0) : 0;
    const remaining = Math.max(0, Number(jatah ?? 0) - used);
    const days = countDays(form.data.from_date, form.data.to_date);
    const noteRequired = ['Sakit', 'Unpaid'].includes(form.data.type);

    const pickPerson = (key: string) => {
        const person = people.find((p) => p.key === key);
        if (! person) {
            form.setData((data) => ({ ...data, employee_type: '', employee_id: '' }));
            return;
        }
        form.setData((data) => ({
            ...data,
            employee_type: person.type,
            employee_id: String(person.id),
        }));
        form.clearErrors('employee_type', 'employee_id');
    };

    const submit = (event: FormEvent) => {
        event.preventDefault();
        setClientError(null);
        if (! form.data.employee_type || ! form.data.employee_id) {
            setClientError('Pilih nama pekerja terlebih dahulu.');
            return;
        }
        if (! form.data.from_date || ! form.data.to_date) {
            setClientError('Tanggal mulai dan tanggal selesai wajib diisi.');
            return;
        }
        if (days < 1) {
            setClientError('Tanggal selesai harus sama atau setelah tanggal mulai.');
            return;
        }
        if (form.data.from_date < today) {
            setClientError('Tanggal mulai tidak boleh sebelum hari ini.');
            return;
        }
        if (form.data.type === 'Tahunan' && days > remaining) {
            setClientError(`Saldo cuti tahunan tidak cukup (sisa ${remaining} hari, diminta ${days} hari).`);
            return;
        }
        if (noteRequired && form.data.note.trim() === '') {
            setClientError('Keterangan wajib diisi untuk cuti Sakit atau Unpaid.');
            return;
        }
        form.post(`/cuti/ajukan/${token}`, {
            preserveScroll: true,
            onError: () => setClientError('Periksa kembali isian form.'),
        });
    };

    const errorList = Array.from(
        new Set([
            ...(clientError ? [clientError] : []),
            ...Object.values(form.errors).filter((v): v is string => typeof v === 'string' && v.trim() !== ''),
        ]),
    );

    return (
        <div className="min-h-dvh bg-[#F3F6FA] pb-10 text-[#0F172A]">
            <Head title="Pengajuan Cuti & Izin" />
            <style>{`
                @keyframes leave-rise {
                    from { opacity: 0; transform: translateY(12px); }
                    to { opacity: 1; transform: translateY(0); }
                }
                .leave-rise { animation: leave-rise 0.35s cubic-bezier(0.22, 1, 0.36, 1) both; }
                @media (prefers-reduced-motion: reduce) { .leave-rise { animation: none; } }
            `}</style>

            <header className="bg-gradient-to-br from-[#173F82] via-[#1D4E9E] to-[#0B223D] px-4 pb-16 pt-6 text-white">
                <div className="mx-auto w-full max-w-md">
                    <div className="flex items-center gap-2.5">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-white">
                            <CalendarDays size={20} aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white">
                                PT Teratai Sejahtera Line
                            </p>
                            <h1 className="text-xl font-bold leading-tight text-white">Pengajuan Cuti &amp; Izin</h1>
                        </div>
                    </div>
                    <p className="mt-3 text-sm leading-relaxed text-white">
                        Isi form berikut untuk mengajukan cuti atau izin. Pengajuan akan diteruskan ke HRD untuk
                        persetujuan.
                    </p>
                </div>
            </header>

            <main className="mx-auto -mt-10 w-full max-w-md px-4">
                {submitted ? (
                    <section className="leave-rise rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_18px_40px_-24px_rgba(15,23,42,0.35)]">
                        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#EAF7EF] text-[#15803D]">
                            <CheckCircle2 size={34} aria-hidden="true" />
                        </span>
                        <h2 className="mt-4 text-center text-xl font-bold text-[#0F172A]">Pengajuan Terkirim</h2>
                        <p className="mt-1.5 text-center text-sm leading-relaxed text-[#5B6B82]">
                            Pengajuan cuti/izin Anda sudah masuk ke daftar HRD dan menunggu persetujuan.
                        </p>

                        <dl className="mt-5 space-y-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-sm">
                            <div className="flex items-start justify-between gap-3">
                                <dt className="text-[#5B6B82]">Pekerja</dt>
                                <dd className="text-right font-semibold text-[#0F172A]">{submitted.name ?? '-'}</dd>
                            </div>
                            <div className="flex items-start justify-between gap-3">
                                <dt className="text-[#5B6B82]">Tipe</dt>
                                <dd className="text-right font-semibold text-[#0F172A]">{submitted.type}</dd>
                            </div>
                            <div className="flex items-start justify-between gap-3">
                                <dt className="text-[#5B6B82]">Tanggal</dt>
                                <dd className="text-right font-semibold text-[#0F172A]">
                                    {formatDateId(submitted.from_date)} s/d {formatDateId(submitted.to_date)}
                                </dd>
                            </div>
                            <div className="flex items-start justify-between gap-3">
                                <dt className="text-[#5B6B82]">Jumlah Hari</dt>
                                <dd className="text-right font-semibold text-[#0F172A]">{submitted.days} hari</dd>
                            </div>
                            <div className="flex items-start justify-between gap-3">
                                <dt className="text-[#5B6B82]">Status</dt>
                                <dd className="text-right">
                                    <span className="inline-flex rounded-full bg-[#FFF6E8] px-2.5 py-1 text-xs font-bold text-[#B45309]">
                                        {submitted.status}
                                    </span>
                                </dd>
                            </div>
                        </dl>

                        <button
                            type="button"
                            onClick={() => router.get(`/cuti/ajukan/${token}`, {}, { replace: true })}
                            className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#1D4E9E] px-4 text-sm font-bold text-white transition-colors hover:bg-[#173F82]"
                        >
                            Ajukan Lagi
                        </button>
                        <p className="mt-3 text-center text-xs leading-relaxed text-[#8796AA]">
                            QR berlaku sampai {expiresAtLabel ?? '-'}.
                        </p>
                    </section>
                ) : !valid ? (
                    <section className="leave-rise rounded-2xl border border-[#E2E8F0] bg-white p-5 text-center shadow-[0_18px_40px_-24px_rgba(15,23,42,0.35)]">
                        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#FDECEC] text-[#C0262D]">
                            <AlertTriangle size={32} aria-hidden="true" />
                        </span>
                        <h2 className="mt-4 text-xl font-bold text-[#0F172A]">
                            {expired ? 'QR Sudah Kedaluwarsa' : 'QR Tidak Dikenali'}
                        </h2>
                        <p className="mt-2 text-sm leading-relaxed text-[#5B6B82]">
                            QR pengajuan cuti hanya berlaku 12 jam sejak diterbitkan. Silakan minta HRD
                            menerbitkan QR baru, lalu scan ulang.
                        </p>
                        <div className="mt-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-3 text-left text-xs leading-relaxed text-[#5B6B82]">
                            <p className="inline-flex items-center gap-1.5 font-semibold text-[#0F172A]">
                                <Info size={14} aria-hidden="true" /> Yang perlu dilakukan
                            </p>
                            <p className="mt-1">Hubungi HRD untuk mendapatkan QR terbaru, lalu buka kembali tautan dari hasil scan.</p>
                        </div>
                    </section>
                ) : (
                    <form
                        onSubmit={submit}
                        className="leave-rise space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_18px_40px_-24px_rgba(15,23,42,0.35)]"
                    >
                        <div className="flex items-start gap-2 rounded-xl border border-[#C3D7F2] bg-[#EEF4FC] px-3.5 py-2.5 text-xs leading-relaxed text-[#173F82]">
                            <Clock3 size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                            <span>
                                QR ini berlaku sampai <strong>{expiresAtLabel ?? '-'}</strong>. Setelah kedaluwarsa,
                                minta HRD menerbitkan QR baru.
                            </span>
                        </div>

                        {errorList.length > 0 && (
                            <div role="alert" className="rounded-xl border border-[#F3C4C6] bg-[#FDECEC] px-3.5 py-2.5 text-sm text-[#C0262D]">
                                <p className="flex items-center gap-1.5 font-bold">
                                    <AlertTriangle size={15} aria-hidden="true" /> Periksa kembali isian:
                                </p>
                                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs font-medium leading-relaxed">
                                    {errorList.map((msg) => (
                                        <li key={msg}>{msg}</li>
                                    ))}
                                </ul>
                            </div>
                        )}

                        <div>
                            <label htmlFor="leave-person" className="mb-1.5 block text-sm font-semibold text-[#0F172A]">
                                Nama Pekerja *
                            </label>
                            <div className="relative">
                                <UserRound
                                    size={18}
                                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8796AA]"
                                    aria-hidden="true"
                                />
                                <select
                                    id="leave-person"
                                    value={selectedKey}
                                    onChange={(e) => pickPerson(e.target.value)}
                                    className="block min-h-12 w-full appearance-none rounded-xl border border-[#E2E8F0] bg-white py-3 pl-11 pr-4 text-base text-[#0F172A] focus:border-[#1D4E9E] focus:outline-none focus:ring-2 focus:ring-[#1D4E9E]/20"
                                >
                                    <option value="">Pilih nama Anda</option>
                                    {crew.length > 0 && (
                                        <optgroup label="ABK / Awak Kapal">
                                            {crew.map((p) => (
                                                <option key={p.key} value={p.key}>
                                                    {p.name}{p.role ? ` - ${p.role}` : ''}
                                                </option>
                                            ))}
                                        </optgroup>
                                    )}
                                    {office.length > 0 && (
                                        <optgroup label="Karyawan Kantor">
                                            {office.map((p) => (
                                                <option key={p.key} value={p.key}>
                                                    {p.name}{p.role ? ` - ${p.role}` : ''}
                                                </option>
                                            ))}
                                        </optgroup>
                                    )}
                                </select>
                            </div>
                            {selectedPerson && (
                                <p className="mt-1.5 text-xs text-[#5B6B82]">
                                    {selectedPerson.category}
                                    {selectedPerson.role ? ` · ${selectedPerson.role}` : ''}
                                </p>
                            )}
                        </div>

                        <div>
                            <p className="mb-1.5 text-sm font-semibold text-[#0F172A]">Tipe Pengajuan *</p>
                            <div className="grid grid-cols-2 gap-2">
                                {leaveTypes.map((type) => {
                                    const active = form.data.type === type;
                                    return (
                                        <button
                                            key={type}
                                            type="button"
                                            onClick={() => form.setData('type', type)}
                                            aria-pressed={active}
                                            className={`min-h-11 rounded-xl border px-3 py-2 text-sm font-semibold transition-colors ${
                                                active
                                                    ? 'border-[#1D4E9E] bg-[#1D4E9E] text-white'
                                                    : 'border-[#E2E8F0] bg-white text-[#0F172A] active:bg-[#F3F6FA]'
                                            }`}
                                        >
                                            {type}
                                        </button>
                                    );
                                })}
                            </div>
                            <p className="mt-1.5 text-xs leading-relaxed text-[#5B6B82]">{TYPE_HINTS[form.data.type] ?? ''}</p>
                            {form.data.type === 'Tahunan' && selectedPerson && (
                                <p className="mt-1.5 rounded-lg bg-[#EEF4FC] px-3 py-2 text-xs font-medium text-[#173F82]">
                                    Sisa cuti tahunan: <strong>{remaining} hari</strong> (jatah {jatah}, terpakai {used})
                                </p>
                            )}
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label htmlFor="leave-from" className="mb-1.5 block text-xs font-semibold text-[#0F172A]">
                                    Dari Tanggal *
                                </label>
                                <input
                                    id="leave-from"
                                    type="date"
                                    min={today}
                                    value={form.data.from_date}
                                    onChange={(e) => {
                                        const from = e.target.value;
                                        form.setData((data) => ({
                                            ...data,
                                            from_date: from,
                                            to_date: data.to_date && data.to_date < from ? from : data.to_date,
                                        }));
                                    }}
                                    className="block min-h-12 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1D4E9E] focus:outline-none focus:ring-2 focus:ring-[#1D4E9E]/20"
                                />
                            </div>
                            <div>
                                <label htmlFor="leave-to" className="mb-1.5 block text-xs font-semibold text-[#0F172A]">
                                    Sampai Tanggal *
                                </label>
                                <input
                                    id="leave-to"
                                    type="date"
                                    min={form.data.from_date || today}
                                    value={form.data.to_date}
                                    onChange={(e) => form.setData('to_date', e.target.value)}
                                    className="block min-h-12 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1D4E9E] focus:outline-none focus:ring-2 focus:ring-[#1D4E9E]/20"
                                />
                            </div>
                        </div>

                        {days > 0 && (
                            <div className="flex items-center justify-between rounded-xl bg-[#F3F6FA] px-3.5 py-2.5 text-sm">
                                <span className="text-[#5B6B82]">Total hari pengajuan</span>
                                <span className="font-bold tabular-nums text-[#0F172A]">{days} hari</span>
                            </div>
                        )}

                        <div>
                            <label htmlFor="leave-note" className="mb-1.5 block text-sm font-semibold text-[#0F172A]">
                                Keterangan {noteRequired ? '*' : '(opsional)'}
                            </label>
                            <textarea
                                id="leave-note"
                                rows={3}
                                value={form.data.note}
                                onChange={(e) => form.setData('note', e.target.value)}
                                placeholder={
                                    form.data.type === 'Sakit'
                                        ? 'Contoh: demam, surat dokter terlampir'
                                        : 'Contoh: cuti tahunan ke keluarga'
                                }
                                className="block w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-3 text-sm leading-relaxed text-[#0F172A] placeholder:text-[#8796AA] focus:border-[#1D4E9E] focus:outline-none focus:ring-2 focus:ring-[#1D4E9E]/20"
                            />
                        </div>

                        <div>
                            <label htmlFor="leave-file" className="mb-1.5 block text-sm font-semibold text-[#0F172A]">
                                Tautan Bukti / Lampiran (opsional)
                            </label>
                            <input
                                id="leave-file"
                                type="url"
                                value={form.data.file_url}
                                onChange={(e) => form.setData('file_url', e.target.value)}
                                placeholder="https://..."
                                className="block min-h-12 w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-sm text-[#0F172A] placeholder:text-[#8796AA] focus:border-[#1D4E9E] focus:outline-none focus:ring-2 focus:ring-[#1D4E9E]/20"
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={form.processing}
                            className="flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-[#1D4E9E] px-4 text-base font-bold text-white transition-colors hover:bg-[#173F82] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            <Send size={18} aria-hidden="true" />
                            {form.processing ? 'Mengirim...' : 'Kirim Pengajuan'}
                        </button>

                        <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-[#8796AA]">
                            <ShieldCheck size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                            Data hanya dipakai untuk proses pengajuan cuti/izin di PT Teratai Sejahtera Line.
                        </p>
                    </form>
                )}
            </main>
        </div>
    );
}
