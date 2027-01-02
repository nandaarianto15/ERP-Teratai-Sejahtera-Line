<?php

namespace App\Policies;

use App\Models\User;
use App\Models\Voyage;

class VoyagePolicy
{
    public function before(User $user): ?bool
    {
        if ($user->isSuperAdmin()) {
            return true;
        }

        return null;
    }

    public function viewAny(User $user): bool
    {
        return true;
    }

    public function view(User $user, Voyage $voyage): bool
    {
        // Kapten murni hanya boleh membuka perjalanan yang ditugaskan kepadanya.
        if ($user->isKaptenOnly()) {
            return $voyage->isAssignedToKapten($user);
        }

        return true;
    }

    public function create(User $user): bool
    {
        $perm = $user->checkPermission('voyages.create');
        if ($perm !== null) {
            return $perm;
        }

        return $user->hasAnyRole(['kepala_operasional', 'direktur']);
    }

    /**
     * Edit data penuh perjalanan (form edit, charter, keagenan, invoice, dll.).
     * Kapten murni tidak memiliki izin ini; gunakan ability report / manageChecklist.
     */
    public function update(User $user, Voyage $voyage): bool
    {
        $perm = $user->checkPermission('voyages.update');
        if ($perm !== null) {
            if ($perm === false) {
                return false;
            }
        }

        if ($user->isReadOnly()) {
            return false;
        }

        return $perm ?? $user->hasAnyRole(['kepala_operasional', 'direktur']);
    }

    /**
     * Transisi status / reporting progres perjalanan.
     * Pengguna dengan akses update/approve tetap seperti sebelumnya; kapten murni
     * hanya untuk perjalanan yang ditugaskan kepadanya.
     */
    public function report(User $user, Voyage $voyage): bool
    {
        if ($this->update($user, $voyage) || $this->approve($user, $voyage)) {
            return true;
        }

        return $user->isKapten() && $voyage->isAssignedToKapten($user);
    }

    /**
     * Isi item checklist & unggah bukti checklist.
     * Kapten murni hanya untuk perjalanan yang ditugaskan kepadanya.
     */
    public function manageChecklist(User $user, Voyage $voyage): bool
    {
        if ($this->update($user, $voyage)) {
            return true;
        }

        return $user->isKapten() && $voyage->isAssignedToKapten($user);
    }

    /** Persetujuan internal / konfirmasi eksternal. */
    public function approve(User $user, Voyage $voyage): bool
    {
        $perm = $user->checkPermission('voyages.approve');
        if ($perm !== null) {
            return $perm && ! $user->isReadOnly();
        }

        return $user->hasAnyRole(['direktur', 'administrator']);
    }
}
