import { AlertCircle } from 'lucide-react';

/**
 * Ringkasan error validasi form di bagian atas modal / halaman.
 */
export default function FormErrors({ errors }: { errors: Record<string, string | undefined> }) {
    const messages = Array.from(new Set(Object.values(errors ?? {}).filter(Boolean))) as string[];
    if (messages.length === 0) return null;

    return (
        <div
            role="alert"
            className="mb-4 flex items-start gap-2.5 rounded-xl border border-[#BA0C2F]/25 bg-[#FBEAEE] px-3 py-2.5 text-sm text-[#8F1D1D]"
        >
            <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <div className="min-w-0 space-y-0.5">
                {messages.map((message) => (
                    <p key={message} className="leading-snug">
                        {message}
                    </p>
                ))}
            </div>
        </div>
    );
}
