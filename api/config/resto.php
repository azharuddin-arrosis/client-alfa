<?php

/*
|--------------------------------------------------------------------------
| Default pengaturan aplikasi restoran (Fase 3)
|--------------------------------------------------------------------------
| Nilai ini menjadi fallback ketika baris di tabel `settings` belum ada.
| Key memakai notasi titik, sama seperti yang dipakai SettingService.
| Branch override disimpan di tabel `settings` dengan branch_id terisi.
*/

return [
    // Masa berlaku token per surface (menit). Token Sanctum otomatis ditolak
    // setelah expires_at lewat; FE akan menerima 401 → logout / gate login.
    'auth' => [
        'admin_ttl_minutes' => (int) env('RESTO_ADMIN_TOKEN_TTL', 720),   // 12 jam
        'pos_ttl_minutes' => (int) env('RESTO_POS_TOKEN_TTL', 960),       // 16 jam (satu shift panjang)
        'waiter_ttl_minutes' => (int) env('RESTO_WAITER_TOKEN_TTL', 720), // 12 jam
        'kds_ttl_minutes' => (int) env('RESTO_KDS_TOKEN_TTL', 720),       // 12 jam
    ],

    'loyalty' => [
        'earn_per_rupiah' => 1,   // 1 poin per Rp 1 belanja
        'redeem_per_point' => 1,  // 1 poin = Rp 1 diskon
        'min_redeem' => 100,      // minimal poin untuk menukar
        'expiry_days' => 365,     // masa berlaku poin
    ],

    'discount' => [
        'otp_threshold' => 50000, // diskon di atas nilai ini wajib OTP
    ],

    'reservation' => [
        'deposit_pct' => 20,          // deposit minimal 20%
        'slot_minutes' => 90,         // durasi slot reservasi
        'slot_capacity' => 40,        // maksimum total pax per slot (per cabang)
        'avg_spend_per_pax' => 100000, // basis estimasi deposit bila nominal tidak dikirim
    ],

    'attendance' => [
        'methods' => ['pin', 'qr', 'gps'],
        'gps_radius_m' => 150,   // toleransi jarak absensi GPS dari titik cabang
        'qr_ttl_minutes' => 5,   // masa berlaku token QR absensi
    ],

    'wa' => [
        // log = tulis ke storage/logs/laravel.log (default, tanpa API eksternal)
        'provider' => env('RESTO_WA_PROVIDER', 'log'),
        'token' => env('RESTO_WA_TOKEN'),
        'endpoint' => env('RESTO_WA_ENDPOINT'),
        'sender' => env('RESTO_WA_SENDER'),
    ],

    'otp' => [
        'provider' => 'log',      // log | dummy (tanpa WA asli di dev)
    ],
];
