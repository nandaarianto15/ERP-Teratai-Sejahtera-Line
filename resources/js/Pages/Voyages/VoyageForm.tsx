import NumericInput from '@/Components/NumericInput';
import PriceInput from '@/Components/PriceInput';
import PrimaryButton from '@/Components/PrimaryButton';
import SearchableSelect from '@/Components/SearchableSelect';
import SecondaryButton from '@/Components/SecondaryButton';
import Card from '@/Components/ui/Card';
import { Link, useForm } from '@inertiajs/react';
import { AlertTriangle, Anchor, CalendarClock, CheckCircle2, Circle, Info } from 'lucide-react';
import { FormEvent } from 'react';
import { Divider, Typography, Input, Progress } from 'antd';

const { Text } = Typography;

const ACTIVITIES = [
    { value: 'towing', label: 'Towing (Penarikan Tongkang)', passenger: false },
    { value: 'sewa_tongkang', label: 'Sewa Tongkang', passenger: false },
    { value: 'bongkar_muat', label: 'Bongkar Muat', passenger: false },
    { value: 'penumpang', label: 'Pelayaran Penumpang', passenger: true },
];

const COMMODITIES = [
    { value: 'batu_bara', label: 'Batu Bara' },
    { value: 'semen', label: 'Semen' },
    { value: 'sawit', label: 'Kelapa Sawit' },
    { value: 'cpo', label: 'CPO' },
    { value: 'curah_lain', label: 'Curah Lain' },
    { value: 'lainnya', label: 'Lainnya' },
];

const FormLabel = ({ children }: { children: React.ReactNode }) => (
    <label className="mb-1 block text-sm font-medium text-[#0F172A]">{children}</label>
);

const FormError = ({ message }: { message?: string }) =>
    message ? <div className="mt-1 text-xs text-[#1D4E9E]">{message}</div> : null;

