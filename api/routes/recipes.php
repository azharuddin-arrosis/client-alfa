<?php

/**
 * Modul BOM/Resep + HPP.
 *
 * BELUM DIDAFTARKAN. Daftarkan di bootstrap/app.php (atau routes/api.php)
 * dengan grup middleware 'api' + prefix 'api'. Lihat api/docs/recipes.md.
 */

use App\Modules\Inventory\Controllers\RecipeController;
use Illuminate\Support\Facades\Route;

Route::middleware('auth:sanctum')->group(function () {
    Route::get('recipes/costing', [RecipeController::class, 'costing']);
    Route::get('recipes', [RecipeController::class, 'index']);
    Route::get('recipes/{recipe}', [RecipeController::class, 'show']);
    Route::post('recipes', [RecipeController::class, 'store']);
    Route::patch('recipes/{recipe}', [RecipeController::class, 'update']);
    Route::delete('recipes/{recipe}', [RecipeController::class, 'destroy']);

    Route::post('recipes/{recipe}/items', [RecipeController::class, 'storeItem']);
    Route::patch('recipe-items/{recipeItem}', [RecipeController::class, 'updateItem']);
    Route::delete('recipe-items/{recipeItem}', [RecipeController::class, 'destroyItem']);
});
