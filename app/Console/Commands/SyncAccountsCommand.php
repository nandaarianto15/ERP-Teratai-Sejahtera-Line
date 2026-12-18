<?php

namespace App\Console\Commands;

use App\Services\AccountProvisioningService;
use Illuminate\Console\Command;

class SyncAccountsCommand extends Command
{
    protected $signature = 'tsl:sync-accounts
        {--keep-passwords : Jangan reset password akun yang sudah ada}';

    protected $description = 'Sinkronkan 7 role & akun awal Teratai Sejahtera Line (password default di-hash, wajib ganti saat login pertama)';

    public function handle(): int
    {
        $users = AccountProvisioningService::sync(resetPasswords: ! $this->option('keep-passwords'));

        $this->info('Role & akun berhasil disinkronkan:');
        foreach ($users as $key => $user) {
            $this->line(sprintf('  - %-14s %-28s role=%s', $key, $user->email, $user->roles->pluck('slug')->implode(',')));
        }

        return self::SUCCESS;
    }
}
