/**
 * Logo resmi Teratai Sejahtera Line (PNG transparan 1600x1600).
 *
 * Dua mode tampilan:
 * - `full`  : seluruh kanvas logo ditampilkan utuh (object-contain) dengan
 *             ruang napas di sekelilingnya. Dipakai di sidebar dan login.
 * - `tight` : area transparan dipangkas lewat CSS agar logo terbaca jelas di
 *             kotak kecil, tanpa mengubah file atau proporsi aslinya.
 *
 * Kotak konten logo pada kanvas 1600x1600: x 398..1242, y 444..1124.
 * Dengan margin aman 2px: x 396..1244 (848), y 442..1126 (684).
 */
const CROP = {
    x: 396,
    y: 442,
    width: 848,
    height: 684,
    canvas: 1600,
};

const IMG_WIDTH_PCT = (CROP.canvas / CROP.width) * 100;
const IMG_LEFT_PCT = -(CROP.x / CROP.width) * 100;
const IMG_TOP_PCT = -(CROP.y / CROP.height) * 100;

export default function BrandLogo({
    className = '',
    alt = 'Logo Teratai Sejahtera Line',
    decorative = false,
    variant = 'tight',
}: {
    /** Atur ukuran lewat class (mis. h-8 w-auto atau h-full w-full). */
    className?: string;
    alt?: string;
    /** true bila logo murni dekoratif dan sudah ada teks nama perusahaan di sebelahnya. */
    decorative?: boolean;
    variant?: 'tight' | 'full';
}) {
    const imgProps = {
        src: '/images/brand/tsl-logo.png',
        alt: decorative ? '' : alt,
        'aria-hidden': decorative ? true : undefined,
        draggable: false,
        className: 'pointer-events-none select-none',
    } as const;

    if (variant === 'full') {
        return (
            <span className={`relative inline-flex shrink-0 items-center justify-center ${className}`}>
                <img {...imgProps} className={`${imgProps.className} h-full w-full object-contain`} />
            </span>
        );
    }

    return (
        <span
            className={`relative inline-block shrink-0 overflow-hidden ${className}`}
            style={{ aspectRatio: `${CROP.width} / ${CROP.height}` }}
        >
            <img
                {...imgProps}
                className={`${imgProps.className} absolute max-w-none`}
                style={{
                    width: `${IMG_WIDTH_PCT}%`,
                    height: 'auto',
                    left: `${IMG_LEFT_PCT}%`,
                    top: `${IMG_TOP_PCT}%`,
                }}
            />
        </span>
    );
}
