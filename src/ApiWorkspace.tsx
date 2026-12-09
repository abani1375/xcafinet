import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type ComponentType, type FormEvent } from 'react'
import { apiRequest, apiRequestBlob, type AccountUser } from './api'
import Icon, { type IconName } from './Icon'
import './ApiWorkspace.css'

type ApiRole = AccountUser['role']
type ApiOrderStatus = 'AWAITING_PAYMENT' | 'SUBMITTED' | 'UNDER_REVIEW' | 'PROCESSING' | 'READY_FOR_DELIVERY' | 'COMPLETED' | 'CANCELLED'
type ApiOrder = {
  id: string
  orderNumber: string
  customerId: string
  operatorId: string | null
  type: 'SERVICE' | 'PRINT' | 'ADDITIONAL'
  status: ApiOrderStatus
  paymentStatus: 'PENDING' | 'SUCCEEDED' | 'FAILED'
  paymentMethod: 'WALLET' | 'CARD' | null
  totalRial: string
  createdAt: string
  customer?: { id: string; fullName: string | null; phone: string | null }
  operator?: { id: string; fullName: string | null; phone: string | null } | null
  items: Array<{ id: string; serviceName: string; quantity: number; unitPriceRial: string }>
  printDetails?: {
    mode: 'BLACK_AND_WHITE' | 'COLOR'
    paperSize: 'A3' | 'A4' | 'A5'
    sides: 'SINGLE' | 'DOUBLE'
    content: 'TEXT' | 'IMAGE' | 'COMBINED'
    quantity: number
    deliveryMethod: 'POST' | 'COURIER'
    notes: string
    files: Array<{ id: string; originalName: string; mimeType: string; sizeBytes: number }>
  } | null
}
type AdditionalOrder = Pick<ApiOrder, 'id' | 'orderNumber' | 'type' | 'status' | 'paymentStatus' | 'paymentMethod' | 'totalRial' | 'createdAt' | 'items'>
type ConversationOrder = Pick<ApiOrder, 'id' | 'orderNumber' | 'customerId' | 'operatorId' | 'type' | 'status' | 'paymentStatus' | 'paymentMethod' | 'totalRial' | 'createdAt' | 'items'> & {
  childOrders: AdditionalOrder[]
}
type Operator = { id: string; fullName: string | null; lastSeenAt: string | null; assignedOrderCount: number }
type WalletSummary = { balanceRial: string; transactionCount: number; withdrawalCount: number }
type WalletTransaction = { id: string; amountRial: string; balanceAfterRial: string; type: string; description: string; createdAt: string }
type Withdrawal = {
  id: string
  user?: { id: string; fullName: string | null; phone: string | null }
  amountRial: string
  bankName: string
  accountName: string
  cardNumber: string
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  rejectionReason?: string | null
  createdAt: string
}

type Conversation = {
  id: string
  type: 'CUSTOMER_SUPPORT' | 'COLLEAGUE' | 'ADMIN_PRIVATE'
  systemKey: string | null
  status: 'OPEN' | 'DEFERRED' | 'CLOSED'
  operatorId: string | null
  orderId?: string | null
  customerExitAt: string | null
  order?: ConversationOrder | null
  createdAt: string
  updatedAt: string
  participants?: Array<{ userId: string; user: {
    id: string
    role: ApiRole
    fullName: string | null
    phone?: string | null
    email?: string | null
    nationalCode?: string | null
    birthDate?: string | null
    gender?: 'FEMALE' | 'MALE' | 'UNDISCLOSED' | null
    address?: string | null
    postalCode?: string | null
  } }>
  messages?: Array<{ id: string; body: string; createdAt: string; sender: { fullName: string | null } }>
}
type ChatMessage = {
  id: string
  body: string
  createdAt: string
  senderId: string
  sender: { id: string; role: ApiRole; fullName: string | null }
  attachments: Array<{ id: string; originalName: string; mimeType: string; sizeBytes: number }>
  replyTo?: { id: string; body: string; sender: { fullName: string | null } } | null
}
type Profile = {
  id: string
  role: ApiRole
  fullName: string | null
  phone: string | null
  email: string | null
  nationalCode: string | null
  birthDate: string | null
  gender: 'FEMALE' | 'MALE' | 'UNDISCLOSED' | null
  address: string | null
  postalCode: string | null
}
type AdminUser = {
  id: string
  role: ApiRole
  fullName: string | null
  phone: string | null
  email: string | null
  isActive: boolean
  createdAt: string
}
type PaymentResponse = { id: string; status: string; startUrl?: string; amountRial: string }
type ApiPageResponse<T> = { items: T[]; total: number }

const orderStatusLabels: Record<ApiOrderStatus, string> = {
  AWAITING_PAYMENT: 'در انتظار پرداخت',
  SUBMITTED: 'ثبت شده',
  UNDER_REVIEW: 'در حال بررسی',
  PROCESSING: 'در حال انجام',
  READY_FOR_DELIVERY: 'آماده تحویل',
  COMPLETED: 'تکمیل شده',
  CANCELLED: 'لغو شده',
}
const statusTransitions: Partial<Record<ApiOrderStatus, ApiOrderStatus[]>> = {
  SUBMITTED: ['UNDER_REVIEW', 'CANCELLED'],
  UNDER_REVIEW: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['READY_FOR_DELIVERY', 'COMPLETED', 'CANCELLED'],
  READY_FOR_DELIVERY: ['COMPLETED'],
}

function formatRial(value: string | number) {
  const amount = typeof value === 'string' ? Number(value) : value
  return `${new Intl.NumberFormat('fa-IR').format(Number.isFinite(amount) ? amount : 0)} ریال`
}

function ApiMetricCard({ title, value, unit, change, changeIcon = 'arrow', icon, tone, note }: {
  title: string
  value: string
  unit: string
  change: string
  changeIcon?: IconName
  icon: IconName
  tone: string
  note: string
}) {
  return (
    <article className="metric-card">
      <div className="metric-top"><span className={`metric-icon ${tone}`}><Icon name={icon} size={19} /></span><span className="metric-change"><Icon name={changeIcon} size={12} />{change}</span></div>
      <div className="metric-title">{title}</div>
      <div className="metric-value">{value}<small>{unit}</small></div>
      <div className="metric-note">{note}</div>
    </article>
  )
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

function dateKeyInTehran(value: string | Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(value))
  const part = (type: 'year' | 'month' | 'day') => parts.find((item) => item.type === type)?.value
  const year = part('year')
  const month = part('month')
  const day = part('day')
  if (!year || !month || !day) throw new Error('Could not format the date for the Tehran calendar.')
  return `${year}-${month}-${day}`
}

function recentTehranDateKeys() {
  const [year, month, day] = dateKeyInTehran(new Date()).split('-').map(Number)
  const todayUtc = Date.UTC(year, month - 1, day)
  const weekdayFormatter = new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', weekday: 'short' })
  return Array.from({ length: 7 }, (_, index) => {
    const key = new Date(todayUtc - (6 - index) * 86_400_000).toISOString().slice(0, 10)
    return { key, label: weekdayFormatter.format(new Date(`${key}T12:00:00.000Z`)) }
  })
}

function messageOf(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback
}

