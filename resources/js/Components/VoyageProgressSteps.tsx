import {
    AlertTriangle,
    Anchor,
    Calendar,
    CheckCircle2,
    Clock,
    FileStack,
    FileText,
    Fuel,
    MapPin,
    Ship,
    ShipWheel,
    Waves,
    XCircle,
    type LucideIcon,
} from 'lucide-react';

export interface VoyageStatusOption {
    code: string;
    label: string;
    is_system?: boolean;
    sort_order?: number;
}

const STEP_ICONS: Record<string, LucideIcon> = {
    planned: Calendar,
    standby_bbm: Clock,
    filling_bbm: Fuel,
    to_vessel_point: MapPin,
    filling_vessel: ShipWheel,
    document_bbm: FileText,
    document_voyage: FileStack,
    ready_for_departure: CheckCircle2,
    departed: Ship,
    in_transit: Waves,
    arrived: Anchor,
    completed: CheckCircle2,
    delayed: AlertTriangle,
    cancelled: XCircle,
};

const SPECIAL_CODES = new Set(['delayed', 'cancelled']);

/**
 * Daftar progress perjalanan yang dipakai bersama di Voyage Management
 * dan modal Update Progres pada modul Operations.
 */
export default function VoyageProgressSteps({
    statusOptions,
    currentStatus,
    className = '',
}: {
    statusOptions: VoyageStatusOption[];
    currentStatus: string;
    className?: string;
}) {
    const options = [...(statusOptions ?? [])].sort(
        (a, b) => Number(a.sort_order ?? 50) - Number(b.sort_order ?? 50),
    );
    const mainSteps = options.filter((option) => !SPECIAL_CODES.has(option.code));
    const currentOption = options.find((option) => option.code === currentStatus);
    const isSpecialCurrent = SPECIAL_CODES.has(currentStatus);
    const steps = currentOption && !mainSteps.some((s) => s.code === currentOption.code)
        ? [...mainSteps, currentOption]
        : isSpecialCurrent && currentOption
          ? [...mainSteps, currentOption]
          : mainSteps;
    const currentIndex = steps.findIndex((step) => step.code === currentStatus);

    return (
        <div className={className}>
            <div className="relative">
                <div className="absolute bottom-4 left-4 top-4 w-0.5 bg-[#E3E8F0]" aria-hidden="true" />
                <div className="space-y-3">
                    {steps.map((step, index) => {
                        const Icon = STEP_ICONS[step.code] ?? ShipWheel;
                        const isCurrent = step.code === currentStatus;
                        const isCompleted = currentIndex >= 0 && index < currentIndex && !isSpecialCurrent;
                        return (
                            <div key={step.code} className="relative flex items-start gap-3">
                                <div
                                    className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 ${
                                        isCurrent
                                            ? 'border-[#BA0C2F] bg-[#BA0C2F] text-white'
                                            : isCompleted
                                              ? 'border-[#15803D] bg-[#15803D] text-white'
                                              : 'border-[#E3E8F0] bg-white text-[#5B6474]'
                                    }`}
                                >
                                    <Icon className="h-4 w-4" aria-hidden="true" />
                                </div>
                                <div className="min-w-0 flex-1 pt-1">
                                    <div
                                        className={`text-sm font-semibold ${
                                            isCurrent
                                                ? 'text-[#BA0C2F]'
                                                : isCompleted
                                                  ? 'text-[#111827]'
                                                  : 'text-[#5B6474]'
                                        }`}
                                    >
                                        {step.label}
                                        {!step.is_system && (
                                            <span className="ml-1.5 rounded bg-[#F5F7FA] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wide text-[#5B6474]">
                                                Custom
                                            </span>
                                        )}
                                    </div>
                                    {isCurrent && (
                                        <div className="mt-0.5 text-xs text-[#5B6474]">Status saat ini</div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
