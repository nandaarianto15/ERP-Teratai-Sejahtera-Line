<?php

namespace App\Console\Commands;

use App\Services\DocumentSyncService;
use Illuminate\Console\Command;

class DocumentsSyncCommand extends Command
{
    protected $signature = 'documents:sync';

    protected $description = 'Sinkronkan seluruh dokumen modul, berkas lama, dan relasi ke Document Center';

    public function handle(DocumentSyncService $sync): int
    {
        $stats = $sync->syncAll();

        $this->info('Sinkronisasi Document Center selesai.');
        $this->table(['Pemeriksaan', 'Jumlah'], [
            ['Versi berkas dibuat', $stats['versions_created']],
            ['Path berkas ditautkan', $stats['paths_linked']],
            ['Dokumen ganda digabung', $stats['duplicates_merged']],
            ['Dokumen baru dibuat', $stats['documents_created']],
            ['Relasi diperbaiki', $stats['links_fixed']],
            ['Berkas diadopsi', $stats['files_adopted']],
        ]);

        return self::SUCCESS;
    }
}
