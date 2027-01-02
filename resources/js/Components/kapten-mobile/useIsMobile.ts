import { type PageProps } from '@/types';
import { usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';

/** Layar mobile / tablet kecil: di bawah breakpoint `lg` Tailwind (1024px). */
export const MOBILE_MEDIA_QUERY = '(max-width: 1023px)';

function readMatches(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
        return false;
    }
    return window.matchMedia(MOBILE_MEDIA_QUERY).matches;
}

/**
 * Deteksi layar mobile (< 1024px) lewat matchMedia.
 * Nilai ikut berubah saat ukuran jendela / rotasi perangkat berubah.
 */
export function useIsMobile(): boolean {
    const [isMobile, setIsMobile] = useState<boolean>(readMatches);

    useEffect(() => {
        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;

        const mql = window.matchMedia(MOBILE_MEDIA_QUERY);
        const onChange = (event: MediaQueryListEvent) => setIsMobile(event.matches);
        setIsMobile(mql.matches);

        if (typeof mql.addEventListener === 'function') {
            mql.addEventListener('change', onChange);
            return () => mql.removeEventListener('change', onChange);
        }

        // Browser lama (Safari < 14)
        mql.addListener(onChange);
        return () => mql.removeListener(onChange);
    }, []);

    return isMobile;
}

/**
 * True hanya untuk pengguna kapten murni (`auth.user.is_kapten_only`) pada layar mobile.
 * Desktop (>= 1024px) dan role lain selalu memakai tampilan yang sudah ada.
 */
export function useKaptenMobile(): boolean {
    const isMobile = useIsMobile();
    const user = usePage<PageProps>().props.auth?.user;

    return Boolean(user?.is_kapten_only) && isMobile;
}
