<?php

namespace Database\Seeders;

use App\Modules\Crm\Models\Setting;
use App\Modules\Crm\Services\SettingService;
use Illuminate\Database\Seeder;

class SettingsSeeder extends Seeder
{
    public function run(): void
    {
        foreach (app(SettingService::class)->defaults() as $key => $value) {
            Setting::updateOrCreate(
                ['key' => $key, 'branch_id' => null],
                [
                    'value' => $value,
                    'group' => explode('.', $key)[0],
                ],
            );
        }
    }
}
