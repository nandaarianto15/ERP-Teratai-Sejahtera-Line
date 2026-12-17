<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\AttendanceDeviceService;
use Illuminate\Http\Request;
use InvalidArgumentException;

class AttendanceDeviceApiController extends Controller
{
    public function ingest(Request $request, AttendanceDeviceService $service)
    {
        $apiKey = $request->header('x-device-key') ?: $request->input('api_key');
        $payload = $request->all();
        if (empty($payload)) {
            $json = $request->json()->all();
            if (is_array($json)) {
                $payload = $json;
            }
        }

        try {
            $result = $service->ingest($payload, $apiKey ? (string) $apiKey : null, $request->ip());
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'ok' => false,
                'error' => ['message' => $e->getMessage(), 'code' => 'INVALID_DEVICE'],
            ], 401);
        }

        return response()->json(['ok' => true, 'data' => $result]);
    }

    public function commands(Request $request, string $deviceId, AttendanceDeviceService $service)
    {
        $apiKey = $request->header('x-device-key') ?: $request->query('key');

        try {
            $result = $service->pollCommands($deviceId, $apiKey ? (string) $apiKey : null);
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'ok' => false,
                'error' => ['message' => $e->getMessage(), 'code' => 'INVALID_DEVICE'],
            ], 401);
        }

        return response()->json(['ok' => true, 'data' => $result]);
    }
}
