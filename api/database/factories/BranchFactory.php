<?php

namespace Database\Factories;

use App\Modules\Branch\Models\Branch;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Branch>
 */
class BranchFactory extends Factory
{
    protected $model = Branch::class;

    public function definition(): array
    {
        return [
            'code' => 'CBG-'.fake()->unique()->numerify('###'),
            'name' => 'Resto '.fake()->city(),
            'area' => fake()->city(),
            'timezone' => 'Asia/Jakarta',
            'is_active' => true,
        ];
    }
}
