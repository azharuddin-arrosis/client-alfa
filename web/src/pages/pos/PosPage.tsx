import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../../components/Icon'
import { LoadingOverlay } from '../../components/LoadingOverlay'
import { ThermalReceipt } from '../../components/ThermalReceipt'
import { scheduleApi } from '../../lib/schedule'
import { SyncBadge } from '../../components/SyncBadge'
import { Spinner } from '../../components/LoadingOverlay'
import { Toast } from '../../components/Toast'
import { MergeBillModal } from '../../components/MergeBillModal'
import { SplitBillModal } from '../../components/SplitBillModal'
import type { SplitDraft } from '../../components/SplitBillModal'
import { useAuth } from '../../lib/authContext'
import { api, ApiError } from '../../lib/api'
import type { SplitPayload } from '../../lib/api'
import { enqueue } from '../../lib/offline/outbox'
import { createSyncEngine } from '../../lib/offline/sync'
import { useConnectionStatus } from '../../hooks/useConnectionStatus'
import { clock, rupiah } from '../../lib/format'
import type {
  AdminOrder,
  ApiTable,
  OrderSplit,
  PosCatalogCategory,
  PosCatalogItem,
  PosOrder,
  PosShift,
  TableSession,
  VariantGroup,
} from '../../lib/menu'
import { Select } from '../../components/Select'

const ORDER_TYPES = [
  { id: 'dine_in', label: 'Dine-in', hint: 'Makan di tempat' },
  { id: 'takeaway', label: 'Takeaway', hint: 'Ambil sendiri' },
  { id: 'delivery', label: 'Delivery', hint: 'Diantar kurir' },
  { id: 'drive_thru', label: 'Drive-thru', hint: 'Ambil di mobil' },
] as const

type OrderType = (typeof ORDER_TYPES)[number]['id']

const METHODS = [
  { id: 'tunai', label: 'Tunai', hint: 'Uang fisik' },
  { id: 'qris', label: 'QRIS', hint: 'Scan pelanggan' },
  { id: 'edc', label: 'Kartu / EDC', hint: 'Debit & kredit' },
  { id: 'ewallet', label: 'E-wallet', hint: 'GoPay, OVO, Dana' },
] as const

interface CartLine {
  key: string
  menuId: number
  name: string
  price: number
  qty: number
  note: string
  variantOptionIds: number[]
  variantSummary: string
  image?: string | null
  /** Baris add-on menempel ke baris induk, tidak dihitung sebagai produk terpisah. */
  parentKey?: string
}

const round100 = (value: number) => Math.round(value / 100) * 100
const today = () => new Date().toISOString().slice(0, 10)
const lineKey = () => `line-${Math.random().toString(36).slice(2, 9)}`
const variantKey = (ids: number[]) => [...ids].sort((a, b) => a - b).join(',')
const unavailable = (cause: unknown) =>
  cause instanceof ApiError && (cause.status === 404 || cause.status === 405)

const defaultVariants = (groups: VariantGroup[]) =>
  Object.fromEntries(
    groups.map((group) => [
      group.id,
      group.options.filter((option) => option.is_default).map((option) => option.id),
    ]),
  )

