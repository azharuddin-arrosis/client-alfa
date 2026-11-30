<?php

namespace App\Modules\Crm\Services;

use App\Models\User;
use App\Modules\Crm\Models\Setting;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Cache;

class SettingService
{
    private const TTL = 60;

    /**
     * Ambil nilai setting. Urutan prioritas:
     * override cabang -> global DB -> config('resto.*') -> $default.
     */
    public function get(string $key, mixed $default = null, ?int $branchId = null): mixed
    {
        $cacheKey = $this->cacheKey($key, $branchId);

        return Cache::remember($cacheKey, self::TTL, function () use ($key, $default, $branchId) {
            if ($branchId !== null) {
                $branchValue = Setting::query()
                    ->where('key', $key)
                    ->where('branch_id', $branchId)
                    ->value('value');

                if ($branchValue !== null) {
                    return $branchValue;
                }
            }

            $global = Setting::query()
                ->where('key', $key)
                ->whereNull('branch_id')
                ->value('value');

            if ($global !== null) {
                return $global;
            }

            return $default ?? config('resto.'.$key);
        });
    }

    /**
     * Simpan/ubah satu setting. branchId null = global.
     */
    public function set(string $key, mixed $value, ?User $user = null, ?int $branchId = null): Setting
    {
        $setting = Setting::updateOrCreate(
            ['key' => $key, 'branch_id' => $branchId],
            [
                'value' => $value,
                'group' => explode('.', $key)[0],
                'updated_by' => $user?->id,
            ],
        );

        Cache::forget($this->cacheKey($key, $branchId));
        Cache::forget($this->cacheKey($key, null));

        return $setting;
    }

    /**
     * Semua setting efektif (default config + global + override cabang)
     * dalam bentuk map key => value.
     */
    public function all(?int $branchId = null): array
    {
        $map = $this->defaults();

        foreach (Setting::query()->whereNull('branch_id')->get() as $setting) {
            $map[$setting->key] = $setting->value;
        }

        if ($branchId !== null) {
            foreach (Setting::query()->where('branch_id', $branchId)->get() as $setting) {
                $map[$setting->key] = $setting->value;
            }
        }

        return Arr::undot($map);
    }

    /**
     * Default dari config('resto') dalam bentuk map "group.key" => value.
     * Array list (mis. attendance.methods) dipertahankan utuh sebagai nilai.
     *
     * @return array<string, mixed>
     */
    public function defaults(): array
    {
        return $this->flatten(config('resto', []));
    }

    private function flatten(array $data, string $prefix = ''): array
    {
        $out = [];

        foreach ($data as $key => $value) {
            $flatKey = $prefix === '' ? (string) $key : $prefix.'.'.$key;

            if (is_array($value) && ! array_is_list($value)) {
                $out += $this->flatten($value, $flatKey);
            } else {
                $out[$flatKey] = $value;
            }
        }

        return $out;
    }

    private function cacheKey(string $key, ?int $branchId): string
    {
        return 'resto.setting.'.$key.'.'.($branchId ?? 'global');
    }
}
