<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;
use Symfony\Component\Process\Process;
use ZipArchive;

class BackupNebras extends Command
{
    protected $signature = 'nebras:backup';

    protected $description = 'Create a private database and attachment backup with SHA-256 manifest';

    public function handle(): int
    {
        if (app()->isProduction() && ! app()->isDownForMaintenance()) {
            $this->error('Enter maintenance mode and stop queue workers before a consistent production backup.');

            return self::FAILURE;
        }
        $directory = storage_path('app/nebras-backups');
        if (! is_dir($directory) && ! mkdir($directory, 0700, true)) {
            return self::FAILURE;
        }
        $lock = Cache::lock('nebras:backup-lock', 3600);
        if (! $lock->get()) {
            return self::FAILURE;
        }
        $name = now()->format('Ymd-His').'-'.bin2hex(random_bytes(6));
        $tmp = $directory.'/'.$name.'.sql';
        $archive = $directory.'/'.$name.'.zip';
        $handle = null;
        try {
            $zip = new ZipArchive;
            $connection = config('database.connections.mysql');
            if (config('database.default') !== 'mysql' || ! is_array($connection) || ! class_exists(ZipArchive::class)) {
                throw new \RuntimeException('MySQL and PHP zip extension required.');
            }
            $handle = fopen($tmp, 'xb');
            if ($handle === false) {
                throw new \RuntimeException('Cannot write database export.');
            }
            chmod($tmp, 0600);
            $process = new Process([config('nebras.mysqldump'), '--single-transaction', '--quick', '--no-tablespaces', '--set-gtid-purged=OFF', '--host='.$connection['host'], '--port='.$connection['port'], '--user='.$connection['username'], '--', $connection['database']], null, ['MYSQL_PWD' => (string) $connection['password']]);
            $process->setTimeout(1800);
            $process->run(function ($type, $buffer) use ($handle) {
                if ($type === Process::OUT && fwrite($handle, $buffer) !== strlen($buffer)) {
                    throw new \RuntimeException('Cannot complete database export.');
                }
            });
            fclose($handle);
            $handle = null;
            if (! $process->isSuccessful() || $zip->open($archive, ZipArchive::CREATE | ZipArchive::EXCL) !== true) {
                throw new \RuntimeException('Database export or archive failed.');
            }
            $manifest = ['version' => 'v0.5.0-candidate', 'created_at' => now()->toIso8601String(), 'files' => ['database.sql' => hash_file('sha256', $tmp)]];
            if (! $zip->addFile($tmp, 'database.sql')) {
                throw new \RuntimeException('Cannot add database export.');
            }
            foreach (['private', 'public'] as $disk) {
                $root = storage_path('app/'.$disk);
                if (! is_dir($root)) {
                    continue;
                }
                foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root, RecursiveDirectoryIterator::SKIP_DOTS)) as $file) {
                    if ($file->isLink() || ! $file->isFile()) {
                        continue;
                    }
                    $path = $file->getPathname();
                    $inside = 'storage/'.$disk.'/'.substr($path, strlen($root) + 1);
                    if (! $zip->addFile($path, $inside)) {
                        throw new \RuntimeException('Cannot archive attachment.');
                    }
                    $manifest['files'][$inside] = hash_file('sha256', $path);
                }
            }
            $zip->addFromString('manifest.json', json_encode($manifest, JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT));
            if (! $zip->close()) {
                throw new \RuntimeException('Cannot finalize archive.');
            }
            chmod($archive, 0600);
            Cache::forever('nebras:last-backup', now()->toIso8601String());
            $this->info('Backup created: '.$name.'.zip');

            return self::SUCCESS;
        } catch (\Throwable) {
            if (is_file($archive)) {
                unlink($archive);
            }
            $this->error('Backup failed. Review storage permissions and MySQL export configuration.');

            return self::FAILURE;
        } finally {
            if (is_resource($handle)) {
                fclose($handle);
            }
            if (is_file($tmp)) {
                unlink($tmp);
            }
            $lock->release();
        }
    }
}
