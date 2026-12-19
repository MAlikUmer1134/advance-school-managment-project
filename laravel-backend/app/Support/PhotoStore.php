<?php

namespace App\Support;

use Illuminate\Support\Str;
use RuntimeException;

/**
 * Event photo storage on the local disk (storage/app/private/events).
 * Uploads arrive as base64 in JSON; they are validated by magic bytes and re-encoded with GD
 * to WEBP, which strips EXIF/GPS and any trailing payload (same policy as the Node "sharp" version).
 */
class PhotoStore
{
    private const FORMATS = [
        'jpg' => ['image/jpeg', 'ffd8ff'],
        'png' => ['image/png', '89504e470d0a1a0a'],
        'gif' => ['image/gif', '47494638'],
        'webp' => ['image/webp', '52494646'],
    ];

    public static function dir(): string
    {
        return storage_path('app/private/events');
    }

    public static function writable(): bool
    {
        return function_exists('imagewebp');
    }

    private static function formatOf(string $bytes): ?string
    {
        $hex = bin2hex(substr($bytes, 0, 12));
        foreach (self::FORMATS as $ext => [, $magic]) {
            if (str_starts_with($hex, $magic) && ($ext !== 'webp' || substr($bytes, 8, 4) === 'WEBP')) return $ext;
        }
        return null;
    }

    /** @return string re-encoded WEBP bytes */
    public static function decode($image): string
    {
        $type = is_array($image) ? ($image['type'] ?? '') : '';
        $data = is_array($image) && is_string($image['data'] ?? null) ? $image['data'] : '';
        $prefix = 'data:' . $type . ';base64,';
        $encoded = str_starts_with($data, $prefix) ? substr($data, strlen($prefix)) : $data;
        if ($encoded === '' || strlen($encoded) > 2796204 || strlen($encoded) % 4 || !preg_match('/^[A-Za-z0-9+\/]+={0,2}$/', $encoded)) {
            throw new RuntimeException('Invalid base64');
        }
        $input = base64_decode($encoded, true);
        $ext = $input === false ? null : self::formatOf($input);
        if (!$ext || self::FORMATS[$ext][0] !== $type || strlen($input) > 2 * 1024 * 1024) throw new RuntimeException('Invalid image');
        return self::reencode($input);
    }

    private static function reencode(string $input): string
    {
        $info = @getimagesizefromstring($input);
        if (!$info || !$info[0] || !$info[1] || max($info[0], $info[1]) > 8192 || $info[0] * $info[1] > 16000000) {
            throw new RuntimeException('Unsupported dimensions');
        }
        if (str_starts_with($input, 'GIF') && substr_count($input, "\x00\x21\xF9\x04") > 1) throw new RuntimeException('Animated');
        $img = @imagecreatefromstring($input);
        if (!$img) throw new RuntimeException('Unreadable image');
        [$w, $h] = [imagesx($img), imagesy($img)];
        $scale = min(1, 2560 / max($w, $h));
        if ($scale < 1) {
            $img = imagescale($img, (int) round($w * $scale), (int) round($h * $scale));
        }
        imagepalettetotruecolor($img);
        imagealphablending($img, true);
        imagesavealpha($img, true);
        ob_start();
        imagewebp($img, null, 85);
        $bytes = ob_get_clean();
        imagedestroy($img);
        if (!$bytes || strlen($bytes) > 2 * 1024 * 1024) throw new RuntimeException('Processed photo too large');
        return $bytes;
    }

    public static function available(array $photo): bool
    {
        return preg_match('/^[a-zA-Z0-9_-]+\.(jpg|png|gif|webp)$/', $photo['filename'] ?? '') === 1;
    }

    public static function save(string $bytes): array
    {
        if (!is_dir(self::dir())) mkdir(self::dir(), 0775, true);
        $filename = Str::uuid() . '.webp';
        file_put_contents(self::dir() . DIRECTORY_SEPARATOR . $filename, $bytes, LOCK_EX);
        return ['filename' => $filename, 'storage' => 'local'];
    }

    public static function read(array $photo): ?array
    {
        if (!self::available($photo)) return null;
        $path = self::dir() . DIRECTORY_SEPARATOR . $photo['filename'];
        if (!is_file($path)) return null;
        $bytes = file_get_contents($path);
        $ext = self::formatOf($bytes);
        if (!$ext) return null;
        return ['bytes' => $bytes, 'type' => self::FORMATS[$ext][0]];
    }

    public static function remove(array $photo): void
    {
        if (!self::available($photo)) throw new RuntimeException('Storage unavailable');
        $path = self::dir() . DIRECTORY_SEPARATOR . $photo['filename'];
        if (is_file($path)) unlink($path);
    }
}
