import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react'
import { apiRequest, apiRequestBlob, type AccountUser } from './api'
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
  status: 'OPEN' | 'DEFERRED' | 'CLOSED'
  orderId?: string | null
  order?: { id: string; orderNumber: string; status: ApiOrderStatus } | null
  createdAt: string
  updatedAt: string
  participants?: Array<{ userId: string; user: { id: string; role: ApiRole; fullName: string | null } }>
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

function formatDate(value: string) {
  return new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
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
  onNavigate,
  onProfileUpdated,
}: {
  page: string
  accountUser: AccountUser
  catalog: { services: Array<{ id: string; name: string }> }
  onNavigate: (page: string) => void
  onProfileUpdated: (profile: Pick<Profile, 'fullName' | 'phone' | 'email'>) => void
}) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [orders, setOrders] = useState<ApiOrder[]>([])
  const [operators, setOperators] = useState<Operator[]>([])
  const [wallet, setWallet] = useState<WalletSummary | null>(null)
  const [transactions, setTransactions] = useState<WalletTransaction[]>([])
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([])
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [queue, setQueue] = useState<Conversation[]>([])
  const [selectedConversationId, setSelectedConversationId] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [profile, setProfile] = useState<Profile | null>(null)
  const [adminUsers, setAdminUsers] = useState<AdminUser[]>([])
  const [selectedOrderStatuses, setSelectedOrderStatuses] = useState<Record<string, ApiOrderStatus>>({})
  const [refundReferences, setRefundReferences] = useState<Record<string, string>>({})
  const [selectedOperatorIds, setSelectedOperatorIds] = useState<Record<string, string>>({})
  const [topUpAmount, setTopUpAmount] = useState('')
  const [withdrawalForm, setWithdrawalForm] = useState({ amount: '', bankName: '', accountName: '', cardNumber: '' })
  const [messageText, setMessageText] = useState('')
  const [messageFiles, setMessageFiles] = useState<File[]>([])
  const [messageFileInput, setMessageFileInput] = useState<HTMLInputElement | null>(null)
  const [selectedOrderForChat, setSelectedOrderForChat] = useState('')
  const [participantIds, setParticipantIds] = useState<string[]>([])
  const [newOperator, setNewOperator] = useState({ fullName: '', phone: '' })
  const [rejectionReasons, setRejectionReasons] = useState<Record<string, string>>({})
  const actualRole = accountUser.role
  const isAdmin = actualRole === 'ADMIN'
  const isOperator = actualRole === 'OPERATOR'
  const isCustomer = actualRole === 'CUSTOMER'
  const visibleOrders = useMemo(() => page === 'سفارشات چاپ'
    ? orders.filter((order) => order.type === 'PRINT')
    : orders.filter((order) => order.type !== 'PRINT'), [orders, page])
  const selectedConversation = conversations.find((conversation) => conversation.id === selectedConversationId)
  const selectedStatus = (order: ApiOrder) => selectedOrderStatuses[order.id] ?? order.status

  const reloadOrders = useCallback(async () => {
    const result = await apiRequest<ApiPageResponse<ApiOrder>>('/orders?page=1&pageSize=100')
    setOrders(result.items)
  }, [])

  const reloadConversations = useCallback(async () => {
    const result = await apiRequest<Conversation[]>('/chat/conversations')
    setConversations(result)
    if (isOperator) {
      const available = await apiRequest<Conversation[]>('/operator/chat/queue')
      setQueue(available)
    } else {
      setQueue([])
    }
  }, [isOperator])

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
      setLoading(true)
      try {
        if (['داشبورد', 'سفارشات', 'سفارشات چاپ'].includes(page)) {
          await reloadOrders()
          if (page === 'داشبورد' && isCustomer) await reloadWallet()
          if (isAdmin) {
            const available = await apiRequest<Operator[]>('/operators')
            if (active) setOperators(available)
          }
        } else if (page === 'کیف پول') {
          await reloadWallet()
        } else if (page === 'گفتگوها' || page === 'چت همکاران') {
          await reloadConversations()
          if (isAdmin && page === 'چت همکاران') {
            const [operatorsPage, adminsPage] = await Promise.all([
              apiRequest<ApiPageResponse<AdminUser>>('/admin/users?role=OPERATOR&page=1&pageSize=100'),
              apiRequest<ApiPageResponse<AdminUser>>('/admin/users?role=ADMIN&page=1&pageSize=100'),
            ])
            if (active) setAdminUsers([...operatorsPage.items, ...adminsPage.items].filter((user) => user.id !== accountUser.id))
          }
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
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [accountUser.id, isAdmin, isCustomer, page, reloadConversations, reloadOrders, reloadWallet])

  useEffect(() => {
    if (!selectedConversationId || (page !== 'گفتگوها' && page !== 'چت همکاران')) {
      setMessages([])
      return
    }
    let active = true
    const loadMessages = async () => {
      try {
        const result = await apiRequest<ChatMessage[]>(`/chat/conversations/${encodeURIComponent(selectedConversationId)}/messages`)
        if (active) setMessages(result)
      } catch (cause) {
        console.error('Could not load conversation messages.', cause)
        if (active) setError(messageOf(cause, 'دریافت پیام‌ها انجام نشد.'))
      }
    }
    void loadMessages()
    const interval = window.setInterval(() => { void loadMessages() }, 10_000)
    return () => {
      active = false
      window.clearInterval(interval)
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
    setError('')
    try {
      await beginPayment({ purpose: 'ORDER', orderId: order.id })
    } catch (cause) {
      console.error('Could not start order payment.', cause)
      setError(messageOf(cause, 'شروع پرداخت سفارش انجام نشد.'))
    }
  }

  const cancelOrder = async (order: ApiOrder) => {
    if (!window.confirm(`سفارش ${order.orderNumber} لغو شود؟`)) return
    setSelectedOrderStatuses((current) => ({ ...current, [order.id]: 'CANCELLED' }))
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
    try {
      await apiRequest(`/orders/${encodeURIComponent(order.id)}/status`, { method: 'PATCH', body: JSON.stringify(body) })
      setNotice(order.paymentMethod === 'WALLET' && order.paymentStatus === 'SUCCEEDED'
        ? 'سفارش لغو شد و مبلغ به کیف پول برگشت.'
        : 'سفارش لغو شد.')
      await reloadOrders()
    } catch (cause) {
      console.error('Could not cancel order.', cause)
      setError(messageOf(cause, 'لغو سفارش انجام نشد.'))
    }
  }

  const uploadFile = async (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return apiRequest<{ id: string; originalName: string }>('/files', { method: 'POST', body: form })
  }

  const sendMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedConversationId) return
    setError('')
    const uploadedIds: string[] = []
    let messageCreated = false
    try {
      for (const file of messageFiles) {
        const uploaded = await uploadFile(file)
        uploadedIds.push(uploaded.id)
      }
      await apiRequest(`/chat/conversations/${encodeURIComponent(selectedConversationId)}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body: messageText.trim(), fileIds: uploadedIds }),
      })
      messageCreated = true
      setMessageText('')
      setMessageFiles([])
      if (messageFileInput) messageFileInput.value = ''
      const updatedMessages = await apiRequest<ChatMessage[]>(`/chat/conversations/${encodeURIComponent(selectedConversationId)}/messages`)
      setMessages(updatedMessages)
      await reloadConversations()
    } catch (cause) {
      console.error('Could not send conversation message.', cause)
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
      const conversation = await apiRequest<{ id: string }>('/chat/conversations', {
        method: 'POST',
        body: JSON.stringify(selectedOrderForChat ? { orderId: selectedOrderForChat } : {}),
      })
      await reloadConversations()
      setSelectedConversationId(conversation.id)
    } catch (cause) {
      console.error('Could not create support conversation.', cause)
      setError(messageOf(cause, 'ایجاد گفت‌وگو انجام نشد.'))
    }
  }

  const createColleagueConversation = async () => {
    if (!participantIds.length) {
      setError('حداقل یک همکار را انتخاب کنید.')
      return
    }
    setError('')
    try {
      const conversation = await apiRequest<{ id: string }>('/admin/chat/conversations', {
        method: 'POST',
        body: JSON.stringify({ type: 'COLLEAGUE', participantIds }),
      })
      await reloadConversations()
      setSelectedConversationId(conversation.id)
      setParticipantIds([])
    } catch (cause) {
      console.error('Could not create colleague conversation.', cause)
      setError(messageOf(cause, 'ایجاد گفت‌وگوی همکاران انجام نشد.'))
    }
  }

  const joinConversation = async (conversationId: string) => {
    setError('')
    try {
      await apiRequest(`/chat/conversations/${encodeURIComponent(conversationId)}/join`, { method: 'POST', body: JSON.stringify({}) })
      setSelectedConversationId(conversationId)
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
      await apiRequest('/admin/operators', { method: 'POST', body: JSON.stringify(newOperator) })
      setNewOperator({ fullName: '', phone: '' })
      const result = await apiRequest<ApiPageResponse<AdminUser>>('/admin/users?role=OPERATOR&page=1&pageSize=100')
      setAdminUsers(result.items)
      setNotice('حساب اپراتور ساخته شد؛ ورود او پس از تأیید شمارهٔ تلفن انجام می‌شود.')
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

  const openOrderConversation = async (orderId: string) => {
    setError('')
    try {
      await apiRequest('/chat/conversations', { method: 'POST', body: JSON.stringify({ orderId }) })
      await reloadConversations()
      onNavigate('گفتگوها')
    } catch (cause) {
      console.error('Could not open an order conversation.', cause)
      setError(messageOf(cause, 'ایجاد گفتگوی سفارش انجام نشد.'))
    }
  }

  const heading = page === 'سفارشات چاپ' ? 'سفارش‌های چاپ'
    : page === 'سفارشات' ? 'سفارش‌ها'
      : page === 'کیف پول' ? 'کیف پول و تراکنش‌ها'
        : page === 'گفتگوها' || page === 'چت همکاران' ? 'گفتگوها'
          : page === 'حساب من' || page === 'تنظیمات' ? 'پروفایل کاربری'
            : page === 'کاربران' ? 'مدیریت کاربران'
              : page === 'اپراتورها' ? 'مدیریت اپراتورها'
                : page === 'مدیران' ? 'مدیران سامانه'
                  : 'داشبورد'

  return (
    <div className="api-workspace" dir="rtl">
      <header className="api-workspace-heading">
        <div><span className="api-workspace-eyebrow">اطلاعات متصل به سرور</span><h1>{heading}</h1></div>
        {loading && <span role="status">در حال دریافت…</span>}
      </header>
      {error && <p className="api-workspace-message api-workspace-error" role="alert">{error}</p>}
      {notice && <p className="api-workspace-message api-workspace-success" role="status">{notice}</p>}

      {page === 'داشبورد' && (
        <section className="api-workspace-grid">
          <article className="api-workspace-card"><span>سفارش‌های ثبت‌شده</span><strong>{new Intl.NumberFormat('fa-IR').format(orders.length)}</strong><button type="button" onClick={() => onNavigate('سفارشات')}>مشاهدهٔ سفارش‌ها</button></article>
          <article className="api-workspace-card"><span>سفارش‌های در انتظار پرداخت</span><strong>{new Intl.NumberFormat('fa-IR').format(orders.filter((order) => order.status === 'AWAITING_PAYMENT').length)}</strong><button type="button" onClick={() => onNavigate('سفارشات')}>پیگیری پرداخت</button></article>
          {isCustomer && <article className="api-workspace-card"><span>موجودی کیف پول</span><strong>{wallet ? formatRial(wallet.balanceRial) : '—'}</strong><button type="button" onClick={() => onNavigate('کیف پول')}>مدیریت کیف پول</button></article>}
          <article className="api-workspace-card"><span>پشتیبانی</span><strong>گفتگوهای شما</strong><button type="button" onClick={() => onNavigate('گفتگوها')}>رفتن به گفتگوها</button></article>
        </section>
      )}

      {(page === 'سفارشات' || page === 'سفارشات چاپ') && (
        <section className="api-workspace-panel">
          <div className="api-workspace-panel-heading"><h2>{heading}</h2><span>{new Intl.NumberFormat('fa-IR').format(visibleOrders.length)} مورد</span></div>
          {!visibleOrders.length ? <p className="api-workspace-empty">سفارشی برای نمایش وجود ندارد.</p> : (
            <div className="api-workspace-order-list">
              {visibleOrders.map((order) => (
                <article className="api-workspace-order" key={order.id}>
                  <div className="api-workspace-order-top">
                    <div><strong>{order.orderNumber}</strong><span>{formatDate(order.createdAt)}</span></div>
                    <span className={`api-workspace-status status-${order.status.toLowerCase()}`}>{orderStatusLabels[order.status]}</span>
                  </div>
                  <p className="api-workspace-order-meta">
                    {order.type === 'PRINT' && order.printDetails
                      ? `${order.printDetails.mode === 'COLOR' ? 'رنگی' : 'سیاه‌وسفید'}، ${order.printDetails.paperSize}، ${new Intl.NumberFormat('fa-IR').format(order.printDetails.quantity)} برگ`
                      : order.items.map((item) => `${item.serviceName} × ${new Intl.NumberFormat('fa-IR').format(item.quantity)}`).join('، ') || 'سفارش خدمات'}
                  </p>
                  <p className="api-workspace-order-meta">کاربر: {order.customer?.fullName || order.customer?.phone || (order.customerId === accountUser.id ? accountUser.fullName || accountUser.phone : '—')} · اپراتور: {order.operator?.fullName || 'تعیین نشده'}</p>
                  {order.printDetails?.files?.length ? <div className="api-workspace-file-list">{order.printDetails.files.map((file) => <button key={file.id} type="button" onClick={() => void downloadFile(file.id, file.originalName)}>دریافت {file.originalName}</button>)}</div> : null}
                  {order.printDetails?.notes && <p className="api-workspace-order-meta">توضیحات: {order.printDetails.notes}</p>}
                  <div className="api-workspace-order-footer"><strong>{formatRial(order.totalRial)}</strong><span>پرداخت: {order.paymentStatus === 'SUCCEEDED' ? 'موفق' : order.paymentStatus === 'PENDING' ? 'در انتظار' : 'ناموفق'}</span></div>
                  <div className="api-workspace-actions">
                    {order.status === 'AWAITING_PAYMENT' && isCustomer && order.paymentMethod === 'CARD' && <button type="button" onClick={() => void payPendingOrder(order)}>ادامهٔ پرداخت</button>}
                    {isCustomer && ['AWAITING_PAYMENT', 'SUBMITTED', 'UNDER_REVIEW'].includes(order.status) && <button type="button" className="api-workspace-danger" onClick={() => void cancelOrder(order)}>لغو سفارش</button>}
                    {(isAdmin || isOperator) && (statusTransitions[order.status]?.length ?? 0) > 0 && (
                      <>
                        <select aria-label={`وضعیت جدید سفارش ${order.orderNumber}`} value={selectedStatus(order)} onChange={(event) => setSelectedOrderStatuses((current) => ({ ...current, [order.id]: event.target.value as ApiOrderStatus }))}>
                          <option value={order.status}>{orderStatusLabels[order.status]}</option>
                          {statusTransitions[order.status]?.map((status) => <option key={status} value={status}>{orderStatusLabels[status]}</option>)}
                        </select>
                        {selectedStatus(order) === 'CANCELLED' && order.paymentMethod === 'CARD' && order.paymentStatus === 'SUCCEEDED' && isAdmin && <input aria-label={`شناسه مرجع بازپرداخت ${order.orderNumber}`} placeholder="شناسه مرجع بازپرداخت" value={refundReferences[order.id] ?? ''} onChange={(event) => setRefundReferences((current) => ({ ...current, [order.id]: event.target.value }))} />}
                        <button type="button" onClick={() => void performOrderStatus(order)}>ذخیرهٔ وضعیت</button>
                      </>
                    )}
                    {isAdmin && <div className="api-workspace-assign"><select aria-label={`اپراتور سفارش ${order.orderNumber}`} value={selectedOperatorIds[order.id] ?? order.operatorId ?? ''} onChange={(event) => setSelectedOperatorIds((current) => ({ ...current, [order.id]: event.target.value }))}><option value="">بدون اپراتور</option>{operators.map((operator) => <option key={operator.id} value={operator.id}>{operator.fullName || operator.id}</option>)}</select><button type="button" onClick={() => void assignOperator(order.id)}>تخصیص اپراتور</button></div>}
                    {isCustomer && <button type="button" onClick={() => void openOrderConversation(order.id)}>گفتگو دربارهٔ سفارش</button>}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {page === 'کیف پول' && (
        <div className="api-workspace-wallet">
          <section className="api-workspace-card api-workspace-balance"><span>موجودی واقعی کیف پول</span><strong>{wallet ? formatRial(wallet.balanceRial) : '—'}</strong><small>موجودی و تراکنش‌ها از API خوانده می‌شوند.</small></section>
          {isCustomer && <>
            <form className="api-workspace-panel api-workspace-form" onSubmit={(event) => void topUpWallet(event)}><h2>شارژ کیف پول</h2><label>مبلغ به ریال<input inputMode="numeric" value={topUpAmount} onChange={(event) => setTopUpAmount(event.target.value)} required /></label><p>حداقل شارژ ۱۰٬۰۰۰ ریال است. پس از تأیید، برای پرداخت به درگاه زرین‌پال منتقل می‌شوید.</p><button type="submit">رفتن به درگاه پرداخت</button></form>
            <form className="api-workspace-panel api-workspace-form" onSubmit={(event) => void requestWithdrawal(event)}><h2>درخواست برداشت</h2><label>مبلغ به ریال<input inputMode="numeric" value={withdrawalForm.amount} onChange={(event) => setWithdrawalForm((current) => ({ ...current, amount: event.target.value }))} required /></label><label>نام بانک<input value={withdrawalForm.bankName} onChange={(event) => setWithdrawalForm((current) => ({ ...current, bankName: event.target.value }))} required /></label><label>نام صاحب حساب<input value={withdrawalForm.accountName} onChange={(event) => setWithdrawalForm((current) => ({ ...current, accountName: event.target.value }))} required /></label><label>شماره کارت<input inputMode="numeric" autoComplete="cc-number" value={withdrawalForm.cardNumber} onChange={(event) => setWithdrawalForm((current) => ({ ...current, cardNumber: event.target.value }))} required /></label><p>شماره کارت فقط برای ثبت این درخواست ارسال می‌شود و در مرورگر ذخیره نخواهد شد.</p><button type="submit">ثبت درخواست برداشت</button></form>
          </>}
          <section className="api-workspace-panel"><div className="api-workspace-panel-heading"><h2>تراکنش‌ها</h2><button type="button" onClick={() => void reloadWallet()}>به‌روزرسانی</button></div>{transactions.length ? <div className="api-workspace-table-wrap"><table><thead><tr><th>شرح</th><th>مبلغ</th><th>موجودی پس از تراکنش</th><th>تاریخ</th></tr></thead><tbody>{transactions.map((transaction) => <tr key={transaction.id}><td>{transaction.description}</td><td>{formatRial(transaction.amountRial)}</td><td>{formatRial(transaction.balanceAfterRial)}</td><td>{formatDate(transaction.createdAt)}</td></tr>)}</tbody></table></div> : <p className="api-workspace-empty">تراکنشی ثبت نشده است.</p>}</section>
          <section className="api-workspace-panel"><div className="api-workspace-panel-heading"><h2>{isAdmin ? 'درخواست‌های برداشت کاربران' : 'درخواست‌های برداشت من'}</h2><span>{withdrawals.length} مورد</span></div>{withdrawals.length ? <div className="api-workspace-table-wrap"><table><thead><tr><th>کاربر</th><th>مبلغ</th><th>بانک / کارت</th><th>وضعیت</th><th>عملیات</th></tr></thead><tbody>{withdrawals.map((withdrawal) => <tr key={withdrawal.id}><td>{withdrawal.user?.fullName || withdrawal.user?.phone || accountUser.fullName || '—'}</td><td>{formatRial(withdrawal.amountRial)}</td><td>{withdrawal.bankName} · {withdrawal.cardNumber}</td><td>{withdrawal.status === 'PENDING' ? 'در انتظار' : withdrawal.status === 'APPROVED' ? 'تأییدشده' : 'ردشده'}</td><td>{isAdmin && withdrawal.status === 'PENDING' ? <div className="api-workspace-actions"><input aria-label={`دلیل رد درخواست ${withdrawal.id}`} placeholder="دلیل رد (اختیاری)" value={rejectionReasons[withdrawal.id] ?? ''} onChange={(event) => setRejectionReasons((current) => ({ ...current, [withdrawal.id]: event.target.value }))} /><button type="button" onClick={() => void updateWithdrawal(withdrawal, 'APPROVED')}>تأیید پس از بررسی انتقال</button><button type="button" className="api-workspace-danger" onClick={() => void updateWithdrawal(withdrawal, 'REJECTED')}>رد درخواست</button></div> : '—'}</td></tr>)}</tbody></table></div> : <p className="api-workspace-empty">درخواست برداشتی برای نمایش وجود ندارد.</p>}</section>
        </div>
      )}

      {(page === 'گفتگوها' || page === 'چت همکاران') && (
        <section className="api-workspace-chat">
          <aside className="api-workspace-panel api-workspace-conversation-list">
            {isCustomer && <div className="api-workspace-form"><label>گفتگو دربارهٔ سفارش (اختیاری)<select value={selectedOrderForChat} onChange={(event) => setSelectedOrderForChat(event.target.value)}><option value="">پشتیبانی عمومی</option>{orders.map((order) => <option key={order.id} value={order.id}>{order.orderNumber}</option>)}</select></label><button type="button" onClick={() => void createConversation()}>گفتگوی جدید</button></div>}
            {isAdmin && page === 'چت همکاران' && <div className="api-workspace-form"><label>انتخاب همکاران<select multiple value={participantIds} onChange={(event) => setParticipantIds(Array.from(event.currentTarget.selectedOptions, (option) => option.value))}>{adminUsers.map((user) => <option key={user.id} value={user.id}>{user.fullName || user.phone || user.id} ({user.role === 'ADMIN' ? 'مدیر' : 'اپراتور'})</option>)}</select></label><button type="button" onClick={() => void createColleagueConversation()}>گفتگوی همکاران</button></div>}
            <div className="api-workspace-panel-heading"><h2>{page === 'چت همکاران' ? 'گفتگوهای داخلی' : 'گفتگوها'}</h2><button type="button" onClick={() => void reloadConversations()}>تازه‌سازی</button></div>
            {[...queue.map((conversation) => ({ ...conversation, isQueue: true })), ...conversations.map((conversation) => ({ ...conversation, isQueue: false }))].filter((conversation) => page === 'چت همکاران' ? conversation.type !== 'CUSTOMER_SUPPORT' : conversation.type === 'CUSTOMER_SUPPORT').map((conversation) => <button type="button" key={`${conversation.id}-${conversation.isQueue ? 'queue' : 'joined'}`} className={`api-workspace-conversation ${selectedConversationId === conversation.id ? 'selected' : ''}`} onClick={() => conversation.isQueue ? void joinConversation(conversation.id) : setSelectedConversationId(conversation.id)}><strong>{conversation.order?.orderNumber || (conversation.type === 'COLLEAGUE' ? 'گفتگوی همکاران' : 'پشتیبانی')}</strong><span>{conversation.messages?.[0]?.body || 'هنوز پیامی ارسال نشده'}</span><small>{conversation.status === 'OPEN' ? 'باز' : conversation.status === 'DEFERRED' ? 'به‌تعویق‌افتاده' : 'بسته'}</small>{conversation.isQueue && <em>پیوستن به گفتگو</em>}</button>)}
            {!conversations.length && !queue.length && <p className="api-workspace-empty">گفتگویی برای نمایش وجود ندارد.</p>}
          </aside>
          <section className="api-workspace-panel api-workspace-chat-panel">
            {selectedConversation ? <>
              <div className="api-workspace-panel-heading"><div><h2>{selectedConversation.order?.orderNumber || 'گفتگو'}</h2><span>وضعیت: {selectedConversation.status === 'OPEN' ? 'باز' : selectedConversation.status === 'DEFERRED' ? 'به‌تعویق‌افتاده' : 'بسته'}</span></div><div className="api-workspace-actions"><button type="button" onClick={() => void setConversationStatus('OPEN')}>باز</button><button type="button" onClick={() => void setConversationStatus('DEFERRED')}>تعویق</button><button type="button" onClick={() => void setConversationStatus('CLOSED')}>بستن</button></div></div>
              <div className="api-workspace-messages" aria-live="polite">{messages.map((message) => <article className={`api-workspace-message-bubble ${message.senderId === accountUser.id ? 'mine' : ''}`} key={message.id}><strong>{message.sender.fullName || (message.sender.role === 'ADMIN' ? 'مدیر' : message.sender.role === 'OPERATOR' ? 'اپراتور' : 'کاربر')}</strong>{message.body && <p>{message.body}</p>}{message.attachments.map((file) => <button type="button" key={file.id} onClick={() => void downloadFile(file.id, file.originalName)}>پیوست: {file.originalName}</button>)}<time>{formatDate(message.createdAt)}</time></article>)}</div>
              {selectedConversation.status !== 'CLOSED' && <form className="api-workspace-message-form" onSubmit={(event) => void sendMessage(event)}><textarea aria-label="متن پیام" value={messageText} onChange={(event) => setMessageText(event.target.value)} placeholder="پیام خود را بنویسید…" /><input type="file" multiple onChange={(event: ChangeEvent<HTMLInputElement>) => setMessageFiles(Array.from(event.currentTarget.files ?? []).slice(0, 5))} ref={setMessageFileInput} /><span>{messageFiles.map((file) => file.name).join('، ')}</span><button type="submit">ارسال پیام</button></form>}
            </> : <p className="api-workspace-empty">برای دیدن پیام‌ها یک گفتگو را انتخاب کنید.</p>}
          </section>
        </section>
      )}

      {(page === 'حساب من' || page === 'تنظیمات') && profile && (
        <form className="api-workspace-panel api-workspace-profile" onSubmit={(event) => void submitProfile(event)}>
          <h2>اطلاعات حساب</h2>
          <label>نام و نام خانوادگی<input value={profile.fullName ?? ''} onChange={(event) => setProfile({ ...profile, fullName: event.target.value })} required /></label>
          <label>شماره همراه<input value={profile.phone ?? ''} disabled /></label>
          <label>ایمیل<input type="email" value={profile.email ?? ''} onChange={(event) => setProfile({ ...profile, email: event.target.value })} /></label>
          <label>کد ملی<input inputMode="numeric" value={profile.nationalCode ?? ''} onChange={(event) => setProfile({ ...profile, nationalCode: event.target.value || null })} /></label>
          <label>تاریخ تولد<input type="date" value={profile.birthDate?.slice(0, 10) ?? ''} onChange={(event) => setProfile({ ...profile, birthDate: event.target.value || null })} /></label>
          <label>جنسیت<select value={profile.gender ?? ''} onChange={(event) => setProfile({ ...profile, gender: (event.target.value || null) as Profile['gender'] })}><option value="">انتخاب نشده</option><option value="FEMALE">زن</option><option value="MALE">مرد</option><option value="UNDISCLOSED">ترجیح می‌دهم نگویم</option></select></label>
          <label>نشانی<textarea value={profile.address ?? ''} onChange={(event) => setProfile({ ...profile, address: event.target.value || null })} /></label>
          <label>کد پستی<input inputMode="numeric" value={profile.postalCode ?? ''} onChange={(event) => setProfile({ ...profile, postalCode: event.target.value || null })} /></label>
          <button type="submit">ذخیرهٔ پروفایل</button>
        </form>
      )}

      {['کاربران', 'اپراتورها', 'مدیران'].includes(page) && isAdmin && (
        <section className="api-workspace-panel">
          {page === 'اپراتورها' && <form className="api-workspace-inline-form" onSubmit={(event) => void createOperator(event)}><h2>افزودن اپراتور</h2><label>نام<input value={newOperator.fullName} onChange={(event) => setNewOperator((current) => ({ ...current, fullName: event.target.value }))} required /></label><label>شماره همراه<input value={newOperator.phone} onChange={(event) => setNewOperator((current) => ({ ...current, phone: event.target.value }))} required /></label><button type="submit">ساخت حساب اپراتور</button></form>}
          {page === 'مدیران' && <p className="api-workspace-message">مدیران موجود از حساب‌های واقعی سرور خوانده می‌شوند. افزودن مدیر جدید از این صفحه پشتیبانی نمی‌شود.</p>}
          <div className="api-workspace-panel-heading"><h2>{heading}</h2><span>{adminUsers.length} حساب</span></div>
          <div className="api-workspace-table-wrap"><table><thead><tr><th>نام</th><th>نقش</th><th>شماره</th><th>ایمیل</th><th>وضعیت</th><th>عملیات</th></tr></thead><tbody>{adminUsers.map((user) => <tr key={user.id}><td>{user.fullName || '—'}</td><td>{user.role === 'ADMIN' ? 'مدیر' : user.role === 'OPERATOR' ? 'اپراتور' : 'کاربر'}</td><td>{user.phone || '—'}</td><td>{user.email || '—'}</td><td>{user.isActive ? 'فعال' : 'غیرفعال'}</td><td><button type="button" onClick={() => void toggleUserActive(user)} disabled={user.id === accountUser.id}>{user.isActive ? 'غیرفعال‌کردن' : 'فعال‌کردن'}</button>{page === 'اپراتورها' && <details className="api-workspace-blocks"><summary onClick={() => void loadOperatorBlocks(user)}>محدودیت خدمات</summary><select multiple aria-label={`خدمات مسدود اپراتور ${user.fullName || user.phone}`} value={(selectedOperatorIds[`blocks:${user.id}`] ?? '').split(',').filter(Boolean)} onChange={(event) => setSelectedOperatorIds((current) => ({ ...current, [`blocks:${user.id}`]: Array.from(event.currentTarget.selectedOptions, (option) => option.value).join(',') }))}>{catalog.services.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}</select><button type="button" onClick={() => void updateOperatorBlocks(user)}>ذخیره محدودیت</button></details>}</td></tr>)}</tbody></table></div>
        </section>
      )}

      {page === 'چت همکاران' && !isAdmin && <p className="api-workspace-message">مدیریت گفتگوی همکاران فقط برای حساب مدیر مجاز است.</p>}
    </div>
  )
}
