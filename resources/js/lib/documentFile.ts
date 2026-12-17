/** Helper tampilan berkas dokumen (tanpa logika pratinjau PDF). */

export const formatFileSize = (bytes?: number | null): string => {
    if (bytes == null || Number.isNaN(Number(bytes))) return 'Tidak tersedia';
    const value = Number(bytes);
    if (value >= 1048576) return `${(value / 1048576).toFixed(2).replace('.', ',')} MB`;
    if (value >= 1024) return `${(value / 1024).toFixed(1).replace('.', ',')} KB`;
    return `${value} B`;
};

export const fileTypeLabel = (mime?: string | null, ext?: string | null): string => {
    const e = (ext ?? '').toLowerCase();
    if (e === 'pdf' || mime === 'application/pdf') return 'Dokumen PDF';
    if (['jpg', 'jpeg', 'png'].includes(e) || (mime ?? '').startsWith('image/')) return 'Gambar';
    return e ? `Berkas ${e.toUpperCase()}` : 'Tidak diketahui';
};

export const isImageFile = (kind?: string | null, mime?: string | null, ext?: string | null): boolean => {
    const e = (ext ?? '').toLowerCase();
    return kind === 'image' || ['jpg', 'jpeg', 'png'].includes(e) || ['image/jpeg', 'image/png'].includes(mime ?? '');
};