export default function VoyageForm({
    vessels,
    customers,
    kaptenList = [],
    voyage,
    isEdit = false,
}: {
    vessels: Array<{
        id: number;
        vessel_name: string;
        vessel_type: string;
        vessel_type_custom?: string | null;
        navigation_type: string;
        active_voyage?: {
            id: number;
            voyage_code: string;
            voyage_status: string;
            status_label?: string | null;
            origin?: string | null;
            destination?: string | null;
        } | null;
    }>;
    customers: Array<{ id: number; name: string }>;
    kaptenList?: Array<{ id: number; name: string }>;
    voyage?: Record<string, any>;
    isEdit?: boolean;
}) {
    const { data, setData, post, put, processing, errors } = useForm({
        vessel_id: voyage?.vessel_id ?? '',
        activity_type: voyage?.activity_type ?? 'towing',
        tugboat_id: voyage?.tugboat_id ?? '',
        barge_id: voyage?.barge_id ?? '',
        route_type: voyage?.route_type ?? 'laut',
        origin: voyage?.origin ?? '',
        destination: voyage?.destination ?? '',
        planned_departure: voyage?.planned_departure ?? '',
        estimated_arrival: voyage?.estimated_arrival ?? '',
        customer_id: voyage?.customer_id ?? '',
        contract_no: voyage?.contract_no ?? '',
        person_in_charge: voyage?.person_in_charge ?? '',
        kapten_id: String(voyage?.kapten_id ?? ''),
        notes: voyage?.notes ?? '',
        commodity_type: voyage?.commodity_type ?? '',
        commodity_is_custom:
            Boolean(voyage?.commodity_type) &&
            (voyage?.commodity_type === 'lainnya' ||
                !COMMODITIES.some((commodity) => commodity.value === voyage?.commodity_type)),
        weight_ton: voyage?.weight_ton ?? '',
        capacity: voyage?.capacity ?? '',
        tickets_sold: voyage?.tickets_sold ?? '',
        spal_number: voyage?.spal_number ?? '',
        spal_date: voyage?.spal_date ?? '',
        payment_terms: voyage?.payment_terms ?? '',
        payment_terms_note: voyage?.payment_terms_note ?? '',
        freight_rate: voyage?.freight_rate ?? '',
        freight_unit: voyage?.freight_unit ?? 'MT',
        laytime_days: voyage?.laytime_days ?? '',
        demurrage_per_day: voyage?.demurrage_per_day ?? '',
        jetty_loading: voyage?.jetty_loading ?? '',
        jetty_discharge: voyage?.jetty_discharge ?? '',
        shipper: voyage?.shipper ?? '',
        consignee: voyage?.consignee ?? '',
    });

    const selectedVessel = vessels.find((v) => String(v.id) === data.vessel_id);
    const selectedTugboat = vessels.find((v) => String(v.id) === data.tugboat_id);
    const selectedBarge = vessels.find((v) => String(v.id) === data.barge_id);
    const isConflictVoyage = (vessel?: (typeof vessels)[number]) =>
        Boolean(vessel?.active_voyage && (!isEdit || String(vessel.active_voyage.id) !== String(voyage?.id)));
    const assignmentConflicts = [selectedVessel, selectedTugboat, selectedBarge]
        .filter((vessel): vessel is (typeof vessels)[number] => Boolean(vessel) && isConflictVoyage(vessel))
        .filter(
            (vessel, index, list) =>
                list.findIndex((item) => item.id === vessel.id && item.active_voyage?.id === vessel.active_voyage?.id) === index,
        );
    const hasVesselConflict = assignmentConflicts.length > 0;
    const isPassengerVessel = selectedVessel?.vessel_type === 'kapal_penumpang';
    const activityOptions = ACTIVITIES.filter(
        (activity) => activity.passenger === isPassengerVessel || !selectedVessel,
    );
    const showCargo = !isPassengerVessel && data.activity_type !== 'penumpang';
    const showPassenger = isPassengerVessel || data.activity_type === 'penumpang';

    const tugOptions = vessels.filter((v) => v.vessel_type === 'tugboat');
    const bargeOptions = vessels.filter((v) => v.vessel_type === 'tongkang');
    const vesselOptions = vessels;
    const commoditySelection = data.commodity_is_custom
        ? 'lainnya'
        : data.commodity_type;

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (hasVesselConflict) return;
        if (isEdit && voyage) {
            put(`/perjalanan/${voyage.id}`);
        } else {
            post('/perjalanan');
        }
    };

    const kelengkapan = [
        { label: 'Kapal dipilih', siap: Boolean(data.vessel_id) },
        { label: 'Kegiatan dipilih', siap: Boolean(data.activity_type) },
        { label: 'Asal & tujuan', siap: Boolean(data.origin && data.destination) },
        { label: 'Jadwal berangkat', siap: Boolean(data.planned_departure) },
        { label: 'Penanggung jawab', siap: Boolean(data.person_in_charge) },
    ];
    const jumlahSiap = kelengkapan.filter((item) => item.siap).length;
    const ringkasanSiap = jumlahSiap === kelengkapan.length;

    return (
        <form onSubmit={submit} className="grid grid-cols-1 items-start gap-5 xl:grid-cols-3">
            <div className="min-w-0 space-y-5 xl:col-span-2">
            <Card
                title={
                    <span className="inline-flex items-center gap-2">
                        <span
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg font-mono text-xs font-semibold"
                            style={{ background: '#F3F6FA', color: '#1D4E9E' }}
                        >
                            01
                        </span>
                        Vessel & Kegiatan
                    </span>
                }
                className="rounded-2xl border border-[#E2E8F0] shadow-sm"
            >
                {hasVesselConflict && (
                    <div
                        role="alert"
                        className="mb-4 flex items-start gap-2.5 rounded-xl border border-[#B45309]/30 bg-[#B45309]/5 px-3.5 py-3 text-xs text-[#B45309]"
                    >
                        <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                        <div className="min-w-0 space-y-1">
                            <p className="font-semibold">Kapal masih digunakan dalam perjalanan aktif</p>
                            {assignmentConflicts.map((vessel) => (
                                <p key={`${vessel.id}-${vessel.active_voyage?.id}`} className="leading-relaxed">
                                    <strong>{vessel.vessel_name}</strong> masih terpakai pada voyage{' '}
                                    <Link
                                        href={`/perjalanan/${vessel.active_voyage?.id}`}
                                        className="font-semibold underline hover:text-[#8F1D1D]"
                                    >
                                        {vessel.active_voyage?.voyage_code}
                                    </Link>{' '}
                                    (status: {vessel.active_voyage?.status_label ?? vessel.active_voyage?.voyage_status}). Selesaikan atau batalkan voyage tersebut terlebih dahulu sebelum membuat voyage baru.
                                </p>
                            ))}
                        </div>
                    </div>
                )}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div>
                        <FormLabel>Vessel *</FormLabel>
                        <SearchableSelect
                            value={data.vessel_id}
                            required
                            options={[
                                { value: '', label: 'Pilih vessel' },
                                ...vesselOptions.map((v) => ({
                                    value: String(v.id),
                                    label: `${v.vessel_name} (${v.vessel_type === 'lainnya' && v.vessel_type_custom ? v.vessel_type_custom : v.vessel_type.replaceAll('_', ' ')})${
                                        isConflictVoyage(v) ? ` - sedang dipakai ${v.active_voyage?.voyage_code}` : ''
                                    }`,
                                })),
                            ]}
                            onChange={(vesselId) => {
                                const vessel = vessels.find((item) => String(item.id) === vesselId);
                                setData('vessel_id', vesselId);
                                if (vessel?.vessel_type === 'kapal_penumpang') {
                                    setData('activity_type', 'penumpang');
                                    setData('tugboat_id', '');
                                    setData('barge_id', '');
                                } else if (data.activity_type === 'penumpang') {
                                    setData('activity_type', 'towing');
                                }
                                setData(
                                    'tugboat_id',
                                    vessel?.vessel_type === 'tugboat' ? vesselId : '',
                                );
                                setData(
                                    'barge_id',
                                    vessel?.vessel_type === 'tongkang' ? vesselId : '',
                                );
                            }}
                        />
                        <FormError message={errors.vessel_id} />
                    </div>
                    <div>
                        <FormLabel>Jenis Kegiatan *</FormLabel>
                        <SearchableSelect
                            value={data.activity_type}
                            required
                            options={activityOptions.map(({ value, label }) => ({ value, label }))}
                            onChange={(activity) => setData('activity_type', activity)}
                            placeholder="Pilih kegiatan"
                        />
                        <FormError message={errors.activity_type} />
                    </div>
                </div>

                {!isPassengerVessel && (
                    <>
                        <Divider style={{ margin: '20px 0 16px', borderColor: '#E2E8F0' }} />
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            <div>
                                <FormLabel>Tugboat (penarik)</FormLabel>
                                <SearchableSelect
                                    value={String(data.tugboat_id)}
                                    options={[
                                        { value: '', label: 'Pilih tugboat' },
                                        ...tugOptions.map((v) => ({
                                            value: String(v.id),
                                            label: `${v.vessel_name}${isConflictVoyage(v) ? ` - sedang dipakai ${v.active_voyage?.voyage_code}` : ''}`,
                                        })),
                                    ]}
                                    onChange={(v) => setData('tugboat_id', v)}
                                    disabled={selectedVessel?.vessel_type === 'tugboat'}
                                />
                            </div>
                            <div>
                                <FormLabel>Tongkang (ditowel)</FormLabel>
                                <SearchableSelect
                                    value={String(data.barge_id)}
                                    options={[
                                        { value: '', label: 'Pilih tongkang' },
                                        ...bargeOptions.map((v) => ({
                                            value: String(v.id),
                                            label: `${v.vessel_name}${isConflictVoyage(v) ? ` - sedang dipakai ${v.active_voyage?.voyage_code}` : ''}`,
                                        })),
                                    ]}
                                    onChange={(v) => setData('barge_id', v)}
                                    disabled={selectedVessel?.vessel_type === 'tongkang'}
                                />
                            </div>
                            <div className="md:col-span-2">
                                <FormLabel>Jenis Muatan</FormLabel>
                                <SearchableSelect
                                    value={commoditySelection}
                                    options={[
                                        { value: '', label: 'Pilih muatan' },
                                        ...COMMODITIES,
                                    ]}
                                    onChange={(value) => {
                                        setData('commodity_is_custom', value === 'lainnya');
                                        setData('commodity_type', value === 'lainnya' ? '' : value);
                                    }}
                                />
                                {data.commodity_is_custom && (
                                    <>
                                        <Input
                                            value={data.commodity_type === 'lainnya' ? '' : data.commodity_type}
                                            onChange={(e) => setData('commodity_type', e.target.value)}
                                            placeholder="Masukkan jenis muatan"
                                            maxLength={60}
                                            required
                                            style={{ marginTop: 8 }}
                                        />
                                        <FormError message={errors.commodity_type} />
                                    </>
                                )}
                                <Text type="secondary" className="mt-1 block text-xs">
                                    Muatan batu bara menambah syarat dokumen (bukti timbang, uji mutu).
                                </Text>
                            </div>
                            <div>
                                <FormLabel>Berat Muatan (ton)</FormLabel>
                                <NumericInput
                                    decimalPlaces={2}
                                    value={data.weight_ton}
                                    onChange={(e) => setData('weight_ton', e.target.value)}
                                />
                            </div>
                        </div>
                    </>
                )}

                {showPassenger && (
                    <>
                        <Divider style={{ margin: '20px 0 16px', borderColor: '#E2E8F0' }} />
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            <div>
                                <FormLabel>Kapasitas (penumpang)</FormLabel>
                                <NumericInput
                                    value={data.capacity}
                                    onChange={(e) => setData('capacity', e.target.value)}
                                />
                            </div>
                            <div>
                                <FormLabel>Perkiraan Tiket Terjual</FormLabel>
                                <NumericInput
                                    value={data.tickets_sold}
                                    onChange={(e) => setData('tickets_sold', e.target.value)}
                                />
                            </div>
                        </div>
                    </>
                )}
            </Card>

            {!isPassengerVessel && (
                <Card
                    title={
                        <span className="inline-flex items-center gap-2">
                            <span
                                className="inline-flex h-9 w-9 items-center justify-center rounded-lg font-mono text-xs font-semibold"
                                style={{ background: '#F3F6FA', color: '#1D4E9E' }}
                            >
                                02
                            </span>
                            Kontrak SPAL (Charter)
                        </span>
                    }
                    description="Surat Perjanjian Angkutan Laut. Nomor SPAL dibuat otomatis bila dikosongkan."
                    className="rounded-2xl border border-[#E2E8F0] shadow-sm"
                >
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                        <div>
                            <FormLabel>No. SPAL (otomatis bila kosong)</FormLabel>
                            <Input value={data.spal_number} onChange={(e) => setData('spal_number', e.target.value)} placeholder="mis. 105/BT-SLM/FC/..." />
                        </div>
                        <div>
                            <FormLabel>Tanggal SPAL</FormLabel>
                            <Input type="date" value={data.spal_date} onChange={(e) => setData('spal_date', e.target.value)} />
                        </div>
                        <div>
                            <FormLabel>Sistem Pembayaran</FormLabel>
                            <SearchableSelect
                                value={data.payment_terms}
                                options={[
                                    { value: '', label: 'Pilih' },
                                    { value: 'dp_50_50', label: '50% muat : 50% tiba POD' },
                                    { value: 'dp_100', label: '100% di muka' },
                                    { value: 'custom', label: 'Custom' },
                                ]}
                                onChange={(value) => setData('payment_terms', value)}
                            />
                            {data.payment_terms === 'custom' && (
                                <Input
                                    value={data.payment_terms_note}
                                    onChange={(e) => setData('payment_terms_note', e.target.value)}
                                    placeholder="Jelaskan sistem pembayaran"
                                    maxLength={240}
                                    required
                                    style={{ marginTop: 8 }}
                                />
                            )}
                            <FormError message={errors.payment_terms_note} />
                        </div>
                        <div>
                            <FormLabel>Freight (Rp)</FormLabel>
                            <PriceInput value={data.freight_rate} onChange={(e) => setData('freight_rate', e.target.value)} placeholder="mis. 125.000" />
                        </div>
                        <div>
                            <FormLabel>Satuan Freight</FormLabel>
                            <SearchableSelect
                                value={data.freight_unit}
                                options={[
                                    { value: 'MT', label: 'Per MT' },
                                    { value: 'lumpsum', label: 'Lumpsum' },
                                ]}
                                onChange={(value) => setData('freight_unit', value)}
                            />
                        </div>
                        <div>
                            <FormLabel>Laytime (hari)</FormLabel>
                            <NumericInput value={data.laytime_days} onChange={(e) => setData('laytime_days', e.target.value)} />
                        </div>
                        <div>
                            <FormLabel>Demurrage / hari (Rp)</FormLabel>
                            <PriceInput value={data.demurrage_per_day} onChange={(e) => setData('demurrage_per_day', e.target.value)} placeholder="mis. 25.000.000" />
                        </div>
                        <div>
                            <FormLabel>Jetty / Pelabuhan Muat</FormLabel>
                            <Input value={data.jetty_loading} onChange={(e) => setData('jetty_loading', e.target.value)} placeholder="mis. Jetty PT Anabella" />
                        </div>
                        <div>
                            <FormLabel>Jetty / Pelabuhan Bongkar</FormLabel>
                            <Input value={data.jetty_discharge} onChange={(e) => setData('jetty_discharge', e.target.value)} placeholder="mis. Jetty Conch Manado" />
                        </div>
                        <div>
                            <FormLabel>Shipper (Pengirim)</FormLabel>
                            <Input value={data.shipper} onChange={(e) => setData('shipper', e.target.value)} />
                        </div>
                        <div>
                            <FormLabel>Consignee (Penerima)</FormLabel>
                            <Input value={data.consignee} onChange={(e) => setData('consignee', e.target.value)} />
                        </div>
                    </div>
                </Card>
            )}

            <Card
                title={
                    <span className="inline-flex items-center gap-2">
                        <span
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg font-mono text-xs font-semibold"
                            style={{ background: '#F3F6FA', color: '#1D4E9E' }}
                        >
                            {!isPassengerVessel ? '03' : '02'}
                        </span>
                        Rute & Jadwal
                    </span>
                }
                className="rounded-2xl border border-[#E2E8F0] shadow-sm"
            >
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                    <div>
                        <FormLabel>Jenis Rute *</FormLabel>
                        <SearchableSelect
                            value={data.route_type}
                            options={[
                                { value: 'laut', label: 'Laut' },
                                { value: 'sungai', label: 'Sungai' },
                                { value: 'kombinasi', label: 'Kombinasi' },
                            ]}
                            onChange={(value) => setData('route_type', value)}
                        />
                    </div>
                    <div>
                        <FormLabel>Pelabuhan / Titik Berangkat *</FormLabel>
                        <Input
                            value={data.origin}
                            onChange={(e) => setData('origin', e.target.value)}
                            placeholder="mis. Samarinda"
                        />
                        <FormError message={errors.origin} />
                    </div>
                    <div>
                        <FormLabel>Tujuan *</FormLabel>
                        <Input
                            value={data.destination}
                            onChange={(e) => setData('destination', e.target.value)}
                            placeholder="mis. Bontang"
                        />
                        <FormError message={errors.destination} />
                    </div>
                    <div>
                        <FormLabel>Jadwal Berangkat *</FormLabel>
                        <Input
                            type="datetime-local"
                            value={data.planned_departure}
                            onChange={(e) => setData('planned_departure', e.target.value)}
                        />
                        <FormError message={errors.planned_departure} />
                    </div>
                    <div>
                        <FormLabel>Perkiraan Tiba</FormLabel>
                        <Input
                            type="datetime-local"
                            value={data.estimated_arrival}
                            onChange={(e) => setData('estimated_arrival', e.target.value)}
                        />
                    </div>
                    <div>
                        <FormLabel>Penanggung Jawab *</FormLabel>
                        <Input
                            value={data.person_in_charge}
                            onChange={(e) => setData('person_in_charge', e.target.value)}
                            placeholder="mis. Andi (Operator)"
                        />
                        <FormError message={errors.person_in_charge} />
                    </div>
                    <div>
                        <FormLabel>Kapten / Awak Kapal Ditugaskan</FormLabel>
                        <SearchableSelect
                            value={String(data.kapten_id ?? '')}
                            options={[
                                { value: '', label: 'Belum ditugaskan' },
                                ...kaptenList.map((k) => ({ value: String(k.id), label: k.name })),
                            ]}
                            onChange={(value) => setData('kapten_id', value)}
                        />
                        <p className="mt-1 text-[11px] leading-snug text-[#5B6B82]">
                            Kapten yang dipilih dapat melihat perjalanan ini di perangkat mobile/desktop serta memperbarui progres & checklist.
                        </p>
                        <FormError message={errors.kapten_id} />
                    </div>
                    <div>
                        <FormLabel>Customer</FormLabel>
                        <SearchableSelect
                            value={String(data.customer_id)}
                            options={[
                                { value: '', label: 'Tanpa customer' },
                                ...customers.map((customer) => ({
                                    value: String(customer.id),
                                    label: customer.name,
                                })),
                            ]}
                            onChange={(value) => setData('customer_id', value)}
                        />
                    </div>
                    <div>
                        <FormLabel>No. Kontrak</FormLabel>
                        <Input
                            value={data.contract_no}
                            onChange={(e) => setData('contract_no', e.target.value)}
                        />
                    </div>
                    <div className="md:col-span-2 xl:col-span-3">
                        <FormLabel>Catatan</FormLabel>
                        <Input.TextArea
                            value={data.notes}
                            onChange={(e) => setData('notes', e.target.value)}
                            rows={3}
                        />
                    </div>
                </div>
            </Card>

            <div
                className="flex flex-col gap-4 rounded-2xl border bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between"
                style={{ borderColor: '#E2E8F0' }}
            >
                <div className="min-w-0">
                    {hasVesselConflict ? (
                        <div className="flex items-center gap-2 text-xs" style={{ color: '#B45309' }}>
                            <AlertTriangle size={14} aria-hidden="true" className="shrink-0" />
                            <span className="truncate">
                                Kapal masih dipakai voyage aktif ({assignmentConflicts.map((vessel) => vessel.active_voyage?.voyage_code).filter(Boolean).join(', ')}).
                            </span>
                        </div>
                    ) : ringkasanSiap ? (
                        <div className="flex items-center gap-2 text-xs" style={{ color: '#5B6B82' }}>
                            <CheckCircle2 size={14} aria-hidden="true" className="shrink-0" style={{ color: '#15803D' }} />
                            <span className="truncate">Data utama lengkap, perjalanan siap disimpan.</span>
                        </div>
                    ) : (
                        <div className="flex items-center gap-2 text-xs" style={{ color: '#5B6B82' }}>
                            <Info size={14} aria-hidden="true" className="shrink-0" />
                            Lengkapi data kapal, rute, jadwal, dan PIC sebelum menyimpan.
                        </div>
                    )}
                </div>
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
                    <Link href="/perjalanan">
                        <SecondaryButton type="button">Batal</SecondaryButton>
                    </Link>
                    <PrimaryButton type="submit" disabled={processing || hasVesselConflict}>
                        {isEdit ? 'Simpan Perubahan' : 'Simpan & Buat Checklist'}
                    </PrimaryButton>
                </div>
            </div>
            </div>

            <div className="min-w-0 space-y-5 xl:sticky xl:top-6">
                <Card
                    title="Pratinjau Perjalanan"
                    actions={<span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5B6B82]">Langsung</span>}
                    className="rounded-2xl border border-[#E2E8F0] shadow-sm"
                >
                    <div className="rounded-xl border p-4" style={{ borderColor: '#E2E8F0', background: '#F3F6FA' }}>
                        <div className="flex items-start gap-3">
                            <span
                                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white shadow-[0_10px_22px_-12px_rgba(29,78,158,0.55)]"
                                style={{ background: '#1D4E9E', color: '#fff' }}
                            >
                                <Anchor size={18} aria-hidden="true" />
                            </span>
                            <div className="min-w-0 flex-1">
                                <p className="break-words text-sm font-semibold text-[#0F172A]">
                                    {selectedVessel?.vessel_name ?? <span className="text-[#5B6B82]">Pilih kapal terlebih dahulu</span>}
                                </p>
                                <p className="mt-0.5 truncate text-[11px] text-[#5B6B82]">
                                    {data.origin || 'Asal'} ke {data.destination || 'Tujuan'}
                                </p>
                            </div>
                        </div>
                        <div className="mt-3.5 space-y-2 border-t border-[#E2E8F0] pt-3.5 text-xs">
                            <div className="flex items-center justify-between gap-3">
                                <span className="text-[#5B6B82]">Jenis kegiatan</span>
                                <span className="font-medium capitalize text-[#0F172A]">{String(data.activity_type || '-').replace('_', ' ')}</span>
                            </div>
                            <div className="flex items-center justify-between gap-3">
                                <span className="text-[#5B6B82]">Jadwal berangkat</span>
                                <span className="font-mono font-medium text-[#0F172A]">{data.planned_departure ? data.planned_departure.replace('T', ' ') : '-'}</span>
                            </div>
                            <div className="flex items-center justify-between gap-3">
                                <span className="text-[#5B6B82]">PIC</span>
                                <span className="truncate font-medium text-[#0F172A]">{data.person_in_charge || '-'}</span>
                            </div>
                            <div className="flex items-center justify-between gap-3">
                                <span className="text-[#5B6B82]">Customer</span>
                                <span className="truncate font-medium text-[#0F172A]">
                                    {customers.find((c) => String(c.id) === String(data.customer_id))?.name ?? '-'}
                                </span>
                            </div>
                        </div>
                    </div>
                </Card>

                <Card
                    title="Kelengkapan Data"
                    actions={
                        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5B6B82]">
                            {jumlahSiap} dari {kelengkapan.length}
                        </span>
                    }
                    className="rounded-2xl border border-[#E2E8F0] shadow-sm"
                >
                    <Progress
                        percent={Math.round((jumlahSiap / kelengkapan.length) * 100)}
                        showInfo={false}
                        strokeColor={{ from: '#1D4E9E', to: '#0B223D' }}
                        trailColor="#E2E8F0"
                    />
                    <ul className="mt-4 space-y-2.5 text-sm">
                        {kelengkapan.map((item) => (
                            <li key={item.label} className="flex items-center gap-2.5">
                                {item.siap ? (
                                    <CheckCircle2 size={15} aria-hidden="true" className="shrink-0" style={{ color: '#15803D' }} />
                                ) : (
                                    <Circle size={15} aria-hidden="true" className="shrink-0" style={{ color: 'rgba(91,100,116,0.5)' }} />
                                )}
                                <span className={item.siap ? 'text-[#0F172A]' : 'text-[#5B6B82]'}>{item.label}</span>
                            </li>
                        ))}
                    </ul>
                    <div className="mt-4 flex items-start gap-2 rounded-lg bg-[#0B223D]/5 p-3 text-[11px] leading-relaxed text-[#5B6B82]">
                        <CalendarClock size={14} className="mt-0.5 shrink-0 text-[#0B223D]" />
                        Checklist dokumen wajib dibuat otomatis setelah perjalanan disimpan.
                    </div>
                </Card>
            </div>
        </form>
    );
}
