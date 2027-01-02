<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Permintaan Barang kini hanya satu tahap persetujuan:
     * diajukan -> disetujui -> selesai (ditolak dari diajukan / disetujui).
     *
     * Data lama:
     * - disetujui_atasan -> disetujui (tahap atasan adalah satu-satunya persetujuan)
     * - diproses -> disetujui (sudah disetujui, belum selesai dipenuhi)
     */
    public function up(): void
    {
        // Lengkapi kolom persetujuan tunggal dari data final lama bila kolom atasan kosong.
        DB::table('item_requests')
            ->whereNull('atasan_approved_by')
            ->whereNotNull('final_approved_by')
            ->update([
                'atasan_approved_by' => DB::raw('final_approved_by'),
                'atasan_approved_at' => DB::raw('COALESCE(atasan_approved_at, final_approved_at)'),
            ]);

        DB::table('item_requests')
            ->where('status', 'disetujui_atasan')
            ->update(['status' => 'disetujui']);

        DB::table('item_requests')
            ->where('status', 'diproses')
            ->update(['status' => 'disetujui']);
    }

    public function down(): void
    {
        // Tidak dapat dikembalikan secara akurat: status lama sudah kehilangan pembeda tahapnya.
    }
};
