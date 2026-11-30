<?php

namespace App\Modules\Pos\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Branch\Models\Branch;
use App\Modules\Pos\Models\Order;
use App\Modules\Pos\Models\OrderEvent;
use App\Modules\Pos\Models\Shift;
use App\Modules\Pos\Services\PricingService;
use App\Modules\Pos\Services\PinService;
use App\Modules\Pos\Services\VoucherService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class OrderController extends Controller
{
    public function __construct(
        private readonly PricingService $pricing,
        private readonly VoucherService $vouchers,
        private readonly PinService $pins,
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('order.read'), 403);

        $perPage = min(100, max(1, $request->integer('per_page', 10)));
        $sort = in_array($request->string('sort')->toString(), ['paid_at', 'grand_total', 'code'], true)
            ? $request->string('sort')->toString()
            : 'id';
        $direction = $request->string('direction')->toString() === 'desc' ? 'desc' : 'asc';

        $orders = Order::query()
            ->with(['items', 'payments', 'table', 'user'])
            ->when($request->integer('branch_id'), fn ($query, $id) => $query->where('branch_id', $id))
            ->when($request->boolean('mine'), fn ($query) => $query->where('user_id', $request->user()->id))
            ->when($request->string('channel')->toString(), fn ($query, $channel) => $query->where('channel', $channel))
            ->when($request->integer('shift_id'), fn ($query, $id) => $query->where('shift_id', $id))
            ->when($request->string('status')->toString(), fn ($query, $status) => $query->where('status', $status))
            ->when($request->string('type')->toString(), fn ($query, $type) => $query->where('type', $type))
            ->when($request->string('method')->toString(), fn ($query, $method) => $query->whereHas(
                'payments',
                fn ($paymentQuery) => $paymentQuery->where('method', $method),
            ))
            ->when($request->date('date_from'), fn ($query, $date) => $query->whereDate('created_at', '>=', $date))
            ->when($request->date('date_to'), fn ($query, $date) => $query->whereDate('created_at', '<=', $date))
            ->when($request->string('q')->toString(), fn ($query, $term) => $query->where('code', 'ilike', "%{$term}%"))
            ->orderBy($sort, $direction)
            ->paginate($perPage)
            ->withQueryString();

        return response()->json([
            'data' => $orders->getCollection()->map(fn (Order $order) => $this->payload($order))->values(),
            'meta' => [
                'current_page' => $orders->currentPage(),
                'per_page' => $orders->perPage(),
                'last_page' => $orders->lastPage(),
                'total' => $orders->total(),
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        abort_unless($request->user()->can('order.create'), 403);

        $data = $request->validate([
            'branch_id' => ['required', 'integer', 'exists:branches,id'],
            'shift_id' => ['nullable', 'integer', 'exists:shifts,id'],
            'type' => ['required', 'in:dine_in,takeaway,delivery,drive_thru'],
            'channel' => ['nullable', 'in:pos,waiter,qr,online'],
            'table_id' => ['nullable', 'integer', 'exists:dining_tables,id'],
            'table_session_id' => ['nullable', 'integer', 'exists:table_sessions,id'],
            'customer_id' => ['nullable', 'integer', 'min:1'],
            'deposit_amount' => ['nullable', 'integer', 'min:0', 'max:100000000'],
            'guest_count' => ['nullable', 'integer', 'min:1', 'max:50'],
            'customer_name' => ['nullable', 'string', 'max:100'],
            'address' => ['nullable', 'string', 'max:200'],
            'plate_number' => ['nullable', 'string', 'max:20'],
            'scheduled_at' => ['nullable', 'date'],
            'voucher_code' => ['nullable', 'string', 'max:30'],
            'manual_discount' => ['nullable', 'integer', 'min:0', 'max:100000000'],
            'manual_discount_reason' => ['nullable', 'string', 'max:120'],
            'approval_pin' => ['nullable', 'string', 'max:10'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.menu_item_id' => ['required', 'integer', 'exists:menu_items,id'],
            'items.*.qty' => ['required', 'integer', 'min:1', 'max:99'],
            'items.*.note' => ['nullable', 'string', 'max:200'],
            'items.*.seat_no' => ['nullable', 'integer', 'min:1', 'max:50'],
            'items.*.variant_option_ids' => ['sometimes', 'array'],
            'items.*.variant_option_ids.*' => ['integer', 'exists:menu_variant_options,id'],
        ]);

        $branch = Branch::query()->findOrFail($data['branch_id']);
        $quote = $this->pricing->quote($branch, $data['items']);

        $voucherDiscount = 0;
        $voucherCode = null;

        if (! empty($data['voucher_code'])) {
            $voucher = $this->vouchers->resolve($data['voucher_code'], $quote['subtotal']);
            $voucherDiscount = $voucher->discountFor($quote['subtotal']);
            $voucherCode = strtoupper($voucher->code);
        }

        $manualDiscount = (int) ($data['manual_discount'] ?? 0);
        $maxDiscount = $quote['pre_round_total'];
        $manualDiscount = max(0, min($manualDiscount, $maxDiscount - $voucherDiscount));

        // Diskon manual = aksi sensitif → wajib PIN manager.
        $approvedBy = null;

        if ($manualDiscount > 0) {
            if (empty($data['approval_pin'])) {
                throw ValidationException::withMessages([
                    'approval_pin' => ['Potongan langsung butuh PIN manager.'],
                ]);
            }

            $approvedBy = $this->pins->approve($data['approval_pin'], $branch->id)->id;
        }

        $afterDiscount = max(0, $quote['pre_round_total'] - $voucherDiscount - $manualDiscount);
        $roundingTo = (int) ($quote['rounding_to'] ?? 0);
        $rounding = $roundingTo > 0
            ? (int) (round($afterDiscount / $roundingTo) * $roundingTo) - $afterDiscount
            : 0;

        $quote['voucher_discount'] = $voucherDiscount;
        $quote['manual_discount'] = $manualDiscount;
        $quote['rounding_total'] = $rounding;
        $quote['grand_total'] = $afterDiscount + $rounding;

        $order = DB::transaction(function () use ($data, $quote, $request, $branch, $voucherCode, $voucherDiscount, $manualDiscount, $approvedBy) {
            $order = Order::create([
                'code' => Order::nextCode($branch->id),
                'branch_id' => $branch->id,
                'shift_id' => $data['shift_id'] ?? null,
                'user_id' => $request->user()->id,
                'approved_by' => $approvedBy,
                'table_id' => $data['table_id'] ?? null,
                'table_session_id' => $data['table_session_id'] ?? null,
                'type' => $data['type'],
                'channel' => $data['channel'] ?? 'pos',
                'customer_id' => $data['customer_id'] ?? null,
                'guest_count' => $data['guest_count'] ?? 1,
                'customer_name' => $data['customer_name'] ?? null,
                'address' => $data['address'] ?? null,
                'plate_number' => $data['plate_number'] ?? null,
                'scheduled_at' => $data['scheduled_at'] ?? null,
                'status' => 'open',
                'subtotal' => $quote['subtotal'],
                'discount_total' => $quote['discount_total'],
                'voucher_code' => $voucherCode,
                'voucher_discount' => $voucherDiscount,
                'manual_discount' => $manualDiscount,
                'manual_discount_reason' => $data['manual_discount_reason'] ?? null,
                'service_total' => $quote['service_total'],
                'tax_total' => $quote['tax_total'],
                'rounding_total' => $quote['rounding_total'],
                'grand_total' => $quote['grand_total'],
                'deposit_amount' => $data['deposit_amount'] ?? 0,
            ]);

            $order->items()->createMany($quote['items']);

            OrderEvent::create([
                'order_id' => $order->id,
                'type' => 'created',
                'payload' => [
                    'channel' => $order->channel,
                    'grand_total' => $order->grand_total,
                    'item_count' => $order->items()->count(),
                ],
                'user_id' => $request->user()->id,
                'created_at' => now(),
            ]);

            return $order;
        });

        return response()->json(['data' => $this->payload($order->load('items', 'payments', 'table'))], 201);
    }

    public function show(Order $order): JsonResponse
    {
        return response()->json(['data' => $this->payload($order->load('items', 'payments', 'table'))]);
    }

    public function pay(Request $request, Order $order): JsonResponse
    {
        abort_unless($request->user()->can('payment.process'), 403);
        abort_if($order->status !== 'open', 422, 'Pesanan sudah dibayar atau dibatalkan.');

        $data = $request->validate([
            'method' => ['required', 'in:tunai,qris,edc,ewallet'],
            'amount' => ['required', 'integer', 'min:0'],
            'tendered' => ['nullable', 'integer', 'min:0'],
            'reference' => ['nullable', 'string', 'max:100'],
            'split_id' => ['nullable', 'integer', 'exists:order_splits,id'],
            'guest_label' => ['nullable', 'string', 'max:40'],
        ]);

        $paid = $order->paidTotal();
        $remaining = $order->grand_total - $paid;
        $split = null;

        if (! empty($data['split_id'])) {
            $split = $order->splits()->whereKey($data['split_id'])->first();

            if (! $split) {
                throw ValidationException::withMessages([
                    'split_id' => ['Split tidak ditemukan pada order ini.'],
                ]);
            }

            if ($split->status === 'paid') {
                throw ValidationException::withMessages([
                    'split_id' => ['Split ini sudah lunas.'],
                ]);
            }

            $splitRemaining = max(0, (int) $split->amount - (int) $split->paid_total);

            if ($data['amount'] < $splitRemaining) {
                throw ValidationException::withMessages([
                    'amount' => ['Jumlah pembayaran kurang dari sisa split.'],
                ]);
            }

            if ($data['amount'] > $remaining) {
                throw ValidationException::withMessages([
                    'amount' => ['Jumlah pembayaran melebihi sisa tagihan order.'],
                ]);
            }
        } elseif ($data['amount'] < $remaining) {
            throw ValidationException::withMessages([
                'amount' => ['Jumlah pembayaran kurang dari sisa tagihan.'],
            ]);
        }

        if ($data['method'] === 'tunai' && ($data['tendered'] ?? 0) < $data['amount']) {
            throw ValidationException::withMessages([
                'tendered' => ['Uang diterima kurang dari jumlah pembayaran.'],
            ]);
        }

        DB::transaction(function () use ($order, $data, $request, $split) {
            $order->payments()->create([
                'split_id' => $split?->id,
                'method' => $data['method'],
                'amount' => $data['amount'],
                'tendered' => $data['tendered'] ?? null,
                'change_amount' => max(0, ($data['tendered'] ?? 0) - $data['amount']),
                'reference' => $data['reference'] ?? null,
                'guest_label' => $data['guest_label'] ?? null,
                'user_id' => $request->user()->id,
                'paid_at' => now(),
            ]);

            if ($split) {
                $paidTotal = (int) $split->paid_total + (int) $data['amount'];

                $split->update([
                    'paid_total' => $paidTotal,
                    'status' => $paidTotal >= (int) $split->amount ? 'paid' : 'open',
                ]);
            }

            if ($order->paidTotal() >= $order->grand_total) {
                $order->update(['status' => 'paid', 'paid_at' => now()]);

                if ($order->shift_id) {
                    Shift::query()->whereKey($order->shift_id)->update(['updated_at' => now()]);
                }

                OrderEvent::create([
                    'order_id' => $order->id,
                    'type' => 'paid',
                    'payload' => [
                        'paid_total' => $order->paidTotal(),
                        'grand_total' => $order->grand_total,
                    ],
                    'user_id' => $request->user()->id,
                    'created_at' => now(),
                ]);
            }
        });

        // Potong stok cabang berdasarkan resep (dasar/varian) — idempoten per order.
        if ($order->fresh()->status === 'paid') {
            try {
                app(\App\Modules\Inventory\Services\DeductionService::class)
                    ->deductForOrder($order->fresh(['items', 'user']));
            } catch (\Throwable $e) {
                \Illuminate\Support\Facades\Log::warning('Auto-deduction gagal: '.$e->getMessage(), [
                    'order_id' => $order->id,
                ]);
            }
        }

        return response()->json(['data' => $this->payload($order->fresh(['items', 'payments', 'table']))]);
    }

    public function void(Request $request, Order $order): JsonResponse
    {
        abort_unless($request->user()->can('order.void'), 403);
        abort_if($order->status === 'void', 422, 'Pesanan sudah dibatalkan.');

        $data = $request->validate([
            'reason' => ['required', 'string', 'max:200'],
            'approval_pin' => ['required', 'string', 'max:10'],
        ]);

        $approver = $this->pins->approve($data['approval_pin'], $order->branch_id);

        $order->update([
            'status' => 'void',
            'voided_at' => now(),
            'void_reason' => $data['reason'],
            'approved_by' => $approver->id,
        ]);

        OrderEvent::create([
            'order_id' => $order->id,
            'type' => 'void',
            'payload' => ['reason' => $data['reason'], 'approved_by' => $approver->id],
            'user_id' => $request->user()->id,
            'created_at' => now(),
        ]);

        return response()->json(['data' => $this->payload($order->fresh(['items', 'payments', 'table']))]);
    }

    public function splits(Request $request, Order $order): JsonResponse
    {
        abort_unless($request->user()->can('order.read'), 403);

        $splits = $order->splits()->with('payments')->get();

        return response()->json([
            'data' => $splits->map(fn ($split) => [
                'id' => $split->id,
                'label' => $split->label,
                'type' => $split->type,
                'amount' => $split->amount,
                'paid_total' => $split->paid_total,
                'remaining' => max(0, (int) $split->amount - (int) $split->paid_total),
                'status' => $split->status,
                'payments' => $split->payments->map(fn ($payment) => [
                    'id' => $payment->id,
                    'method' => $payment->method,
                    'amount' => $payment->amount,
                    'guest_label' => $payment->guest_label,
                ])->values(),
            ])->values(),
            'meta' => [
                'grand_total' => $order->grand_total,
                'splits_total' => (int) $splits->sum('amount'),
                'paid_total' => (int) $splits->sum('paid_total'),
            ],
        ]);
    }

    public function events(Request $request, Order $order): JsonResponse
    {
        abort_unless($request->user()->can('order.read'), 403);

        return response()->json([
            'data' => $order->events()->get()->map(fn (OrderEvent $event) => [
                'id' => $event->id,
                'type' => $event->type,
                'payload' => $event->payload,
                'user_id' => $event->user_id,
                'created_at' => $event->created_at?->toIso8601String(),
            ])->values(),
        ]);
    }

    /** @return array<string, mixed> */
    private function payload(Order $order): array
    {
        return [
            'id' => $order->id,
            'code' => $order->code,
            'branch_id' => $order->branch_id,
            'shift_id' => $order->shift_id,
            'type' => $order->type,
            'channel' => $order->channel,
            'status' => $order->status,
            'table' => $order->table?->code,
            'table_session_id' => $order->table_session_id,
            'customer_id' => $order->customer_id,
            'parent_order_id' => $order->parent_order_id,
            'deposit_amount' => $order->deposit_amount,
            'void_reason' => $order->void_reason,
            'cashier' => $order->user?->name,
            'created_at' => $order->created_at?->toIso8601String(),
            'methods' => $order->payments->pluck('method')->unique()->values(),
            'guest_count' => $order->guest_count,
            'customer_name' => $order->customer_name,
            'scheduled_at' => $order->scheduled_at?->toIso8601String(),
            'subtotal' => $order->subtotal,
            'discount_total' => $order->discount_total,
            'voucher_code' => $order->voucher_code,
            'voucher_discount' => $order->voucher_discount,
            'manual_discount' => $order->manual_discount,
            'manual_discount_reason' => $order->manual_discount_reason,
            'rounding_total' => $order->rounding_total,
            'service_total' => $order->service_total,
            'tax_total' => $order->tax_total,
            'grand_total' => $order->grand_total,
            'paid_total' => $order->paidTotal(),
            'paid_at' => $order->paid_at?->toIso8601String(),
            'items' => $order->items->map(fn ($item) => [
                'id' => $item->id,
                'name' => $item->name,
                'qty' => $item->qty,
                'seat_no' => $item->seat_no,
                'unit_price' => $item->unit_price,
                'base_price' => $item->base_price,
                'line_total' => $item->line_total,
                'variant_summary' => $item->variant_summary,
                'variants_total' => $item->variants_total,
                'split_id' => $item->split_id,
                'note' => $item->note,
            ]),
            'payments' => $order->payments->map(fn ($payment) => [
                'id' => $payment->id,
                'method' => $payment->method,
                'amount' => $payment->amount,
                'tendered' => $payment->tendered,
                'change_amount' => $payment->change_amount,
                'split_id' => $payment->split_id,
                'guest_label' => $payment->guest_label,
            ]),
        ];
    }
}
