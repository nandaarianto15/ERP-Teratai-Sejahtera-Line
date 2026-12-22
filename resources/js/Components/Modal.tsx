import {
    Dialog,
    DialogPanel,
    DialogTitle,
    Transition,
    TransitionChild,
} from '@headlessui/react';
import { X } from 'lucide-react';
import { PropsWithChildren, ReactNode } from 'react';

export type ModalWidth = 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl' | '5xl';

const MAX_WIDTH_CLASS: Record<ModalWidth, string> = {
    sm: 'sm:max-w-sm',
    md: 'sm:max-w-md',
    lg: 'sm:max-w-lg',
    xl: 'sm:max-w-xl',
    '2xl': 'sm:max-w-2xl',
    '3xl': 'sm:max-w-3xl',
    '4xl': 'sm:max-w-4xl',
    '5xl': 'sm:max-w-5xl',
};

export default function Modal({
    children,
    show = false,
    maxWidth = '2xl',
    fullScreen = false,
    stacked = false,
    closeable = true,
    onClose = () => {},
    title,
    description,
    eyebrow,
    footer,
    bodyClassName = '',
}: PropsWithChildren<{
    show: boolean;
    maxWidth?: ModalWidth;
    fullScreen?: boolean;
    stacked?: boolean;
    closeable?: boolean;
    onClose: CallableFunction;
    title?: ReactNode;
    description?: ReactNode;
    eyebrow?: ReactNode;
    footer?: ReactNode;
    bodyClassName?: string;
}>) {
    const close = () => {
        if (closeable) {
            onClose();
        }
    };

    return (
        <Transition show={show} leave="duration-200">
            <Dialog
                as="div"
                id="modal"
                className={`fixed inset-0 ${stacked ? 'z-[1100]' : 'z-[1000]'} flex transform items-center justify-center overflow-y-auto p-2 transition-all sm:p-4`}
                onClose={close}
            >
                <TransitionChild
                    enter="ease-out duration-300"
                    enterFrom="opacity-0"
                    enterTo="opacity-100"
                    leave="ease-in duration-200"
                    leaveFrom="opacity-100"
                    leaveTo="opacity-0"
                >
                    <div
                        onClick={close}
                        aria-hidden="true"
                        className={`fixed inset-0 ${stacked ? 'z-[1100]' : 'z-[1000]'} bg-[#111827]/55 backdrop-blur-[1px]`}
                    />
                </TransitionChild>

                <TransitionChild
                    enter="ease-out duration-300"
                    enterFrom="opacity-0 translate-y-4 sm:translate-y-0 sm:scale-95"
                    enterTo="opacity-100 translate-y-0 sm:scale-100"
                    leave="ease-in duration-200"
                    leaveFrom="opacity-100 translate-y-0 sm:scale-100"
                    leaveTo="opacity-0 translate-y-4 sm:translate-y-0 sm:scale-95"
                >
                    <DialogPanel
                        className={`relative ${stacked ? 'z-[1101]' : 'z-[1100]'} flex w-full transform flex-col overflow-hidden rounded-2xl bg-white text-left shadow-2xl ring-1 ring-black/5 transition-all ${
                            fullScreen
                                ? 'h-[calc(100dvh-1rem)] max-w-none sm:h-[calc(100dvh-2rem)]'
                                : `max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2rem)] ${MAX_WIDTH_CLASS[maxWidth]}`
                        }`}
                    >
                        {title && (
                            <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#E3E8F0] bg-white px-4 py-3.5 sm:px-6 sm:py-4">
                                <div className="min-w-0">
                                    {eyebrow && (
                                        <p className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-[#5B6474]">
                                            {eyebrow}
                                        </p>
                                    )}
                                    <DialogTitle className="text-base font-semibold tracking-tight text-[#111827] sm:text-lg">
                                        {title}
                                    </DialogTitle>
                                    {description && (
                                        <p className="mt-1 text-xs leading-relaxed text-[#5B6474] sm:text-[13px]">
                                            {description}
                                        </p>
                                    )}
                                </div>
                                {closeable && (
                                    <button
                                        type="button"
                                        onClick={close}
                                        aria-label="Tutup"
                                        className="-me-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#5B6474] transition-colors hover:bg-[#F5F7FA] hover:text-[#111827]"
                                    >
                                        <X size={17} />
                                    </button>
                                )}
                            </div>
                        )}

                        <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${bodyClassName}`}>
                            {children}
                        </div>

                        {footer && (
                            <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-[#E3E8F0] bg-[#F8FAFC] px-4 py-3 sm:flex-row sm:items-center sm:justify-end sm:px-6 sm:py-4">
                                {footer}
                            </div>
                        )}
                    </DialogPanel>
                </TransitionChild>
            </Dialog>
        </Transition>
    );
}
