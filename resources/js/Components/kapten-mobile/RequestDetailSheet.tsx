import MobileSheet from '@/Components/kapten-mobile/MobileSheet';
import {
    FULFILLMENT_LABELS,
    REQUEST_STATUS_LABELS,
    REQUEST_STATUS_TONES,
    formatQty,
    normalizeRequestStatus,
} from '@/Components/kapten-mobile/requestMeta';
import { SECONDARY_BTN, StatusPill } from '@/Components/kapten-mobile/ui';
import { formatDate, formatDateTime } from '@/lib/format';
import { CheckCircle2, Clock3, PackageCheck, XCircle } from 'lucide-react';

/**
 * Detail satu permintaan barang (kapten hanya melihat, tanpa aksi setujui/proses).
 * Menampilkan item, info persetujuan, dan alasan penolakan bila ditolak.
 */
export default function RequestDetailSheet({
    request,
    onClose,
}: {
    request: Record<string, any>;
    onClose: () => void;
}) {
    const status = normalizeRequestStatus(request.status);
    const items: Array<Record<string, any>> = Array.isArray(request.items) ? request.items : [];
    const isRejected = status === 'ditolak';
    const approvedAt: string | null = request.approved_at ?? null;
    const approvedByName: string | null = request.approved_by_name ?? null;
    const fulfilledAt: string | null = request.fulfilled_at ?? null;

    return (
        <MobileSheet
            title={request.request_no ?? 'Detail Permintaan'}
            subtitle={`Diajukan ${formatDateTime(request.created_at)}`}
            onClose={onClose}
            footer={
                <button type="button" onClick={onClose} className={SECONDARY_BTN}>
                    Tutup
                </button>
            }
        >
            <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                    <StatusPill tone={REQUEST_STATUS_TONES[status] ?? 'neutral'}>
                        {REQUEST_STATUS_LABELS[status] ?? request.status_label ?? request.status}
                    </StatusPill>
                    <StatusPill tone={request.priority === 'mendesak' ? 'danger' : 'neutral'}>
                        Prioritas {request.priority === 'mendesak' ? 'Mendesak' : 'Normal'}
                    </StatusPill>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-xl border border-[#E2E8F0] bg-[#F6F9FD] p-3">
                        <p className="text-xs font-semibold text-[#5B6B82]">Kapal</p>
                        <p className="mt-0.5 text-[15px] font-bold leading-snug text-[#0B223D]">
                            {request.vessel_name ?? 'Tanpa kapal'}
                        </p>
                    </div>
                    <div className="rounded-xl border border-[#E2E8F0] bg-[#F6F9FD] p-3">
                        <p className="text-xs font-semibold text-[#5B6B82]">Dibutuhkan</p>
                        <p className="mt-0.5 text-[15px] font-bold leading-snug text-[#0B223D]">
                            {formatDate(request.needed_date)}
                        </p>
                    </div>
                    <div className="rounded-xl border border-[#E2E8F0] bg-[#F6F9FD] p-3">
                        <p className="text-xs font-semibold text-[#5B6B82]">Jumlah Item</p>
                        <p className="mt-0.5 text-[15px] font-bold leading-snug text-[#0B223D]">
                            {request.items_count ?? items.length} item
                        </p>
                    </div>
                    <div className="rounded-xl border border-[#E2E8F0] bg-[#F6F9FD] p-3">
                        <p className="text-xs font-semibold text-[#5B6B82]">Pemohon</p>
                        <p className="mt-0.5 text-[15px] font-bold leading-snug text-[#0B223D]">
                            {request.requester_name ?? '-'}
                        </p>
                    </div>
                </div>

                {request.purpose && (
                    <div>
                        <p className="text-sm font-bold text-[#0B223D]">Tujuan / Keperluan</p>
                        <p className="mt-1 whitespace-pre-line text-[15px] leading-relaxed text-[#0B223D]">
                            {request.purpose}
                        </p>
                    </div>
                )}

                {request.notes && (
                    <div>
                        <p className="text-sm font-bold text-[#0B223D]">Catatan</p>
                        <p className="mt-1 whitespace-pre-line text-[15px] leading-relaxed text-[#0B223D]">
                            {request.notes}
                        </p>
                    </div>
                )}

                {isRejected && request.rejection_reason && (
                    <div className="rounded-xl border border-[#F3C4C6] bg-[#FDECEC] p-3.5">
                        <p className="flex items-center gap-1.5 text-sm font-bold text-[#B02229]">
                            <XCircle size={17} className="shrink-0" aria-hidden="true" />
                            Alasan Penolakan
                        </p>
                        <p className="mt-1 whitespace-pre-line text-[15px] leading-relaxed text-[#8F1D1D]">
                            {request.rejection_reason}
                        </p>
                    </div>
                )}

                <div>
                    <p className="text-base font-bold text-[#0B223D]">Daftar Barang</p>
                    {items.length === 0 ? (
                        <p className="mt-2 text-sm text-[#5B6B82]">Tidak ada data barang.</p>
                    ) : (
                        <ul className="mt-2 space-y-2.5">
                            {items.map((item) => (
                                <li key={item.id} className="rounded-xl border border-[#E2E8F0] bg-white p-3.5">
                                    <div className="flex items-start justify-between gap-3">
                                        <p className="min-w-0 text-base font-bold leading-snug text-[#0B223D]">
                                            {item.item_name}
                                        </p>
                                        <p className="shrink-0 whitespace-nowrap text-base font-bold text-[#1D4E9E]">
                                            {formatQty(item.qty, item.unit)}
                                        </p>
                                    </div>
                                    {item.specification && (
                                        <p className="mt-1 whitespace-pre-line text-sm leading-snug text-[#5B6B82]">
                                            {item.specification}
                                        </p>
                                    )}
                                    {item.notes && (
                                        <p className="mt-1 text-sm leading-snug text-[#5B6B82]">
                                            Catatan: {item.notes}
                                        </p>
                                    )}
                                    {item.fulfillment_status && item.fulfillment_status !== 'pending' && (
                                        <p className="mt-1.5 text-xs font-semibold text-[#15803D]">
                                            Status barang: {FULFILLMENT_LABELS[item.fulfillment_status] ?? item.fulfillment_status}
                                        </p>
                                    )}
                                </li>
                            ))}
                        </ul>
                    )}
                </div>

                <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5">
                    <p className="text-sm font-bold text-[#0B223D]">Persetujuan</p>
                    {approvedAt ? (
                        <p className="mt-1.5 flex items-start gap-2 text-[15px] leading-snug text-[#0B223D]">
                            <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-[#15803D]" aria-hidden="true" />
                            <span>
                                Disetujui oleh <strong>{approvedByName ?? '-'}</strong>
                                <span className="block text-sm text-[#5B6B82]">{formatDateTime(approvedAt)}</span>
                            </span>
                        </p>
                    ) : isRejected ? (
                        <p className="mt-1.5 flex items-start gap-2 text-[15px] leading-snug text-[#B02229]">
                            <XCircle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
                            <span>Ditolak sebelum disetujui</span>
                        </p>
                    ) : (
                        <p className="mt-1.5 flex items-start gap-2 text-[15px] leading-snug text-[#5B6B82]">
                            <Clock3 size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
                            <span>Belum disetujui</span>
                        </p>
                    )}

                    {fulfilledAt && (
                        <>
                            <div className="my-3 h-px bg-[#EEF2F7]" aria-hidden="true" />
                            <p className="text-sm font-bold text-[#0B223D]">Tindak Lanjut Gudang</p>
                            <p className="mt-1.5 flex items-start gap-2 text-[15px] leading-snug text-[#0B223D]">
                                <PackageCheck size={18} className="mt-0.5 shrink-0 text-[#15803D]" aria-hidden="true" />
                                <span>
                                    Diproses oleh <strong>{request.fulfilled_by_name ?? '-'}</strong>
                                    <span className="block text-sm text-[#5B6B82]">{formatDateTime(fulfilledAt)}</span>
                                </span>
                            </p>
                            {request.fulfillment_notes && (
                                <p className="mt-1.5 whitespace-pre-line text-sm leading-snug text-[#5B6B82]">
                                    {request.fulfillment_notes}
                                </p>
                            )}
                        </>
                    )}
                </div>
            </div>
        </MobileSheet>
    );
}