export function PosPage() {
  const { user, demo, logout } = useAuth()
  const navigate = useNavigate()

  const branchId = user?.branch_id ?? 1
  const branchName =
    typeof user?.branch === 'object' && user.branch ? user.branch.name : 'Cabang'

  const [catalog, setCatalog] = useState<PosCatalogCategory[]>([])
  const [tables, setTables] = useState<ApiTable[]>([])
  const [shift, setShift] = useState<PosShift | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('Semua')
  const [lines, setLines] = useState<CartLine[]>([])

  const [orderType, setOrderType] = useState<OrderType>('dine_in')
  const [tableCode, setTableCode] = useState('')
  const [pax, setPax] = useState(2)
  const [deliveryDate, setDeliveryDate] = useState(today())
  const [deliveryTime, setDeliveryTime] = useState('12:00')
  const [address, setAddress] = useState('')
  const [pickupTime, setPickupTime] = useState('12:00')
  const [plate, setPlate] = useState('')

  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [method, setMethod] = useState<(typeof METHODS)[number]['id']>('tunai')
  const [cash, setCash] = useState('')
  const [busy, setBusy] = useState(false)
  const [voucherInput, setVoucherInput] = useState('')
  const [voucher, setVoucher] = useState<{ code: string; label: string; discount: number } | null>(null)
  const [voucherError, setVoucherError] = useState<string | null>(null)
  const [manualDiscount, setManualDiscount] = useState('')
  const [manualReason, setManualReason] = useState('')
  const [approvalPin, setApprovalPin] = useState('')
  const [receipt, setReceipt] = useState<PosOrder | null>(null)
  const [offlineReceipt, setOfflineReceipt] = useState<null | {
    code: string
    total: number
    method: string
    change: number
  }>(null)

  const [shiftOpen, setShiftOpen] = useState(false)
  const [floatCash, setFloatCash] = useState('500000')
  const [closingCash, setClosingCash] = useState('')
  const [depositCash, setDepositCash] = useState('')
  const [leftCash, setLeftCash] = useState('')
  const [handoverTo, setHandoverTo] = useState('')
  const [closingNote, setClosingNote] = useState('')
  const [handoverOptions, setHandoverOptions] = useState<{ id: number; name: string; shift: string }[]>([])
  const [onDuty, setOnDuty] = useState<{ name: string; shift: string }[]>([])
  const [closeReport, setCloseReport] = useState<PosShift | null>(null)
  const [activeItem, setActiveItem] = useState<PosCatalogItem | null>(null)
  const [modalQty, setModalQty] = useState(1)
  const [addonQty, setAddonQty] = useState<Record<number, number>>({})
  const [adding, setAdding] = useState(false)
  const [activeImage, setActiveImage] = useState<string | null>(null)
  const [zoomIndex, setZoomIndex] = useState<number | null>(null)
  const [flying, setFlying] = useState<null | {
    id: number
    image: string
    fromX: number
    fromY: number
    toX: number
    toY: number
  }>(null)
  const itemImageRef = useRef<HTMLImageElement | null>(null)
  const cartRef = useRef<HTMLElement | null>(null)
  const [modalNotes, setModalNotes] = useState<string[]>([])
  const [modalNote, setModalNote] = useState('')
  const [txOpen, setTxOpen] = useState(false)
  const [txOrders, setTxOrders] = useState<AdminOrder[]>([])
  const [txLoading, setTxLoading] = useState(false)
  const connection = useConnectionStatus()
  const [syncTrigger, setSyncTrigger] = useState<null | (() => void)>(null)

  const [variantSel, setVariantSel] = useState<Record<number, number[]>>({})
  const [activeOrder, setActiveOrder] = useState<PosOrder | null>(null)
  const [splits, setSplits] = useState<OrderSplit[]>([])
  const [splitOpen, setSplitOpen] = useState(false)
  const [mergeOpen, setMergeOpen] = useState(false)
  const [selectedSplitId, setSelectedSplitId] = useState<number | 'all'>('all')
  const [guestLabel, setGuestLabel] = useState('')
  const [tableSession, setTableSession] = useState<TableSession | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)

    try {
      const [shiftResponse, catalogResponse] = await Promise.all([
        api.pos.currentShift(),
        api.pos.catalog(branchId),
      ])

      setShift((shiftResponse.data as PosShift | null) ?? null)
      setCatalog(catalogResponse.data as PosCatalogCategory[])

      try {
        const tableResponse = await api.branches.tables(branchId)
        setTables(tableResponse.data as ApiTable[])
        const first = (tableResponse.data as ApiTable[])[0]
        if (first) setTableCode(first.code)
      } catch {
        setTables([])
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat katalog POS.')
    } finally {
      setLoading(false)
    }
  }, [branchId])

  useEffect(() => {
    void loadData()
  }, [loadData])

  // Outbox: transaksi yang dibuat saat offline dikirim ulang otomatis.
  useEffect(() => {
    const engine = createSyncEngine({
      send: async (entry) => {
        if (entry.type !== 'order') return
        const body = entry.payload as {
          order: Record<string, unknown>
          payment: Record<string, unknown>
        }

        const created = (await api.pos.createOrder(body.order)) as { data: PosOrder }
        await api.pos.payOrder(created.data.id, body.payment)
      },
    })

    engine.start()
    setSyncTrigger(() => () => void engine.trigger())

    return () => engine.stop()
  }, [])

  const flatItems = useMemo(() => catalog.flatMap((group) => group.items), [catalog])

  const visible = useMemo(
    () =>
      flatItems.filter((item) => {
        const group = catalog.find((entry) => entry.items.some((row) => row.id === item.id))
        const matchCategory = category === 'Semua' || group?.name === category
        const matchQuery = item.name.toLowerCase().includes(query.trim().toLowerCase())

        return matchCategory && matchQuery
      }),
    [flatItems, catalog, category, query],
  )

  const subtotal = lines.reduce((sum, line) => sum + line.price * line.qty, 0)
  const serviceRate = shift?.service_rate ?? 0
  const taxRate = shift?.tax_rate ?? 0
  const service = round100((subtotal * serviceRate) / 100)
  const tax = round100(((subtotal + service) * taxRate) / 100)
  const itemCount = lines.reduce((sum, line) => sum + line.qty, 0)

  const manualValue = Math.min(
    Number(manualDiscount.replace(/\D/g, '') || 0),
    subtotal + service + tax,
  )
  const discountTotal = (voucher?.discount ?? 0) + manualValue
  const afterDiscount = Math.max(0, subtotal + service + tax - discountTotal)
  const roundingTo = shift?.rounding_to ?? 0
  const rounding =
    roundingTo > 0 ? Math.round(afterDiscount / roundingTo) * roundingTo - afterDiscount : 0
  const total = afterDiscount + rounding

  const selectedSplit = splits.find((split) => split.id === selectedSplitId) ?? null
  const orderDue = activeOrder
    ? Math.max(0, activeOrder.grand_total - activeOrder.paid_total)
    : total
  const dueAmount = selectedSplit
    ? Math.max(0, selectedSplit.amount - selectedSplit.paid_total)
    : orderDue

  const cashValue = Number(cash.replace(/\D/g, '') || 0)
  const change = Math.max(0, cashValue - dueAmount)
  const cashEnough = cashValue >= dueAmount

  const orderDetail = useMemo(() => {
    switch (orderType) {
      case 'dine_in':
        return `Meja ${tableCode || '—'} · ${pax} tamu`
      case 'takeaway':
        return `Ambil ${pickupTime}`
      case 'delivery':
        return `${deliveryDate} ${deliveryTime}${address ? ' · ' + address : ''}`
      default:
        return plate ? `Kendaraan ${plate}` : 'Drive-thru'
    }
  }, [orderType, tableCode, pax, pickupTime, deliveryDate, deliveryTime, address, plate])

  const orderReady =
    (orderType !== 'delivery' || (address.trim().length > 3 && deliveryDate !== '')) &&
    (orderType !== 'drive_thru' || plate.trim().length >= 3) &&
    shift !== null

  const activeVariantGroups = activeItem?.variant_groups ?? []

  const openItem = (item: PosCatalogItem) => {
    if (activeOrder) {
      setToast('Bill sudah dibuka. Selesaikan split atau pembayaran dulu.')
      return
    }

    const groups = item.variant_groups ?? []
    setActiveItem({ ...item, variant_groups: groups })
    setActiveImage(item.image)
    setVariantSel(defaultVariants(groups))
    setModalQty(1)
    setAddonQty({})
    setModalNotes([])
    setModalNote('')

    // Detail item bisa membawa variant_groups yang tidak ikut di katalog.
    void api.pos
      .menuItem(item.id)
      .then((response) => {
        const remote = response.data?.variant_groups ?? []
        if (remote.length === 0) return
        setActiveItem((current) =>
          current && current.id === item.id ? { ...current, variant_groups: remote } : current,
        )
        setVariantSel(defaultVariants(remote))
      })
      .catch(() => {})
  }

  const pushLine = (
    menuId: number,
    name: string,
    price: number,
    qty: number,
    note: string,
    variantOptionIds: number[] = [],
    variantSummary = '',
    extra: { image?: string | null; parentKey?: string } = {},
  ) => {
    const newKey = lineKey()
    setLines((current) => {
      const signature = variantKey(variantOptionIds)
      const existing = current.find(
        (line) =>
          line.menuId === menuId &&
          line.note === note &&
          variantKey(line.variantOptionIds) === signature,
      )

      if (existing) {
        return current.map((line) => (line === existing ? { ...line, qty: line.qty + qty } : line))
      }

      return [
        ...current,
        {
          key: newKey,
          menuId,
          name,
          price,
          qty,
          note,
          variantOptionIds,
          variantSummary,
          image: extra.image ?? null,
          parentKey: extra.parentKey,
        },
      ]
    })

    return newKey
  }

  const confirmItem = () => {
    if (!activeItem || adding) return

    const extras = [...modalNotes, modalNote.trim()].filter(Boolean).join(', ')
    const selected = activeVariantGroups.flatMap((group) =>
      group.options.filter((option) => (variantSel[group.id] ?? []).includes(option.id)),
    )
    const delta = selected.reduce((sum, option) => sum + option.price_delta, 0)

    const commit = () => {
      const parentKey = pushLine(
        activeItem.id,
        activeItem.name,
        activeItem.price_final + delta,
        modalQty,
        extras,
        selected.map((option) => option.id),
        selected.map((option) => option.name).join(' · '),
        { image: activeItem.image },
      )

      // Add-on tetap baris tersendiri (stok akurat) tapi menempel ke induknya di UI.
      activeItem.addons.forEach((addon) => {
        const qty = addonQty[addon.id] ?? 0
        if (qty > 0) {
          pushLine(addon.id, addon.name, addon.price, qty, `Add-on: ${activeItem.name}`, [], '', {
            image: addon.image,
            parentKey,
          })
        }
      })

      setActiveItem(null)
      setAdding(false)
    }

    // Animasi terbang ke keranjang (kalau elemennya ada & user tidak minta reduced motion).
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const from = itemImageRef.current?.getBoundingClientRect()
    const to = cartRef.current?.getBoundingClientRect()
    if (!reduce && from && to && activeItem.image) {
      setFlying({
        id: Date.now(),
        image: activeItem.image,
        fromX: from.left + from.width / 2,
        fromY: from.top + from.height / 2,
        toX: to.left + 44,
        toY: to.top + 60,
      })
      setAdding(true)
      window.setTimeout(() => {
        setFlying(null)
        commit()
      }, 520)
      return
    }

    commit()
  }

  const addonTotal = activeItem
    ? activeItem.addons.reduce((sum, addon) => sum + addon.price * (addonQty[addon.id] ?? 0), 0)
    : 0

  const variantDelta = activeVariantGroups.reduce(
    (sum, group) =>
      sum +
      group.options
        .filter((option) => (variantSel[group.id] ?? []).includes(option.id))
        .reduce((inner, option) => inner + option.price_delta, 0),
    0,
  )

  const variantsReady = activeVariantGroups.every((group) => {
    const count = (variantSel[group.id] ?? []).length
    return count >= (group.required ? Math.max(1, group.min_select) : 0)
  })

  const toggleVariant = (group: VariantGroup, optionId: number) =>
    setVariantSel((current) => {
      const selected = current[group.id] ?? []

      if ((group.max_select ?? 1) <= 1) {
        return { ...current, [group.id]: selected.includes(optionId) ? [] : [optionId] }
      }

      if (selected.includes(optionId)) {
        return { ...current, [group.id]: selected.filter((id) => id !== optionId) }
      }

      if (selected.length >= group.max_select) return current
      return { ...current, [group.id]: [...selected, optionId] }
    })

  const setQty = (key: string, delta: number) =>
    setLines((current) =>
      current
        .map((line) => (line.key === key ? { ...line, qty: line.qty + delta } : line))
        .filter((line) => line.qty > 0),
    )

  const setNote = (key: string, note: string) =>
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, note } : line)),
    )

  const remove = (key: string) =>
    setLines((current) => current.filter((line) => line.key !== key))

  const openShift = async () => {
    setBusy(true)
    setError(null)
    try {
      const response = (await api.pos.openShift(
        branchId,
        Number(floatCash.replace(/\D/g, '') || 0),
      )) as { data: PosShift }
      setShift(response.data)
      setShiftOpen(false)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal membuka shift.')
    } finally {
      setBusy(false)
    }
  }

  const applyVoucher = async () => {
    if (!voucherInput.trim()) return
    setVoucherError(null)
    try {
      const response = await api.pos.checkVoucher(voucherInput.trim(), subtotal)
      setVoucher(response.data)
      setCash('')
    } catch (cause) {
      setVoucher(null)
      setVoucherError(cause instanceof Error ? cause.message : 'Voucher tidak bisa dipakai.')
    }
  }

  const buildOrderPayload = (sessionId: number | null = tableSession?.id ?? null) => {
    const tableId = tables.find((table) => table.code === tableCode)?.id ?? null
    const scheduled = orderType === 'delivery' ? `${deliveryDate}T${deliveryTime}:00` : null

    return {
      branch_id: branchId,
      shift_id: shift?.id ?? null,
      type: orderType,
      table_id: orderType === 'dine_in' ? tableId : null,
      table_session_id: sessionId,
      guest_count: pax,
      address: orderType === 'delivery' ? address : null,
      plate_number: orderType === 'drive_thru' ? plate : null,
      scheduled_at: scheduled,
      voucher_code: voucher?.code ?? null,
      manual_discount: manualValue,
      manual_discount_reason: manualValue > 0 ? manualReason || 'Potongan langsung kasir' : null,
      approval_pin: manualValue > 0 ? approvalPin : null,
      items: lines.map((line) => ({
        menu_item_id: line.menuId,
        qty: line.qty,
        note: line.note || null,
        ...(line.variantOptionIds.length > 0
          ? { variant_option_ids: line.variantOptionIds }
          : {}),
      })),
    }
  }

  const ensureTableSession = async (): Promise<number | null> => {
    if (orderType !== 'dine_in') return null
    if (tableSession) return tableSession.id

    const tableId = tables.find((table) => table.code === tableCode)?.id ?? null
    if (!tableId) return null

    try {
      const response = await api.pos.createTableSession({ branch_id: branchId, table_id: tableId, pax })
      setTableSession(response.data)
      return response.data.id
    } catch (cause) {
      if (unavailable(cause)) {
        setToast('Fitur belum tersedia di server')
        return null
      }
      throw cause
    }
  }

  const ensureOrder = async (): Promise<PosOrder> => {
    if (activeOrder) return activeOrder

    const sessionId = await ensureTableSession()
    const created = (await api.pos.createOrder(buildOrderPayload(sessionId))) as { data: PosOrder }
    setActiveOrder(created.data)
    return created.data
  }

  const fetchSplits = async (orderId: number): Promise<OrderSplit[]> => {
    try {
      const response = await api.pos.splits(orderId)
      setSplits(response.data)
      return response.data
    } catch (cause) {
      if (unavailable(cause)) {
        setSplits([])
        setToast('Fitur belum tersedia di server')
        return []
      }
      throw cause
    }
  }

  const finishOrder = (paid: PosOrder) => {
    setReceipt(paid)
    setCheckoutOpen(false)
    setLines([])
    setCash('')
    setVoucher(null)
    setVoucherInput('')
    setManualDiscount('')
    setManualReason('')
    setApprovalPin('')
    setAddress('')
    setPlate('')
    setActiveOrder(null)
    setSplits([])
    setSelectedSplitId('all')
    setGuestLabel('')
  }

  const openSplitBill = async () => {
    setBusy(true)
    setError(null)
    try {
      const order = await ensureOrder()
      await fetchSplits(order.id)
      setSplitOpen(true)
    } catch (cause) {
      if (unavailable(cause)) {
        setToast('Fitur belum tersedia di server')
        return
      }
      setError(
        cause instanceof Error ? cause.message : 'Gagal membuka split bill.',
      )
    } finally {
      setBusy(false)
    }
  }

  const saveSplits = async (drafts: SplitDraft[]) => {
    if (!activeOrder) return
    setBusy(true)
    setError(null)
    try {
      for (const draft of drafts) {
        const body: SplitPayload =
          draft.type === 'custom'
            ? { type: 'custom', custom: draft.custom }
            : draft.type === 'seat'
              ? { type: 'seat', seats: draft.seats }
              : {
                  type: 'item',
                  items: draft.items?.map((item) => ({ ...item, label: draft.label })),
                }

        await api.pos.splitOrder(activeOrder.id, body)
      }

      await fetchSplits(activeOrder.id)
      setSplitOpen(false)
      setToast('Split bill disimpan')
    } catch (cause) {
      if (unavailable(cause)) {
        setToast('Fitur belum tersedia di server')
        return
      }
      setError(
        cause instanceof Error ? cause.message : 'Gagal menyimpan split bill.',
      )
    } finally {
      setBusy(false)
    }
  }

  const handleMerged = async () => {
    if (!activeOrder) return
    try {
      const response = await api.pos.order(activeOrder.id)
      setActiveOrder(response.data as PosOrder)
      await fetchSplits(activeOrder.id)
    } catch {
      // Order tetap tampil apa adanya; muat ulang katalog di bawah.
    }
    void loadData()
  }

  const closeTable = async () => {
    if (!tableSession) return
    try {
      await api.pos.closeTableSession(tableSession.id)
      setTableSession(null)
      setToast('Meja ditutup')
    } catch (cause) {
      setToast(unavailable(cause) ? 'Fitur belum tersedia di server' : 'Gagal menutup meja')
    }
  }

  const queueOffline = async () => {
    await enqueue('order', {
      order: buildOrderPayload(),
      payment: {
        method,
        amount: total,
        tendered: method === 'tunai' ? cashValue : null,
      },
    })

    setOfflineReceipt({
      code: 'OFFLINE-' + new Date().toISOString().slice(11, 19).replace(/:/g, ''),
      total,
      method: METHODS.find((item) => item.id === method)?.label ?? 'Tunai',
      change: method === 'tunai' ? change : 0,
    })
    setCheckoutOpen(false)
    setLines([])
    setCash('')
    setVoucher(null)
    setVoucherInput('')
    setManualDiscount('')
    setManualReason('')
    setApprovalPin('')
  }

  const pay = async () => {
    if (!shift) return
    setBusy(true)
    setError(null)

    if (!navigator.onLine) {
      if (activeOrder) {
        setError('Bill terbuka tidak bisa dibayar saat offline. Sambungkan koneksi dulu.')
        setBusy(false)
        return
      }
      await queueOffline()
      setBusy(false)
      return
    }

    try {
      const order = await ensureOrder()
      const split = splits.find((entry) => entry.id === selectedSplitId) ?? null
      const amount = Math.max(
        0,
        split ? split.amount - split.paid_total : order.grand_total - order.paid_total,
      )

      const paid = (await api.pos.payOrder(order.id, {
        method,
        amount,
        tendered: method === 'tunai' ? cashValue : null,
        ...(split ? { split_id: split.id, guest_label: guestLabel || split.label } : {}),
      })) as { data: PosOrder }

      setActiveOrder(paid.data)
      setCash('')

      if (split) {
        const rows = await fetchSplits(order.id)
        const allPaid =
          rows.length > 0 &&
          rows.every((row) => row.status === 'paid' || row.paid_total >= row.amount)

        setToast(`${split.label} dibayar`)
        setSelectedSplitId('all')
        setGuestLabel('')

        if (allPaid) {
          finishOrder(paid.data)
          void loadData()
        }
        return
      }

      finishOrder(paid.data)
      void loadData()
    } catch (cause) {
      // Jaringan putus di tengah transaksi → simpan ke outbox, jangan buang pesanan.
      if (cause instanceof ApiError && cause.status === 0 && !activeOrder) {
        await queueOffline()
        return
      }

      if (unavailable(cause)) {
        setToast('Fitur belum tersedia di server')
        return
      }

      setError(cause instanceof Error ? cause.message : 'Pembayaran gagal diproses.')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (!shift) {
      setOnDuty([])
      return
    }
    scheduleApi
      .now(shift.branch_id)
      .then((data) =>
        setOnDuty(
          data.on_duty
            .filter((person) => person.user_id !== user?.id)
            .map((person) => ({ name: person.name, shift: person.shift })),
        ),
      )
      .catch(() => setOnDuty([]))
  }, [shift, user?.id])

  useEffect(() => {
    if (!shiftOpen || !shift) return
    const today = new Date().toISOString().slice(0, 10)
    scheduleApi
      .board({ branchId: shift.branch_id, dateFrom: today, dateTo: today })
      .then((board) => {
        const byId = new Map(board.employees.map((employee) => [employee.id, employee.name]))
        setHandoverOptions(
          board.schedules
            .filter((row) => row.status === 'scheduled' && row.user_id !== user?.id)
            .map((row) => ({
              id: row.user_id,
              name: byId.get(row.user_id) ?? `#${row.user_id}`,
              shift: row.work_shift ? `${row.work_shift.name} ${row.work_shift.start_time}–${row.work_shift.end_time}` : 'Shift',
            })),
        )
      })
      .catch(() => setHandoverOptions([]))
  }, [shiftOpen, shift, user?.id])

  const closeShift = async () => {
    if (!shift) return
    const counted = Number(closingCash.replace(/\D/g, '') || 0)
    const deposit = Number(depositCash.replace(/\D/g, '') || 0)
    const left = Number(leftCash.replace(/\D/g, '') || 0)

    if (deposit + left > counted) {
      setError('Setoran + sisa laci tidak boleh melebihi fisik uang dihitung.')
      return
    }

    setBusy(true)
    setError(null)
    try {
      const response = (await api.pos.closeShift(shift.id, {
        counted_cash: counted,
        deposit_amount: deposit,
        left_cash: left,
        handover_to: handoverTo ? Number(handoverTo) : null,
        notes: closingNote.trim() || undefined,
      })) as { data: PosShift }
      setCloseReport(response.data)
      setShift(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menutup shift.')
    } finally {
      setBusy(false)
    }
  }

  const cashSuggestions = useMemo(
    () =>
      [dueAmount, round100(dueAmount * 1.1), 100_000, 200_000, 500_000].filter(
        (value, index, arr) => value >= dueAmount && arr.indexOf(value) === index,
      ),
    [dueAmount],
  )

  const openTransactions = async () => {
    setTxOpen(true)
    setTxLoading(true)
    try {
      const response = await api.pos.orders({
        shiftId: shift?.id,
        perPage: 30,
        sort: 'id',
        direction: 'desc',
      })
      setTxOrders(response.data as AdminOrder[])
    } catch {
      setTxOrders([])
    } finally {
      setTxLoading(false)
    }
  }

  const resetCart = () => {
    setLines([])
    setCash('')
    setAddress('')
    setPlate('')
    setActiveOrder(null)
    setSplits([])
    setSelectedSplitId('all')
    setGuestLabel('')
  }

  const gallery = useMemo(() => {
    if (!activeItem) return [] as string[]
    const list = (activeItem.images ?? []).map((image) => image.url).filter(Boolean)
    if (list.length > 0) return list
    return activeItem.image ? [activeItem.image] : []
  }, [activeItem])

  const renderCart = useMemo(() => {
    const groups: { line: CartLine; addons: CartLine[] }[] = []
    const byKey = new Map<string, { line: CartLine; addons: CartLine[] }>()

    for (const line of lines) {
      if (line.parentKey && byKey.has(line.parentKey)) {
        byKey.get(line.parentKey)!.addons.push(line)
        continue
      }
      const group = { line, addons: [] as CartLine[] }
      groups.push(group)
      byKey.set(line.key, group)
    }

    return groups
  }, [lines])

  const handleLogout = async () => {
    // Shift wajib ditutup dulu supaya kas berikutnya tidak tertahan shift terbuka.
    if (shift) {
      setShiftOpen(true)
      setToast('Tutup shift dulu sebelum keluar.')
      return
    }
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="pos">
      <div className="pos-statusbar" role="status" aria-label="Status operasional">
        <span className="status-item">
          <span className="dot" /> Online
        </span>
        <span className="status-sep" />
        <span className="status-item">
          Shift{' '}
          <strong>{shift ? `${clock(new Date(shift.opened_at))} · buka` : 'belum dibuka'}</strong>
        </span>
        <span className="status-sep" />
        <span className="status-item">
          <strong>{shift?.branch_name ?? branchName}</strong>
        </span>
        <span className="status-sep" />
        <span className="status-item" title="Kasir aktif">
          <Icon name="users" size={14} /> <strong>{user?.name ?? '—'}</strong>
          {onDuty.length > 0 && (
            <small style={{ color: 'var(--muted)' }}>
              · jaga: {onDuty.map((person) => person.name).join(', ')}
            </small>
          )}
        </span>
        {demo && <span className="pill warn">Mode demo</span>}
        <span className="grow" />
        <SyncBadge
          online={connection.online}
          pending={connection.pending}
          onTrigger={() => {
            syncTrigger?.()
            connection.refresh()
          }}
        />
        <span className="status-item">{clock()}</span>
        <span className="status-sep" />
        <button
          type="button"
          className="btn-ghost"
          style={{ padding: '6px 12px' }}
          onClick={openTransactions}
        >
          Transaksi
        </button>
        <button
          type="button"
          className="btn-ghost"
          style={{ padding: '6px 12px' }}
          onClick={() => (shift ? setShiftOpen(true) : setShiftOpen(true))}
        >
          {shift ? 'Tutup shift' : 'Buka shift'}
        </button>
        {tableSession && !activeOrder && (
          <button
            type="button"
            className="btn-ghost"
            style={{ padding: '6px 12px' }}
            onClick={() => void closeTable()}
          >
            Tutup meja
          </button>
        )}
        <button
          type="button"
          className="btn-ghost"
          style={{ padding: '6px 12px' }}
          onClick={handleLogout}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Icon name="logout" size={15} /> Keluar
          </span>
        </button>
      </div>

      {error && (
        <p className="form-error" style={{ margin: '10px 20px 0' }} role="alert">
          {error}
        </p>
      )}

      {flying && (
        <span
          className="fly-chip"
          style={{
            left: flying.fromX,
            top: flying.fromY,
            ['--dx' as string]: `${flying.toX - flying.fromX}px`,
            ['--dy' as string]: `${flying.toY - flying.fromY}px`,
          }}
        >
          <img src={flying.image} alt="" />
        </span>
      )}

      <div className="pos-body">
        <section className="pos-main">
          <div className="pos-toolbar">
            <label className="pos-search">
              <Icon name="search" size={17} />
              <span className="sr-only">Cari menu</span>
              <input
                placeholder="Cari menu…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
          </div>

          <div className="cat-tabs" role="tablist" aria-label="Kategori menu">
            <button
              type="button"
              className={category === 'Semua' ? 'is-active' : ''}
              onClick={() => setCategory('Semua')}
            >
              Semua
            </button>
            {catalog.map((group) => (
              <button
                key={group.id}
                type="button"
                className={category === group.name ? 'is-active' : ''}
                onClick={() => setCategory(group.name)}
              >
                {group.name}
              </button>
            ))}
          </div>

          {loading ? (
            <p style={{ color: 'var(--muted)', display: 'flex', gap: 10, alignItems: 'center' }}>
              <Spinner size={16} /> Memuat katalog…
            </p>
          ) : (
            <div className="product-grid">
              {visible.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="product-card"
                  onClick={() => openItem(item)}
                >
                  <span
                    className={`product-thumb ${item.image ? 'has-image' : ''}`}
                    style={item.image ? { backgroundImage: `url("${item.image}")` } : undefined}
                  >
                    {item.promo_label && <span className="badge-best">Promo</span>}
                  </span>
                  <span className="product-info">
                    <span className="p-name">{item.name}</span>
                    {item.price_final !== item.price ? (
                      <span className="p-price">
                        <s style={{ color: 'var(--pos-muted, #94a0ae)', fontSize: 11 }}>
                          {rupiah(item.price)}
                        </s>{' '}
                        {rupiah(item.price_final)}
                      </span>
                    ) : (
                      <span className="p-price">{rupiah(item.price)}</span>
                    )}
                  </span>
                </button>
              ))}

              {visible.length === 0 && (
                <p style={{ color: 'var(--muted)', padding: 12 }}>Menu tidak ditemukan.</p>
              )}
            </div>
          )}
        </section>

        <aside className="pos-cart" aria-label="Keranjang pesanan" ref={cartRef}>
          <div className="cart-head">
            <div className="cart-head-top">
              <h2>Pesanan</h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span className="pill neutral">{itemCount} item</span>
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  onClick={resetCart}
                  disabled={lines.length === 0}
                  title="Kosongkan keranjang"
                >
                  Reset
                </button>
              </div>
            </div>
            <p className="cart-meta">
              <span>{ORDER_TYPES.find((item) => item.id === orderType)?.label}</span>
              <span>{orderDetail}</span>
            </p>
          </div>

          <div className="cart-lines">
            {lines.length === 0 && (
              <div className="cart-empty">
                Belum ada pesanan.
                <br />
                Pilih menu di sebelah kiri untuk mulai.
              </div>
            )}

            {renderCart.map(({ line, addons }) => (
              <div className="cart-line" key={line.key}>
                <div className="cart-line-top">
                  <span className="cart-line-main">
                    {line.image ? (
                      <img className="cart-thumb" src={line.image} alt="" loading="lazy" />
                    ) : (
                      <span className="cart-thumb cart-thumb-empty" />
                    )}
                    <strong>{line.name}</strong>
                  </span>
                  <span className="line-price">{rupiah(line.price * line.qty)}</span>
                </div>
                {line.variantSummary && (
                  <p className="cart-variant">{line.variantSummary}</p>
                )}
                {addons.length > 0 && (
                  <ul className="cart-addons">
                    {addons.map((addon) => (
                      <li key={addon.key}>
                        <span>
                          + {addon.name} <em>×{addon.qty}</em>
                        </span>
                        <span className="cart-addon-actions">
                          <span>{rupiah(addon.price * addon.qty)}</span>
                          <button
                            type="button"
                            className="line-remove"
                            disabled={activeOrder !== null}
                            onClick={() => remove(addon.key)}
                            aria-label={`Hapus ${addon.name}`}
                          >
                            <Icon name="close" size={13} />
                          </button>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="qty-row">
                  <button
                    type="button"
                    className="qty-btn"
                    onClick={() => setQty(line.key, -1)}
                    disabled={activeOrder !== null}
                    aria-label={`Kurangi ${line.name}`}
                  >
                    <Icon name="minus" size={15} />
                  </button>
                  <span className="qty-value">{line.qty}</span>
                  <button
                    type="button"
                    className="qty-btn"
                    onClick={() => setQty(line.key, 1)}
                    disabled={activeOrder !== null}
                    aria-label={`Tambah ${line.name}`}
                  >
                    <Icon name="plus" size={15} />
                  </button>
                  <input
                    className="line-note"
                    placeholder="Catatan dapur"
                    value={line.note}
                    disabled={activeOrder !== null}
                    onChange={(event) => setNote(line.key, event.target.value)}
                  />
                  <button
                    type="button"
                    className="line-remove"
                    onClick={() => remove(line.key)}
                    disabled={activeOrder !== null}
                    aria-label={`Hapus ${line.name}`}
                  >
                    <Icon name="close" size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {activeOrder && (
            <div className="cart-splits">
              <div className="cart-splits-head">
                <span>
                  Bill <strong>{activeOrder.code}</strong>
                </span>
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  onClick={() => setMergeOpen(true)}
                >
                  Gabung bill
                </button>
              </div>
              {splits.length === 0 && (
                <p className="cart-split-empty">Belum ada split. Bagi tagihan lewat tombol Split bill.</p>
              )}
              {splits.map((split) => (
                <div className={`cart-split ${split.status === 'paid' ? 'is-paid' : ''}`} key={split.id}>
                  <div>
                    <strong>{split.label}</strong>
                    <small>
                      {rupiah(split.amount)} · dibayar {rupiah(split.paid_total)}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="btn-ghost btn-sm"
                    disabled={split.status === 'paid'}
                    onClick={() => {
                      setSelectedSplitId(split.id)
                      setCheckoutOpen(true)
                    }}
                  >
                    {split.status === 'paid' ? 'Lunas' : 'Bayar split ini'}
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="cart-summary">
            <div className="sum-row">
              <span>Subtotal</span>
              <span className="numeric">{rupiah(subtotal)}</span>
            </div>
            <div className="sum-row">
              <span>Service {serviceRate}%</span>
              <span className="numeric">{rupiah(service)}</span>
            </div>
            <div className="sum-row">
              <span>PB1 {taxRate}%</span>
              <span className="numeric">{rupiah(tax)}</span>
            </div>
            {discountTotal > 0 && (
              <div className="sum-row">
                <span>Diskon{voucher ? ` · ${voucher.code}` : ''}</span>
                <span className="numeric" style={{ color: '#2f6b45' }}>
                  −{rupiah(discountTotal)}
                </span>
              </div>
            )}
            {rounding !== 0 && (
              <div className="sum-row">
                <span>Pembulatan</span>
                <span className="numeric">
                  {rounding > 0 ? '+' : '−'}
                  {rupiah(Math.abs(rounding))}
                </span>
              </div>
            )}
            <div className="sum-row total">
              <span>Total</span>
              <span className="numeric">{rupiah(activeOrder?.grand_total ?? total)}</span>
            </div>
            {activeOrder && activeOrder.paid_total > 0 && (
              <div className="sum-row">
                <span>Sisa tagihan</span>
                <span className="numeric">{rupiah(orderDue)}</span>
              </div>
            )}
            <button
              type="button"
              className="btn-ghost cart-split-action"
              onClick={() => void openSplitBill()}
              disabled={(lines.length === 0 && !activeOrder) || !shift || busy}
            >
              Split bill
            </button>
            <button
              type="button"
              className="btn-pay"
              disabled={(lines.length === 0 && !activeOrder) || !shift}
              onClick={() => setCheckoutOpen(true)}
            >
              <Icon name="receipt" size={18} /> Checkout ·{' '}
              {rupiah(activeOrder?.grand_total ?? total)}
            </button>
            {!shift && (
              <p style={{ fontSize: 11.5, color: '#8c2f29', textAlign: 'center' }}>
                Buka shift dulu sebelum mulai transaksi.
              </p>
            )}
          </div>
        </aside>
      </div>

      {zoomIndex !== null && gallery.length > 0 && (
        <div className="pos-overlay zoom-overlay" onMouseDown={() => setZoomIndex(null)}>
          {gallery.length > 1 && (
            <button
              type="button"
              className="zoom-nav is-prev"
              aria-label="Foto sebelumnya"
              onClick={(event) => {
                event.stopPropagation()
                setZoomIndex((current) => ((current ?? 0) - 1 + gallery.length) % gallery.length)
              }}
            >
              ‹
            </button>
          )}
          <img
            className="zoom-image"
            src={gallery[zoomIndex] ?? gallery[0]}
            alt=""
            onMouseDown={(event) => event.stopPropagation()}
          />
          {gallery.length > 1 && (
            <>
              <button
                type="button"
                className="zoom-nav is-next"
                aria-label="Foto berikutnya"
                onClick={(event) => {
                  event.stopPropagation()
                  setZoomIndex((current) => ((current ?? 0) + 1) % gallery.length)
                }}
              >
                ›
              </button>
              <span className="zoom-counter">
                {zoomIndex + 1} / {gallery.length}
              </span>
            </>
          )}
          <button
            type="button"
            className="zoom-close"
            onClick={() => setZoomIndex(null)}
            aria-label="Tutup"
          >
            <Icon name="close" />
          </button>
        </div>
      )}

      {activeItem && (
        <div
          className="pos-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setActiveItem(null)
          }}
        >
          <div className="pay-panel item-modal" role="dialog" aria-modal="true" aria-label={activeItem.name}>
            <div className="pay-head">
              <div>
                <h2>{activeItem.name}</h2>
                <p>
                  {activeItem.promo_label
                    ? `${activeItem.promo_label} · ${rupiah(activeItem.price_final)}`
                    : rupiah(activeItem.price_final)}
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setActiveItem(null)}
                aria-label="Tutup"
              >
                <Icon name="close" />
              </button>
            </div>

            <div className="pay-body item-modal-grid">
              <aside className="item-media">
                {(activeImage ?? gallery[0]) ? (
                  <button
                    type="button"
                    className="item-media-zoom"
                    onClick={() => {
                      const index = Math.max(0, gallery.indexOf(activeImage ?? gallery[0]))
                      setZoomIndex(index)
                    }}
                    aria-label="Perbesar gambar"
                  >
                    <img
                      ref={itemImageRef}
                      className="item-modal-image"
                      src={activeImage ?? gallery[0]}
                      alt={activeItem.name}
                    />
                    <span className="item-media-hint">Klik untuk perbesar</span>
                  </button>
                ) : (
                  <div className="item-media-empty">Tanpa foto</div>
                )}

                {gallery.length > 1 && (
                  <div className="item-thumbs" aria-label="Galeri foto">
                    {gallery.slice(0, 5).map((url, index) => (
                      <button
                        key={url}
                        type="button"
                        className={`item-thumb ${(activeImage ?? gallery[0]) === url ? 'is-active' : ''}`}
                        onClick={() => setActiveImage(url)}
                        aria-label={`Foto ${index + 1}`}
                      >
                        <img src={url} alt="" />
                      </button>
                    ))}
                    {gallery.length > 5 && (
                      <span className="item-thumb-more">+{gallery.length - 5}</span>
                    )}
                  </div>
                )}

                <div className="item-media-info">
                  <strong>{activeItem.name}</strong>
                  <span className="item-media-price">
                    {activeItem.price_final !== activeItem.price && (
                      <s>{rupiah(activeItem.price)}</s>
                    )}{' '}
                    {rupiah(activeItem.price_final)}
                  </span>
                  {activeItem.promo_label && (
                    <span className="pill warn">{activeItem.promo_label}</span>
                  )}
                  {activeItem.is_bestseller && <span className="pill ok">Best seller</span>}
                </div>
              </aside>

              <div className="item-options">
                {activeVariantGroups.length === 0 && activeItem.addons.length === 0 && (
                  <p className="item-empty-hint">
                    Menu ini tanpa varian dan add-on. Atur jumlah, lalu tekan <strong>Tambah</strong>.
                  </p>
                )}

              {activeVariantGroups.length > 0 && (
                <div className="pay-section">
                  <span className="label">Varian</span>
                  {activeVariantGroups.map((group) => {
                    const selectedIds = variantSel[group.id] ?? []
                    const multi = (group.max_select ?? 1) > 1

                    return (
                      <div className="variant-group" key={group.id}>
                        <div className="variant-group-head">
                          <strong>{group.name}</strong>
                          {group.required && <span className="variant-badge">Wajib</span>}
                          {multi && <span className="variant-hint">maks {group.max_select}</span>}
                        </div>
                        <div
                          className="variant-chips"
                          role={multi ? 'group' : 'radiogroup'}
                          aria-label={group.name}
                        >
                          {group.options.map((option) => {
                            const active = selectedIds.includes(option.id)

                            return (
                              <button
                                key={option.id}
                                type="button"
                                role={multi ? 'checkbox' : 'radio'}
                                aria-checked={active}
                                className={`variant-chip ${active ? 'is-active' : ''}`}
                                onClick={() => toggleVariant(group, option.id)}
                              >
                                <span>{option.name}</span>
                                {option.price_delta !== 0 && (
                                  <span className="variant-delta">
                                    {option.price_delta > 0 ? '+' : '−'}
                                    {rupiah(Math.abs(option.price_delta))}
                                  </span>
                                )}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}


              {activeItem.addons.length > 0 && (
                <div className="pay-section">
                  <span className="label">Tambahkan juga (jadi satu pesanan)</span>
                  <div className="addon-list">
                    {activeItem.addons.map((addon) => {
                      const qty = addonQty[addon.id] ?? 0

                      return (
                        <div className={`addon-row ${qty > 0 ? 'is-active' : ''}`} key={addon.id}>
                          {addon.image ? (
                            <img src={addon.image} alt="" className="addon-thumb" />
                          ) : (
                            <span className="addon-thumb" />
                          )}
                          <div className="addon-info">
                            <strong>{addon.name}</strong>
                            <small>{rupiah(addon.price)}</small>
                          </div>
                          <div className="qty-row">
                            <button
                              type="button"
                              className="qty-btn"
                              disabled={qty === 0}
                              onClick={() =>
                                setAddonQty((current) => ({
                                  ...current,
                                  [addon.id]: Math.max(0, (current[addon.id] ?? 0) - 1),
                                }))
                              }
                              aria-label={`Kurangi ${addon.name}`}
                            >
                              <Icon name="minus" size={14} />
                            </button>
                            <span className="qty-value">{qty}</span>
                            <button
                              type="button"
                              className="qty-btn"
                              onClick={() =>
                                setAddonQty((current) => ({
                                  ...current,
                                  [addon.id]: Math.min(9, (current[addon.id] ?? 0) + 1),
                                }))
                              }
                              aria-label={`Tambah ${addon.name}`}
                            >
                              <Icon name="plus" size={14} />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              <div className="pay-section">
                <span className="label">Tambahan / permintaan khusus</span>
                <div className="note-chips">
                  {['Extra pedas', 'Tanpa sambal', 'Tanpa es', 'Less ice', 'Bungkus', 'Pisah sambal'].map(
                    (option) => {
                      const active = modalNotes.includes(option)

                      return (
                        <button
                          key={option}
                          type="button"
                          className={`note-chip ${active ? 'is-active' : ''}`}
                          onClick={() =>
                            setModalNotes((current) =>
                              active ? current.filter((item) => item !== option) : [...current, option],
                            )
                          }
                        >
                          {option}
                        </button>
                      )
                    },
                  )}
                </div>
                <input
                  className="line-note"
                  style={{ width: '100%', padding: '9px 11px' }}
                  placeholder="Catatan lain untuk dapur (opsional)"
                  value={modalNote}
                  onChange={(event) => setModalNote(event.target.value)}
                />
              </div>
                <div className="item-action-bar">
                  <div className="item-action-qty">
                    <button
                      type="button"
                      className="qty-btn"
                      onClick={() => setModalQty((value) => Math.max(1, value - 1))}
                      aria-label="Kurangi jumlah"
                    >
                      <Icon name="minus" size={15} />
                    </button>
                    <span className="qty-value">{modalQty}</span>
                    <button
                      type="button"
                      className="qty-btn"
                      onClick={() => setModalQty((value) => Math.min(99, value + 1))}
                      aria-label="Tambah jumlah"
                    >
                      <Icon name="plus" size={15} />
                    </button>
                  </div>
                  <button
                    type="button"
                    className="btn-pay"
                    onClick={confirmItem}
                    disabled={!variantsReady || adding}
                  >
                    {adding ? (
                      <span className="btn-loading">
                        <Spinner size={15} /> Menambahkan…
                      </span>
                    ) : (
                      <>Tambah · {rupiah((activeItem.price_final + variantDelta) * modalQty + addonTotal)}</>
                    )}
                  </button>
                </div>
              </div>
            </div>

            <div className="pay-foot item-modal-foot">
              <button type="button" className="btn-ghost" onClick={() => setActiveItem(null)}>
                Batal
              </button>
              <button
                type="button"
                className="btn-pay"
                onClick={confirmItem}
                disabled={!variantsReady || adding}
              >
                {adding ? (
                  <span className="btn-loading">
                    <Spinner size={15} /> Menambahkan…
                  </span>
                ) : (
                  <>Tambah · {rupiah((activeItem.price_final + variantDelta) * modalQty + addonTotal)}</>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {checkoutOpen && (
        <div
          className="pos-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setCheckoutOpen(false)
          }}
        >
          <div className="pay-panel checkout-panel" role="dialog" aria-modal="true" aria-label="Checkout">
            <div className="pay-head">
              <div>
                <h2>Checkout</h2>
                <p>
                  {itemCount} item · {rupiah(total)}
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setCheckoutOpen(false)}
                aria-label="Tutup checkout"
              >
                <Icon name="close" />
              </button>
            </div>

            <div className="pay-body checkout-grid">
              <aside className="checkout-lines" aria-label="Daftar pesanan">
                <div className="checkout-lines-head">
                  <strong>Pesanan</strong>
                  <span>{itemCount} item</span>
                </div>

                <div className="checkout-lines-body">
                  {renderCart.map(({ line, addons }) => (
                    <div className="checkout-line" key={line.key}>
                      <div className="checkout-line-top">
                        {line.image ? (
                          <img className="cart-thumb" src={line.image} alt="" />
                        ) : (
                          <span className="cart-thumb cart-thumb-empty" />
                        )}
                        <div className="checkout-line-name">
                          <strong>{line.name}</strong>
                          <small>
                            {line.qty} × {rupiah(line.price)}
                          </small>
                          {line.variantSummary && <small>{line.variantSummary}</small>}
                        </div>
                        <span className="checkout-line-total">
                          {rupiah(line.price * line.qty)}
                        </span>
                      </div>

                      {addons.length > 0 && (
                        <ul className="cart-addons">
                          {addons.map((addon) => (
                            <li key={addon.key}>
                              <span>
                                + {addon.name} <em>×{addon.qty}</em>
                              </span>
                              <span>{rupiah(addon.price * addon.qty)}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {line.note && <p className="checkout-line-note">{line.note}</p>}
                    </div>
                  ))}
                </div>

                <div className="checkout-lines-foot">
                  <span>Subtotal</span>
                  <strong>{rupiah(subtotal)}</strong>
                </div>
              </aside>

              <div className="checkout-pay">
              <div className="pay-section">
                <span className="label">Tipe pesanan</span>
                <div className="type-grid">
                  {ORDER_TYPES.map((type) => (
                    <button
                      key={type.id}
                      type="button"
                      className={`type-option ${orderType === type.id ? 'is-active' : ''}`}
                      onClick={() => setOrderType(type.id)}
                    >
                      {type.label}
                      <small>{type.hint}</small>
                    </button>
                  ))}
                </div>
              </div>

              {orderType === 'dine_in' && (
                <div className="pay-grid">
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="pos-table">Meja</label>
                    <Select
                      id="pos-table"
                      value={tableCode}
                      onChange={(event) => setTableCode(event.target.value)}
                    >
                      {tables.map((table) => (
                        <option key={table.id} value={table.code}>
                          Meja {table.code}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="pos-pax">Jumlah tamu</label>
                    <input
                      id="pos-pax"
                      type="number"
                      min={1}
                      max={30}
                      value={pax}
                      onChange={(event) => setPax(Math.max(1, Number(event.target.value) || 1))}
                    />
                  </div>
                </div>
              )}

              {orderType === 'takeaway' && (
                <div className="pay-grid">
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="pos-pickup">Jam ambil</label>
                    <input
                      id="pos-pickup"
                      type="time"
                      value={pickupTime}
                      onChange={(event) => setPickupTime(event.target.value)}
                    />
                  </div>
                </div>
              )}

              {orderType === 'delivery' && (
                <div className="pay-grid">
                  <div className="field span-2" style={{ marginBottom: 0 }}>
                    <label htmlFor="pos-address">Alamat kirim</label>
                    <input
                      id="pos-address"
                      placeholder="Jalan, nomor, patokan"
                      value={address}
                      onChange={(event) => setAddress(event.target.value)}
                    />
                  </div>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="pos-date">Tanggal kirim</label>
                    <input
                      id="pos-date"
                      type="date"
                      min={today()}
                      value={deliveryDate}
                      onChange={(event) => setDeliveryDate(event.target.value)}
                    />
                  </div>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="pos-time">Jam kirim</label>
                    <input
                      id="pos-time"
                      type="time"
                      value={deliveryTime}
                      onChange={(event) => setDeliveryTime(event.target.value)}
                    />
                  </div>
                </div>
              )}

              {orderType === 'drive_thru' && (
                <div className="pay-grid">
                  <div className="field span-2" style={{ marginBottom: 0 }}>
                    <label htmlFor="pos-plate">Nomor kendaraan</label>
                    <input
                      id="pos-plate"
                      placeholder="B 1234 XYZ"
                      value={plate}
                      onChange={(event) => setPlate(event.target.value.toUpperCase())}
                    />
                  </div>
                </div>
              )}

              <div className="pay-section">
                <span className="label">Diskon &amp; voucher</span>

                <div className="discount-row">
                  <input
                    className="line-note"
                    style={{ width: '100%', padding: '9px 11px' }}
                    placeholder="Kode voucher (mis. HEMAT10)"
                    value={voucherInput}
                    onChange={(event) => setVoucherInput(event.target.value.toUpperCase())}
                  />
                  <button type="button" className="btn-ghost" onClick={applyVoucher}>
                    Terapkan
                  </button>
                </div>

                {voucher && (
                  <div className="discount-applied">
                    <span>
                      {voucher.code} · {voucher.label}
                    </span>
                    <strong>−{rupiah(voucher.discount)}</strong>
                    <button type="button" onClick={() => setVoucher(null)} aria-label="Hapus voucher">
                      <Icon name="close" size={13} />
                    </button>
                  </div>
                )}

                {voucherError && <p className="field-error">{voucherError}</p>}

                <div className="discount-row">
                  <input
                    className="line-note"
                    style={{ width: '100%', padding: '9px 11px' }}
                    inputMode="numeric"
                    placeholder="Potongan langsung (Rp)"
                    value={manualDiscount}
                    onChange={(event) => setManualDiscount(event.target.value.replace(/\D/g, ''))}
                  />
                  <input
                    className="line-note"
                    style={{ width: '100%', padding: '9px 11px' }}
                    placeholder="Alasan potongan"
                    value={manualReason}
                    onChange={(event) => setManualReason(event.target.value)}
                  />
                </div>

                {manualValue > 0 && (
                  <div className="discount-row">
                    <input
                      className="line-note"
                      style={{ width: '100%', padding: '9px 11px' }}
                      inputMode="numeric"
                      type="password"
                      placeholder="PIN manager (wajib untuk potongan)"
                      value={approvalPin}
                      onChange={(event) =>
                        setApprovalPin(event.target.value.replace(/\D/g, '').slice(0, 6))
                      }
                    />
                  </div>
                )}
              </div>

              <div className="pay-section">
                <span className="label">Metode pembayaran</span>
                <div className="pay-methods">
                  {METHODS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`pay-method ${method === item.id ? 'is-active' : ''}`}
                      onClick={() => setMethod(item.id)}
                    >
                      <span>{item.label}</span>
                      <small>{item.hint}</small>
                    </button>
                  ))}
                </div>
              </div>

              {splits.length > 0 && (
                <div className="pay-section">
                  <span className="label">Bayar untuk</span>
                  <Select
                    className="split-select"
                    value={String(selectedSplitId)}
                    onChange={(event) =>
                      setSelectedSplitId(
                        event.target.value === 'all' ? 'all' : Number(event.target.value),
                      )
                    }
                  >
                    <option value="all">Seluruh tagihan · {rupiah(orderDue)}</option>
                    {splits
                      .filter((split) => split.status !== 'paid')
                      .map((split) => (
                        <option key={split.id} value={split.id}>
                          {split.label} · {rupiah(Math.max(0, split.amount - split.paid_total))}
                        </option>
                      ))}
                  </Select>
                  {selectedSplit && (
                    <input
                      className="line-note"
                      style={{ width: '100%', padding: '9px 11px' }}
                      placeholder="Label tamu (opsional)"
                      value={guestLabel}
                      onChange={(event) => setGuestLabel(event.target.value)}
                    />
                  )}
                  <div className="shift-row">
                    <span>Sisa tagihan</span>
                    <strong>{rupiah(orderDue)}</strong>
                  </div>
                </div>
              )}

              {discountTotal > 0 && (
                <div className="shift-row">
                  <span>Total diskon</span>
                  <strong style={{ color: '#2f6b45' }}>−{rupiah(discountTotal)}</strong>
                </div>
              )}

              <div className="pay-amount">
                <span>{selectedSplit ? `Bayar ${selectedSplit.label}` : 'Total tagihan'}</span>
                <strong>{rupiah(dueAmount)}</strong>
              </div>

              {method === 'tunai' && (
                <>
                  <input
                    className="cash-input"
                    inputMode="numeric"
                    placeholder="Uang diterima"
                    value={cash}
                    onChange={(event) => setCash(event.target.value.replace(/[^\d]/g, ''))}
                  />
                  <div className="quick-cash">
                    {cashSuggestions.map((value) => (
                      <button key={value} type="button" onClick={() => setCash(String(value))}>
                        {rupiah(value)}
                      </button>
                    ))}
                  </div>
                  <div className="change-row">
                    <span>Kembalian</span>
                    <strong>{cash ? rupiah(change) : '—'}</strong>
                  </div>
                </>
              )}

              {method !== 'tunai' && (
                <p style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                  Minta pelanggan menyelesaikan pembayaran{' '}
                  {method === 'qris'
                    ? 'lewat QRIS'
                    : method === 'edc'
                      ? 'di mesin EDC'
                      : 'di aplikasi e-wallet'}
                  , lalu tekan Bayar.
                </p>
              )}
            </div>
              </div>

            <div className="pay-foot">
              <button type="button" className="btn-ghost" onClick={() => setCheckoutOpen(false)}>
                Batal
              </button>
              <button
                type="button"
                className="btn-pay"
                disabled={
                  !orderReady ||
                  (method === 'tunai' && !cashEnough) ||
                  (manualValue > 0 && approvalPin.length < 4) ||
                  busy
                }
                onClick={pay}
              >
                {busy ? (
                  <span className="btn-loading">
                    <Spinner size={15} /> Memproses…
                  </span>
                ) : (
                  <>Bayar {rupiah(dueAmount)}</>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {receipt && (
        <div className="pos-overlay">
          <div className="pay-panel">
            <div className="receipt">
              <span className="receipt-mark">
                <Icon name="check" size={26} />
              </span>
              <h2>Pembayaran berhasil</h2>
              <p>{receipt.code}</p>
              <p className="receipt-total">{rupiah(receipt.grand_total)}</p>
              {(receipt.voucher_discount > 0 || receipt.manual_discount > 0) && (
                <p style={{ fontSize: 12 }}>
                  Diskon{' '}
                  {receipt.voucher_code ? `voucher ${receipt.voucher_code} ` : ''}
                  −{rupiah(receipt.voucher_discount + receipt.manual_discount)}
                </p>
              )}
              {receipt.payments[0]?.change_amount > 0 && (
                <p>Kembalian {rupiah(receipt.payments[0].change_amount)}</p>
              )}
              <p style={{ fontSize: 11.5 }}>
                Struk siap dicetak ke printer nota (58 mm). Transaksi tercatat di shift ini.
              </p>

              <div className="receipt-paper">
                <ThermalReceipt
                  order={receipt}
                  branchName={shift?.branch_name ?? branchName}
                  cashier={user?.name}
                  orderType={orderType}
                  tableCode={orderType === 'dine_in' ? tableCode : null}
                  guestCount={pax}
                  method={method}
                  cashReceived={Number(cash.replace(/\D/g, '') || 0)}
                />
              </div>

              <div className="receipt-actions">
                <button type="button" className="btn-ghost" onClick={() => setReceipt(null)}>
                  Tutup
                </button>
                <button
                  type="button"
                  className="btn-pay"
                  style={{ padding: '11px 18px' }}
                  onClick={() => window.print()}
                >
                  Cetak struk
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {offlineReceipt && (
        <div className="pos-overlay">
          <div className="pay-panel">
            <div className="receipt">
              <span className="receipt-mark" style={{ background: '#fdf3e2', borderColor: '#f2dfba', color: '#7a5312' }}>
                <Icon name="alert" size={24} />
              </span>
              <h2>Transaksi tersimpan offline</h2>
              <p>{offlineReceipt.code} · {offlineReceipt.method}</p>
              <p className="receipt-total">{rupiah(offlineReceipt.total)}</p>
              {offlineReceipt.change > 0 && <p>Kembalian {rupiah(offlineReceipt.change)}</p>}
              <p style={{ fontSize: 11.5 }}>
                Belum terkirim ke server. Antrean akan dikirim otomatis saat koneksi kembali
                (tidak dobel, memakai <code>client_uuid</code>).
              </p>
              <div className="receipt-actions">
                <button type="button" className="btn-pay" onClick={() => setOfflineReceipt(null)}>
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {shiftOpen && (
        <div
          className="pos-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShiftOpen(false)
          }}
        >
          <div className="pay-panel" role="dialog" aria-modal="true" aria-label="Shift">
            <div className="pay-head">
              <div>
                <h2>{shift ? 'Tutup shift' : 'Buka shift'}</h2>
                <p>
                  {shift
                    ? 'Hitung fisik uang dulu — angka sistem muncul setelahnya (blind close).'
                    : 'Masukkan modal awal laci sebelum mulai transaksi.'}
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShiftOpen(false)}
                aria-label="Tutup"
              >
                <Icon name="close" />
              </button>
            </div>

            <div className="pay-body">
              {!shift && (
                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor="float">Modal awal (float)</label>
                  <input
                    id="float"
                    inputMode="numeric"
                    value={floatCash}
                    onChange={(event) => setFloatCash(event.target.value.replace(/[^\d]/g, ''))}
                  />
                </div>
              )}

              {shift && (
                <>
                  <div className="pay-grid">
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label htmlFor="closing">Fisik uang di laci</label>
                      <input
                        id="closing"
                        inputMode="numeric"
                        placeholder="Hitung uang tunai"
                        value={closingCash}
                        onChange={(event) =>
                          setClosingCash(event.target.value.replace(/[^\d]/g, ''))
                        }
                      />
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label>Modal awal</label>
                      <input readOnly value={rupiah(shift.opening_float)} />
                    </div>
                  </div>

                  <div className="pay-grid" style={{ marginTop: 10 }}>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label htmlFor="deposit">Disetor ke kasir pusat (Rp)</label>
                      <input
                        id="deposit"
                        inputMode="numeric"
                        placeholder="0"
                        value={depositCash}
                        onChange={(event) => setDepositCash(event.target.value.replace(/\D/g, ''))}
                      />
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label htmlFor="left">Sisa di laci / mesin (Rp)</label>
                      <input
                        id="left"
                        inputMode="numeric"
                        placeholder="0"
                        value={leftCash}
                        onChange={(event) => setLeftCash(event.target.value.replace(/\D/g, ''))}
                      />
                    </div>
                  </div>

                  <div className="pay-grid" style={{ marginTop: 10 }}>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label htmlFor="handover">Serah terima ke</label>
                      <Select
                        id="handover"
                        value={handoverTo}
                        onChange={(event) => setHandoverTo(event.target.value)}
                      >
                        <option value="">Pilih kasir berikutnya…</option>
                        {handoverOptions.map((option) => (
                          <option key={option.id} value={option.id}>
                            {option.name} · {option.shift}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label htmlFor="closing-note">Catatan serah terima</label>
                      <input
                        id="closing-note"
                        value={closingNote}
                        onChange={(event) => setClosingNote(event.target.value)}
                        placeholder="Contoh: uang kecil kurang, minta tukar"
                      />
                    </div>
                  </div>

                  <div className="shift-grid">
                    <div className="shift-row">
                      <span>Penjualan tunai</span>
                      <strong>{rupiah(shift.summary.by_method.tunai ?? 0)}</strong>
                    </div>
                    <div className="shift-row">
                      <span>Total penjualan (semua metode)</span>
                      <strong>{rupiah(shift.summary.gross_sales)}</strong>
                    </div>
                    <div className="shift-row">
                      <span>Order lunas</span>
                      <strong>{shift.summary.paid_count}</strong>
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="pay-foot">
              <button type="button" className="btn-ghost" onClick={() => setShiftOpen(false)}>
                {shift ? 'Nanti' : 'Batal'}
              </button>
              {shift ? (
                <button
                  type="button"
                  className="btn-pay"
                  disabled={!closingCash || busy}
                  onClick={closeShift}
                >
                  {busy ? 'Menutup…' : 'Tutup shift & cetak Z-report'}
                </button>
              ) : (
                <button type="button" className="btn-pay" disabled={busy} onClick={openShift}>
                  {busy ? 'Membuka…' : 'Buka shift'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {txOpen && (
        <div
          className="pos-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setTxOpen(false)
          }}
        >
          <div className="pay-panel" role="dialog" aria-modal="true" aria-label="Transaksi shift">
            <div className="pay-head">
              <div>
                <h2>Transaksi shift ini</h2>
                <p>
                  {shift ? `Shift dibuka ${clock(new Date(shift.opened_at))}` : 'Belum ada shift aktif'} ·{' '}
                  {txOrders.length} transaksi terakhir
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setTxOpen(false)}
                aria-label="Tutup"
              >
                <Icon name="close" />
              </button>
            </div>

            <div className="pay-body">
              {txLoading && (
                <p style={{ display: 'flex', gap: 8, alignItems: 'center', color: 'var(--muted)' }}>
                  <Spinner size={15} /> Memuat transaksi…
                </p>
              )}

              {!txLoading && txOrders.length === 0 && (
                <p style={{ color: 'var(--muted)' }}>Belum ada transaksi di shift ini.</p>
              )}

              <div className="tx-list">
                {txOrders.map((order) => (
                  <div className="tx-row" key={order.id}>
                    <div>
                      <strong>{order.code}</strong>
                      <small>
                        {order.created_at
                          ? new Date(order.created_at).toLocaleTimeString('id-ID', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : ''}{' '}
                        · {order.methods.map((m) => (m === 'tunai' ? 'Tunai' : m.toUpperCase())).join(', ') || '—'}
                      </small>
                    </div>
                    <span className={`pill ${order.status === 'paid' ? 'ok' : order.status === 'void' ? 'danger' : 'warn'}`}>
                      {order.status === 'paid' ? 'Lunas' : order.status === 'void' ? 'Void' : 'Terbuka'}
                    </span>
                    <strong className="tx-total">{rupiah(order.grand_total)}</strong>
                  </div>
                ))}
              </div>
            </div>

            <div className="pay-foot">
              <button type="button" className="btn-ghost" onClick={() => void openTransactions()}>
                Muat ulang
              </button>
              <button type="button" className="btn-pay" onClick={() => setTxOpen(false)}>
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {closeReport && (
        <div className="pos-overlay">
          <div className="pay-panel">
            <div className="receipt">
              <span className="receipt-mark">
                <Icon name="check" size={26} />
              </span>
              <h2>Shift ditutup</h2>
              <p>
                {closeReport.summary.paid_count} order lunas ·{' '}
                {rupiah(closeReport.summary.gross_sales)}
              </p>
              <p className="receipt-total">
                {closeReport.difference === 0
                  ? 'Pas'
                  : `${closeReport.difference! > 0 ? '+' : ''}${rupiah(closeReport.difference!)}`}
              </p>
              <p>
                Expected {rupiah(closeReport.expected_cash ?? 0)} · Fisik{' '}
                {rupiah(closeReport.counted_cash ?? 0)}
              </p>
              <div className="shift-grid" style={{ width: '100%', textAlign: 'left' }}>
                <div className="shift-row">
                  <span>Disetor</span>
                  <strong>{rupiah(closeReport.deposit_amount ?? 0)}</strong>
                </div>
                <div className="shift-row">
                  <span>Sisa di laci</span>
                  <strong>{rupiah(closeReport.left_cash ?? 0)}</strong>
                </div>
                <div className="shift-row">
                  <span>Serah terima</span>
                  <strong>{closeReport.handover_to_name ?? '—'}</strong>
                </div>
              </div>
              <div className="receipt-actions">
                <button type="button" className="btn-ghost" onClick={() => setCloseReport(null)}>
                  Selesai
                </button>
                <button
                  type="button"
                  className="btn-pay"
                  onClick={async () => {
                    await logout()
                    navigate('/pos/open', { replace: true })
                  }}
                >
                  Serah terima shift
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {splitOpen && activeOrder && (
        <SplitBillModal
          lines={lines.map((line, index) => ({
            key: line.key,
            menuId: line.menuId,
            orderItemId: activeOrder.items?.[index]?.id,
            name: line.name,
            price: line.price,
            qty: line.qty,
          }))}
          grandTotal={activeOrder.grand_total}
          existing={splits}
          busy={busy}
          onClose={() => setSplitOpen(false)}
          onSave={saveSplits}
        />
      )}

      {mergeOpen && activeOrder && (
        <MergeBillModal
          branchId={branchId}
          tableCode={orderType === 'dine_in' ? tableCode : ''}
          currentOrderId={activeOrder.id}
          onClose={() => setMergeOpen(false)}
          onMerged={() => void handleMerged()}
        />
      )}

      <Toast message={toast} onDone={() => setToast(null)} />
      <LoadingOverlay show={busy && !checkoutOpen && !shiftOpen} label="Memproses transaksi…" />
    </div>
  )
}