function createIdempotencyKey() {
  const bytes = new Uint8Array(24)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

async function beginPayment(body: Record<string, string>) {
  const result = await apiRequest<PaymentResponse>('/payments', {
    method: 'POST',
    body: JSON.stringify({ ...body, idempotencyKey: createIdempotencyKey() }),
  })
  if (!result.startUrl) {
    throw new Error(result.status === 'SUCCEEDED' ? 'این پرداخت قبلاً با موفقیت انجام شده است.' : 'درگاه پرداخت نشانی شروع پرداخت را برنگرداند.')
  }
  window.location.assign(result.startUrl)
}

export default function ApiWorkspace({
  page,
  accountUser,
  catalog,
  search = '',
  onNavigate,
  onProfileUpdated,
  requestedConversationId = null,
  onConversationOpened,
  WalletAccountsManager,
}: {
  page: string
  accountUser: AccountUser
  catalog: {
    categories: Array<{ id: string; name: string }>
    services: Array<{ id: string; categoryId: string; name: string; description: string; price: number }>
  }
  search?: string
  onNavigate: (page: string) => void
  onProfileUpdated: (profile: Pick<Profile, 'fullName' | 'phone' | 'email'>) => void
  requestedConversationId?: string | null
  onConversationOpened?: (conversationId: string, status: Conversation['status']) => void
  WalletAccountsManager: ComponentType<{ role: 'user'; storageKey?: string }>
}) {
  const [error, setError] = useState('')
  const errorMessageRef = useRef<HTMLParagraphElement>(null)
  const [notice, setNotice] = useState('')
  const [orders, setOrders] = useState<ApiOrder[]>([])
  const [orderTotal, setOrderTotal] = useState(0)
  const [operators, setOperators] = useState<Operator[]>([])
  const [wallet, setWallet] = useState<WalletSummary | null>(null)
  const [transactions, setTransactions] = useState<WalletTransaction[]>([])
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([])
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [queue, setQueue] = useState<Conversation[]>([])
  const [selectedConversationId, setSelectedConversationId] = useState('')
  const requestedConversationLookupRef = useRef('')
  const [conversationFilter, setConversationFilter] = useState<Conversation['status']>('OPEN')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [profile, setProfile] = useState<Profile | null>(null)
  const [adminUsers, setAdminUsers] = useState<AdminUser[]>([])
  const [selectedOrderStatuses, setSelectedOrderStatuses] = useState<Record<string, ApiOrderStatus>>({})
  const [refundReferences, setRefundReferences] = useState<Record<string, string>>({})
  const [cancelDialogOrder, setCancelDialogOrder] = useState<ApiOrder | null>(null)
  const [cancelError, setCancelError] = useState('')
  const [cancellingOrderId, setCancellingOrderId] = useState('')
  const [selectedOperatorIds, setSelectedOperatorIds] = useState<Record<string, string>>({})
  const [selectedOrderDetails, setSelectedOrderDetails] = useState<ApiOrder | null>(null)
  const [openOrderMenuId, setOpenOrderMenuId] = useState('')
  const [payingOrderId, setPayingOrderId] = useState('')
  const [servicePickerOpen, setServicePickerOpen] = useState(false)
  const [serviceSearch, setServiceSearch] = useState('')
  const [offeringServiceId, setOfferingServiceId] = useState('')
  const [serviceOfferError, setServiceOfferError] = useState('')
  const [topUpAmount, setTopUpAmount] = useState('')
  const [withdrawalForm, setWithdrawalForm] = useState({ amount: '', bankName: '', accountName: '', cardNumber: '' })
  const [walletDialog, setWalletDialog] = useState<'topup' | 'withdrawal' | null>(null)
  const [showWithdrawalRequests, setShowWithdrawalRequests] = useState(false)
  const [chartRange, setChartRange] = useState('این هفته')
  const [messageText, setMessageText] = useState('')
  const [messageFiles, setMessageFiles] = useState<File[]>([])
  const messageFileInputRef = useRef<HTMLInputElement | null>(null)
  const messageRevisionRef = useRef(0)
  const chatDialogRef = useRef<HTMLElement | null>(null)
  const customerExitDialogRef = useRef<HTMLElement | null>(null)
  const [replyingToMessage, setReplyingToMessage] = useState<ChatMessage | null>(null)
  const [openMessageMenuId, setOpenMessageMenuId] = useState('')
  const [mobileOrderDetailsOpen, setMobileOrderDetailsOpen] = useState(false)
  const [mobileOperatorMenuOpen, setMobileOperatorMenuOpen] = useState(false)
  const [customerExitDialogOpen, setCustomerExitDialogOpen] = useState(false)
  const [customerExitError, setCustomerExitError] = useState('')
  const [exitingConversation, setExitingConversation] = useState(false)
  const [customerExitCountdownNow, setCustomerExitCountdownNow] = useState(() => Date.now())
  const [chartDays] = useState(recentTehranDateKeys)
  const [selectedOrderForChat, setSelectedOrderForChat] = useState('')
  const [newOperator, setNewOperator] = useState({ fullName: '', phone: '', email: '' })
  const [operatorDialogOpen, setOperatorDialogOpen] = useState(false)
  const [rejectionReasons, setRejectionReasons] = useState<Record<string, string>>({})
  const actualRole = accountUser.role
  const isAdmin = actualRole === 'ADMIN'
  const isOperator = actualRole === 'OPERATOR'
  const isCustomer = actualRole === 'CUSTOMER'
  const visibleOrders = useMemo(() => page === 'سفارشات چاپ'
    ? orders.filter((order) => order.type === 'PRINT')
    : orders.filter((order) => order.type !== 'PRINT'), [orders, page])
  const normalizedSearch = search.trim().toLocaleLowerCase()
  const matchingOrders = visibleOrders.filter((order) => [
    order.orderNumber,
    order.customer?.fullName,
    order.customer?.phone,
    order.operator?.fullName,
    order.items.map((item) => item.serviceName).join(' '),
    orderStatusLabels[order.status],
    order.printDetails?.notes,
  ].filter(Boolean).join(' ').toLocaleLowerCase().includes(normalizedSearch))
  const matchingAdminUsers = adminUsers.filter((user) => [
    user.fullName,
    user.phone,
    user.email,
    user.role,
    user.isActive ? 'فعال' : 'غیرفعال',
  ].filter(Boolean).join(' ').toLocaleLowerCase().includes(normalizedSearch))
  const conversationEntries = [...queue.map((conversation) => ({ ...conversation, isQueue: true })), ...conversations.map((conversation) => ({ ...conversation, isQueue: false }))]
    .filter((conversation) => page === 'چت همکاران'
      ? conversation.type === 'COLLEAGUE'
        ? conversation.systemKey === 'staff:colleague-team'
        : conversation.type === 'ADMIN_PRIVATE' && conversation.systemKey?.startsWith('staff:manager:') === true
      : conversation.type === 'CUSTOMER_SUPPORT')
    .filter((conversation) => !isOperator || page === 'چت همکاران' || conversation.status === conversationFilter)
    .filter((conversation) => !normalizedSearch || `${conversation.order?.orderNumber ?? ''} ${conversation.messages?.[0]?.body ?? ''} ${conversation.type}`.toLocaleLowerCase().includes(normalizedSearch))
    .sort((left, right) => {
      if (page !== 'چت همکاران') return 0
      const priority = (conversation: Conversation) => isOperator
        ? conversation.type === 'ADMIN_PRIVATE' ? 0 : 1
        : conversation.type === 'COLLEAGUE' ? 0 : 1
      return priority(left) - priority(right) || (left.systemKey ?? left.id).localeCompare(right.systemKey ?? right.id)
    })
  const selectedConversation = conversations.find((conversation) => conversation.id === selectedConversationId)
  const customerExitDeadline = isOperator
    && selectedConversation?.type === 'CUSTOMER_SUPPORT'
    && selectedConversation.status === 'OPEN'
    && selectedConversation.customerExitAt
    ? Date.parse(selectedConversation.customerExitAt) + 5 * 60 * 1000
    : null
  const customerExitSecondsRemaining = customerExitDeadline !== null && Number.isFinite(customerExitDeadline)
    ? Math.max(0, Math.ceil((customerExitDeadline - customerExitCountdownNow) / 1000))
    : null
  const customerExitCountdownLabel = customerExitSecondsRemaining === null
    ? ''
    : `${Math.floor(customerExitSecondsRemaining / 60).toString().padStart(2, '0')}:${(customerExitSecondsRemaining % 60).toString().padStart(2, '0')}`
  const selectedStatus = (order: ApiOrder) => selectedOrderStatuses[order.id] ?? order.status
  const isCustomerChatLocked = isCustomer
    && selectedConversation?.type === 'CUSTOMER_SUPPORT'
    && selectedConversation.status === 'OPEN'

  useEffect(() => {
    if (customerExitDeadline === null || !Number.isFinite(customerExitDeadline)) return
    const intervalId = window.setInterval(() => setCustomerExitCountdownNow(Date.now()), 1000)
    return () => window.clearInterval(intervalId)
  }, [customerExitDeadline])

  useEffect(() => {
    if (!isCustomerChatLocked) return
    const dialog = customerExitDialogOpen ? customerExitDialogRef.current ?? chatDialogRef.current : chatDialogRef.current
    if (!dialog) return
    const getFocusableElements = () => Array.from(dialog.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )).filter((element) => element.getClientRects().length > 0 && !element.hasAttribute('disabled'))
    const focusableElements = getFocusableElements()
    focusableElements[0]?.focus()
    const trapChatFocus = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        if (customerExitDialogOpen && !exitingConversation) setCustomerExitDialogOpen(false)
        else if (cancelDialogOrder && !cancellingOrderId) setCancelDialogOrder(null)
        return
      }
      if (event.key !== 'Tab') return
      const currentFocusableElements = getFocusableElements()
      if (!currentFocusableElements.length) {
        event.preventDefault()
        dialog.focus()
        return
      }
      const first = currentFocusableElements[0]
      const last = currentFocusableElements[currentFocusableElements.length - 1]
      const activeElement = document.activeElement
      if (!dialog.contains(activeElement)) {
        event.preventDefault()
        first.focus()
      } else if (event.shiftKey && activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', trapChatFocus, true)
    return () => document.removeEventListener('keydown', trapChatFocus, true)
  }, [cancelDialogOrder, cancellingOrderId, customerExitDialogOpen, exitingConversation, isCustomerChatLocked, selectedConversationId])

  useEffect(() => {
    if (!isCustomer
      || !selectedConversationId
      || selectedConversation?.id !== selectedConversationId
      || selectedConversation.type !== 'CUSTOMER_SUPPORT'
      || selectedConversation.status !== 'OPEN') return
    let active = true
    void apiRequest(`/chat/conversations/${encodeURIComponent(selectedConversationId)}/customer-presence`, {
      method: 'PATCH',
      body: JSON.stringify({ active: true }),
    }).catch((cause: unknown) => {
      if (!active) return
      console.error('Could not resume the customer conversation.', cause)
      setError(messageOf(cause, 'بازگشایی گفتگو انجام نشد.'))
    })
    return () => { active = false }
  }, [isCustomer, selectedConversation?.id, selectedConversation?.status, selectedConversation?.type, selectedConversationId])

  useEffect(() => {
    if (!openOrderMenuId) return
    const closeMenu = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || event.target.closest('.dashboard-order-actions')) return
      setOpenOrderMenuId('')
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenOrderMenuId('')
    }
    document.addEventListener('pointerdown', closeMenu)
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeMenu)
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [openOrderMenuId])

  useEffect(() => {
    if (!mobileOperatorMenuOpen) return
    const closeMenu = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest('.demo-chat-mobile-menu-wrap')) {
        setMobileOperatorMenuOpen(false)
      }
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOperatorMenuOpen(false)
    }
    document.addEventListener('pointerdown', closeMenu)
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeMenu)
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [mobileOperatorMenuOpen])

  useEffect(() => {
    if (error) errorMessageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [error])

  useEffect(() => {
    if (!selectedOrderDetails) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedOrderDetails(null)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [selectedOrderDetails])

  const reloadOrders = useCallback(async () => {
    const result = await apiRequest<ApiPageResponse<ApiOrder>>('/orders?page=1&pageSize=100')
    const visibleOrders = accountUser.role === 'CUSTOMER'
      ? result.items.filter((order) => order.customerId === accountUser.id)
      : result.items
    setOrders(visibleOrders)
    setOrderTotal(accountUser.role === 'CUSTOMER' ? visibleOrders.length : result.total)
  }, [accountUser.id, accountUser.role])

  const reloadConversations = useCallback(async () => {
    const result = await apiRequest<Conversation[]>('/chat/conversations')
    setConversations(result)
    if (page === 'چت همکاران') {
      const preferredType = isOperator ? 'ADMIN_PRIVATE' : 'COLLEAGUE'
      const preferredKey = isOperator ? `staff:manager:${accountUser.id}` : 'staff:colleague-team'
      const preferredConversation = result.find((conversation) => conversation.type === preferredType && conversation.systemKey === preferredKey)
      setSelectedConversationId((current) => current || preferredConversation?.id || '')
    }
    if (isOperator) {
      setCustomerExitCountdownNow(Date.now())
      const available = await apiRequest<Conversation[]>('/operator/chat/queue')
      setQueue(available)
    } else {
      setQueue([])
    }
  }, [accountUser.id, isOperator, page])

  const selectConversation = useCallback((conversationId: string) => {
    setSelectedConversationId(conversationId)
    setCustomerExitDialogOpen(false)
    setCustomerExitError('')
    setServicePickerOpen(false)
    setReplyingToMessage(null)
    setOpenMessageMenuId('')
    setMobileOrderDetailsOpen(false)
    setMobileOperatorMenuOpen(false)
    setMessageText('')
    setMessageFiles([])
    if (messageFileInputRef.current) messageFileInputRef.current.value = ''
  }, [])

  const openCustomerConversation = useCallback((conversation: Conversation) => {
    selectConversation(conversation.id)
  }, [selectConversation])

  useEffect(() => {
    if (!requestedConversationId || page !== 'گفتگوها') {
      requestedConversationLookupRef.current = ''
      return
    }
    if (requestedConversationLookupRef.current !== requestedConversationId) {
      requestedConversationLookupRef.current = requestedConversationId
      void reloadConversations().catch((cause) => {
        console.error('Could not reload conversations after opening a requested conversation.', cause)
        setError(messageOf(cause, 'تازه‌سازی گفتگوها انجام نشد.'))
      })
    }
    const requestedConversation = conversations.find((conversation) => conversation.id === requestedConversationId)
    if (!requestedConversation) return

    selectConversation(requestedConversationId)
    onConversationOpened?.(requestedConversationId, requestedConversation.status)
    requestedConversationLookupRef.current = ''
  }, [conversations, onConversationOpened, page, reloadConversations, requestedConversationId, selectConversation])

  const reloadWallet = useCallback(async () => {
    const [summary, transactionPage, ownWithdrawals] = await Promise.all([
      apiRequest<WalletSummary>('/wallet'),
      apiRequest<ApiPageResponse<WalletTransaction>>('/wallet/transactions?page=1&pageSize=100'),
      apiRequest<Withdrawal[]>('/wallet/withdrawals'),
    ])
    setWallet(summary)
    setTransactions(transactionPage.items)
    setWithdrawals(ownWithdrawals)
    if (isAdmin) {
      const adminPage = await apiRequest<ApiPageResponse<Withdrawal>>('/admin/withdrawals?page=1&pageSize=100')
      setWithdrawals(adminPage.items)
    }
  }, [isAdmin])

  useEffect(() => {
    let active = true
    setError('')
    setNotice('')
    const load = async () => {
      try {
        if (['داشبورد', 'سفارشات', 'سفارشات چاپ'].includes(page)) {
          await reloadOrders()
          if (page === 'داشبورد') await reloadWallet()
          if (isAdmin) {
            const available = await apiRequest<Operator[]>('/operators')
            if (active) setOperators(available)
          }
        } else if (page === 'کیف پول') {
          await reloadWallet()
        } else if (page === 'گفتگوها' || page === 'چت همکاران') {
          await reloadConversations()
        } else if (page === 'حساب من' || page === 'تنظیمات') {
          const result = await apiRequest<Profile>('/me')
          if (active) setProfile(result)
        } else if (['کاربران', 'اپراتورها', 'مدیران'].includes(page) && isAdmin) {
          const roleFilter = page === 'کاربران' ? 'CUSTOMER' : page === 'اپراتورها' ? 'OPERATOR' : 'ADMIN'
          const result = await apiRequest<ApiPageResponse<AdminUser>>(`/admin/users?role=${roleFilter}&page=1&pageSize=100`)
          if (active) setAdminUsers(result.items)
          if (page === 'اپراتورها') {
            const available = await apiRequest<Operator[]>('/operators')
            if (active) setOperators(available)
          }
        }
      } catch (cause) {
        console.error(`Could not load API workspace data for ${page}.`, cause)
        if (active) setError(messageOf(cause, 'دریافت اطلاعات از سرور انجام نشد.'))
      }
    }
    void load()
    return () => { active = false }
  }, [accountUser.id, isAdmin, page, reloadConversations, reloadOrders, reloadWallet])

  useEffect(() => {
    if (page !== 'گفتگوها' && page !== 'چت همکاران') return
    const intervalId = window.setInterval(() => {
      void reloadConversations().catch((cause) => {
        console.error('Could not refresh conversations.', cause)
        setError(messageOf(cause, 'تازه‌سازی گفتگوها انجام نشد.'))
      })
    }, 5000)
    return () => window.clearInterval(intervalId)
  }, [page, reloadConversations])

  useEffect(() => {
    if (!selectedConversationId || (page !== 'گفتگوها' && page !== 'چت همکاران')) {
      setMessages([])
      return
    }
    let active = true
    let loading = false
    let loadErrorReported = false
    const controller = new AbortController()
    const loadMessages = async () => {
      if (!active || loading || document.visibilityState === 'hidden') return
      loading = true
      const requestRevision = messageRevisionRef.current
      try {
        const result = await apiRequest<ChatMessage[]>(
          `/chat/conversations/${encodeURIComponent(selectedConversationId)}/messages`,
          { signal: controller.signal },
        )
        if (active && requestRevision === messageRevisionRef.current) {
          setMessages((current) => [
            ...result,
            ...current.filter((message) => message.id.startsWith('pending-')),
          ])
        }
      } catch (cause) {
        if (active && !controller.signal.aborted && !loadErrorReported) {
          loadErrorReported = true
          console.error('Could not load conversation messages.', cause)
          setError(messageOf(cause, 'دریافت پیام‌ها انجام نشد.'))
        }
      } finally {
        loading = false
      }
    }
    void loadMessages()
    const interval = window.setInterval(() => { void loadMessages() }, 1000)
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') void loadMessages()
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => {
      active = false
      controller.abort()
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [page, selectedConversationId])

  const performOrderStatus = async (order: ApiOrder) => {
    const status = selectedStatus(order)
    if (status === order.status) return
    const body: { status: ApiOrderStatus; refundReference?: string } = { status }
    const reference = refundReferences[order.id]?.trim()
    if (status === 'CANCELLED' && order.paymentMethod === 'CARD' && order.paymentStatus === 'SUCCEEDED') {
      if (!reference) {
        setError('پس از بازپرداخت واقعی در درگاه، شناسهٔ مرجع را وارد کنید.')
        return
      }
      body.refundReference = reference
    }
    setError('')
    try {
      await apiRequest(`/orders/${encodeURIComponent(order.id)}/status`, { method: 'PATCH', body: JSON.stringify(body) })
      setNotice('وضعیت سفارش در سرور به‌روزرسانی شد.')
      await reloadOrders()
    } catch (cause) {
      console.error('Could not update order status.', cause)
      setError(messageOf(cause, 'تغییر وضعیت سفارش انجام نشد.'))
    }
  }

  const assignOperator = async (orderId: string) => {
    setError('')
    try {
      await apiRequest(`/admin/orders/${encodeURIComponent(orderId)}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({ operatorId: selectedOperatorIds[orderId] || null }),
      })
      setNotice('اپراتور سفارش به‌روزرسانی شد.')
      await reloadOrders()
    } catch (cause) {
      console.error('Could not assign an operator to the order.', cause)
      setError(messageOf(cause, 'تخصیص اپراتور انجام نشد.'))
    }
  }

  const payPendingOrder = async (order: ApiOrder) => {
    if (payingOrderId) return
    setError('')
    setPayingOrderId(order.id)
    try {
      await beginPayment({ purpose: 'ORDER', orderId: order.id })
    } catch (cause) {
      console.error('Could not start order payment.', cause)
      setError(messageOf(cause, 'شروع پرداخت سفارش انجام نشد.'))
    } finally {
      setPayingOrderId('')
    }
  }

  const cancelOrder = async (order: ApiOrder, skipConfirmation = false) => {
    if (cancellingOrderId || (!skipConfirmation && !window.confirm(`سفارش ${order.orderNumber} لغو شود؟`))) return
    const body: { status: ApiOrderStatus; refundReference?: string } = { status: 'CANCELLED' }
    const reference = refundReferences[order.id]?.trim()
    if (isAdmin && order.paymentMethod === 'CARD' && order.paymentStatus === 'SUCCEEDED') {
      if (!reference) {
        setError('ابتدا بازپرداخت را در درگاه انجام دهید و شناسهٔ مرجع را وارد کنید.')
        return
      }
      body.refundReference = reference
    }
    setError('')
    setCancelError('')
    setCancellingOrderId(order.id)
    let cancellationResult: { cancellationFeeRial?: string | null; refundAmountRial?: string | null }
    try {
      cancellationResult = await apiRequest<{ cancellationFeeRial?: string | null; refundAmountRial?: string | null }>(
        `/orders/${encodeURIComponent(order.id)}/status`,
        { method: 'PATCH', body: JSON.stringify(body) },
      )
    } catch (cause) {
      console.error('Could not cancel order.', cause)
      const errorMessage = messageOf(cause, 'لغو سفارش انجام نشد.')
      setError(errorMessage)
      if (skipConfirmation) setCancelError(errorMessage)
      setCancellingOrderId('')
      return
    }
    setCancellingOrderId('')
    setCancelDialogOrder(null)

    setSelectedOrderStatuses((current) => ({ ...current, [order.id]: 'CANCELLED' }))
    setNotice(cancellationResult.cancellationFeeRial && cancellationResult.refundAmountRial
      ? `انصراف ثبت شد؛ ${formatRial(cancellationResult.cancellationFeeRial)} بابت خسارت کسر شد و ${formatRial(cancellationResult.refundAmountRial)} به موجودی کیف پول افزوده شد.`
      : order.paymentMethod === 'WALLET' && order.paymentStatus === 'SUCCEEDED'
      ? 'سفارش لغو شد و مبلغ به کیف پول برگشت.'
      : 'سفارش لغو شد.')
    try {
      await Promise.all([
        reloadOrders(),
        reloadConversations(),
        ...(order.paymentMethod === 'WALLET' && order.paymentStatus === 'SUCCEEDED' ? [reloadWallet()] : []),
      ])
    } catch (cause) {
      console.error('Order cancellation succeeded, but related data could not be refreshed.', cause)
      setError(messageOf(cause, 'سفارش لغو شد، اما تازه‌سازی اطلاعات انجام نشد.'))
    }
  }

  const uploadFile = async (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return apiRequest<{ id: string; originalName: string }>('/files', { method: 'POST', body: form })
  }

  const copyMessage = async (message: ChatMessage) => {
    if (!navigator.clipboard?.writeText) {
      setError('کپی متن پیام در این مرورگر در دسترس نیست.')
      return
    }
    try {
      await navigator.clipboard.writeText(message.body)
      setError('')
      setNotice('متن پیام کپی شد.')
    } catch (cause) {
      console.error('Could not copy conversation message.', cause)
      setError('کپی متن پیام انجام نشد.')
    }
  }

  const sendMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedConversationId) return
    setError('')
    const uploadedIds: string[] = []
    let messageCreated = false
    const optimisticId = messageFiles.length === 0 && messageText.trim()
      ? `pending-${crypto.randomUUID()}`
      : null
    if (optimisticId) {
      messageRevisionRef.current += 1
      setMessages((current) => [...current, {
        id: optimisticId,
        body: messageText.trim(),
        createdAt: new Date().toISOString(),
        senderId: accountUser.id,
        sender: { id: accountUser.id, role: accountUser.role, fullName: accountUser.fullName },
        attachments: [],
        ...(replyingToMessage ? {
          replyTo: {
            id: replyingToMessage.id,
            body: replyingToMessage.body,
            sender: { fullName: replyingToMessage.sender.fullName },
          },
        } : {}),
      }])
    }
    try {
      if (messageFiles.length) {
        const uploadResults = await Promise.allSettled(messageFiles.map(uploadFile))
        for (const result of uploadResults) {
          if (result.status === 'fulfilled') uploadedIds.push(result.value.id)
        }
        const failedUpload = uploadResults.find((result): result is PromiseRejectedResult => result.status === 'rejected')
        if (failedUpload) throw failedUpload.reason
      }
      const createdMessage = await apiRequest<ChatMessage>(`/chat/conversations/${encodeURIComponent(selectedConversationId)}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          body: messageText.trim(),
          fileIds: uploadedIds,
          ...(replyingToMessage ? { replyToId: replyingToMessage.id } : {}),
        }),
      })
      messageCreated = true
      messageRevisionRef.current += 1
      setMessages((current) => [
        ...current.filter((message) => message.id !== optimisticId && message.id !== createdMessage.id),
        createdMessage,
      ])
      setMessageText('')
      setMessageFiles([])
      setReplyingToMessage(null)
      setOpenMessageMenuId('')
      if (messageFileInputRef.current) messageFileInputRef.current.value = ''
    } catch (cause) {
      console.error('Could not send conversation message.', cause)
      if (optimisticId) {
        setMessages((current) => current.filter((message) => message.id !== optimisticId))
      }
      if (!messageCreated) {
        await Promise.all(uploadedIds.map((id) => apiRequest<void>(`/files/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch((cleanupError: unknown) => {
          console.error('Could not clean up an unused message attachment.', cleanupError)
        })))
      }
      setError(messageOf(cause, 'ارسال پیام انجام نشد.'))
    }
  }

  const createConversation = async () => {
    setError('')
    try {
      const conversation = await apiRequest<{ id: string; status: Conversation['status'] }>('/chat/conversations', {
        method: 'POST',
        body: JSON.stringify(selectedOrderForChat ? { orderId: selectedOrderForChat } : {}),
      })
      await reloadConversations()
      selectConversation(conversation.id)
      onConversationOpened?.(conversation.id, conversation.status)
    } catch (cause) {
      console.error('Could not create support conversation.', cause)
      setError(messageOf(cause, 'ایجاد گفت‌وگو انجام نشد.'))
    }
  }

  const joinConversation = async (conversationId: string) => {
    setError('')
    try {
      await apiRequest(`/chat/conversations/${encodeURIComponent(conversationId)}/join`, { method: 'POST', body: JSON.stringify({}) })
      selectConversation(conversationId)
      await reloadConversations()
    } catch (cause) {
      console.error('Could not join conversation.', cause)
      setError(messageOf(cause, 'پیوستن به گفتگو انجام نشد.'))
    }
  }

  const setConversationStatus = async (status: Conversation['status']) => {
    if (!selectedConversationId) return
    setError('')
    try {
      await apiRequest(`/chat/conversations/${encodeURIComponent(selectedConversationId)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      })
      await reloadConversations()
    } catch (cause) {
      console.error('Could not update conversation status.', cause)
      setError(messageOf(cause, 'تغییر وضعیت گفتگو انجام نشد.'))
    }
  }

  const leaveCustomerConversation = async () => {
    if (!selectedConversationId
      || !isCustomer
      || selectedConversation?.type !== 'CUSTOMER_SUPPORT'
      || selectedConversation.status === 'CLOSED'
      || exitingConversation) return
    setExitingConversation(true)
    setCustomerExitError('')
    try {
      const exit = await apiRequest<{ customerExitAt: string | null }>(`/chat/conversations/${encodeURIComponent(selectedConversationId)}/customer-presence`, {
        method: 'PATCH',
        body: JSON.stringify({ active: false }),
      })
      await reloadConversations()
      setCustomerExitDialogOpen(false)
      selectConversation('')
      setNotice(exit.customerExitAt
        ? 'از گفتگو خارج شدید. تا پنج دقیقه امکان بازگشت دارید.'
        : 'این گفتگو بسته یا موکول شده است و زمان‌بندی خودکار برای بستن آن فعال نشد.')
    } catch (cause) {
      console.error('Could not start the customer conversation exit timer.', cause)
      setCustomerExitError(messageOf(cause, 'خروج از گفتگو انجام نشد. دوباره تلاش کنید.'))
    } finally {
      setExitingConversation(false)
    }
  }

  const offerAdditionalService = async (serviceId: string) => {
    if (!selectedConversationId || offeringServiceId) return
    setError('')
    setServiceOfferError('')
    setOfferingServiceId(serviceId)
    try {
      await apiRequest(`/chat/conversations/${encodeURIComponent(selectedConversationId)}/additional-orders`, {
        method: 'POST',
        body: JSON.stringify({ serviceId }),
      })
      await reloadConversations()
      setServicePickerOpen(false)
      setNotice('خدمت برای پرداخت به گفت‌وگو اضافه شد.')
    } catch (cause) {
      console.error('Could not offer an additional service in the conversation.', cause)
      const errorMessage = messageOf(cause, 'افزودن خدمت به گفت‌وگو انجام نشد.')
      setError(errorMessage)
      setServiceOfferError(errorMessage)
    } finally {
      setOfferingServiceId('')
    }
  }

  const payAdditionalOrder = async (order: AdditionalOrder) => {
    if (payingOrderId) return
    setError('')
    setPayingOrderId(order.id)
    try {
      await beginPayment({ purpose: 'ORDER', orderId: order.id })
    } catch (cause) {
      console.error('Could not start payment for an additional service.', cause)
      setError(messageOf(cause, 'شروع پرداخت خدمت انجام نشد.'))
    } finally {
      setPayingOrderId('')
    }
  }

  const submitProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!profile) return
    setError('')
    try {
      const updated = await apiRequest<Profile>('/me', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: profile.fullName?.trim() || undefined,
          email: profile.email?.trim() || null,
          nationalCode: profile.nationalCode || null,
          birthDate: profile.birthDate ? profile.birthDate.slice(0, 10) : null,
          gender: profile.gender,
          address: profile.address,
          postalCode: profile.postalCode,
        }),
      })
      setProfile(updated)
      onProfileUpdated({ fullName: updated.fullName, phone: updated.phone, email: updated.email })
      setNotice('پروفایل در سرور ذخیره شد.')
    } catch (cause) {
      console.error('Could not update the account profile.', cause)
      setError(messageOf(cause, 'ذخیرهٔ پروفایل انجام نشد.'))
    }
  }

  const topUpWallet = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const normalized = topUpAmount.replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit))).replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
    const amountRial = Number(normalized)
    if (!Number.isSafeInteger(amountRial) || amountRial < 10_000) {
      setError('مبلغ شارژ باید حداقل ۱۰٬۰۰۰ ریال و عدد صحیح باشد.')
      return
    }
    setError('')
    try {
      await beginPayment({ purpose: 'WALLET_TOP_UP', amountRial: String(amountRial) })
    } catch (cause) {
      console.error('Could not start wallet top-up.', cause)
      setError(messageOf(cause, 'شروع شارژ کیف پول انجام نشد.'))
    }
  }

  const requestWithdrawal = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const normalized = withdrawalForm.amount.replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit))).replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
    const amountRial = Number(normalized)
    if (!Number.isSafeInteger(amountRial) || amountRial <= 0) {
      setError('مبلغ برداشت معتبر نیست.')
      return
    }
    setError('')
    try {
      await apiRequest('/wallet/withdrawals', {
        method: 'POST',
        body: JSON.stringify({ amountRial: String(amountRial), bankName: withdrawalForm.bankName, accountName: withdrawalForm.accountName, cardNumber: withdrawalForm.cardNumber }),
      })
      setWithdrawalForm({ amount: '', bankName: '', accountName: '', cardNumber: '' })
      setWalletDialog(null)
      setNotice('درخواست برداشت ثبت شد و مبلغ تا تعیین تکلیف از موجودی کسر شد.')
      await reloadWallet()
    } catch (cause) {
      console.error('Could not request a wallet withdrawal.', cause)
      setError(messageOf(cause, 'ثبت درخواست برداشت انجام نشد.'))
    }
  }

  const updateWithdrawal = async (withdrawal: Withdrawal, status: 'APPROVED' | 'REJECTED') => {
    setError('')
    try {
      await apiRequest(`/admin/withdrawals/${encodeURIComponent(withdrawal.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, ...(status === 'REJECTED' ? { rejectionReason: rejectionReasons[withdrawal.id] || 'درخواست رد شد.' } : {}) }),
      })
      setNotice(status === 'APPROVED' ? 'درخواست برداشت تأیید شد؛ انتقال وجه بانکی باید خارج از سامانه انجام شود.' : 'درخواست برداشت رد شد و مبلغ طبق گردش‌کار سرور برگشت داده شد.')
      await reloadWallet()
    } catch (cause) {
      console.error('Could not update withdrawal request.', cause)
      setError(messageOf(cause, 'به‌روزرسانی درخواست برداشت انجام نشد.'))
    }
  }

  const createOperator = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    try {
      await apiRequest('/admin/operators', {
        method: 'POST',
        body: JSON.stringify({
          fullName: newOperator.fullName,
          phone: newOperator.phone,
          ...(newOperator.email.trim() ? { email: newOperator.email.trim() } : {}),
        }),
      })
      setNewOperator({ fullName: '', phone: '', email: '' })
      const result = await apiRequest<ApiPageResponse<AdminUser>>('/admin/users?role=OPERATOR&page=1&pageSize=100')
      setAdminUsers(result.items)
      setNotice(newOperator.email.trim()
        ? 'حساب اپراتور ساخته شد؛ او می‌تواند با شمارهٔ همراه یا ایمیل ثبت‌شده و کد تأیید وارد شود.'
        : 'حساب اپراتور ساخته شد؛ ورود او پس از تأیید شمارهٔ تلفن انجام می‌شود.')
      setOperatorDialogOpen(false)
    } catch (cause) {
      console.error('Could not create an operator account.', cause)
      setError(messageOf(cause, 'ساخت حساب اپراتور انجام نشد.'))
    }
  }

  const toggleUserActive = async (user: AdminUser) => {
    setError('')
    try {
      await apiRequest(`/admin/users/${encodeURIComponent(user.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !user.isActive }),
      })
      const result = await apiRequest<ApiPageResponse<AdminUser>>(`/admin/users?role=${user.role}&page=1&pageSize=100`)
      setAdminUsers(result.items)
      setNotice(user.isActive ? 'حساب غیرفعال شد.' : 'حساب فعال شد.')
    } catch (cause) {
      console.error('Could not update account status.', cause)
      setError(messageOf(cause, 'به‌روزرسانی حساب انجام نشد.'))
    }
  }

  const updateOperatorBlocks = async (operator: AdminUser) => {
    const currentlySelected = selectedOperatorIds[`blocks:${operator.id}`]
    const serviceIds = currentlySelected ? currentlySelected.split(',').filter(Boolean) : []
    setError('')
    try {
      await apiRequest(`/admin/operators/${encodeURIComponent(operator.id)}/service-blocks`, {
        method: 'PUT',
        body: JSON.stringify({ serviceIds }),
      })
      setNotice('محدودیت خدمات اپراتور در سرور ذخیره شد.')
    } catch (cause) {
      console.error('Could not update operator service access.', cause)
      setError(messageOf(cause, 'ذخیرهٔ محدودیت خدمات انجام نشد.'))
    }
  }

  const loadOperatorBlocks = async (operator: AdminUser) => {
    setError('')
    try {
      const result = await apiRequest<{ serviceIds: string[] }>(`/admin/operators/${encodeURIComponent(operator.id)}/service-blocks`)
      setSelectedOperatorIds((current) => ({ ...current, [`blocks:${operator.id}`]: result.serviceIds.join(',') }))
    } catch (cause) {
      console.error('Could not load operator service access.', cause)
      setError(messageOf(cause, 'دریافت محدودیت خدمات انجام نشد.'))
    }
  }

  const downloadFile = async (fileId: string, filename: string) => {
    setError('')
    try {
      const blob = await apiRequestBlob(`/files/${encodeURIComponent(fileId)}`)
      downloadBlob(blob, filename)
    } catch (cause) {
      console.error('Could not download an authorized file.', cause)
      setError(messageOf(cause, 'دریافت فایل انجام نشد.'))
    }
  }

  const dashboardName = accountUser.fullName?.trim() || (isAdmin ? 'مدیر' : isOperator ? 'همکار' : 'کاربر')
  const pageDescription = page === 'کیف پول'
    ? isAdmin ? 'موجودی حساب پلتفرم و گردش مالی را یک‌جا بررسی کنید.' : 'موجودی و گردش حساب خودت را یک‌جا مدیریت کن.'
    : page === 'مدیران' ? 'مدیران پنل را تعریف و اطلاعات آن‌ها را مدیریت کنید.'
      : page === 'کاربران' ? 'فهرست اعضا و وضعیت حساب‌های کافی‌نت ایکس.'
        : page === 'اپراتورها' ? 'مدیریت تیم پشتیبانی و اپراتورهای آنلاین.'
          : page === 'گفتگوها' ? 'پیام‌های تازه را بررسی و به گفتگوها پاسخ دهید.'
            : page === 'چت همکاران' ? 'گفتگوی گروهی همکاران و پیام خصوصی اپراتورها با مدیر سایت.'
                : page === 'سفارشات چاپ' ? isAdmin ? 'بررسی سفارش‌های چاپ و تکثیر کاربران.' : 'پیگیری سفارش‌های چاپ و تکثیر ثبت‌شده.'
                  : page === 'سفارشات' ? isAdmin ? 'پیگیری سفارش‌های خدمات ثبت‌شده توسط کاربران.' : 'وضعیت و جزئیات سفارش‌های خود را پیگیری کنید.'
                    : 'خلاصهٔ فعالیت‌ها و اطلاعات حساب شما.'
  const apiRoleLabel = isAdmin ? 'مدیریت' : isOperator ? 'اپراتور' : 'کاربر'
  const isAdminPeoplePage = isAdmin && ['کاربران', 'اپراتورها', 'مدیران'].includes(page)
  const activeOrders = orders.filter((order) => ['SUBMITTED', 'UNDER_REVIEW', 'PROCESSING', 'READY_FOR_DELIVERY'].includes(order.status))
  const completedOrders = orders.filter((order) => order.status === 'COMPLETED')
  const recentOrders = orders.slice(0, 5)
  const normalizedServiceSearch = serviceSearch.trim().toLocaleLowerCase()
  const matchingServiceOffers = catalog.services.filter((service) => {
    if (!normalizedServiceSearch) return true
    const categoryName = catalog.categories.find((category) => category.id === service.categoryId)?.name ?? ''
    return [service.name, service.description ?? '', categoryName]
      .some((value) => value.toLocaleLowerCase().includes(normalizedServiceSearch))
  })
  const chartCounts = chartDays.map((day) => orders.filter((order) => dateKeyInTehran(order.createdAt) === day.key).length)
  const chartMax = Math.max(4, Math.ceil(Math.max(...chartCounts) / 4) * 4)
  const chartPoints = chartCounts.map((count, index) => ({
    x: index * (650 / Math.max(chartCounts.length - 1, 1)),
    y: 170 - (count / chartMax) * 150,
  }))
  const chartLinePath = chartPoints.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x} ${point.y}`).join(' ')
  const chartAreaPath = `${chartLinePath} L650 170 L0 170Z`
  const chartAxisLabels = [chartMax, Math.round(chartMax * 0.75), Math.round(chartMax * 0.5), Math.round(chartMax * 0.25), 0]
  const dashboardMetrics = [
    { title: isAdmin ? 'کل سفارش‌ها' : 'سفارش‌های ثبت‌شده', value: new Intl.NumberFormat('fa-IR').format(orderTotal), unit: 'سفارش', change: 'از سرور', icon: 'receipt' as const, tone: 'purple', note: 'مجموع ثبت‌شده برای این حساب' },
    { title: 'سفارش‌های فعال', value: new Intl.NumberFormat('fa-IR').format(activeOrders.length), unit: 'عدد', change: '۱۰۰ مورد اخیر', icon: 'users' as const, tone: 'mint', note: 'ثبت‌شده، بررسی یا در حال انجام' },
    { title: 'سفارش‌های تکمیل‌شده', value: new Intl.NumberFormat('fa-IR').format(completedOrders.length), unit: 'عدد', change: '۱۰۰ مورد اخیر', icon: 'check' as const, tone: 'orange', note: 'بر اساس سفارش‌های دریافت‌شده' },
    { title: isOperator ? 'گفتگوهای پاسخ‌داده‌شده' : 'موجودی کیف پول', value: isOperator ? new Intl.NumberFormat('fa-IR').format(conversations.length) : wallet ? new Intl.NumberFormat('fa-IR').format(Number(wallet.balanceRial)) : '—', unit: isOperator ? 'گفتگو' : 'ریال', change: wallet ? 'واقعی' : 'در انتظار', icon: isOperator ? 'chat' as const : 'wallet' as const, tone: 'blue', note: isOperator ? 'گفتگوهای ثبت‌شده در حساب' : 'موجودی این حساب از سرور' },
  ]
  const selectedConversationOrder = selectedConversation?.order
    ? orders.find((order) => order.id === selectedConversation.order?.id) ?? selectedConversation.order
    : undefined
  const selectedConversationCustomer = selectedConversation?.participants?.find((participant) => participant.user.role === 'CUSTOMER')?.user
  const canCancelConversationOrder = isCustomer
    && selectedConversation?.type === 'CUSTOMER_SUPPORT'
    && selectedConversation.status !== 'CLOSED'
    && selectedConversationOrder?.type === 'SERVICE'
    && selectedConversationOrder.status === 'PROCESSING'
    && selectedConversationOrder.paymentStatus === 'SUCCEEDED'
    && selectedConversationOrder.paymentMethod !== null
  const canOfferAdditionalService = isOperator
    && selectedConversation?.type === 'CUSTOMER_SUPPORT'
    && selectedConversation.status !== 'CLOSED'
    && selectedConversationOrder?.paymentStatus === 'SUCCEEDED'
    && ['SUBMITTED', 'UNDER_REVIEW', 'PROCESSING', 'READY_FOR_DELIVERY'].includes(selectedConversationOrder.status)

  const renderChatPanel = (className: string) => {
    const otherParticipant = selectedConversation?.type === 'ADMIN_PRIVATE'
      ? selectedConversation.participants?.find((participant) => participant.user.role === (isOperator ? 'ADMIN' : 'OPERATOR'))?.user
      : selectedConversation?.participants?.find((participant) => participant.userId !== accountUser.id)?.user
    const isColleagueConversation = selectedConversation?.type === 'COLLEAGUE'
    const isInternalConversation = isColleagueConversation || selectedConversation?.type === 'ADMIN_PRIVATE'
    const customerConversationActive = isCustomer
      && selectedConversation?.type === 'CUSTOMER_SUPPORT'
      && selectedConversation.status === 'OPEN'
    const canDismissConversation = !customerConversationActive
    const waitingForOperator = isCustomer
      && selectedConversation?.type === 'CUSTOMER_SUPPORT'
      && !selectedConversation.operatorId
    const displayName = waitingForOperator
      ? 'در حال اتصال به اپراتور'
      : selectedConversation?.type === 'ADMIN_PRIVATE'
      ? isOperator ? 'چت مدیریت' : otherParticipant?.fullName || 'اپراتور'
      : otherParticipant?.fullName
      || (isColleagueConversation ? 'گروه همکاران' : selectedConversation?.order?.orderNumber || 'پشتیبانی')
    return (
      <section className={`demo-chat-main ${isInternalConversation ? 'colleague-chat-main' : ''} ${className}`} aria-label="گفتگو">
        {selectedConversation ? <>
          <header className="demo-chat-header">
            <div className="demo-chat-header-person">
              <span className="demo-chat-avatar" aria-hidden="true">{displayName.trim().charAt(0) || '؟'}</span>
              <div><h2>{displayName}</h2><p>{isColleagueConversation
                ? 'گفتگوی داخلی همکاران'
                : selectedConversation.type === 'ADMIN_PRIVATE'
                  ? isOperator ? 'گفتگوی خصوصی با مدیریت' : 'پیام خصوصی با اپراتور'
                  : isOperator ? 'گفتگوی کاربر' : waitingForOperator ? 'در حال برقراری ارتباط' : 'اپراتور خدمات'}</p></div>
            </div>
            {customerConversationActive
              ? <button type="button" className="demo-chat-close" aria-label="خروج از گفتگو" onClick={() => { setCustomerExitError(''); setCustomerExitDialogOpen(true) }}><Icon name="close" size={19} /></button>
              : canDismissConversation && <button type="button" className="demo-chat-close" aria-label="بستن گفتگو" onClick={() => selectConversation('')}><Icon name="close" size={19} /></button>}
          </header>
          {isCustomer && selectedConversation.order && (
            <>
              <div className="demo-chat-mobile-actions readonly">
                <button type="button" aria-expanded={mobileOrderDetailsOpen} aria-controls="api-mobile-order-details" onClick={() => setMobileOrderDetailsOpen((open) => !open)}>
                  {mobileOrderDetailsOpen ? 'بستن جزئیات سفارش' : 'جزئیات سفارش'}
                </button>
              </div>
              {mobileOrderDetailsOpen && (
                <section className="demo-chat-mobile-details" id="api-mobile-order-details" aria-label="جزئیات سفارش">
                  <dl className="demo-sidebar-details">
                    <div><dt>شماره سفارش</dt><dd>{selectedConversation.order.orderNumber}</dd></div>
                    <div><dt>وضعیت سفارش</dt><dd>{orderStatusLabels[selectedConversation.order.status]}</dd></div>
                  </dl>
                </section>
              )}
              {canCancelConversationOrder && selectedConversationOrder && (
                <div className="demo-chat-mobile-actions">
                  <button type="button" className="cancel" onClick={() => { setCancelError(''); setCancelDialogOrder(selectedConversationOrder) }}>انصراف از خدمت</button>
                </div>
              )}
            </>
          )}
          {isOperator && selectedConversation.type === 'CUSTOMER_SUPPORT' && selectedConversation.status !== 'CLOSED' && (
            <div className="demo-chat-mobile-operator-actions">
              <div className="demo-chat-mobile-menu-wrap">
                <button
                  type="button"
                  className="demo-chat-mobile-menu-toggle"
                  aria-expanded={mobileOperatorMenuOpen}
                  aria-controls={mobileOperatorMenuOpen ? 'api-mobile-operator-menu' : undefined}
                  onClick={() => setMobileOperatorMenuOpen((open) => !open)}
                >
                  <Icon name="more" size={17} />
                  منو
                </button>
                {mobileOperatorMenuOpen && <div className="demo-chat-mobile-menu-dropdown" id="api-mobile-operator-menu" role="group" aria-label="اقدامات گفتگو">
                  <button type="button" onClick={() => {
                    setMobileOperatorMenuOpen(false)
                    messageFileInputRef.current?.click()
                  }}><Icon name="paperclip" size={16} />ارسال مدارک مشتری</button>
                  <button type="button" disabled={!canOfferAdditionalService} title={!canOfferAdditionalService ? 'برای این گفتگو امکان افزودن خدمت وجود ندارد' : undefined} onClick={() => {
                    if (!canOfferAdditionalService) return
                    setMobileOperatorMenuOpen(false)
                    setServiceOfferError('')
                    setServiceSearch('')
                    setServicePickerOpen(true)
                  }}><Icon name="plus" size={16} />افزودن خدمت</button>
                  <button type="button" onClick={() => {
                    setMobileOperatorMenuOpen(false)
                    void setConversationStatus(selectedConversation.status === 'DEFERRED' ? 'OPEN' : 'DEFERRED')
                  }}><Icon name="clock" size={16} />{selectedConversation.status === 'DEFERRED' ? 'بازگرداندن به گفتگوی جاری' : 'موکول کردن'}</button>
                </div>}
              </div>
              {selectedConversation.status !== 'DEFERRED' && <button type="button" className="demo-chat-mobile-complete" onClick={() => void setConversationStatus('CLOSED')}>اتمام خدمت و بستن</button>}
            </div>
          )}
          <div className="demo-chat-message-area" aria-live="polite" onClick={(event) => {
            if (!(event.target instanceof Element) || !event.target.closest('.demo-chat-bubble')) setOpenMessageMenuId('')
          }}>
            <div className="demo-chat-day-separator"><span>{selectedConversation.order
              ? 'گفتگوی سفارش'
              : isColleagueConversation
                ? 'گفتگوی داخلی همکاران'
                : selectedConversation.type === 'ADMIN_PRIVATE' ? 'گفتگوی خصوصی با مدیریت' : 'گفتگوی پشتیبانی'}</span></div>
            {messages.length ? messages.map((message) => {
              const isMine = message.senderId === accountUser.id
              const isMenuOpen = openMessageMenuId === message.id
              const bubble = <article
                className={`demo-chat-bubble ${isInternalConversation ? 'colleague-chat-message' : ''} ${isMine ? 'mine' : ''} ${isMenuOpen ? 'menu-open' : ''}`}
                key={message.id}
                aria-label={`پیام ${message.sender.fullName || 'کاربر'}`}
                onClick={isOperator && !isInternalConversation ? () => setOpenMessageMenuId((openId) => openId === message.id ? '' : message.id) : undefined}
              >
                {isOperator && !isInternalConversation && (
                  <button type="button" className="demo-chat-message-menu-trigger" aria-label={`گزینه‌های پیام ${message.sender.fullName || 'کاربر'}`} aria-haspopup="menu" aria-expanded={isMenuOpen} onClick={(event) => {
                    event.stopPropagation()
                    setOpenMessageMenuId((openId) => openId === message.id ? '' : message.id)
                  }}><Icon name="more" size={16} /></button>
                )}
                <strong>{message.sender.fullName || (message.sender.role === 'ADMIN' ? 'مدیر' : message.sender.role === 'OPERATOR' ? 'اپراتور' : 'کاربر')}</strong>
                {message.replyTo && <div className="demo-chat-reply-quote"><strong>پاسخ به {message.replyTo.sender.fullName || 'همکار'}</strong><span>{message.replyTo.body}</span></div>}
                {message.attachments.map((file) => <div className={`api-chat-file-row ${isInternalConversation ? 'colleague-chat-file-row' : ''}`} key={file.id}>
                  <div className={`demo-chat-file ${isInternalConversation ? 'colleague-chat-file' : ''}`}><span><Icon name="receipt" size={19} /></span><div><b>{file.originalName}</b><small>{new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 }).format(file.sizeBytes / 1024)} کیلوبایت · پیوست</small></div></div>
                  <button type="button" className={isInternalConversation ? 'colleague-chat-file-download' : 'api-chat-file-download'} aria-label={`دریافت ${file.originalName}`} title="دریافت فایل" onClick={(event) => {
                    event.stopPropagation()
                    void downloadFile(file.id, file.originalName)
                  }}><Icon name="download" size={17} /></button>
                </div>)}
                {message.body && <p>{message.body}</p>}
                <time dateTime={message.createdAt}>{new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit' }).format(new Date(message.createdAt))}</time>
                {isOperator && !isInternalConversation && isMenuOpen && (
                  <div className="demo-chat-message-menu" role="menu" aria-label="گزینه‌های پیام" onClick={(event) => event.stopPropagation()}>
                    <button type="button" role="menuitem" onClick={() => {
                      setReplyingToMessage(message)
                      setOpenMessageMenuId('')
                    }}>پاسخ</button>
                    {message.body && <button type="button" role="menuitem" onClick={() => {
                      setOpenMessageMenuId('')
                      void copyMessage(message)
                    }}>کپی متن</button>}
                  </div>
                )}
              </article>
              if (!isInternalConversation) return bubble
              return <div className={`colleague-chat-message-row ${isMine ? 'mine' : ''}`} key={message.id}>
                <span className={`colleague-chat-message-avatar ${message.sender.role === 'OPERATOR' ? 'operator' : ''}`} aria-label={message.sender.fullName || 'همکار'}>{message.sender.fullName?.trim().charAt(0) || '؟'}</span>
                {bubble}
              </div>
            }) : <p className="demo-chat-empty">{waitingForOperator
              ? 'پس از اتصال اپراتور، می‌توانید گفتگو را شروع کنید.'
              : `گفتگوی شما با ${displayName} آماده است. برای شروع پیام یا مدرک بفرستید.`}</p>}
          </div>
          {error && <p className="colleague-chat-error" role="alert">{error}</p>}
          {!!selectedConversation.order?.childOrders.length && <section className="demo-chat-service-area" aria-label="خدمات اضافه">
            {selectedConversation.order.childOrders.map((order) => (
              <article className="demo-chat-service-offer" key={order.id}>
                <div>
                  <strong>{order.items.map((item) => item.serviceName).join('، ') || order.orderNumber}</strong>
                  <span>{formatRial(order.totalRial)}</span>
                </div>
                <div className="demo-chat-service-controls">
                  <span className={`demo-chat-service-status ${order.paymentStatus === 'SUCCEEDED' ? 'paid' : order.paymentStatus === 'FAILED' ? 'failed' : 'pending'}`}>
                    {order.paymentStatus === 'SUCCEEDED' ? 'پرداخت شد' : order.paymentStatus === 'FAILED' ? 'پرداخت ناموفق' : 'منتظر پرداخت'}
                  </span>
                  {isCustomer && order.status === 'AWAITING_PAYMENT' && order.paymentStatus === 'PENDING' && selectedConversation.status !== 'CLOSED' && (
                    <button type="button" disabled={Boolean(payingOrderId)} onClick={() => void payAdditionalOrder(order)}>
                      {payingOrderId === order.id ? 'در حال انتقال…' : 'پرداخت خدمت'}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </section>}
          {replyingToMessage && selectedConversation.status !== 'CLOSED' && (
            <div className="demo-chat-composer-context">
              <div><strong>پاسخ به {replyingToMessage.sender.fullName || 'کاربر'}</strong><span>{replyingToMessage.body || replyingToMessage.attachments[0]?.originalName || 'پیوست'}</span></div>
              <button type="button" aria-label="لغو پاسخ" onClick={() => setReplyingToMessage(null)}><Icon name="close" size={16} /></button>
            </div>
          )}
          {customerExitSecondsRemaining !== null && selectedConversation.status === 'OPEN' && (
            <div className={`demo-chat-exit-countdown ${customerExitSecondsRemaining === 0 ? 'expired' : ''}`} role="status" aria-live="off">
              <span className="demo-chat-exit-countdown-icon"><Icon name="clock" size={16} /></span>
              <span className="demo-chat-exit-countdown-copy">
                <strong>{customerExitSecondsRemaining === 0 ? 'مهلت بازگشت کاربر به پایان رسیده است.' : 'کاربر از گفتگو خارج شده است.'}</strong>
                <span>{customerExitSecondsRemaining === 0
                  ? 'گفتگو در حال بسته‌شدن خودکار است.'
                  : 'اگر کاربر تا پایان این مهلت بازنگردد، گفتگو به‌طور خودکار بسته خواهد شد.'}</span>
              </span>
              <span className="demo-chat-exit-countdown-time" aria-label={`زمان باقی‌مانده ${customerExitCountdownLabel}`}>{customerExitCountdownLabel}</span>
            </div>
          )}
          {selectedConversation.status !== 'CLOSED' && <form className="demo-chat-composer" onSubmit={(event) => void sendMessage(event)}>
            <input ref={messageFileInputRef} className="demo-chat-file-input" type="file" multiple aria-label="انتخاب فایل برای ارسال" disabled={waitingForOperator} onChange={(event: ChangeEvent<HTMLInputElement>) => setMessageFiles(Array.from(event.currentTarget.files ?? []))} />
            <button type="button" className="demo-chat-attach" aria-label="افزودن فایل" title="افزودن فایل" disabled={waitingForOperator} onClick={() => messageFileInputRef.current?.click()}><Icon name="paperclip" size={20} /></button>
            <input aria-label="پیام شما" value={messageText} onChange={(event) => setMessageText(event.target.value)} placeholder={waitingForOperator ? 'پس از اتصال اپراتور پیام ارسال کنید' : replyingToMessage ? 'پاسخ خود را بنویس...' : 'پیام بنویس...'} disabled={waitingForOperator} />
            <button className="demo-chat-send" type="submit" disabled={waitingForOperator || (!messageText.trim() && messageFiles.length === 0)} aria-label="ارسال پیام"><Icon name="send" size={18} /></button>
            {messageFiles.length > 0 && <span className="api-chat-files">{messageFiles.map((file) => file.name).join('، ')}</span>}
          </form>}
          {selectedConversation.status === 'CLOSED' && <div className="demo-chat-readonly-notice" role="note">این گفتگو فقط برای نمایش است.</div>}
        </> : <p className="demo-chat-empty">برای دیدن پیام‌ها یک گفتگو را انتخاب کنید.</p>}
        {waitingForOperator && (
          <div className="demo-operator-connection-backdrop" role="dialog" aria-modal="true" aria-labelledby="api-operator-connection-title" aria-live="polite" onMouseDown={(event) => event.stopPropagation()}>
            <section className="demo-operator-connection-notice">
              <span className="demo-operator-connection-icon connecting"><i aria-hidden="true" /></span>
              <h2 id="api-operator-connection-title">در حال اتصال به اپراتور</h2>
              <p>لطفاً تا پاسخ‌گویی اپراتور منتظر بمانید.</p>
            </section>
          </div>
        )}
      </section>
    )
  }

  return (
    <div className="api-workspace" dir="rtl">
      {page === 'داشبورد' ? (
        <div className="welcome-row">
          <div><div className="eyebrow"><span className="eyebrow-dot" />{isAdmin ? 'پنل مدیریت' : isOperator ? 'پنل اپراتور' : 'پنل کاربری'}</div><h1>{dashboardName} عزیز، خوش آمدی 👋</h1><p>{isAdmin ? 'اینجا می‌تونی همه‌چیز رو زیر نظر داشته باشی.' : isOperator ? 'آماده‌ای امروز به چند نفر کمک کنی؟' : 'از اینجا همه‌چیز در دسترس توئه. امروز چطور می‌تونیم کمکت کنیم؟'}</p></div>
          <button className="primary-button" type="button" onClick={() => onNavigate(isAdmin ? 'کاربران' : isOperator ? 'گفتگوها' : 'سفارشات')}><Icon name="plus" size={17} /> {isOperator ? 'مشاهده گفتگوها' : isAdmin ? 'مدیریت کاربران' : 'مشاهده سفارش‌ها'}</button>
        </div>
      ) : !['گفتگوها', 'چت همکاران'].includes(page) && (
        <header className="welcome-row section-welcome">
          <div><div className="eyebrow"><span className="eyebrow-dot" />{page === 'کیف پول' ? page : `پنل ${apiRoleLabel}`}</div><h1>{page === 'کیف پول' ? 'کیف پول و تراکنش‌ها' : page}</h1><p>{pageDescription}</p></div>
          {isAdminPeoplePage && page === 'اپراتورها' && <div className="section-welcome-actions">
            <button className="primary-button" type="button" onClick={() => { setError(''); setOperatorDialogOpen(true) }}><Icon name="plus" size={17} />افزودن اپراتور جدید</button>
          </div>}
        </header>
      )}
      {error && <p ref={errorMessageRef} className="api-workspace-message api-workspace-error" role="alert">{error}</p>}
      {notice && <p className="api-workspace-message api-workspace-success" role="status">{notice}</p>}

      {page === 'داشبورد' && (
        <>
          <section className="metric-grid" aria-label="خلاصهٔ حساب">
            {dashboardMetrics.map((metric) => <ApiMetricCard key={metric.title} {...metric} changeIcon="check" />)}
          </section>

          <div className="main-grid">
            <section className="panel chart-panel">
              <div className="panel-heading">
                <div><h2>{isAdmin ? 'آمار سفارش‌ها' : isOperator ? 'عملکرد گفتگوها' : 'آمار سفارش‌ها'}</h2><p>{isOperator ? 'تعداد سفارش‌های پیگیری‌شده' : 'نگاهی به فعالیت‌های اخیرت'}</p></div>
                <select className="range-select" value={chartRange} onChange={(event) => setChartRange(event.target.value)} aria-label="بازه نمودار">
                  <option>این هفته</option><option>این ماه</option><option>امسال</option>
                </select>
              </div>
              <div className="chart-summary"><strong>{new Intl.NumberFormat('fa-IR').format(chartCounts.reduce((total, count) => total + count, 0))} <small>سفارش</small></strong><span className="chart-trend"><Icon name="check" size={13} /> از سرور</span><span className="summary-caption">بر اساس ۱۰۰ سفارش اخیر</span></div>
              <div className="chart-area">
                <div className="chart-y-labels" aria-hidden="true">{chartAxisLabels.map((label, index) => <span key={index}>{new Intl.NumberFormat('fa-IR').format(label)}</span>)}</div>
                <svg className="chart-svg" viewBox="0 0 650 180" preserveAspectRatio="none" role="img" aria-label="نمودار تعداد سفارش‌های ثبت‌شده در طول هفته">
                  <defs><linearGradient id="apiOrdersChartFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#7058f4" stopOpacity=".19" /><stop offset="100%" stopColor="#7058f4" stopOpacity="0" /></linearGradient></defs>
                  <path className="grid-line" d="M0 10H650M0 50H650M0 90H650M0 130H650M0 170H650" />
                  <path d={chartAreaPath} fill="url(#apiOrdersChartFill)" />
                  <path className="chart-line" d={chartLinePath} />
                  <circle cx={chartPoints[chartPoints.length - 1].x} cy={chartPoints[chartPoints.length - 1].y} r="5" className="chart-point-halo" />
                  <circle cx={chartPoints[chartPoints.length - 1].x} cy={chartPoints[chartPoints.length - 1].y} r="3" className="chart-point" />
                </svg>
              </div>
              <div className="chart-x-labels">{chartDays.map((day) => <span key={day.key}>{day.label}</span>)}</div>
            </section>
            <section className="panel balance-panel">
              <div className="panel-heading"><div><h2>{isAdmin ? 'خلاصه کیف پول' : isOperator ? 'وضعیت امروز' : 'کیف پول من'}</h2><p>{isAdmin ? 'موجودی حساب پلتفرم' : isOperator ? 'گزارش فعالیت روزانه' : 'موجودی قابل استفاده'}</p></div><button className="more-button" type="button" aria-label="گزینه‌های بیشتر" onClick={() => onNavigate('کیف پول')}><Icon name="more" /></button></div>
              <div className="balance-card">
                <div className="balance-top"><span>{isOperator ? 'گفتگوهای ثبت‌شده' : 'موجودی فعلی'}</span><span className="balance-card-icon"><Icon name={isOperator ? 'chat' : 'wallet'} size={18} /></span></div>
                <div className="balance-amount">{isOperator ? new Intl.NumberFormat('fa-IR').format(conversations.length) : wallet ? new Intl.NumberFormat('fa-IR').format(Number(wallet.balanceRial)) : '—'} <small>{isOperator ? 'گفتگو' : 'ریال'}</small></div>
                <div className="balance-footer"><span><i />{isOperator ? 'گفتگوهای دریافت‌شده از سرور' : 'به‌روز در همین لحظه'}</span><Icon name="arrow" size={15} /></div>
              </div>
              <div className="balance-actions">
                <button type="button" onClick={() => onNavigate(isOperator ? 'گفتگوها' : 'کیف پول')}><span><Icon name={isOperator ? 'chat' : 'plus'} size={17} /></span>{isOperator ? 'مشاهده گفتگوها' : 'افزایش موجودی'}</button>
                {!isOperator && <button type="button" onClick={() => onNavigate('کیف پول')}><span className="outline-icon"><Icon name="receipt" size={17} /></span>تاریخچه تراکنش‌ها</button>}
              </div>
              <div className="balance-note"><span className="note-icon"><Icon name="sparkle" size={16} /></span><span>{isOperator ? 'گفتگوهای همکاران از سرور دریافت می‌شوند.' : 'با هر سفارش، تجربه‌ای تازه بساز.'}</span></div>
            </section>
          </div>

          <section className="panel orders-panel">
            <div className="panel-heading orders-heading">
              <div><h2>{isOperator ? 'گفتگوهای اخیر' : 'آخرین سفارش‌ها'}</h2><p>{isOperator ? 'سفارش‌هایی که اخیراً پیگیری کردی' : 'آخرین فعالیت‌های ثبت‌شده در حساب تو'}</p></div>
              <button className="text-button" type="button" onClick={() => onNavigate(isOperator ? 'گفتگوها' : 'سفارشات')}>مشاهده همه <Icon name="arrow" size={15} /></button>
            </div>
            {recentOrders.length ? <div className="table-scroll">
              <table>
                <thead><tr><th>{isOperator ? 'مشتری' : 'عنوان سفارش'}</th><th>کد سفارش</th><th>تاریخ ثبت</th><th>مبلغ</th><th>وضعیت</th><th /></tr></thead>
                <tbody>{recentOrders.map((order) => {
                  const statusTone = order.status === 'COMPLETED' ? 'complete' : order.status === 'CANCELLED' ? 'cancelled' : 'in-progress'
                  return <tr key={order.id}>
                    <td><div className="service-cell"><span className={`service-icon ${statusTone === 'complete' ? 'mint' : 'purple'}`}><Icon name="grid" size={17} /></span><strong>{isOperator ? order.customer?.fullName || 'مشتری' : order.items.map((item) => item.serviceName).join('، ') || (order.type === 'PRINT' ? 'سفارش چاپ' : 'سفارش خدمات')}<small>{isOperator ? order.items.map((item) => item.serviceName).join('، ') : order.type === 'PRINT' ? 'چاپ و تکثیر' : 'خدمات کافی‌نت ایکس'}</small></strong></div></td>
                    <td className="order-id">{order.orderNumber}</td><td>{formatDate(order.createdAt)}</td><td className="amount-cell">{new Intl.NumberFormat('fa-IR').format(Number(order.totalRial))} <small>ریال</small></td>
                    <td><span className={`status-pill ${statusTone}`}><i />{orderStatusLabels[order.status]}</span></td>
                    <td><button className="row-more" type="button" aria-label={`نمایش سفارش ${order.orderNumber}`} onClick={() => onNavigate(isOperator ? 'گفتگوها' : 'سفارشات')}><Icon name="more" size={18} /></button></td>
                  </tr>
                }
                )}</tbody>
              </table>
            </div> : <div className="downloads-empty"><span className="downloads-empty-icon"><Icon name="receipt" size={24} /></span><h3>هنوز سفارشی ثبت نکرده‌ای</h3><p>پس از ثبت سفارش، فعالیت‌های حساب در این بخش نمایش داده می‌شوند.</p></div>}
          </section>
        </>
      )}

      {(page === 'سفارشات' || page === 'سفارشات چاپ') && (
        <>
          <section className="panel orders-panel panel-list">
            <div className="panel-heading">
              <div>
                <h2>{page === 'سفارشات چاپ' ? 'سفارشات چاپ' : isAdmin ? 'سفارشات خدمات کاربران' : 'سفارش‌های من'}</h2>
                <p>{new Intl.NumberFormat('fa-IR').format(matchingOrders.length)} سفارش برای نمایش</p>
              </div>
            </div>
            {matchingOrders.length === 0 ? (
              <div className="downloads-empty">
                <span className="downloads-empty-icon"><Icon name={page === 'سفارشات چاپ' ? 'printer' : 'receipt'} size={24} /></span>
                <h3>{visibleOrders.length === 0 ? page === 'سفارشات چاپ' ? 'هنوز سفارش چاپی برای نمایش وجود ندارد' : 'هنوز سفارشی ثبت نکرده‌ای' : 'سفارشی با این جست‌وجو پیدا نشد'}</h3>
                <p>{visibleOrders.length === 0 ? page === 'سفارشات چاپ' ? 'سفارش‌های چاپ و تکثیر ثبت‌شده در این بخش نمایش داده می‌شوند.' : 'پس از ثبت سفارش، سفارش‌هایت اینجا نمایش داده می‌شوند.' : 'عبارت جست‌وجو را تغییر بده و دوباره تلاش کن.'}</p>
              </div>
            ) : page === 'سفارشات چاپ' ? (
              <div className="table-scroll">
                <table>
                  <thead><tr><th>{isCustomer ? 'شماره سفارش' : 'نام کاربر'}</th><th>کد سفارش</th><th>تاریخ و ساعت ثبت</th><th>وضعیت</th><th>عملیات</th></tr></thead>
                  <tbody>{matchingOrders.map((order, index) => (
                    <tr key={order.id}>
                      <td>{isCustomer ? new Intl.NumberFormat('fa-IR').format(matchingOrders.length - index) : order.customer?.fullName || order.customer?.phone || '—'}</td>
                      <td className="order-id">{order.orderNumber}</td>
                      <td>{formatDate(order.createdAt)}</td>
                      <td><span className={`status-pill ${order.status === 'COMPLETED' ? 'complete' : 'in-progress'}`}><i />{orderStatusLabels[order.status]}</span></td>
                      <td>{!isCustomer && <div className="dashboard-order-actions">
                        <button type="button" className="row-more" aria-label={`عملیات سفارش ${order.orderNumber}`} aria-haspopup="menu" aria-expanded={openOrderMenuId === order.id} onClick={() => setOpenOrderMenuId((current) => current === order.id ? '' : order.id)}><Icon name="more" size={18} /></button>
                        {openOrderMenuId === order.id && <div className="dashboard-order-menu" role="menu"><button type="button" role="menuitem" onClick={() => { setOpenOrderMenuId(''); setSelectedOrderDetails(order) }}><Icon name="receipt" size={15} />جزئیات بیشتر</button></div>}
                      </div>}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            ) : isAdmin ? (
              <div className="table-scroll">
                <table>
                  <thead><tr><th>کاربر</th><th>خدمات سفارش</th><th>کد سفارش</th><th>تاریخ ثبت</th><th>مبلغ کل</th><th>وضعیت</th><th>عملیات</th></tr></thead>
                  <tbody>{matchingOrders.map((order) => {
                    const statusTone = order.status === 'COMPLETED' ? 'complete' : order.status === 'CANCELLED' ? 'cancelled' : 'in-progress'
                    return <tr key={order.id}>
                      <td>{order.customer?.fullName || order.customer?.phone || '—'}</td>
                      <td>{order.items.map((item) => `${item.serviceName} × ${new Intl.NumberFormat('fa-IR').format(item.quantity)}`).join('، ')}</td>
                      <td className="order-id">{order.orderNumber}</td>
                      <td>{formatDate(order.createdAt)}</td>
                      <td className="amount-cell">{new Intl.NumberFormat('fa-IR').format(Number(order.totalRial))} ریال</td>
                      <td><span className={`status-pill ${statusTone}`}><i />{orderStatusLabels[order.status]}</span></td>
                      <td><div className="dashboard-order-actions">
                        <button type="button" className="row-more" aria-label={`عملیات سفارش ${order.orderNumber}`} aria-haspopup="menu" aria-expanded={openOrderMenuId === order.id} onClick={() => setOpenOrderMenuId((current) => current === order.id ? '' : order.id)}><Icon name="more" size={18} /></button>
                        {openOrderMenuId === order.id && <div className="dashboard-order-menu" role="menu"><button type="button" role="menuitem" onClick={() => { setOpenOrderMenuId(''); setSelectedOrderDetails(order) }}><Icon name="receipt" size={15} />جزئیات</button></div>}
                      </div></td>
                    </tr>
                  })}</tbody>
                </table>
              </div>
            ) : (
              <div className="table-scroll">
                <table>
                  <thead><tr><th>خدمات سفارش</th><th>شماره سفارش</th><th>تاریخ ثبت</th><th>مبلغ کل</th><th>وضعیت</th><th>عملیات</th></tr></thead>
                  <tbody>{matchingOrders.map((order) => {
                    const statusTone = order.status === 'COMPLETED' ? 'complete' : order.status === 'CANCELLED' ? 'cancelled' : 'in-progress'
                    const serviceNames = order.items.map((item) => `${item.serviceName} × ${new Intl.NumberFormat('fa-IR').format(item.quantity)}`).join('، ') || (order.type === 'PRINT' ? 'چاپ و تکثیر' : 'سفارش خدمات')
                    return <tr key={order.id}>
                      <td><div className="service-cell"><span className="service-icon purple"><Icon name="receipt" size={15} /></span><strong>{serviceNames}<small>{order.operator?.fullName ? `اپراتور: ${order.operator.fullName}` : 'کافی‌نت ایکس'}</small></strong></div></td>
                      <td>{isCustomer ? <span className="order-id">{order.orderNumber}</span> : <button type="button" className="order-id api-order-number-button" onClick={() => setSelectedOrderDetails(order)}>{order.orderNumber}</button>}</td>
                      <td>{formatDate(order.createdAt)}</td>
                      <td className="amount-cell">{new Intl.NumberFormat('fa-IR').format(Number(order.totalRial))} ریال</td>
                      <td><span className={`status-pill ${statusTone}`}><i />{orderStatusLabels[order.status]}</span></td>
                      <td><div className="dashboard-order-actions">
                        {isCustomer && order.status === 'AWAITING_PAYMENT' && order.paymentMethod === 'CARD' && <button type="button" className="primary-button" disabled={Boolean(payingOrderId)} onClick={() => void payPendingOrder(order)}>{payingOrderId === order.id ? 'در حال انتقال…' : 'ادامهٔ پرداخت'}</button>}
                        {isCustomer && ['AWAITING_PAYMENT', 'SUBMITTED', 'UNDER_REVIEW'].includes(order.status) && <button type="button" className="wallet-withdrawal-reject" onClick={() => void cancelOrder(order)}>لغو سفارش</button>}
                        <button type="button" className="wallet-history-link" onClick={() => setSelectedOrderDetails(order)}>جزئیات</button>
                      </div></td>
                    </tr>
                  })}</tbody>
                </table>
              </div>
            )}
          </section>
          {selectedOrderDetails && (
            <div className="public-service-details-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedOrderDetails(null) }}>
              <section className="public-service-details-dialog dashboard-order-details-dialog" role="dialog" aria-modal="true" aria-labelledby="api-order-details-title">
                <div className="public-service-details-heading">
                  <div><span className="service-category-label">سفارش {selectedOrderDetails.orderNumber}</span><h2 id="api-order-details-title">جزئیات سفارش</h2></div>
                  <button type="button" className="close-category-dialog" aria-label="بستن جزئیات سفارش" onClick={() => setSelectedOrderDetails(null)}><Icon name="close" size={18} /></button>
                </div>
                <dl className="dashboard-order-details-list">
                  <div><dt>کد سفارش</dt><dd>{selectedOrderDetails.orderNumber}</dd></div>
                  {selectedOrderDetails.customer && <div><dt>نام کاربر</dt><dd>{selectedOrderDetails.customer.fullName || selectedOrderDetails.customer.phone || '—'}</dd></div>}
                  <div><dt>اپراتور مسئول</dt><dd>{selectedOrderDetails.operator?.fullName || 'تعیین نشده'}</dd></div>
                  <div><dt>خدمات</dt><dd>{selectedOrderDetails.items.map((item) => `${item.serviceName} × ${new Intl.NumberFormat('fa-IR').format(item.quantity)}`).join('، ')}</dd></div>
                  <div><dt>تاریخ و ساعت ثبت</dt><dd>{formatDate(selectedOrderDetails.createdAt)}</dd></div>
                  <div><dt>مبلغ کل</dt><dd>{formatRial(selectedOrderDetails.totalRial)}</dd></div>
                  <div><dt>وضعیت</dt><dd><span className={`status-pill ${selectedOrderDetails.status === 'COMPLETED' ? 'complete' : selectedOrderDetails.status === 'CANCELLED' ? 'cancelled' : 'in-progress'}`}><i />{orderStatusLabels[selectedOrderDetails.status]}</span></dd></div>
                  {selectedOrderDetails.printDetails?.notes && <div><dt>توضیحات چاپ</dt><dd>{selectedOrderDetails.printDetails.notes}</dd></div>}
                </dl>
                {selectedOrderDetails.printDetails?.files.map((file) => isCustomer
                  ? <p key={file.id} className="dashboard-order-file-name">{file.originalName}</p>
                  : <button key={file.id} type="button" className="wallet-history-link" onClick={() => void downloadFile(file.id, file.originalName)}><Icon name="download" size={15} />دریافت {file.originalName}</button>)}
                {(isAdmin || isOperator) && (statusTransitions[selectedOrderDetails.status]?.length ?? 0) > 0 && <div className="api-order-detail-actions">
                  <label className="settings-field"><span>وضعیت سفارش</span><select aria-label={`وضعیت جدید سفارش ${selectedOrderDetails.orderNumber}`} value={selectedStatus(selectedOrderDetails)} onChange={(event) => setSelectedOrderStatuses((current) => ({ ...current, [selectedOrderDetails.id]: event.target.value as ApiOrderStatus }))}><option value={selectedOrderDetails.status}>{orderStatusLabels[selectedOrderDetails.status]}</option>{statusTransitions[selectedOrderDetails.status]?.map((status) => <option key={status} value={status}>{orderStatusLabels[status]}</option>)}</select></label>
                  {selectedStatus(selectedOrderDetails) === 'CANCELLED' && selectedOrderDetails.paymentMethod === 'CARD' && selectedOrderDetails.paymentStatus === 'SUCCEEDED' && isAdmin && <label className="settings-field"><span>شناسه مرجع بازپرداخت</span><input value={refundReferences[selectedOrderDetails.id] ?? ''} onChange={(event) => setRefundReferences((current) => ({ ...current, [selectedOrderDetails.id]: event.target.value }))} /></label>}
                  <button className="primary-button" type="button" onClick={() => void performOrderStatus(selectedOrderDetails)}>ذخیره وضعیت</button>
                </div>}
                {isAdmin && <div className="api-order-detail-actions">
                  <label className="settings-field"><span>اپراتور مسئول</span><select aria-label={`اپراتور سفارش ${selectedOrderDetails.orderNumber}`} value={selectedOperatorIds[selectedOrderDetails.id] ?? selectedOrderDetails.operatorId ?? ''} onChange={(event) => setSelectedOperatorIds((current) => ({ ...current, [selectedOrderDetails.id]: event.target.value }))}><option value="">بدون اپراتور</option>{operators.map((operator) => <option key={operator.id} value={operator.id}>{operator.fullName || operator.id}</option>)}</select></label>
                  <button className="primary-button" type="button" onClick={() => void assignOperator(selectedOrderDetails.id)}>تخصیص</button>
                </div>}
              </section>
            </div>
          )}
        </>
      )}

      {page === 'کیف پول' && (
        <>
          <div className="wallet-view">
            <section className="wallet-highlight">
              <div className="wallet-card-top">
                <div className="wallet-card-brand"><span className="wallet-art"><Icon name="wallet" size={20} /></span><div><span>{isAdmin ? 'حساب مدیریت' : 'حساب کاربری'}</span><strong>کیف پول</strong></div></div>
                <span className="wallet-card-status"><i />فعال</span>
              </div>
              <div className="wallet-balance-copy">
                <span>{isAdmin ? 'موجودی حساب پلتفرم' : 'موجودی قابل استفاده'}</span>
                <strong>{wallet ? new Intl.NumberFormat('fa-IR').format(Number(wallet.balanceRial)) : '—'} <small>ریال</small></strong>
              </div>
              <div className="wallet-card-footer"><span><Icon name="check" size={14} />{isAdmin ? 'موجودی حساب پلتفرم' : 'قابل استفاده برای سفارش‌های شما'}</span><span>کافی‌نت ایکس</span></div>
            </section>
            <aside className="panel wallet-actions-card" aria-label="عملیات کیف پول">
              <div className="wallet-actions-heading"><span className="wallet-actions-icon"><Icon name="plus" size={18} /></span><div><h2>مدیریت موجودی</h2><p>{isAdmin ? 'موجودی و تراکنش‌های حساب پلتفرم را مدیریت کنید.' : 'اعتبار کیف پولت را برای سفارش‌ها مدیریت کن.'}</p></div></div>
              <div className="wallet-action-buttons">
                {isCustomer && <button type="button" className="primary-button wallet-topup-button" onClick={() => { setError(''); setWalletDialog('topup') }}><Icon name="plus" size={16} />افزایش موجودی</button>}
                {isCustomer && <button type="button" className="wallet-history-link" onClick={() => { setError(''); setWalletDialog('withdrawal') }}><Icon name="minus" size={16} />برداشت موجودی</button>}
                {isAdmin && <button type="button" className="wallet-withdrawal-requests-button" onClick={() => setShowWithdrawalRequests((current) => !current)}>درخواست‌های برداشت{withdrawals.filter((withdrawal) => withdrawal.status === 'PENDING').length > 0 && <span className="wallet-request-alert" aria-label="درخواست‌های در انتظار">!</span>}</button>}
                {isAdmin && <button type="button" className="wallet-history-link" onClick={() => document.getElementById('wallet-transactions')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}><Icon name="receipt" size={16} />مشاهدهٔ تاریخچه تراکنش‌ها</button>}
              </div>
              {isCustomer && <WalletAccountsManager key={accountUser.id} role="user" storageKey={`xcafinet-wallet-bank-accounts-user-${accountUser.id}`} />}
              {isAdmin && <p className="wallet-operation-notice">{new Intl.NumberFormat('fa-IR').format(withdrawals.filter((withdrawal) => withdrawal.status === 'PENDING').length)} درخواست در انتظار بررسی</p>}
            </aside>
          </div>
          {isAdmin && showWithdrawalRequests && <section className="wallet-withdrawal-requests" aria-label="درخواست‌های برداشت">
            {withdrawals.length ? withdrawals.map((withdrawal) => (
              <article className="wallet-withdrawal-request" key={withdrawal.id}>
                <div className="wallet-withdrawal-request-details">
                  <strong>{withdrawal.user?.fullName || withdrawal.user?.phone || 'کاربر'}</strong>
                  <span>{withdrawal.bankName} · {withdrawal.accountName}</span>
                  <span className="wallet-withdrawal-card-number" dir="ltr">{withdrawal.cardNumber}</span>
                  <span>{formatRial(withdrawal.amountRial)}</span>
                  <time dateTime={withdrawal.createdAt}>{formatDate(withdrawal.createdAt)}</time>
                  <span className={`wallet-withdrawal-status ${withdrawal.status.toLowerCase()}`}>{withdrawal.status === 'PENDING' ? 'در انتظار بررسی' : withdrawal.status === 'APPROVED' ? 'تأیید شده' : 'رد شده'}</span>
                </div>
                {withdrawal.status === 'PENDING' && <div className="wallet-withdrawal-actions">
                  <input aria-label={`دلیل رد درخواست ${withdrawal.id}`} placeholder="دلیل رد (اختیاری)" value={rejectionReasons[withdrawal.id] ?? ''} onChange={(event) => setRejectionReasons((current) => ({ ...current, [withdrawal.id]: event.target.value }))} />
                  <button type="button" className="wallet-withdrawal-approve" onClick={() => void updateWithdrawal(withdrawal, 'APPROVED')}>تأیید پس از انتقال</button>
                  <button type="button" className="wallet-withdrawal-reject" onClick={() => void updateWithdrawal(withdrawal, 'REJECTED')}>رد درخواست</button>
                </div>}
              </article>
            )) : <p className="wallet-withdrawal-empty">درخواستی برای برداشت ثبت نشده است.</p>}
          </section>}
          <section className="panel wallet-transaction" id="wallet-transactions" aria-labelledby="wallet-transactions-heading">
            <div className="wallet-transaction-header">
              <div><h2 id="wallet-transactions-heading">گردش کیف پول</h2><p>{isAdmin ? 'تراکنش‌های ثبت‌شده و وضعیت درخواست‌ها' : 'پرداخت‌های ثبت‌شده و وضعیت سفارش‌ها'}</p></div>
              <div className="wallet-transaction-header-actions">
                {isAdmin && <button type="button" className="wallet-withdrawal-requests-button" onClick={() => setShowWithdrawalRequests((current) => !current)}>درخواست‌های برداشت{withdrawals.some((withdrawal) => withdrawal.status === 'PENDING') && <span className="wallet-request-alert" aria-label="درخواست‌های در انتظار">!</span>}</button>}
                <span className="wallet-transaction-count"><Icon name="receipt" size={15} />{new Intl.NumberFormat('fa-IR').format(transactions.length + withdrawals.length)} تراکنش</span>
              </div>
            </div>
            <div className="wallet-transaction-columns" aria-hidden="true"><span>شرح تراکنش</span><span>تاریخ</span><span>وضعیت</span><span>مبلغ</span></div>
            <div className="wallet-transaction-list">
              {transactions.length ? transactions.map((transaction) => {
              const isRefund = transaction.type === 'REFUND'
              const isDebit = transaction.type === 'WITHDRAWAL' || Number(transaction.amountRial) < 0
              return <article className="wallet-transaction-row" key={transaction.id}>
                <div className="wallet-transaction-service"><span className={`wallet-transaction-icon ${isRefund ? 'green' : isDebit ? 'blue' : 'purple'}`}><Icon name={isDebit ? 'minus' : isRefund ? 'check' : 'receipt'} size={17} /></span><div><strong>{transaction.description}</strong><small>موجودی پس از تراکنش: {formatRial(transaction.balanceAfterRial)}</small></div></div>
                <time className="wallet-transaction-date" dateTime={transaction.createdAt}>{formatDate(transaction.createdAt)}</time>
                <span className="wallet-transaction-status complete"><i />ثبت‌شده</span>
                <div className="wallet-transaction-amount" dir="ltr"><strong>{isDebit ? '− ' : '+ '}{new Intl.NumberFormat('fa-IR').format(Math.abs(Number(transaction.amountRial)))}</strong><small>{transaction.type === 'DEPOSIT' ? 'شارژ' : transaction.type === 'WITHDRAWAL' ? 'برداشت' : transaction.type === 'REFUND' ? 'بازپرداخت' : transaction.type === 'ADJUSTMENT' ? 'اصلاح موجودی' : 'تراکنش'}</small></div>
              </article>
              }) : <p className="wallet-withdrawal-empty">تراکنشی برای نمایش وجود ندارد.</p>}
              {isCustomer && withdrawals.map((withdrawal) => (
                <article className="wallet-transaction-row wallet-withdrawal-history-row" key={withdrawal.id}>
                  <div className="wallet-transaction-service"><span className="wallet-transaction-icon purple"><Icon name="minus" size={17} /></span><div><strong>درخواست برداشت</strong><small>{withdrawal.bankName} · {withdrawal.cardNumber}</small></div></div>
                  <time className="wallet-transaction-date" dateTime={withdrawal.createdAt}>{formatDate(withdrawal.createdAt)}</time>
                  <span className={`wallet-transaction-status ${withdrawal.status === 'APPROVED' ? 'complete' : withdrawal.status === 'REJECTED' ? 'rejected' : 'in-progress'}`}><i />{withdrawal.status === 'PENDING' ? 'در انتظار بررسی' : withdrawal.status === 'APPROVED' ? 'تأیید شده' : 'رد شده'}</span>
                  <div className="wallet-transaction-amount" dir="ltr"><strong>{withdrawal.status === 'APPROVED' ? '− ' : ''}{new Intl.NumberFormat('fa-IR').format(Number(withdrawal.amountRial))}</strong><small>ریال</small></div>
                </article>
              ))}
            </div>
          </section>
          {walletDialog && isCustomer && <div className="wallet-account-dialog-backdrop" onMouseDown={(event) => {
            if (event.target === event.currentTarget) setWalletDialog(null)
          }}>
            <section className="wallet-account-dialog wallet-operation-dialog" role="dialog" aria-modal="true" aria-labelledby="api-wallet-dialog-title">
              <header className="wallet-account-dialog-header">
                <div><span className="wallet-account-dialog-kicker">کیف پول کاربری</span><h2 id="api-wallet-dialog-title">{walletDialog === 'topup' ? 'افزایش موجودی' : 'درخواست برداشت موجودی'}</h2><p>{walletDialog === 'topup' ? 'پرداخت از مسیر امن درگاه انجام می‌شود.' : 'درخواست برای بررسی مدیر ثبت می‌شود.'}</p></div>
                <button type="button" className="wallet-account-dialog-close" aria-label="بستن" onClick={() => setWalletDialog(null)}><Icon name="close" size={18} /></button>
              </header>
              <form className="wallet-operation-form" onSubmit={(event) => void (walletDialog === 'topup' ? topUpWallet(event) : requestWithdrawal(event))}>
                <label className="wallet-operation-field">مبلغ (ریال)<input inputMode="numeric" value={walletDialog === 'topup' ? topUpAmount : withdrawalForm.amount} onChange={(event) => walletDialog === 'topup' ? setTopUpAmount(event.target.value) : setWithdrawalForm((current) => ({ ...current, amount: event.target.value }))} required /></label>
                {walletDialog === 'topup' ? <p className="wallet-topup-limits">حداقل مبلغ شارژ ۱۰٬۰۰۰ ریال است. بعد از ساخت درخواست، به درگاه پرداخت هدایت می‌شوید.</p> : <>
                  <label className="wallet-operation-field">نام بانک<input value={withdrawalForm.bankName} onChange={(event) => setWithdrawalForm((current) => ({ ...current, bankName: event.target.value }))} required /></label>
                  <label className="wallet-operation-field">نام صاحب حساب<input value={withdrawalForm.accountName} onChange={(event) => setWithdrawalForm((current) => ({ ...current, accountName: event.target.value }))} required /></label>
                  <label className="wallet-operation-field">شماره کارت<input inputMode="numeric" autoComplete="cc-number" value={withdrawalForm.cardNumber} onChange={(event) => setWithdrawalForm((current) => ({ ...current, cardNumber: event.target.value }))} required /></label>
                  <p className="wallet-withdrawal-processing-note">اطلاعات مقصد فقط برای بررسی این درخواست به سرور ارسال می‌شود.</p>
                </>}
                {error && <p className="wallet-operation-error" role="alert">{error}</p>}
                <div className="wallet-operation-actions"><button type="button" className="wallet-withdrawal-reject" onClick={() => setWalletDialog(null)}>انصراف</button><button type="submit" className="primary-button wallet-topup-button">{walletDialog === 'topup' ? 'ادامه به درگاه پرداخت' : 'ثبت درخواست برداشت'}</button></div>
              </form>
            </section>
          </div>}
        </>
      )}

      {(page === 'گفتگوها' || page === 'چت همکاران') && (
        page === 'چت همکاران' ? (
          <div className="colleague-chat-layout">
            <aside className="panel colleague-chat-list">
              <header className="colleague-chat-list-header"><h2>گفتگوهای داخلی</h2><button type="button" className="wallet-history-link" onClick={() => void reloadConversations()}>تازه‌سازی</button></header>
              {conversationEntries.map((conversation) => {
                const participant = conversation.type === 'ADMIN_PRIVATE'
                  ? conversation.participants?.find((item) => item.user.role === (isOperator ? 'ADMIN' : 'OPERATOR'))?.user
                  : conversation.participants?.find((item) => item.userId !== accountUser.id)?.user
                const title = conversation.type === 'ADMIN_PRIVATE'
                  ? isOperator ? 'چت مدیریت' : participant?.fullName || 'اپراتور'
                  : conversation.type === 'COLLEAGUE' ? 'گروه همکاران'
                    : participant?.fullName || conversation.order?.orderNumber || 'گفتگوی پشتیبانی'
                return <button type="button" key={`${conversation.id}-${conversation.isQueue ? 'queue' : 'joined'}`} className={`colleague-chat-room ${selectedConversationId === conversation.id ? 'active' : ''}`} onClick={() => conversation.isQueue ? void joinConversation(conversation.id) : isCustomer ? void openCustomerConversation(conversation) : selectConversation(conversation.id)}>
                  <span className={`colleague-chat-room-avatar ${conversation.type === 'ADMIN_PRIVATE' ? 'manager' : ''}`}><Icon name={conversation.type === 'ADMIN_PRIVATE' ? 'support' : conversation.type === 'CUSTOMER_SUPPORT' ? 'support' : 'users'} size={19} /></span><span className="colleague-chat-room-copy"><strong>{title}</strong><small>{conversation.messages?.[0]?.body || (conversation.type === 'ADMIN_PRIVATE' ? 'پیام خصوصی با مدیریت' : 'هنوز پیامی ارسال نشده')}</small></span><time>{conversation.type === 'COLLEAGUE' || conversation.type === 'ADMIN_PRIVATE' ? 'ثابت' : conversation.status === 'OPEN' ? 'باز' : conversation.status === 'DEFERRED' ? 'تعویق' : 'بسته'}</time>
                </button>
              })}
              {!conversationEntries.length && <p className="demo-chat-empty">گفتگویی برای نمایش وجود ندارد.</p>}
            </aside>
            {renderChatPanel('')}
          </div>
        ) : (
          <div className={`demo-conversation-page ${isOperator ? 'operator-conversation-page' : ''}`}>
            {isOperator && <aside className="panel operator-conversation-sidebar" aria-label="دسته‌بندی گفتگوها">
              <h2>گفتگوها</h2><nav aria-label="وضعیت گفتگوها">
                {([
                  { status: 'OPEN', label: 'گفتگوهای جاری' },
                  { status: 'DEFERRED', label: 'گفتگوهای موکول‌شده' },
                  { status: 'CLOSED', label: 'گفتگوهای بسته‌شده' },
                ] as const).map(({ status, label }) => <button type="button" key={status} className={conversationFilter === status ? 'active' : ''} aria-pressed={conversationFilter === status} onClick={() => setConversationFilter(status)}><span>{label}</span><small>{new Intl.NumberFormat('fa-IR').format(conversations.filter((conversation) => conversation.status === status && conversation.type === 'CUSTOMER_SUPPORT').length)}</small></button>)}
              </nav>
            </aside>}
            <section className="panel demo-conversation-list">
              {isCustomer && <form className="api-chat-start-form" onSubmit={(event) => { event.preventDefault(); void createConversation() }}>
                <label className="settings-field"><span>گفتگو دربارهٔ سفارش (اختیاری)</span><select value={selectedOrderForChat} onChange={(event) => setSelectedOrderForChat(event.target.value)}><option value="">پشتیبانی عمومی</option>{orders.map((order) => <option key={order.id} value={order.id}>{order.orderNumber}</option>)}</select></label>
                <button type="submit" className="primary-button">گفتگوی جدید</button>
              </form>}
              <header className="colleague-chat-list-header"><h2>گفتگوها</h2><button type="button" className="wallet-history-link" onClick={() => void reloadConversations()}>تازه‌سازی</button></header>
              {conversationEntries.length ? <div className="demo-conversation-rows">
                {conversationEntries.map((conversation) => {
                  const participant = conversation.participants?.find((item) => item.userId !== accountUser.id)?.user
                  const title = participant?.fullName || conversation.order?.orderNumber || (isAdmin ? 'گفتگوی پشتیبانی' : 'پشتیبانی')
                  return <button type="button" key={`${conversation.id}-${conversation.isQueue ? 'queue' : 'joined'}`} className="demo-conversation-row" onClick={() => conversation.isQueue ? void joinConversation(conversation.id) : isCustomer ? void openCustomerConversation(conversation) : selectConversation(conversation.id)}>
                    <span className="demo-conversation-copy"><strong>{title}</strong><span>{conversation.messages?.[0]?.body || 'هنوز پیامی ارسال نشده'}</span><small>{conversation.status === 'OPEN' ? 'باز' : conversation.status === 'DEFERRED' ? 'گفتگو موکول شده' : 'گفتگو بسته شده'}</small>{conversation.isQueue && <small className="demo-operator-connecting-label">پیوستن به گفتگو</small>}</span><Icon name="arrow" size={16} />
                  </button>
                })}
              </div> : <div className="downloads-empty"><span className="downloads-empty-icon"><Icon name="chat" size={24} /></span><h3>{normalizedSearch ? 'گفتگویی پیدا نشد' : 'هنوز گفتگویی نداری'}</h3><p>{normalizedSearch ? 'عبارت جست‌وجو را تغییر بده.' : 'گفتگوهای پشتیبانی ثبت‌شده اینجا نمایش داده می‌شوند.'}</p></div>}
            </section>
            {selectedConversation && <div className="demo-chat-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && (!isCustomer || selectedConversation.status !== 'OPEN' || selectedConversation.type !== 'CUSTOMER_SUPPORT')) selectConversation('') }}>
              <section ref={chatDialogRef} tabIndex={-1} className={`demo-chat-dialog ${isOperator ? 'operator-chat-layout' : 'user-chat-layout'}`} role="dialog" aria-modal="true" aria-label="گفتگوی پشتیبانی" onMouseDown={(event) => event.stopPropagation()}>
                <aside className="demo-chat-sidebar">
                  {isOperator && <header className="demo-sidebar-header">امکانات و جزئیات</header>}
                  {isOperator && selectedConversation.type === 'CUSTOMER_SUPPORT' && selectedConversation.status !== 'CLOSED' && <>
                    <div className="demo-sidebar-actions">
                      <button type="button" onClick={() => messageFileInputRef.current?.click()}><Icon name="paperclip" size={16} /> ارسال مدارک مشتری</button>
                      {canOfferAdditionalService && <button type="button" onClick={() => { setServiceOfferError(''); setServiceSearch(''); setServicePickerOpen(true) }}><Icon name="plus" size={16} /> افزودن خدمت</button>}
                    </div>
                  </>}
                  {selectedConversation.order && <section className="demo-sidebar-section">
                    <h3>جزئیات سفارش</h3>
                    <ul className="demo-sidebar-services">
                      {selectedConversationOrder?.items.length ? selectedConversationOrder.items.map((item) => (
                        <li key={item.id}><span>{item.serviceName}</span><small>تعداد: {new Intl.NumberFormat('fa-IR').format(item.quantity)}</small></li>
                      )) : <li><span>{selectedConversationOrder?.type === 'PRINT' ? 'چاپ و تکثیر' : 'سفارش خدمات'}</span></li>}
                    </ul>
                  </section>}
                  {isOperator && selectedConversation.type === 'CUSTOMER_SUPPORT' && <section className="demo-sidebar-section">
                    <h3>مشخصات فرد</h3>
                    <dl className="demo-sidebar-details">
                      <div><dt>نام و نام خانوادگی</dt><dd>{selectedConversationCustomer?.fullName || 'ثبت نشده'}</dd></div>
                      <div><dt>شماره همراه</dt><dd>{selectedConversationCustomer?.phone || 'ثبت نشده'}</dd></div>
                      <div><dt>ایمیل</dt><dd>{selectedConversationCustomer?.email || 'ثبت نشده'}</dd></div>
                      <div><dt>کد ملی</dt><dd>{selectedConversationCustomer?.nationalCode || 'ثبت نشده'}</dd></div>
                      <div><dt>تاریخ تولد</dt><dd>{selectedConversationCustomer?.birthDate
                        ? new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(selectedConversationCustomer.birthDate))
                        : 'ثبت نشده'}</dd></div>
                      <div><dt>جنسیت</dt><dd>{selectedConversationCustomer?.gender === 'FEMALE'
                        ? 'زن'
                        : selectedConversationCustomer?.gender === 'MALE'
                          ? 'مرد'
                          : selectedConversationCustomer?.gender === 'UNDISCLOSED' ? 'ترجیح می‌دهم نگویم' : 'ثبت نشده'}</dd></div>
                      <div><dt>نشانی</dt><dd>{selectedConversationCustomer?.address || 'ثبت نشده'}</dd></div>
                      <div><dt>کد پستی</dt><dd>{selectedConversationCustomer?.postalCode || 'ثبت نشده'}</dd></div>
                    </dl>
                  </section>}
                  {!isOperator && selectedConversation.order && <section className="demo-sidebar-section">
                    <h3>اطلاعات سفارش</h3>
                    <dl className="demo-sidebar-details">
                      <div><dt>شماره سفارش</dt><dd>{selectedConversation.order.orderNumber}</dd></div>
                      <div><dt>وضعیت سفارش</dt><dd>{orderStatusLabels[selectedConversation.order.status]}</dd></div>
                    </dl>
                  </section>}
                  {canCancelConversationOrder && selectedConversationOrder && <button type="button" className="demo-sidebar-cancel" onClick={() => { setCancelError(''); setCancelDialogOrder(selectedConversationOrder) }}>انصراف از خدمت</button>}
                  {isOperator && selectedConversation.type === 'CUSTOMER_SUPPORT' && selectedConversation.status !== 'CLOSED' && <div className="demo-sidebar-conversation-actions">
                    <button type="button" className="demo-sidebar-defer" onClick={() => void setConversationStatus(selectedConversation.status === 'DEFERRED' ? 'OPEN' : 'DEFERRED')}>{selectedConversation.status === 'DEFERRED' ? 'بازگرداندن به گفتگوهای جاری' : 'موکول کردن گفتگو'}</button>
                    {selectedConversation.status !== 'DEFERRED' && <button type="button" className="demo-sidebar-complete" onClick={() => void setConversationStatus('CLOSED')}>بستن گفتگو</button>}
                  </div>}
                </aside>
                {renderChatPanel('')}
                {servicePickerOpen && selectedConversation && <div className="demo-service-picker-backdrop" onMouseDown={(event) => {
                  if (event.target === event.currentTarget) {
                    setServicePickerOpen(false)
                    setServiceSearch('')
                  }
                }}>
                  <section className="demo-service-picker" role="dialog" aria-modal="true" aria-labelledby="api-service-picker-title" onMouseDown={(event) => event.stopPropagation()}>
                    <header>
                      <h2 id="api-service-picker-title">افزودن خدمت به گفتگو</h2>
                      <button type="button" aria-label="بستن فهرست خدمات" onClick={() => { setServicePickerOpen(false); setServiceSearch('') }}><Icon name="close" size={18} /></button>
                    </header>
                    {serviceOfferError && <p className="demo-chat-action-error" role="alert">{serviceOfferError}</p>}
                    {catalog.services.length === 0 ? (
                      <p className="demo-service-picker-empty">خدمتی برای افزودن وجود ندارد.</p>
                    ) : (
                      <>
                        <label className="demo-service-picker-search">
                          <span>جست‌وجوی خدمت</span>
                          <input type="search" value={serviceSearch} onChange={(event) => setServiceSearch(event.currentTarget.value)} placeholder="نام، دسته یا توضیحات خدمت" />
                        </label>
                        {matchingServiceOffers.length === 0 ? (
                          <p className="demo-service-picker-empty">خدمتی با این عبارت پیدا نشد.</p>
                        ) : <div className="demo-service-picker-list">
                        {matchingServiceOffers.map((service) => (
                          <article key={service.id}>
                            <div><strong>{service.name}</strong><small>{catalog.categories.find((category) => category.id === service.categoryId)?.name ?? 'خدمات'}</small><p>{service.description}</p></div>
                            <strong>{formatRial(service.price)}</strong>
                            <button type="button" disabled={Boolean(offeringServiceId)} onClick={() => void offerAdditionalService(service.id)}>
                              {offeringServiceId === service.id ? 'در حال افزودن…' : 'افزودن به گفتگو'}
                            </button>
                          </article>
                        ))}
                      </div>
                        }
                      </>
                    )}
                  </section>
                </div>}
                {customerExitDialogOpen && isCustomer && selectedConversation.type === 'CUSTOMER_SUPPORT' && selectedConversation.status === 'OPEN' && <div className="demo-cancel-warning-backdrop" onMouseDown={(event) => {
                  if (event.target === event.currentTarget && !exitingConversation) setCustomerExitDialogOpen(false)
                }}>
                  <section ref={customerExitDialogRef} className="demo-cancel-warning" role="alertdialog" aria-modal="true" aria-labelledby="api-customer-exit-title" aria-describedby="api-customer-exit-message" onMouseDown={(event) => event.stopPropagation()}>
                    <h2 id="api-customer-exit-title">خروج از گفت‌وگو؟</h2>
                    <p id="api-customer-exit-message">اگر فعلاً امکان ادامهٔ گفتگو را ندارید، لطفاً از اپراتور بخواهید گفتگو را به زمان دیگری موکول کند. اگر گفتگو را ترک کنید، پس از ۵ دقیقه به‌طور خودکار بسته می‌شود و هزینه‌ای بازپرداخت نخواهد شد.</p>
                    {customerExitError && <p className="demo-chat-action-error" role="alert">{customerExitError}</p>}
                    <div>
                      <button type="button" className="demo-cancel-continue" autoFocus disabled={exitingConversation} onClick={() => setCustomerExitDialogOpen(false)}>ادامهٔ گفتگو</button>
                      <button type="button" className="demo-cancel-confirm" disabled={exitingConversation} onClick={() => void leaveCustomerConversation()}>
                        {exitingConversation ? 'در حال خروج…' : 'خروج از گفتگو'}
                      </button>
                    </div>
                  </section>
                </div>}
                {cancelDialogOrder && <div className="demo-cancel-warning-backdrop" onMouseDown={(event) => {
                  if (event.target === event.currentTarget && !cancellingOrderId) setCancelDialogOrder(null)
                }}>
                  <section className="demo-cancel-warning" role="alertdialog" aria-modal="true" aria-labelledby="api-cancel-warning-title" aria-describedby="api-cancel-warning-message" onMouseDown={(event) => event.stopPropagation()}>
                    <h2 id="api-cancel-warning-title">تأیید انصراف از خدمت</h2>
                    <p id="api-cancel-warning-message">با تأیید انصراف، ۳۵٪ از مبلغ کل خدمت به‌عنوان خسارت کسر می‌شود و ۶۵٪ باقی‌مانده به موجودی کیف پول شما افزوده خواهد شد.</p>
                    {cancelError && <p className="demo-chat-action-error" role="alert">{cancelError}</p>}
                    <div>
                      <button type="button" className="demo-cancel-continue" autoFocus disabled={Boolean(cancellingOrderId)} onClick={() => setCancelDialogOrder(null)}>ادامه می‌دهم</button>
                      <button type="button" className="demo-cancel-confirm" disabled={Boolean(cancellingOrderId)} onClick={() => void cancelOrder(cancelDialogOrder, true)}>
                        {cancellingOrderId === cancelDialogOrder.id ? 'در حال ثبت…' : 'تأیید انصراف'}
                      </button>
                    </div>
                  </section>
                </div>}
              </section>
            </div>}
          </div>
        )
      )}

      {(page === 'حساب من' || page === 'تنظیمات') && profile && (
        <form className="panel settings-panel settings-stack api-workspace-profile" onSubmit={(event) => void submitProfile(event)}>
          <div className="panel-heading"><div><h2>اطلاعات حساب</h2><p>اطلاعات شخصی خود را ویرایش کنید.</p></div></div>
          <div className="profile-fields-grid">
            <label className="settings-field"><span>نام و نام خانوادگی</span><input value={profile.fullName ?? ''} onChange={(event) => setProfile({ ...profile, fullName: event.target.value })} required /></label>
            <label className="settings-field"><span>شماره همراه</span><input value={profile.phone ?? ''} disabled /></label>
            <label className="settings-field"><span>ایمیل</span><input type="email" value={profile.email ?? ''} onChange={(event) => setProfile({ ...profile, email: event.target.value })} /></label>
            <label className="settings-field"><span>کد ملی</span><input inputMode="numeric" value={profile.nationalCode ?? ''} onChange={(event) => setProfile({ ...profile, nationalCode: event.target.value || null })} /></label>
            <label className="settings-field"><span>تاریخ تولد</span><input type="date" value={profile.birthDate?.slice(0, 10) ?? ''} onChange={(event) => setProfile({ ...profile, birthDate: event.target.value || null })} /></label>
            <label className="settings-field"><span>جنسیت</span><select value={profile.gender ?? ''} onChange={(event) => setProfile({ ...profile, gender: (event.target.value || null) as Profile['gender'] })}><option value="">انتخاب نشده</option><option value="FEMALE">زن</option><option value="MALE">مرد</option><option value="UNDISCLOSED">ترجیح می‌دهم نگویم</option></select></label>
            <label className="settings-field profile-address-field"><span>نشانی</span><textarea value={profile.address ?? ''} onChange={(event) => setProfile({ ...profile, address: event.target.value || null })} /></label>
            <label className="settings-field"><span>کد پستی</span><input inputMode="numeric" value={profile.postalCode ?? ''} onChange={(event) => setProfile({ ...profile, postalCode: event.target.value || null })} /></label>
          </div>
          <div className="sms-settings-actions"><button type="submit" className="primary-button settings-save">ذخیره تغییرات</button></div>
        </form>
      )}

      {['کاربران', 'اپراتورها', 'مدیران'].includes(page) && isAdmin && (
        <>
          {page === 'اپراتورها' && operatorDialogOpen && <div className="category-dialog-backdrop user-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setOperatorDialogOpen(false) }}>
            <section className="create-user-dialog" role="dialog" aria-modal="true" aria-labelledby="create-operator-title">
              <div className="create-user-dialog-heading">
                <div><span className="feature-icon violet"><Icon name="support" size={21} /></span><div><h2 id="create-operator-title">افزودن اپراتور</h2><p>اطلاعات اپراتور جدید را وارد کنید.</p></div></div>
                <button type="button" className="close-category-dialog" aria-label="بستن پنجره" onClick={() => setOperatorDialogOpen(false)}><Icon name="close" size={18} /></button>
              </div>
              <form className="create-user-form" onSubmit={(event) => void createOperator(event)}>
                <label className="settings-field"><span>نام و نام خانوادگی</span><input autoFocus autoComplete="name" value={newOperator.fullName} onChange={(event) => setNewOperator((current) => ({ ...current, fullName: event.target.value }))} required maxLength={120} /></label>
                <label className="settings-field"><span>شماره همراه</span><input type="tel" inputMode="tel" autoComplete="tel" value={newOperator.phone} onChange={(event) => setNewOperator((current) => ({ ...current, phone: event.target.value }))} required maxLength={24} /></label>
                <label className="settings-field"><span>ایمیل (اختیاری)</span><input type="email" inputMode="email" autoComplete="email" value={newOperator.email} onChange={(event) => setNewOperator((current) => ({ ...current, email: event.target.value }))} maxLength={254} /></label>
                {error && <p className="user-form-error" role="alert">{error}</p>}
                <div className="user-form-actions"><button type="submit" className="primary-button"><Icon name="plus" size={16} />ثبت اپراتور</button><button type="button" className="user-form-cancel" onClick={() => setOperatorDialogOpen(false)}>انصراف</button></div>
              </form>
            </section>
          </div>}
          <section className="panel orders-panel panel-list admin-people-panel">
            <div className="panel-heading">
              <div><h2>{page === 'کاربران' ? 'کاربران ثبت‌شده' : page === 'اپراتورها' ? 'اپراتورهای ثبت‌شده' : 'مدیران ثبت‌شده'}</h2><p>{new Intl.NumberFormat('fa-IR').format(matchingAdminUsers.length)} {page === 'کاربران' ? 'کاربر' : page === 'اپراتورها' ? 'اپراتور' : 'مدیر'}</p></div>
            </div>
            <p className="admin-people-presence-note">{page === 'مدیران' ? 'فهرست مدیران از حساب‌های واقعی سامانه دریافت می‌شود.' : 'اطلاعات حساب‌ها مستقیماً از سرور دریافت می‌شود.'}</p>
            {error && <p className="user-form-error admin-people-action-error" role="alert">{error}</p>}
            {matchingAdminUsers.length === 0 ? (
              <div className="downloads-empty admin-users-empty">
                <span className="downloads-empty-icon"><Icon name={page === 'اپراتورها' ? 'support' : 'users'} size={24} /></span>
                <h3>{adminUsers.length === 0 ? `هنوز ${page === 'کاربران' ? 'کاربری' : page === 'اپراتورها' ? 'اپراتوری' : 'مدیری'} ثبت نشده` : 'حسابی با این جست‌وجو پیدا نشد'}</h3>
                <p>{normalizedSearch ? 'عبارت جست‌وجو را تغییر بده و دوباره تلاش کن.' : 'حساب‌های واقعی ثبت‌شده در سامانه اینجا نمایش داده می‌شوند.'}</p>
              </div>
            ) : (
              <div className="table-scroll">
                <table className="admin-people-table">
                  <thead><tr><th>نام و نام خانوادگی</th><th>شماره همراه</th><th>ایمیل</th><th>کد ملی</th><th>تاریخ تولد</th><th>جنسیت</th><th>وضعیت</th><th>عملیات</th></tr></thead>
                  <tbody>{matchingAdminUsers.map((user) => (
                    <tr key={user.id}>
                      <td>{user.fullName || '—'}</td>
                      <td dir="ltr">{user.phone || '—'}</td>
                      <td dir="ltr">{user.email || '—'}</td>
                      <td>—</td>
                      <td>—</td>
                      <td>—</td>
                      <td><span className={`status-pill ${user.isActive ? 'admin-user-online' : 'admin-user-offline'}`}><i />{user.isActive ? 'فعال' : 'غیرفعال'}</span></td>
                      <td>
                        <div className="admin-user-actions dashboard-order-actions">
                          <button type="button" className="row-more" aria-label={`عملیات ${user.fullName || user.phone}`} aria-haspopup="menu" aria-expanded={openOrderMenuId === user.id} onClick={() => setOpenOrderMenuId((current) => current === user.id ? '' : user.id)}><Icon name="more" size={18} /></button>
                          {openOrderMenuId === user.id && <div className="dashboard-order-menu" role="menu">
                            <button type="button" role="menuitem" disabled={user.id === accountUser.id} onClick={() => { setOpenOrderMenuId(''); void toggleUserActive(user) }}><Icon name={user.isActive ? 'close' : 'check'} size={15} />{user.isActive ? 'غیرفعال‌کردن' : 'فعال‌کردن'}</button>
                            {page === 'اپراتورها' && <details className="api-workspace-blocks">
                              <summary className="admin-user-action" onClick={() => void loadOperatorBlocks(user)}>محدودیت خدمات</summary>
                              <select multiple aria-label={`خدمات مسدود اپراتور ${user.fullName || user.phone}`} value={(selectedOperatorIds[`blocks:${user.id}`] ?? '').split(',').filter(Boolean)} onChange={(event) => setSelectedOperatorIds((current) => ({ ...current, [`blocks:${user.id}`]: Array.from(event.currentTarget.selectedOptions, (option) => option.value).join(',') }))}>{catalog.services.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}</select>
                              <button className="admin-user-action" type="button" onClick={() => void updateOperatorBlocks(user)}>ذخیره محدودیت</button>
                            </details>}
                          </div>}
                        </div>
                      </td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {page === 'چت همکاران' && !isAdmin && <p className="api-workspace-message">مدیریت گفتگوی همکاران فقط برای حساب مدیر مجاز است.</p>}
    </div>
  )
}
