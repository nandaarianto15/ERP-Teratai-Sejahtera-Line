import Modal from '@/Components/Modal';
import { AlertTriangle, Info } from 'lucide-react';
import { Button } from 'antd';

/**
 * Modal konfirmasi untuk aksi penting (hapus, batalkan, ubah status,
 * setujui/tolak). Singkat, jelas, dan tidak bertele-tele.
 */
export default function ConfirmModal({
    show,
    title,
    message,
    confirmLabel = 'Ya, hapus',
    cancelLabel = 'Batal',
    tone = 'danger',
    processing = false,
    onConfirm,
    onClose,
}: {
    show: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    tone?: 'danger' | 'warning' | 'primary';
    processing?: boolean;
    onConfirm: () => void;
    onClose: () => void;
}) {
    const isDanger = tone === 'danger';
    const isWarning = tone === 'warning';
    const iconStyle = isDanger
        ? { background: '#FDECEC', color: '#C0262D', borderColor: '#F3C4C6' }
        : isWarning
          ? { background: '#FFF6E8', color: '#B45309', borderColor: '#F3D6A6' }
          : { background: '#EEF4FC', color: '#1D4E9E', borderColor: '#C3D7F2' };
    const Icon = isDanger || isWarning ? AlertTriangle : Info;

    return (
        <Modal show={show} onClose={onClose} maxWidth="md">
            <div className="p-6">
                <div className="flex items-start gap-4">
                    <span
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border"
                        style={iconStyle}
                    >
                        <Icon size={20} strokeWidth={2} />
                    </span>
                    <div className="min-w-0 pt-0.5">
                        <h2 className="text-[17px] font-bold tracking-tight text-ink">{title}</h2>
                        <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{message}</p>
                    </div>
                </div>
                <div className="mt-7 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    <Button onClick={onClose} disabled={processing}>
                        {cancelLabel}
                    </Button>
                    <Button
                        type="primary"
                        danger={isDanger}
                        onClick={onConfirm}
                        loading={processing}
                        style={
                            isWarning
                                ? { background: '#B45309', borderColor: '#B45309', boxShadow: 'none' }
                                : undefined
                        }
                    >
                        {confirmLabel}
                    </Button>
                </div>
            </div>
        </Modal>
    );
}
