<?php

namespace App\Support;

class ClassName
{
    /** Student records store "6-A"; timetable/exams store className "6" and section "A". */
    public static function split(?string $value): array
    {
        $value = (string) $value;
        $i = strrpos($value, '-');
        if ($i === false) return ['className' => trim($value), 'section' => ''];
        return ['className' => trim(substr($value, 0, $i)), 'section' => trim(substr($value, $i + 1))];
    }

    public static function grade(float $percentage): string
    {
        return $percentage >= 90 ? 'A+' : ($percentage >= 80 ? 'A' : ($percentage >= 70 ? 'B' : ($percentage >= 60 ? 'C' : ($percentage >= 50 ? 'D' : 'F'))));
    }

    public static function isId($value): bool
    {
        return is_int($value) ? $value > 0 : (is_string($value) && ctype_digit($value) && (int) $value > 0);
    }

    public static function money($n): string
    {
        return number_format((float) $n, 0, '.', ',');
    }

    public static function validWebUrl($url): ?string
    {
        if (!is_string($url) || !filter_var($url, FILTER_VALIDATE_URL)) return null;
        $scheme = strtolower((string) parse_url($url, PHP_URL_SCHEME));
        return in_array($scheme, ['http', 'https'], true) ? $url : null;
    }
}
