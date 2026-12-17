<?php

namespace App\Services;

use App\Models\BatchExportLog;
use Illuminate\Http\Request;

/**
 * Pencatatan setiap aktivitas batch export/download (khusus Developer).
 * Tersimpan di batch_export_logs DAN jejak audit (AuditService; untuk
 * developer masuk ke dev_activity_logs).
 */
class BatchExportLogger
{
    public static function log(Request $request, string $type, string $format, array $params, int $itemCount, string $fileName): BatchExportLog
    {
        $log = BatchExportLog::create([
            'user_id' => $request->user()?->id,
            'type' => $type,
            'format' => $format,
            'params' => $params,
            'item_count' => $itemCount,
            'file_name' => $fileName,
            'ip_address' => $request->ip(),
            'created_at' => now(),
        ]);

        AuditService::log(
            'batch_export',
            'batch_export',
            $log->id,
            null,
            ['type' => $type, 'format' => $format, 'params' => $params, 'item_count' => $itemCount, 'file_name' => $fileName],
            "Batch {$format} {$type}: {$itemCount} item ({$fileName})"
        );

        return $log;
    }
}
