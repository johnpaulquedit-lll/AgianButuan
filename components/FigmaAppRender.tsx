import { defineComponent, onBeforeUnmount, onMounted, nextTick, ref, watch, type PropType, type VNodeChild } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { useRoute, useRouter } from '#app'
import { useSessionStore } from '~/stores/session'
import { useRecordsStore } from '~/stores/records'
import { api } from '~/utils/http'
import { attachmentTypes, encodeAttachment, money } from '~/utils/forms'
import { authQuery } from '~/utils/auth-navigation'
import { portalSection } from '~/utils/portal-navigation'
import { isApplicationImageReference } from '~/utils/application-images'
import { offerPresentation, type PortalThread } from '~/utils/portal-messages'
import PortalAccount from './PortalAccount.vue'
import PortalCalendar from './PortalCalendar.vue'
import CoordinatorAvailability from './CoordinatorAvailability.vue'
import ApplicationRevision from './ApplicationRevision.vue'
import PortalProfileSettings from './PortalProfileSettings.vue'
import BookingForm from './BookingForm.vue'
import BookingProofPanel from './BookingProofPanel.vue'
import DisruptionEvidence from './DisruptionEvidence.vue'
import LocationField from './LocationField.vue'
import PortalMessages from './PortalMessages.vue'
import PortalMessageRecipient from './PortalMessageRecipient.vue'
import PortalNotifications from './PortalNotifications.vue'
import AgreementSummary from './AgreementSummary.vue'
import ProviderBranchSettings from './ProviderBranchSettings.vue'
import HostedUserManagement from './HostedUserManagement.vue'
import UnassignedCaseEditor from './UnassignedCaseEditor.vue'
import '~/assets/css/role-portal.css'

declare module 'vue' {
  interface InputHTMLAttributes {
    defaultValue?: string | number
  }
  interface TextareaHTMLAttributes {
    defaultValue?: string | number
  }
}

const icons: Record<string, VNodeChild> = {
  home: <path d="m3 10 9-7 9 7M5 9v12h5v-6h4v6h5V9"/>,
  pin: <><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.6"/></>,
  arrow: <><path d="M4 12h15m-6-6 6 6-6 6"/></>,
  down: <path d="m6 9 6 6 6-6"/>,
  ticket: <><path d="M4 5h16v4a3 3 0 0 0 0 6v4H4v-4a3 3 0 0 0 0-6Z"/><path d="M14 7v2m0 2v2m0 2v2"/></>,
  road: <><path d="M10 3 3 21m11-18 7 18M12 4v3m0 4v3m0 4v3"/></>,
  headset: <><path d="M4 13v-2a8 8 0 1 1 16 0v5a4 4 0 0 1-4 4h-3"/><rect x="3" y="11" width="5" height="6" rx="2"/><rect x="16" y="11" width="5" height="6" rx="2"/></>,
  shield: <><path d="m12 22-2-1C5 18 4 14 4 6l8-3 8 3c0 8-1 12-6 15Z"/><path d="m9 12 2 2 4-4"/></>,
  bed: <><path d="M3 18V6m18 12V9m-18 6h18M3 11h6v4m0-4h9a3 3 0 0 1 3 3"/></>,
  food: <><path d="M4 3v6a3 3 0 0 0 6 0V3M7 3v18m13-18c-4 2-5 5-5 9h5m0-9v18"/></>,
  compass: <><circle cx="12" cy="12" r="9"/><path d="m16 8-2 6-6 2 2-6Z"/></>,
  car: <><path d="m5 10 2-5h10l2 5M3 17v-4a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v4H3Zm2 0v3m14-3v3M7 14h1m8 0h1"/></>,
  users: <><circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 4v2"/></>,
  check: <path d="m5 12 4 4L19 6"/>,
  file: <><path d="M5 3h9l5 5v13H5Zm9 0v6h5M8 13h8m-8 4h6"/></>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  menu: <path d="M4 6h16M4 12h16M4 18h16"/>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  globe: <><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/></>,
  signOut: <path d="M10 4H4v16h6m6-13 5 5-5 5m5-5H9"/>,
  message: <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.4-3.2A7.5 7.5 0 1 1 20 11.5Z"/>,
}

const Icon = defineComponent({
  props: { name: { type: String, required: true }, size: { type: Number, default: 20 } },
  setup(props) { return () => <svg aria-hidden="true" width={props.size} height={props.size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="shrink-0">{icons[props.name] || icons.file}</svg> },
})

const Button = defineComponent({
  props: {
    onClick: Function as PropType<() => void>,
    kind: { type: String as PropType<'primary' | 'secondary' | 'ghost' | 'white'>, default: 'primary' },
    type: { type: String as PropType<'button' | 'submit'>, default: 'button' },
    disabled: { type: Boolean, default: false },
  },
  setup(props, { slots }) {
    const style = { primary: 'border-action bg-action text-white hover:bg-pressed', secondary: 'border-line bg-white text-navy hover:bg-blue-50', ghost: 'border-transparent text-pressed hover:bg-blue-50', white: 'border-white bg-white text-navy hover:bg-blue-50' }
    return () => <button type={props.type} onClick={props.onClick} disabled={props.disabled} data-kind={props.kind} class={`portal-button inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${style[props.kind]}`}>{slots.default?.()}</button>
  },
})

const Badge = defineComponent({
  props: { tone: String },
  setup(props, { slots }) {
    return () => {
      const children = slots.default?.() ?? []
      const label = children.map(child => typeof child.children === 'string' ? child.children : '').join('').toLowerCase()
      const color = props.tone || (/reject|declin|expired|denied/.test(label) ? 'red' : /approved|verified|confirmed|paid|eligible|recorded/.test(label) && !label.includes('not') && !label.includes('awaiting') ? 'green' : /progress|sent|offer/.test(label) ? 'teal' : /pending|waiting|hold|revision|partially|checking/.test(label) ? 'amber' : 'gray')
      return <span class={`portal-status inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${color === 'green' ? 'bg-green-50 text-green-800' : color === 'red' ? 'bg-red-50 text-red-800' : color === 'teal' ? 'bg-cyan-50 text-cyan-800' : color === 'amber' ? 'bg-amber-50 text-amber-900' : 'bg-slate-100 text-slate-700'}`}><span class="size-1.5 shrink-0 rounded-full bg-current" />{children}</span>
    }
  },
})

const Field = defineComponent({
  props: { label: { type: String, required: true } },
  setup(props, { slots }) { return () => <label class="grid min-w-0 content-start gap-1.5 text-sm font-bold">{props.label}{slots.default?.()}</label> },
})
const Note = defineComponent({ setup(_, { slots }) { return () => <div class="portal-note rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm leading-relaxed text-navy">{slots.default?.()}</div> } })
const Title = defineComponent({
  props: { text: String },
  setup(props, { slots }) { return () => <div class="portal-heading"><h2 class="font-display text-2xl font-extrabold tracking-tight sm:text-[30px]">{slots.default?.()}</h2>{props.text && <p class="mt-1.5 text-sm leading-relaxed text-ink sm:text-base">{props.text}</p>}</div> },
})
const Photo = defineComponent({
  props: { src: { type: String, required: true } },
  setup(props, { attrs }) {
    const error = ref(false)
    return () => error.value ? <div role="img" aria-label="Photo unavailable" class={`grid place-items-center bg-navy text-sm text-white ${String(attrs.class || '')}`}>Photo unavailable</div> : <img src={props.src} alt="" onError={() => { error.value = true }} class={attrs.class as any}/>
  },
})
const Logo = defineComponent({
  setup() {
    return () => <span class="inline-flex items-center gap-2.5">
      <span class="grid size-10 place-items-center rounded-[11px] bg-action text-white">
        <svg aria-hidden="true" width="29" height="29" viewBox="0 0 32 32" fill="none">
          <path d="M16 4.5a8.5 8.5 0 0 0-8.5 8.5c0 5 8.5 13.5 8.5 13.5s8.5-8.5 8.5-13.5A8.5 8.5 0 0 0 16 4.5Z" stroke="currentColor" stroke-width="1.9"/>
          <path d="M12 18c8-1 1-5 7.5-7M13 10l1 1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
        </svg>
      </span>
      <span class="font-display text-[23px] font-extrabold tracking-[-.06em]">Agian<span class="text-action">Butuan</span></span>
    </span>
  },
})
const Modal = defineComponent({
  props: { title: { type: String, required: true }, close: { type: Function as PropType<() => void>, required: true }, closeDisabled: Boolean },
  setup(props, { slots }) {
    const dialogRef = ref<HTMLDialogElement | null>(null)
    onMounted(() => { dialogRef.value?.showModal() })
    onBeforeUnmount(() => { dialogRef.value?.close() })
    return () => <dialog ref={dialogRef} aria-label={props.title} onCancel={(event: Event) => { event.preventDefault(); if (!props.closeDisabled) props.close() }} class="portal-dialog m-auto max-h-[88dvh] w-[calc(100%-24px)] max-w-xl overflow-auto rounded-2xl bg-white p-5 text-navy shadow-2xl backdrop:bg-navy/55 sm:p-7"><div class="mb-5 flex items-start justify-between gap-2"><Title>{props.title}</Title><button type="button" aria-label="Close dialog" disabled={props.closeDisabled} onClick={props.close} class="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-blue-50 disabled:opacity-50"><Icon name="close"/></button></div>{slots.default?.()}</dialog>
  },
})

const branches = [
  { name: "Sample Balangay Suites", category: "Accommodation", barangay: "Doongan", icon: "bed", service: "Deluxe overnight stay", price: 2400, policy: "Check-in from 2:00 PM. Date changes depend on room availability.", description: "A quiet city stay with a pool and an easy connection to central Butuan." },
  { name: "Sample Riverside Café", category: "Food & Dining", barangay: "Baan Riverside", icon: "food", service: "Riverside table reservation", price: 650, policy: "Late seating is subject to table availability. Please contact the branch before your seating time.", description: "Riverside dining and Filipino comfort food in a relaxed, open-air setting." },
  { name: "Sample Butuan City Tours", category: "Tours & Activities", barangay: "Libertad", icon: "compass", service: "Balangay heritage tour", price: 1200, policy: "Same-day refunds are unavailable once the guide and transport are dispatched.", description: "Discover Butuan’s river heritage and local history with a guided tour." },
  { name: "Sample Agusan Van Rentals", category: "Transportation & Rentals", barangay: "Bancasi", icon: "car", service: "Private van transfer", price: 1800, policy: "Pickup changes depend on vehicle and driver availability.", description: "Private van transfers from Bancasi and around Butuan City." },
];
type Role = 'Public' | 'Tourist' | 'Booking Coordinator' | 'Provider Representative' | 'Administrator'
const nav: Record<Exclude<Role, "Public">, string[]> = {
  Tourist: ["Overview", "My bookings", "Road disruptions", "Coordination cases", "Messages"],
  "Booking Coordinator": ["Overview", "Assigned cases", "Availability", "Messages"],
  "Provider Representative": ["Branch Overview", "Service listings", "Booking verification", "Requests", "Messages"],
  Administrator: ["Overview", "Applications", "Accounts", "Cases", "Disputes", "Settlements", "Agreements"],
};
const navigationIcons: Record<string, string> = {
  Overview: 'home',
  'My bookings': 'ticket',
  'Road disruptions': 'road',
  'Coordination cases': 'file',
  'Assigned cases': 'file',
  Availability: 'clock',
  'Branch Overview': 'home',
  'Service listings': 'file',
  'Booking verification': 'check',
  Requests: 'headset',
  Messages: 'message',
  Applications: 'users',
  Accounts: 'users',
  Cases: 'file',
  Disputes: 'shield',
  Settlements: 'ticket',
  Agreements: 'shield',
};
const actions = ["Late arrival", "Reschedule", "Cancel", "Cancel with refund consideration", "Ask for an alternative"];
const incidentTypes = ["Public transport breakdown", "Flat tire", "Landslide", "Flooding", "Road closure", "Other road disruption"];
const card = 'portal-card border';
const panel = `${card} portal-panel`;
const detailCard = `${card} portal-detail-card`;
const publicPanel = 'portal-card rounded-2xl border border-line bg-white p-5 shadow-[0_2px_7px_#172b5206] sm:p-6';

type DashboardCount = { label: string; value: number }
type DashboardStat = DashboardCount & { icon: string; open?: () => void }

function dashboardStats(stats: DashboardStat[]) {
  return <div class="portal-stats">{stats.map(({ label, value, icon, open }) => {
    const content = <>
      <span class="portal-stat-icon"><Icon name={icon} size={19}/></span>
      <span class="portal-stat-text">
        <span class="portal-stat-label">{label}</span>
        <strong class="portal-stat-value">{value}</strong>
      </span>
      {open && <span class="portal-stat-arrow"><Icon name="arrow" size={17}/></span>}
    </>
    return open
      ? <button key={label} type="button" class="portal-stat" onClick={open}>{content}</button>
      : <div key={label} class="portal-stat">{content}</div>
  })}</div>
}

function portalPageIntro(description: string, actions?: VNodeChild) {
  return <div class="portal-page-intro">
    <p>{description}</p>
    {actions}
  </div>
}

function dashboardChart(title: string, counts: DashboardCount[], empty: string) {
  const max = Math.max(...counts.map(({ value }) => value))
  return <section class={`${detailCard} portal-chart`} aria-label={title}>
    <header class="portal-card-header"><h2>{title}</h2></header>
    <div class="portal-card-body">
      {max ? <ul class="portal-chart-bars" style={{ '--portal-chart-columns': counts.length }}>{counts.map(({ label, value }) => <li key={label} class="portal-chart-item" style={{ '--portal-bar-fill': `${value / max * 100}%` }}>
      <span class="portal-chart-label">{label}</span>
      <div class="portal-chart-track">
        <span class="portal-chart-bar" aria-hidden="true"/>
        <strong class="portal-chart-value">{value}</strong>
      </div>
      </li>)}</ul> : <p class="portal-chart-empty">{empty}</p>}
    </div>
  </section>
}

function dashboardActivity(title: string, counts: DashboardCount[], empty: string) {
  return <div class="portal-dashboard-activity">{dashboardChart(title, counts, empty)}<PortalCalendar/></div>
}

const input = "portal-input min-h-11 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-navy placeholder:text-ink focus-visible:outline-action";
const wrap = "mx-auto w-full max-w-[1440px] px-4 sm:px-8 xl:px-16";
const peso = (value: number) => `₱${value.toLocaleString("en-PH")}`;
const phtFormat = new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' })
const localTime = (date: string | number) => {
  const parsed = new Date(date)
  return Number.isFinite(parsed.getTime()) ? phtFormat.format(parsed) + ' PHT' : 'Not recorded'
}
const relative = (hours: number) => new Date(Date.now() + hours * 3600000).toISOString();
const dateInput = (hours: number) => new Date(Date.now() + (hours + 8) * 3600000).toISOString().slice(0, 16);
const fromLocal = (v: string) => new Date(`${v}+08:00`).toISOString();
const phtDay = (timestamp: number) => Math.floor((timestamp + 8 * 3600000) / 86400000)

type Booking = { id: string; branch: number; providerId?: string; serviceId?: string | null; holder: string; touristId?: string; reference: string; service: string; channel: string; schedule: string; proof: string; status: string; policy: string; reason?: string; actions?: string[]; cancelled?: boolean };
type Report = { id?: string; type: string; apiType?: string; time: string; place: string; impact: string; evidence: string[]; resolved?: boolean };
type Offer = { id?: string; status?: string; time: string; extra: number; refund: number; expires: string; terms: string };
type Item = { id: string; bookingId?: string; activeBookingKey?: string | null; action: string; instructions?: string; stage: string; apiStatus?: string; offer?: Offer; reason?: string };
type Case = { id: string; displayId?: string; apiStatus?: string; report: Report; items: Item[]; deadline: string; preferences: string; review: string; reason: string; coordinator: string; coordinatorId?: string; touristName?: string; authorized: boolean; payment: string; checkoutUrl?: string; completed: boolean; completedAt?: string; requiresAdminReview?: boolean; acknowledged: boolean; dispute: string; disputeId?: string; resolution: string; adjustment: number; payout: string; paidOutCents?: number; events: string[]; incidentUpdates?: string[]; quoteCents?: number; paymentAmountCents?: number; commissionCents?: number; earningsCents?: number; earningsOwnerId?: string; holdReason?: string };
type Application = { id: number; apiId?: string; role: Role; name: string; email: string; status: string; reason: string; details: string; history: string[]; branch?: number; category?: string; score?: number; responses?: string[]; images?: string[]; references?: string[] };
type AssignmentCoordinator = {
  userId: string
  available: boolean
  payoutReady: boolean
  affiliations?: string | null
  linkUserId: { name: string; approval: string }
}
type Listing = { id: number; apiId?: string; branch: number; name: string; price: number | null; archived: boolean; description?: string; category?: string; priceUnit?: string };
type BranchProfile = { apiId?: string; name: string; category: string; barangay: string; address: string; contact: string; hours: string; policy: string; description: string; bookingUrl?: string };

function bookingStatusCounts(reservations: Booking[]) {
  const pending = reservations.filter(booking => booking.status === 'Pending verification').length
  const verified = reservations.filter(booking => booking.status === 'Verified').length
  const rejected = reservations.filter(booking => booking.status === 'Rejected').length
  return { pending, verified, chart: [{ label: 'Pending verification', value: pending }, { label: 'Verified', value: verified }, { label: 'Rejected', value: rejected }] }
}
const seedBookings: Booking[] = [
  { id: "AB-R104", branch: 1, holder: "Mia Santos", reference: "RC-2184", service: branches[1].service, channel: "Direct message", schedule: relative(3), proof: "riverside-confirmation.pdf", status: "Verified", policy: "Late arrival or reschedule" },
  { id: "AB-R105", branch: 2, holder: "Mia Santos", reference: "BT-3401", service: branches[2].service, channel: "Direct website", schedule: relative(4), proof: "butuan-tour-receipt.pdf", status: "Verified", policy: "Cancellation or refund consideration subject to policy" },
];
const seedApplications: Application[] = [
  { id: 1, role: "Booking Coordinator", name: "Jules Reyes", email: "jules@example.test", status: "Approved", reason: "", details: "Tourism assistance experience · Jules-ID.pdf · Assessment: 10/10", history: ["Submitted", "Approved by administrator"] },
  { id: 2, role: "Booking Coordinator", name: "Leah Cruz", email: "leah@example.test", status: "Approved", reason: "", details: "Local visitor assistance · Leah-ID.pdf · Assessment: 9/10", history: ["Submitted", "Approved by administrator"] },
  { id: 3, role: "Booking Coordinator", name: "Noel Garcia", email: "noel@example.test", status: "Pending", reason: "", details: "Guest services experience · Noel-ID.pdf · Assessment: 8/10", history: ["Submitted"] },
  ...branches.map((b, i): Application => ({ id: i + 4, role: "Provider Representative", name: ["Paolo Lim", "Ana Flores", "Marco Dela Cruz", "Liza Tan"][i], email: `branch${i}@example.test`, status: "Approved", reason: "", details: `${b.name} · ${b.barangay} · Branch-permit.pdf`, history: ["Submitted", "Approved by administrator"], branch: i, category: b.category })),
  { id: 8, role: "Provider Representative", name: "Rina Uy", email: "rina@example.test", status: "Needs revision", reason: "Please provide a valid branch permit reference.", details: "Sample North Café · Food & Dining", history: ["Submitted", "Revision requested: Branch permit required"], branch: 4, category: "Food & Dining" },
];
const assessment = [
  ["Who controls the original reservation?", "The provider", "The coordinator"],
  ["Who accepts the exact terms of an offer?", "The tourist", "The administrator"],
  ["When can a provider request be sent?", "After authorization and confirmed payment", "Before authorization"],
  ["What does the platform fee cover?", "Coordination assistance", "The original reservation"],
  ["What happens after a tourist accepts?", "Await provider confirmation", "Immediately mark confirmed"],
  ["Can an unverified booking join the case?", "No", "Yes"],
  ["Who should see private case evidence?", "Authorized case participants only", "The public"],
  ["What happens after reassignment?", "Renew tourist authorization", "Resume without approval"],
  ["Does a refund denial cancel the reservation?", "No, it stays unchanged", "Yes, automatically"],
  ["What happens to payout during an open dispute?", "It goes on hold", "It is automatically recorded"],
];
const f = (data: FormData, key: string) => String(data.get(key) || "").trim();
const handle = (run: (data: FormData) => void | Promise<void>) => (event: SubmitEvent) => { event.preventDefault(); void run(new FormData(event.currentTarget as HTMLFormElement)); };
const endStages = ["Confirmed", "Declined", "Offer declined", "Withdrawn"];
const applicationRoles = ['Booking Coordinator', 'Provider Representative'] as const
const applicationStatuses = ['All statuses', 'Pending', 'Approved', 'Rejected'] as const
const caseMonitorStatuses = ['All cases', 'Pending', 'Withdrawn', 'Successful', 'Completed'] as const
const checkoutStates: Record<string, string> = { CREATING: 'Checking', PENDING: 'Checking', EXPIRED: 'Expired', FAILED: 'Failed' }
type CheckoutAttempt = { status: string; checkoutUrl?: string | null; reference?: string }
type CheckoutStatus = { payment: unknown; attempt: CheckoutAttempt | null }
const presentationNote = (offerId: string) => `Offer presented to tourist (AgianButuan reference: ${offerId})`
const stageLabel = (i: Item) => i.stage === "Declined" && i.action === actions[3] ? "Refund denied" : i.stage;

export default defineComponent({
  name: 'FigmaApp',
  setup() {
    const route = useRoute()
    const router = useRouter()
    const revision = ref(0)
    const rerender = () => { revision.value += 1 }
    function setter<T>(read: () => T, write: (value: T) => void) {
      return (next: T | ((previous: T) => T)) => {
        const value = typeof next === 'function' ? (next as (previous: T) => T)(read()) : next
        write(value)
        rerender()
      }
    }

    let role: Role = 'Public'; const setRole = setter(() => role, value => { role = value })
    let view = 'Home'; const setView = setter(() => view, value => { view = value })
    let mobile = false; const setMobile = setter(() => mobile, value => { mobile = value })
    let category = 'All categories'; const setCategory = setter(() => category, value => { category = value })
    let branch = 0; const setBranch = setter(() => branch, value => { branch = value })
    let dialog: { title: string; body: VNodeChild | (() => VNodeChild) } | null = null; const setDialog = setter(() => dialog, value => { dialog = value })
    let toast = ''
    let toastTimer: ReturnType<typeof setTimeout> | undefined
    const setToast = (value: string) => {
      toast = value
      rerender()
      if (toastTimer) clearTimeout(toastTimer)
      if (value) toastTimer = setTimeout(() => { toast = ''; rerender() }, 4500)
    }
    let authRole: Role = 'Tourist'; const setAuthRole = setter(() => authRole, value => { authRole = value })
    let email = ''; const setEmail = setter(() => email, value => { email = value })
    let registration: { application?: Application; profile?: BranchProfile; signup: boolean; name: string } | null = null; const setRegistration = setter(() => registration, value => { registration = value })
    let tourist = ''; const setTourist = setter(() => tourist, value => { tourist = value })
    let applications: Application[] = []; const setApplications = setter(() => applications, value => { applications = value })
    let identity = 0; const setIdentity = setter(() => identity, value => { identity = value })
    const applicationRole = ref<(typeof applicationRoles)[number]>()
    const applicationStatus = ref<(typeof applicationStatuses)[number]>('All statuses')
    const applicationSelection = ref<string>()
    let bookingId = ''; const setBookingId = setter(() => bookingId, value => { bookingId = value })
    let bookings: Booking[] = []; const setBookings = setter(() => bookings, value => { bookings = value })
    let report: Report | null = null; const setReport = setter(() => report, value => { report = value })
    const startNewReport = ref(false)
    const reportFilter = ref('')
    const editingReportId = ref('')
    const reportLocation = ref('')
    const evidenceRemovals = ref(0)
    const evidenceRevisions = ref<Record<string, number>>({})
    let selected: Record<string, string> = {}; const setSelected = setter(() => selected, value => { selected = value })
    let cases: Case[] = []; const setCases = setter(() => cases, value => { cases = value })
    let caseId = ''; const setCaseId = setter(() => caseId, value => { caseId = value })
    const caseMonitorStatus = ref<(typeof caseMonitorStatuses)[number]>('All cases')
    const caseMonitorSearch = ref('')
    let availability: Record<string, boolean> = { 'Jules Reyes': true, 'Leah Cruz': true }; const setAvailability = setter(() => availability, value => { availability = value })
    let payoutReady: Record<string, boolean> = { 'Jules Reyes': true, 'Leah Cruz': true }; const setPayoutReady = setter(() => payoutReady, value => { payoutReady = value })
    let listings: Listing[] = []; const setListings = setter(() => listings, value => { listings = value })
    const providerServices = ref<Listing[]>([])
    const providerServicesError = ref('')
    let profiles: BranchProfile[] = []; const setProfiles = setter(() => profiles, value => { profiles = value })
    let reports: Report[] = []; const setReports = setter(() => reports, value => { reports = value })
    let providerRequests: any[] = []; const setProviderRequests = setter(() => providerRequests, value => { providerRequests = value })
    let coordinatorProfile: any = null; const setCoordinatorProfile = setter(() => coordinatorProfile, value => { coordinatorProfile = value })
    let assessmentItems: { question: string; choices: string[] }[] = assessment.map(([question, first, second]) => ({ question, choices: [first, second] }))
    const setAssessmentItems = setter(() => assessmentItems, value => { assessmentItems = value })
    let demoResendProof = ''
    let pendingProviderId = ''
    let verificationToken = ''; const setVerificationToken = setter(() => verificationToken, value => { verificationToken = value })
    const evidenceDrafts = ref<Record<string, File[]>>({})
    let backendHealth: any = null; const setBackendHealth = setter(() => backendHealth, value => { backendHealth = value })
    let backendError = ''; const setBackendError = setter(() => backendError, value => { backendError = value })
    let apiBusy = false; const setApiBusy = setter(() => apiBusy, value => { apiBusy = value })
    const checkoutBusy = ref(false)
    const checkoutErrors = ref<Record<string, string>>({})
    const bookingLoadError = ref('')
    const session = useSessionStore()
    const records = useRecordsStore()
    const bookingEditor = ref<InstanceType<typeof BookingForm>>()
    const removedBookings = useLocalStorage<Record<string, string>>(
      () => `agianbutuan:removed-bookings:${session.user?.id ?? ''}`, {}, { writeDefaults: false, initOnMounted: true },
    )
    const bookingToday = ref(phtDay(Date.now()))
    watch(() => route.path, (path, _, onCleanup) => {
      if (!import.meta.client || path !== '/workspace/my-bookings') return
      const updateDay = () => { bookingToday.value = phtDay(Date.now()) }
      updateDay()
      const timer = window.setInterval(updateDay, 60_000)
      onCleanup(() => window.clearInterval(timer))
    }, { immediate: true })
    const accountEditor = ref<InstanceType<typeof PortalAccount>>()
    const portalMenuButton = ref<HTMLButtonElement>()

    const apiRoleToUi = (value: string): Role => ({ TOURIST: 'Tourist', PROVIDER: 'Provider Representative', COORDINATOR: 'Booking Coordinator', ADMIN: 'Administrator' } as Record<string, Role>)[value] || 'Public'
    const uiRoleToApi = (value: Role) => ({ Tourist: 'TOURIST', 'Provider Representative': 'PROVIDER', 'Booking Coordinator': 'COORDINATOR', Administrator: 'ADMIN', Public: 'TOURIST' } as Record<Role, string>)[value]
    const categoryToUi = (value: string) => ({ ACCOMMODATION: 'Accommodation', FOOD_AND_DINING: 'Food & Dining', TOURS_AND_ACTIVITIES: 'Tours & Activities', TRANSPORTATION_AND_RENTALS: 'Transportation & Rentals' } as Record<string, string>)[value] || value
    const categoryToApi = (value: string) => ({ Accommodation: 'ACCOMMODATION', 'Food & Dining': 'FOOD_AND_DINING', 'Tours & Activities': 'TOURS_AND_ACTIVITIES', 'Transportation & Rentals': 'TRANSPORTATION_AND_RENTALS' } as Record<string, string>)[value] || 'ACCOMMODATION'
    const actionToApi = (value: string) => ({ 'Late arrival': 'LATE_ARRIVAL', Reschedule: 'RESCHEDULE', Cancel: 'CANCEL', 'Cancel with refund consideration': 'CANCEL_WITH_REFUND', 'Ask for an alternative': 'ALTERNATIVE' } as Record<string, string>)[value] || 'LATE_ARRIVAL'
    const actionToUi = (value: string) => ({ LATE_ARRIVAL: 'Late arrival', RESCHEDULE: 'Reschedule', CANCEL: 'Cancel', CANCEL_WITH_REFUND: 'Cancel with refund consideration', ALTERNATIVE: 'Ask for an alternative' } as Record<string, string>)[value] || value
    const incidentToApi = (value: string) => ({ 'Public transport breakdown': 'PUBLIC_TRANSPORT_BREAKDOWN', 'Flat tire': 'FLAT_TIRE', Landslide: 'LANDSLIDE', Flooding: 'ROAD_FLOODING', 'Road closure': 'ROAD_CLOSURE', 'Other road disruption': 'UNEXPECTED_ROAD_OBSTRUCTION' } as Record<string, string>)[value] || 'UNEXPECTED_ROAD_OBSTRUCTION'
    const incidentToUi = (value: string) => ({ PUBLIC_TRANSPORT_BREAKDOWN: 'Public transport breakdown', FLAT_TIRE: 'Flat tire', LANDSLIDE: 'Landslide', ROAD_FLOODING: 'Flooding', ROAD_CLOSURE: 'Road closure', BRIDGE_DAMAGE: 'Road closure', ACCIDENT_ROAD_OBSTRUCTION: 'Other road disruption', UNEXPECTED_ROAD_OBSTRUCTION: 'Other road disruption', ENGINE_FAILURE: 'Other road disruption', VEHICLE_OVERHEATING: 'Other road disruption', MECHANICAL_BREAKDOWN: 'Other road disruption', VEHICLE_ACCIDENT: 'Other road disruption' } as Record<string, string>)[value] || value
    const itemStageToUi = (value: string) => ({ PENDING: 'Not sent', SENT: 'Sent', OFFERED: 'Offer available', ACCEPTED: 'Awaiting provider confirmation', CONFIRMED: 'Confirmed', DECLINED: 'Declined', WITHDRAWN: 'Withdrawn' } as Record<string, string>)[value] || value

    async function request<T = any>(path: string, options: any = {}) {
      if (session.token) return await session.request<T>(path, options)
      return await api<T>(path, options)
    }

    async function loadDirectory() {
      const providers = await api<any[]>('/providers')
      records.save('/providers', providers)
      const nextProfiles: BranchProfile[] = providers.map(provider => ({
        apiId: provider.id,
        name: provider.name,
        category: categoryToUi(provider.category),
        barangay: provider.barangay,
        address: provider.address,
        contact: provider.contact,
        hours: provider.supportHours,
        policy: provider.policy,
        bookingUrl: provider.bookingUrl || '',
        description: provider.services?.[0]?.description || 'Approved tourism service provider in Butuan City.',
      }))
      setProfiles(nextProfiles)
      const nextListings = providers.flatMap((provider, index) => (provider.services || []).map((service: any, serviceIndex: number) =>
        mapListing(service, index, serviceIndex)))
      setListings(nextListings)
      const signedInBranch = session.user?.branch?.id
      if (signedInBranch) {
        const found = nextProfiles.findIndex(profile => profile.apiId === signedInBranch)
        if (found >= 0) setBranch(found)
      }
      return providers
    }

    function mapListing(service: any, branchIndex: number, index: number): Listing {
      return {
        id: branchIndex * 1000 + index + 1,
        apiId: service.id,
        branch: branchIndex,
        name: service.name,
        price: service.priceCents == null ? null : service.priceCents / 100,
        archived: Boolean(service.archived),
        description: service.description,
        category: categoryToUi(service.category),
        priceUnit: service.priceUnit || '',
      }
    }

    function mapBooking(raw: any, touristId?: string): Booking {
      const providerIndex = profiles.findIndex(profile => profile.apiId === raw.providerId)
      return {
        id: raw.id,
        branch: providerIndex,
        providerId: raw.providerId,
        serviceId: raw.serviceId,
        holder: raw.holder,
        touristId: raw.touristId || raw.tourist?.id || touristId,
        reference: raw.reference || '',
        service: raw.serviceName,
        channel: raw.channel,
        schedule: raw.startsAt,
        proof: raw.proof,
        status: raw.status === 'VERIFIED' ? 'Verified' : raw.status === 'REJECTED' ? 'Rejected' : 'Pending verification',
        cancelled: raw.reservationOutcome === 'CANCELLED',
        policy: raw.policy || '',
        reason: raw.reviewNote || '',
        actions: (raw.actions || []).map(actionToUi),
      }
    }

    function mapReport(raw: any, history?: any): Report {
      if (!raw) return { type: '', time: '', place: '', impact: '', evidence: [] }
      const evidenceFiles = history?.report?.linkedDisruptionEvidenceReportId || []
      return {
        id: raw.id,
        type: incidentToUi(raw.type),
        apiType: raw.type,
        time: raw.occurredAt,
        place: raw.location,
        impact: raw.impact,
        evidence: evidenceFiles.map((file: any) => file.fileName || file.reference).filter(Boolean).length
          ? evidenceFiles.map((file: any) => file.fileName || file.reference).filter(Boolean)
          : raw.evidence ? [raw.evidence] : [],
        resolved: Boolean(raw.resolvedAt),
      }
    }

    function mapCase(raw: any, detail: any, history: any, thread: any[], checkout?: CheckoutStatus): Case {
      const source = detail || raw
      const embeddedBookings = (source.items || []).map((item: any) => item.booking).filter(Boolean)
      if (embeddedBookings.length) {
        setBookings(previous => {
          const byId = new Map(previous.map((booking: Booking) => [booking.id, booking]))
          for (const booking of embeddedBookings) {
            // The tourist's booking list is the authority for its current verification status.
            if (session.user?.role === 'TOURIST' && byId.has(booking.id)) continue
            byId.set(booking.id, mapBooking(booking, source.tourist?.id || source.touristId))
          }
          return [...byId.values()]
        })
      }
      const historyDisputes = history?.linkedDisputeCaseId || []
      const openDispute = historyDisputes.find((entry: any) => entry.activeKey) ||
        [...historyDisputes].reverse().find((entry: any) => entry.status !== 'WITHDRAWN')
      const attempts = history?.linkedPaymentAttemptCaseId || []
      const attempt = checkout ? checkout.attempt : attempts[attempts.length - 1]
      const paymentState = source.payment || checkout?.payment ? 'Confirmed' : checkoutStates[attempt?.status] ?? 'Not started'
      const rawSettlement = history?.linkedCaseSettlementCaseId
      const settlement = Array.isArray(rawSettlement) ? rawSettlement[0] : rawSettlement
      const rawPayout = history?.linkedPayoutRecordCaseId
      const recordedPayout = Array.isArray(rawPayout) ? rawPayout.at(-1) : rawPayout
      const presented = new Set(thread.filter(message => message.senderId === source.coordinatorId)
        .map(message => offerPresentation.exec(message.body || '')?.[1]).filter(Boolean))
      const itemList: Item[] = (source.items || []).map((item: any) => {
        const offers = [...(item.offers || [])].sort((a: any, b: any) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
        const offer = offers[0]
        return {
          id: item.id,
          bookingId: item.bookingId || item.booking?.id,
          activeBookingKey: item.activeBookingKey,
          action: actionToUi(item.action),
          instructions: item.instructions || '',
          apiStatus: item.status,
          stage: item.status === 'OFFERED' && offer?.id && presented.has(offer.id) ? 'Offer presented' : itemStageToUi(item.status),
          reason: item.resultNote || '',
          offer: offer ? {
            id: offer.id,
            status: offer.status,
            time: offer.proposedStart || '',
            extra: (offer.additionalCents || 0) / 100,
            refund: (offer.refundCents || 0) / 100,
            expires: offer.expiresAt,
            terms: offer.terms,
          } : undefined,
        }
      })
      const status = source.status
      const review = ['AWAITING_PAYMENT', 'IN_PROGRESS', 'COMPLETED'].includes(status) ? 'Eligible' : status === 'NEEDS_INFORMATION' ? 'Needs more information' : status === 'REJECTED' ? 'Rejected' : 'Pending review'
      const assignmentEvents = (history?.linkedCoordinatorAssignmentCaseId || []).map((entry: any) => `${entry.endedAt ? 'Coordinator assignment ended' : 'Coordinator assigned'} · ${localTime(entry.createdAt)}`)
      const updateEvents = (history?.linkedCaseIncidentUpdateCaseId || []).map((entry: any) =>
        [entry.note, entry.reference, localTime(entry.createdAt)].filter(Boolean).join(' · '))
      const deadlineText = (source.items || []).map((item: any) => item.instructions?.split('\n')
        .find((line: string) => line.startsWith('Decision deadline (PHT): '))?.slice('Decision deadline (PHT): '.length)).find(Boolean)
      const quoteEvents = (history?.linkedCaseQuoteCaseId || []).map((entry: any) => `Coordination quote recorded · ${localTime(entry.createdAt)}`)
      const paymentEvents = attempts.map((entry: any) => `Payment ${entry.status.toLowerCase()} · ${entry.reference}`)
      return {
        id: source.id,
        displayId: `AB-${String(source.id).slice(0, 8).toUpperCase()}`,
        apiStatus: status,
        report: mapReport(source.report, history),
        items: itemList,
        deadline: source.deadline || (deadlineText ? fromLocal(deadlineText) : new Date(Date.parse(source.createdAt || new Date().toISOString()) + 48 * 3600000).toISOString()),
        preferences: source.preferences || (source.items || []).map((item: any) => item.instructions?.split('\n').find((line: string) => line.startsWith('Preferences: '))?.slice('Preferences: '.length)).find(Boolean) || '',
        review,
        reason: source.reviewNote || '',
        coordinator: detail?.coordinator?.name || source.coordinator?.name || '',
        coordinatorId: source.coordinatorId || source.coordinator?.id,
        touristName: source.tourist?.name || source.touristName,
        authorized: Boolean(source.authorizedAt),
        payment: paymentState,
        checkoutUrl: attempt?.status === 'PENDING' ? attempt.checkoutUrl || undefined : undefined,
        completed: status === 'COMPLETED',
        completedAt: source.completedAt,
        requiresAdminReview: Boolean(source.createdAt && source.report && (
          !source.report.evidence || Date.parse(source.createdAt) - Date.parse(source.report.occurredAt) > 86_400_000
        )),
        acknowledged: Boolean(source.acknowledgedAt),
        dispute: openDispute?.reason || '',
        disputeId: openDispute?.id,
        resolution: openDispute?.resolution || '',
        adjustment: (settlement?.refundedCents ?? 0) / 100,
        payout: recordedPayout?.reference || source.payment?.payoutReference || '',
        paidOutCents: recordedPayout?.amountCents ?? 0,
        commissionCents: settlement?.commissionCents ?? source.payment?.commissionCents ?? 0,
        earningsCents: settlement?.earningsCents ?? source.payment?.earningsCents ?? 0,
        earningsOwnerId: settlement?.coordinatorId ?? source.payment?.coordinatorId,
        holdReason: source.payment?.holdReason || '',
        events: [...assignmentEvents, ...quoteEvents, ...paymentEvents, ...updateEvents].sort(),
        incidentUpdates: updateEvents,
        quoteCents: source.quoteCents ?? source.payment?.amountCents ?? 0,
        paymentAmountCents: source.payment?.amountCents || 0,
      }
    }

    function mapApplication(raw: any, index: number): Application {
      const roleValue = apiRoleToUi(raw.role)
      const appRecord = raw.linkedProfessionalApplicationUserId || raw
      const reviews = appRecord.linkedApplicationReviewApplicationId || []
      const branchId = raw.branch?.id
      const branchIndex = profiles.findIndex(profile => profile.apiId === branchId)
      const rawStatus = appRecord.status || raw.approval
      const status = rawStatus === 'APPROVED' ? 'Approved' : rawStatus === 'REJECTED' ? 'Rejected' : rawStatus === 'NEEDS_REVISION' ? 'Needs revision' : rawStatus === 'WITHDRAWN' ? 'Withdrawn' : 'Pending'
      return {
        id: index + 1,
        apiId: raw.id || raw.userId,
        role: roleValue,
        name: raw.name || session.user?.name || 'Applicant',
        email: raw.email || session.user?.email || '',
        status,
        reason: raw.reviewNote || reviews[reviews.length - 1]?.reason || '',
        details: raw.applicationNote || appRecord.background || (raw.branch ? `${raw.branch.name} · ${raw.branch.barangay} · ${categoryToUi(raw.branch.category)}` : ''),
        history: reviews.map((review: any) => `${review.decision}: ${review.reason} · ${localTime(review.createdAt)}`),
        branch: branchIndex >= 0 ? branchIndex : undefined,
        category: raw.branch ? categoryToUi(raw.branch.category) : undefined,
        score: appRecord.assessmentScore,
        images: Array.isArray(appRecord.attachmentRefs) ? appRecord.attachmentRefs.filter(isApplicationImageReference) : [],
      }
    }

    async function refreshWorkspace() {
      const current = session.user
      if (!current) return
      if (workspaceUserId !== current.id) {
        setBookings([]); setCases([]); setApplications([]); setReports([]); setReport(null)
        providerServices.value = []
        providerServicesError.value = ''
        setCoordinatorProfile(null)
        evidenceDrafts.value = {}; evidenceRevisions.value = {}; reportFilter.value = ''
        reportLocation.value = ''; startNewReport.value = false; editingReportId.value = ''
        setSelected({}); setCaseId(''); setBookingId('')
        applicationRole.value = undefined; applicationStatus.value = 'All statuses'; applicationSelection.value = undefined
        caseMonitorStatus.value = 'All cases'; caseMonitorSearch.value = ''
        checkoutErrors.value = {}
      }
      if (current.role === 'TOURIST') bookingLoadError.value = ''
      setBackendError('')
      setApiBusy(true)
      try {
        const uiRole = apiRoleToUi(current.role)
        workspaceUserId = current.id
        if (route.path.startsWith('/workspace/')) setRole(uiRole)
        setEmail(current.email)
        setTourist(current.name)
        const staff = current.role === 'PROVIDER' || current.role === 'COORDINATOR'
        const ownApplication = staff ? await session.request<any>('/applications/me') : null
        if (staff && (current.approval !== 'APPROVED' || (typeof ownApplication?.status === 'string' && ownApplication.status !== 'APPROVED'))) {
          const ownStatus = ownApplication?.status === 'WITHDRAWN' ? 'Withdrawn' : ownApplication?.status === 'NEEDS_REVISION' ? 'Needs revision' : ownApplication?.status === 'REJECTED' ? 'Rejected' : 'Pending'
          setApplications([{
            id: 1, apiId: current.id, role: uiRole, name: current.name, email: current.email,
            status: ownStatus, reason: current.reviewNote || '',
            details: ownApplication?.background || current.applicationNote || '',
            history: (ownApplication?.linkedApplicationReviewApplicationId || []).map((review: any) =>
              `${review.decision}: ${review.reason} · ${localTime(review.createdAt)}`),
            references: Array.isArray(ownApplication?.attachmentRefs) ? ownApplication.attachmentRefs.filter((value: unknown) => typeof value === 'string') : [],
          }])
          setIdentity(1)
          return
        }
        await loadDirectory()

        if (current.role === 'TOURIST' || current.role === 'PROVIDER') {
          const rawBookings = await session.request<any[]>('/bookings')
          setBookings(rawBookings.map(booking => mapBooking(booking, current.role === 'TOURIST' ? current.id : undefined)))
          if (rawBookings[0]) setBookingId(rawBookings[0].id)
        }

        if (current.role === 'TOURIST') {
          const rawReports = await session.request<any[]>('/disruptions')
          const mappedReports = rawReports.map((entry: any) => mapReport(entry))
          setReports(mappedReports)
          if (mappedReports.length) {
            const existing = mappedReports.find(entry => entry.id === report?.id)
            const chosen = existing || mappedReports[0]
            setReport(chosen)
          } else setReport(null)
        }

        if (current.role === 'TOURIST' || current.role === 'COORDINATOR' || current.role === 'ADMIN') {
          const rawCases = await session.request<any[]>('/cases')
          const mapped = await Promise.all(rawCases.map(async (entry: any) => {
            let detail = entry
            let history: any = null
            try { detail = await session.request(`/cases/${entry.id}`) } catch {}
            try { history = await session.request(`/cases/${entry.id}/history`) } catch {}
            const currentCase = detail || entry
            const canReadConversation = ['TOURIST', 'COORDINATOR'].includes(current.role) && currentCase.coordinatorId
            const needsCheckoutStatus = current.role === 'TOURIST' && currentCase.status === 'AWAITING_PAYMENT' && currentCase.authorizedAt
            const [thread, checkout] = await Promise.all([
              canReadConversation ? session.request<any[]>(`/cases/${entry.id}/messages`).catch(() => []) : [],
              needsCheckoutStatus ? session.request<CheckoutStatus>(`/cases/${entry.id}/payment`).catch(() => undefined) : undefined,
            ])
            return mapCase(entry, detail, history, thread, checkout)
          }))
          setCases(mapped)
          if (mapped.length && !mapped.some(entry => entry.id === caseId)) setCaseId(mapped[0].id)
        }

        if (current.role === 'PROVIDER') {
          const requests = await session.request<any[]>('/provider/requests')
          setProviderRequests(requests)
          const syntheticCases: Case[] = requests.map((entry: any) => {
            const offer = [...(entry.offers || [])].sort((a: any, b: any) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0]
            const branchIndex = profiles.findIndex(profile => profile.apiId === entry.booking?.providerId)
            const mappedItem: Item = {
              id: entry.id,
              bookingId: entry.booking?.id,
              action: actionToUi(entry.action),
              stage: itemStageToUi(entry.status),
              apiStatus: entry.status,
              reason: entry.resultNote || '',
              offer: offer ? { id: offer.id, status: offer.status, time: offer.proposedStart || '', extra: (offer.additionalCents || 0) / 100, refund: (offer.refundCents || 0) / 100, expires: offer.expiresAt, terms: offer.terms } : undefined,
            }
            return {
              id: entry.id,
              displayId: `REQ-${String(entry.id).slice(0, 8).toUpperCase()}`,
              report: { type: incidentToUi(entry.case?.report?.type || ''), time: entry.case?.report?.occurredAt || new Date().toISOString(), place: '', impact: '', evidence: [] },
              items: [mappedItem], deadline: entry.booking?.startsAt || new Date().toISOString(), preferences: '', review: 'Eligible', reason: '', coordinator: entry.case?.coordinator?.name || 'Booking coordinator', authorized: true, payment: 'Confirmed', completed: false, acknowledged: false, dispute: '', resolution: '', adjustment: 0, payout: '', events: [],
            }
          })
          setCases(syntheticCases)
          if (syntheticCases.length && !syntheticCases.some(entry => entry.id === caseId)) setCaseId(syntheticCases[0].id)
        }

        if (current.role === 'COORDINATOR') {
          setCoordinatorProfile(await session.request('/coordinator/profile'))
          const idx = profiles.findIndex(profile => profile.apiId === current.branch?.id)
          const ownStatus = ownApplication?.status === 'WITHDRAWN' ? 'Withdrawn' : ownApplication?.status === 'NEEDS_REVISION' ? 'Needs revision' : ownApplication?.status === 'REJECTED' ? 'Rejected' : ownApplication?.status === 'PENDING' ? 'Pending' : current.approval === 'APPROVED' ? 'Approved' : 'Pending'
          setApplications([{
            id: 1, apiId: current.id, role: uiRole, name: current.name, email: current.email,
            status: ownStatus, reason: current.reviewNote || '',
            details: current.applicationNote || ownApplication?.background || '', history: [], branch: idx >= 0 ? idx : undefined,
          }])
          setIdentity(1)
          setAvailability({ [current.name]: Boolean(coordinatorProfile?.available) })
          setPayoutReady({ [current.name]: Boolean(coordinatorProfile?.payoutReady) })
        } else if (current.role === 'PROVIDER') {
          const ownBranch = current.branch || null
          const idx = profiles.findIndex(profile => profile.apiId === (ownBranch?.id || current.branch?.id))
          if (ownBranch && idx >= 0) setProfiles(previous => previous.map((profile, index) => index === idx ? {
            ...profile, name: ownBranch.name, barangay: ownBranch.barangay, address: ownBranch.address,
            contact: ownBranch.contact, hours: ownBranch.supportHours, policy: ownBranch.policy,
            bookingUrl: ownBranch.bookingUrl || '', category: ownBranch.category ? categoryToUi(ownBranch.category) : profile.category,
          } : profile))
          const ownStatus = ownApplication?.status === 'WITHDRAWN' ? 'Withdrawn' : ownApplication?.status === 'NEEDS_REVISION' ? 'Needs revision' : ownApplication?.status === 'REJECTED' ? 'Rejected' : ownApplication?.status === 'PENDING' ? 'Pending' : current.approval === 'APPROVED' ? 'Approved' : 'Pending'
          setApplications([{
            id: 1, apiId: current.id, role: uiRole, name: current.name, email: current.email,
            status: ownStatus, reason: current.reviewNote || '',
            details: current.applicationNote || ownApplication?.background || '', history: [], branch: idx >= 0 ? idx : undefined, category: current.branch?.category ? categoryToUi(current.branch.category) : undefined,
          }])
          setIdentity(1)
          if (idx >= 0) {
            setBranch(idx)
            providerServicesError.value = ''
            try {
              const services = await session.request<any[]>('/services')
              if (session.user?.id === current.id) providerServices.value = services.map((service, index) => mapListing(service, idx, index))
            } catch (error) {
              if (session.user?.id === current.id) providerServicesError.value = (error as Error).message
            }
          }
        } else if (current.role === 'ADMIN') {
          const rawApps = await session.request<any[]>('/admin/applications')
          setApplications(rawApps.map(mapApplication))
        }
      } catch (error: any) {
        if (current.role === 'PROVIDER' || current.role === 'COORDINATOR') setApplications([])
        if (current.role === 'TOURIST') bookingLoadError.value = error?.message || 'Could not load booking status.'
        setBackendError(error?.message || 'Could not load workspace records.')
        setToast(error?.message || 'Could not load workspace records.')
      } finally {
        setApiBusy(false)
      }
    }

    async function bootstrap() {
      const [health, questions, directory] = await Promise.allSettled([
        api<any>('/health'), api<any[]>('/assessment'), loadDirectory(),
      ])
      if (health.status === 'fulfilled') setBackendHealth(health.value)
      if (questions.status === 'fulfilled') setAssessmentItems(questions.value.map(entry => ({ question: entry.question, choices: entry.choices })))
      if (directory.status === 'rejected') setBackendError(directory.reason?.message || 'Backend is not connected.')
      if (route.path === '/directory') {
        if (typeof route.query.provider === 'string') {
          const index = profiles.findIndex(entry => entry.apiId === route.query.provider)
          if (index >= 0) setBranch(index)
          else setView('Home')
        } else void nextTick(() => document.getElementById('providers')?.scrollIntoView({ block: 'start' }))
      }
      await session.restore()
      if (session.user && route.path.startsWith('/workspace/')) {
        await refreshWorkspace()
        const checkedOut = route.query.checkout
        if (checkedOut) {
          try {
            const id = sessionStorage.getItem('agianbutuan-checkout:' + session.user.id)
            if (id && cases.some(entry => entry.id === id)) setCaseId(id)
          } catch {}
        }
      } else if (route.path.startsWith('/workspace/')) {
        await router.replace({ path: '/login', query: { next: route.fullPath } })
        if (session.restoreError) setToast(session.restoreError)
      }
      if (route.query.checkout === 'returned' || route.query.checkout === 'cancelled') {
        if (session.user?.role === 'TOURIST') {
          await router.replace({ path: '/workspace/coordination-cases', query: { checkout: route.query.checkout } })
          if (!cases.length) await refreshWorkspace()
          try {
            const id = sessionStorage.getItem('agianbutuan-checkout:' + session.user.id)
            if (id && cases.some(entry => entry.id === id)) setCaseId(id)
          } catch {}
        } else if (!session.user) {
          setAuthRole('Tourist')
          await router.replace({ path: '/login', query: { next: '/workspace/coordination-cases?checkout=' + route.query.checkout } })
        }
      }
    }

    const workspaceViews = [...new Set([...Object.values(nav).flat(), 'Profile', 'Register reservation', 'Create coordination case'])]
    const slugFor = (label: string) => label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    function routeView() {
      if (route.path === '/login') return 'Sign in'
      if (route.path === '/register') return 'Create account'
      if (route.path === '/verify') return 'Verify email'
      if (route.path === '/directory') return route.query.provider ? 'Provider details' : 'Home'
      if (route.path.startsWith('/workspace/')) {
        const section = String(route.params.section || '')
        return workspaceViews.find(label => slugFor(label) === section) || 'Overview'
      }
      return 'Home'
    }
    function pathForView(label: string) {
      if (label === 'Home') return '/'
      if (label === 'Sign in') return '/login'
      if (label === 'Create account') return '/register'
      if (label === 'Verify email') return '/verify'
      if (label === 'Provider details') return '/directory'
      if (workspaceViews.includes(label)) return `/workspace/${slugFor(label)}`
      return null
    }
    let workspaceUserId = ''
    let signingOut = false
    function refreshCaseBookings() {
      if (route.path === '/workspace/create-coordination-case' && session.user?.role === 'TOURIST' && !apiBusy) {
        void refreshWorkspace()
      }
    }

    watch(() => route.fullPath, (_, previousPath) => {
      setView(routeView())
      setMobile(false)
      setDialog(null)
      if (route.path.startsWith('/workspace/') && session.user) {
        setRole(apiRoleToUi(session.user.role))
        if (workspaceUserId !== session.user.id) void refreshWorkspace()
        else if (previousPath.split(/[?#]/, 1)[0] !== route.path) refreshCaseBookings()
      } else {
        setRole('Public')
        if (route.path === '/directory' && typeof route.query.provider === 'string') {
          const index = profiles.findIndex(entry => entry.apiId === route.query.provider)
          if (index >= 0) setBranch(index)
        }
        if (route.path === '/directory' && !route.query.provider) {
          void nextTick(() => document.getElementById('providers')?.scrollIntoView({ block: 'start' }))
        }
      }
    })
    watch(() => session.user, value => {
      if (value || signingOut || !route.path.startsWith('/workspace/')) return
      workspaceUserId = ''
      setRole('Public')
      void router.replace({ path: '/login', query: { next: route.fullPath } })
    })
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !mobile || event.defaultPrevented) return
      setMobile(false)
      portalMenuButton.value?.focus()
    }
    setView(routeView())
    onMounted(() => {
      if (route.query.providerId && typeof route.query.providerId === 'string') pendingProviderId = route.query.providerId
      if (typeof route.query.email === 'string') setEmail(route.query.email)
      window.addEventListener('keydown', closeOnEscape)
      window.addEventListener('focus', refreshCaseBookings)
      try {
        const saved = sessionStorage.getItem('agianbutuan-registration')
        const pending = saved ? JSON.parse(saved) : undefined
        if (pending && (!email || pending.email === email.trim().toLowerCase())) {
          setRegistration(pending.registration || null)
          setEmail(pending.email || '')
          setVerificationToken(pending.verificationToken || '')
          demoResendProof = pending.demoResendProof || ''
        }
      } catch { /* The email and code can be entered without stored registration data. */ }
      void bootstrap()
    })
    onBeforeUnmount(() => {
      window.removeEventListener('keydown', closeOnEscape)
      window.removeEventListener('focus', refreshCaseBookings)
      if (toastTimer) clearTimeout(toastTimer)
    })

    return () => {
      revision.value
      if (route.path.startsWith('/workspace/') && (!session.user || role === 'Public')) return <main aria-busy="true" />
  const activeCase = cases.find(c => c.id === caseId) || cases[0];
  const account = applications.find(a => a.id === identity);
  const coordinatorName = account?.role === "Booking Coordinator" ? account.name : "Jules Reyes";
  const rep = applications.find(a => a.id === identity && a.role === "Provider Representative") || applications.find(a => a.branch === branch);
  const branchIndex = rep?.branch ?? branch;
  const isApproved = session.user?.approval === 'APPROVED' && (role === "Provider Representative" ? rep?.status === "Approved" : account?.status === "Approved");
  const touristUserId = session.user?.role === 'TOURIST' ? session.user.id : ''
  const ownedBookings = touristUserId ? bookings.filter(b => b.touristId === touristUserId) : []
  const activeCaseByBooking = new Map<string, Case>()
  for (const c of cases) {
    if (c.completed || c.review === 'Rejected' || c.apiStatus === 'CANCELLED') continue
    for (const item of c.items) {
      const id = item.activeBookingKey === undefined ? item.bookingId || item.id : item.activeBookingKey
      if (id) activeCaseByBooking.set(id, c)
    }
  }
  function bookingUnavailableReason(b: Booking) {
    if (b.status !== 'Verified') return b.status
    if (b.cancelled) return 'Reservation cancelled'
    if (activeCaseByBooking.has(b.id)) return 'Already in an active case'
    if (!b.actions?.length) return 'No provider-supported changes'
    return ''
  }
  const eligible = ownedBookings.filter(b => !bookingUnavailableReason(b))
  const fee = activeCase ? (activeCase.quoteCents ? activeCase.quoteCents / 100 : 50 + Math.max(0, activeCase.items.length - 1) * 30) : 0;

  function navigate(next: string) {
    setView(next)
    setMobile(false)
    if (import.meta.client) window.scrollTo(0, 0)
    const target = pathForView(next)
    if (!target) return
    const providerId = next === 'Provider details' ? profiles[branch]?.apiId : undefined
    const query = providerId ? { provider: providerId } :
      ['/login', '/register', '/verify'].includes(target) ? {
        ...authQuery(route.query),
        ...(pendingProviderId ? { providerId: pendingProviderId } : {}),
      } : {}
    if (route.path !== target || route.hash || providerId !== route.query.provider) void router.push({ path: target, query })
  }
  async function signOut() {
    if (signingOut) return
    signingOut = true
    try {
      session.clear()
      workspaceUserId = ''
      setDialog(null)
      setRole('Public')
      await router.replace('/login')
    } finally {
      signingOut = false
    }
  }
  function browse() {
    if (role !== "Public") setRole("Public");
    navigate('Home')
    window.setTimeout(() => document.getElementById("providers")?.scrollIntoView({ block: "start" }), 40);
  }
  function how() {
    navigate('Home')
    window.setTimeout(() => document.getElementById("how")?.scrollIntoView({ block: "start" }), 40);
  }

  function openCheckout(caseKey: string, address: string) {
    const url = new URL(address)
    if (url.protocol !== 'https:' || !['checkout-staging.xendit.co', 'dev.xen.to'].includes(url.hostname)) {
      throw new Error('The checkout service returned an unexpected address.')
    }
    try { sessionStorage.setItem('agianbutuan-checkout:' + session.user?.id, caseKey) } catch {}
    window.location.assign(url.href)
  }

  async function checkCheckout(caseKey: string, start: boolean) {
    if (checkoutBusy.value) return
    const token = session.token
    checkoutBusy.value = true
    let checkoutError = ''
    delete checkoutErrors.value[caseKey]
    try {
      if (start) {
        try {
          const result = await session.request<CheckoutAttempt>(`/cases/${caseKey}/checkout`, { method: 'POST' })
          if (token !== session.token) return
          if (result?.checkoutUrl) {
            openCheckout(caseKey, result.checkoutUrl)
            return
          }
        } catch (error) {
          checkoutError = (error as Error).message || 'The test checkout could not be opened.'
        }
      }

      if (token !== session.token) return
      const status = await session.request<CheckoutStatus>(`/cases/${caseKey}/payment`)
      if (token !== session.token) return
      const payment = status.payment ? 'Confirmed' : checkoutStates[status.attempt?.status ?? ''] ?? 'Not started'
      if (status.payment) await refreshWorkspace()
      if (token !== session.token) return
      setCases(previous => previous.map(entry => entry.id === caseKey ? {
        ...entry, payment, checkoutUrl: status.attempt?.status === 'PENDING' ? status.attempt.checkoutUrl || undefined : undefined,
      } : entry))
      if (checkoutError && payment !== 'Confirmed') checkoutErrors.value[caseKey] = checkoutError
    } catch (error) {
      if (token !== session.token) return
      setCases(previous => previous.map(entry => entry.id === caseKey ? { ...entry, payment: 'Checking' } : entry))
      checkoutErrors.value[caseKey] = checkoutError || (error as Error).message || 'Payment status could not be checked.'
    } finally {
      checkoutBusy.value = false
    }
  }

  async function updateCase(values: any, event?: string, target = activeCase) {
    if (!target || apiBusy) return;
    const caseKey = target.id;
    setApiBusy(true)
    try {
      if (values.review) {
        const decision = values.review === 'Eligible' ? 'ELIGIBLE' : values.review === 'Rejected' ? 'REJECTED' : 'NEEDS_INFORMATION';
        await session.request(`/cases/${caseKey}/review`, { method: 'PATCH', body: { decision, reason: values.reason || 'Reviewed against the submitted disruption report and reservation evidence.' } });
      } else if (values.authorized) {
        await session.request(`/cases/${caseKey}/authorize`, { method: 'POST', body: { accepted: true } });
      } else if (values.payment === 'Waiting') {
        if (backendHealth?.paymentMode !== 'xendit-test' && backendHealth?.demoMode) {
          setCases(previous => previous.map(entry => entry.id === caseKey ? { ...entry, payment: 'Waiting' } : entry))
          return
        }
        await checkCheckout(caseKey, true)
        return
      } else if (values.payment === 'Confirmed' && backendHealth?.demoMode && backendHealth?.paymentMode !== 'xendit-test') {
        await session.request(`/cases/${caseKey}/demo-payment`, { method: 'POST' })
      } else if (values.payment === 'Checking' || values.payment === 'Expired') {
        if (backendHealth?.demoMode && backendHealth?.paymentMode !== 'xendit-test') {
          setCases(previous => previous.map(entry => entry.id === caseKey ? { ...entry, payment: values.payment } : entry))
          return
        }
        await checkCheckout(caseKey, false)
        return
      } else if (values.completed) {
        await session.request(`/cases/${caseKey}/complete`, { method: 'POST' });
      } else if (values.acknowledged) {
        await session.request(`/cases/${caseKey}/acknowledge`, { method: 'POST' });
      } else if (values.dispute) {
        await session.request(`/cases/${caseKey}/disputes`, { method: 'POST', body: { reason: values.dispute } });
      } else if (values.resolution) {
        if (!target.disputeId) throw new Error('The dispute record could not be found. Refresh the case and try again.');
        const refundCents = Math.round(Number(values.refundAmount || 0) * 100);
        const refundReference = refundCents > 0 ? values.refundReference : undefined;
        if (refundCents > 0 && !refundReference) throw new Error('Enter the external refund reference.');
        await session.request(`/disputes/${target.disputeId}/resolve`, { method: 'PATCH', body: { resolution: values.resolution, refundCents, ...(refundReference ? { refundReference } : {}) } });
      } else if (values.payout) {
        await session.request(`/cases/${caseKey}/demo-payout`, { method: 'POST', body: { reference: values.payout } });
      } else if (values.incidentUpdate) {
        await session.request(`/cases/${caseKey}/incident-updates`, { method: 'POST', body: {
          note: values.incidentUpdate, ...(values.incidentReference ? { reference: values.incidentReference } : {}),
        } });
      } else if (values.payoutHold !== undefined) {
        await session.request(`/cases/${caseKey}/payout-hold`, { method: 'PATCH', body: { reason: values.payoutHold || null } });
      } else {
        throw new Error('This action is not supported by the connected backend.');
      }
      await refreshWorkspace();
      if (event) setToast(event);
    } catch (error: any) {
      setToast(error?.message || 'The case action could not be completed.');
    } finally { setApiBusy(false) }
  }

  async function updateItem(id: string, values: Partial<Item>, event: string) {
    if (!activeCase || apiBusy) return;
    const currentItem = activeCase.items.find(item => item.id === id);
    if (!currentItem) return;
    setApiBusy(true)
    try {
      if (values.stage === 'Offer presented' && currentItem.offer?.id) {
        await session.request(`/cases/${activeCase.id}/messages`, {
          method: 'POST', body: { text: presentationNote(currentItem.offer.id) },
        })
      } else if (values.stage === 'Sent') {
        await sendProviderRequest(id);
      } else if (values.stage === 'Declined') {
        await session.request(`/items/${id}/decline`, { method: 'PATCH', body: { reason: values.reason || 'Provider declined this request under its booking policy.' } });
      } else if (values.stage === 'Offer available' && values.offer) {
        await session.request(`/items/${id}/offers`, { method: 'POST', body: {
          terms: values.offer.terms,
          ...(values.offer.time ? { proposedStart: new Date(values.offer.time).toISOString() } : {}),
          additionalCents: Math.round(values.offer.extra * 100),
          refundCents: Math.round(values.offer.refund * 100),
          expiresAt: new Date(values.offer.expires).toISOString(),
        } });
      } else if (values.stage === 'Awaiting provider confirmation' && currentItem.offer?.id) {
        await session.request(`/offers/${currentItem.offer.id}/decision`, { method: 'PATCH', body: { decision: 'ACCEPTED' } });
      } else if (values.stage === 'Offer declined' && currentItem.offer?.id) {
        await session.request(`/offers/${currentItem.offer.id}/decision`, { method: 'PATCH', body: { decision: 'DECLINED' } });
      } else if (values.stage === 'Confirmed' && currentItem.offer?.id) {
        await session.request(`/offers/${currentItem.offer.id}/confirm`, { method: 'POST' });
      } else if (values.stage === 'Withdrawn') {
        const coordinatorClosing = role === 'Booking Coordinator'
        await session.request(`/items/${id}/close`, { method: 'POST', body: {
          outcome: coordinatorClosing ? 'UNREACHABLE' : 'WITHDRAWN',
          reason: values.reason || (coordinatorClosing ? 'Provider could not be reached.' : 'Tourist withdrew this booking request.'),
        } });
      } else if (values.stage === 'Needs information') {
        await session.request(`/items/${id}/messages`, { method: 'POST', body: { text: values.reason || 'Please provide additional information for this booking request.' } });
      } else {
        throw new Error('This item status cannot be changed through the connected backend.');
      }
      await refreshWorkspace();
      if (event) setToast(event);
    } catch (error: any) {
      setToast(error?.message || 'The booking request action could not be completed.');
    } finally { setApiBusy(false) }
  }
  function confirm(title: string, copy: string, action: string, run: () => void) {
    setDialog({ title, body: <><p class="mb-5 text-sm leading-relaxed text-ink">{copy}</p><div class="flex flex-wrap justify-end gap-2"><Button kind="secondary" onClick={() => setDialog(null)}>Keep it</Button><Button onClick={() => { run(); setDialog(null); }}>{action}</Button></div></> });
  }
  function reasonDialog(title: string, label: string, run: (reason: string) => void) {
    setDialog({ title, body: <form class="grid gap-4" onSubmit={handle(data => { const text = f(data, "reason"); if (text) { run(text); setDialog(null); } })}><Field label={label}><textarea class={input} name="reason" required rows={3} maxlength={3000}/></Field><Button type="submit">Record decision</Button></form> });
  }
  const caseStatus = (c: Case) => c.apiStatus === 'CANCELLED' ? 'Withdrawn' : c.completed ? (c.items.length && c.items.every(i => i.stage === "Confirmed") ? "Successful" : c.items.some(i => i.stage === "Confirmed") ? "Partially successful" : "Unsuccessful") : c.review !== "Eligible" ? c.review : !c.authorized ? "Awaiting authorization" : c.payment !== "Confirmed" ? "Awaiting payment" : "Coordination in progress";
  function caseGroup(c: Case) {
    const status = caseStatus(c)
    if (status === 'Withdrawn' || status === 'Successful') return status
    return c.completed || c.apiStatus === 'REJECTED' ? 'Other closed cases' : 'Pending'
  }
  const newCase = async (data: FormData) => {
    const token = session.token;
    if (apiBusy || !token) return;
    if (!report?.id || !Object.keys(selected).length) {
      setToast('Save a disruption report and select at least one verified booking first.');
      return;
    }
    setApiBusy(true);
    try {
      const items = Object.entries(selected)
        .filter(([bookingKey, action]) => eligible.some(booking => booking.id === bookingKey && booking.actions?.includes(action)))
        .slice(0, 10)
        .map(([bookingId, action]) => ({
          bookingId, action: actionToApi(action),
          instructions: [
            f(data, 'deadline') ? 'Decision deadline (PHT): ' + f(data, 'deadline') : '',
            f(data, 'preferences') ? 'Preferences: ' + f(data, 'preferences') : '',
          ].filter(Boolean).join('\n').slice(0, 3000),
        }));
      if (!items.length) throw new Error('Select at least one verified booking.');
      const created = await session.request<any>('/cases', { method: 'POST', body: { reportId: report.id, items } });
      if (token !== session.token) return;
      await refreshWorkspace();
      if (token !== session.token) return;
      setCaseId(created.id);
      setSelected({});
      navigate('Coordination cases');
      setToast('Case created. Choose Assign coordinator when you are ready.');
    } catch (error: any) {
      setToast(error?.message || 'Could not create the coordination case.');
    } finally {
      setApiBusy(false);
    }
  };
  function bookingSummary(b: Booking) {
    return <dl class="grid gap-2 break-words text-sm text-ink sm:grid-cols-2">{[["Holder", b.holder], ["Booking reference", b.reference || "Not supplied"], ["Service", b.service], ["Original schedule", localTime(b.schedule)], ["Booking channel", b.channel], ["Proof reference", b.proof]].map(([k, v]) => <div key={k}><dt class="font-bold text-navy">{k}</dt><dd>{v}</dd></div>)}</dl>;
  }
  const caseThreadKey = (id: string) => `case-${id}`
  const itemThreadKey = (id: string) => `item-${id}`
  const hasCoordinator = (entry: Case) => Boolean(entry.coordinatorId || entry.coordinator)
  const canAssignCoordinator = (entry: Case) => entry.apiStatus === 'SUBMITTED' && !hasCoordinator(entry)

  function openThread(key: string) {
    void router.push({ path: '/workspace/messages', query: { thread: key } })
  }

  async function assignCoordinator(entry: Case) {
    await session.request(`/cases/${entry.id}/assign`, { method: 'PATCH', body: {} })
    await refreshWorkspace()
  }

  async function assignFromCase(entry: Case) {
    if (apiBusy) return
    setApiBusy(true)
    try {
      await assignCoordinator(entry)
      setToast('Coordinator assigned. You can send a message from the case.')
    } catch (error: any) {
      setToast(error?.message || 'Could not assign a coordinator.')
    } finally { setApiBusy(false) }
  }

  function sendProviderRequest(itemId: string) {
    return session.request(`/items/${itemId}/send`, { method: 'POST' })
  }

  function providerThread(entry: Case, item: Item, isProvider: boolean): PortalThread {
    const booking = bookings.find(b => b.id === (item.bookingId || item.id))
    const branchName = booking ? profiles[booking.branch]?.name : undefined
    const context = [entry.displayId || entry.id, booking?.service].filter(Boolean).join(' · ')
    const base = {
      key: itemThreadKey(item.id),
      name: isProvider ? entry.coordinator || 'Booking coordinator' : branchName || 'Provider representative',
      context,
    }
    const canWork = entry.authorized && entry.payment === 'Confirmed' && !entry.completed &&
      (!entry.apiStatus || entry.apiStatus === 'IN_PROGRESS')
    if (item.stage === 'Not sent') {
      return {
        ...base,
        notice: canWork ? 'Send the booking request to open this conversation.' : 'Provider requests open after authorization and confirmed payment.',
        ...(!isProvider && canWork ? { action: { label: 'Send provider request', run: async () => {
          await sendProviderRequest(item.id)
          await refreshWorkspace()
        } } } : {}),
      }
    }
    return {
      ...base,
      path: `/items/${item.id}/messages`,
      canSend: canWork && ['SENT', 'OFFERED', 'ACCEPTED'].includes(item.apiStatus || ''),
    }
  }

  function messageThreads(): PortalThread[] {
    const isTourist = role === 'Tourist'
    const isProvider = role === 'Provider Representative'
    const threads: PortalThread[] = []
    for (const entry of cases) {
      if (!isProvider) {
        const context = [entry.displayId || entry.id, entry.report.type].filter(Boolean).join(' · ')
        if (hasCoordinator(entry)) {
          threads.push({
            key: caseThreadKey(entry.id),
            name: isTourist ? entry.coordinator || 'Booking coordinator' : entry.touristName || 'Tourist',
            context,
            path: `/cases/${entry.id}/messages`,
            canSend: ['ASSIGNED', 'NEEDS_INFORMATION', 'AWAITING_PAYMENT', 'IN_PROGRESS'].includes(entry.apiStatus || ''),
          })
        } else if (isTourist && canAssignCoordinator(entry)) {
          threads.push({
            key: caseThreadKey(entry.id), name: 'Unassigned case', context,
            notice: 'Assign an available coordinator to open this conversation.',
            action: { label: 'Assign coordinator', run: () => assignCoordinator(entry) },
          })
        }
      }
      if (!isTourist) {
        for (const item of entry.items) {
          if (!isProvider && item.stage === 'Not sent' && (!entry.authorized || entry.payment !== 'Confirmed' || entry.completed)) continue
          threads.push(providerThread(entry, item, isProvider))
        }
      }
    }
    return threads
  }
  function fees(c: Case) {
    const totalCents = c.paymentAmountCents || c.quoteCents || 0;
    const platformCents = c.commissionCents ?? 0;
    const earningsCents = c.earningsCents ?? Math.max(0, totalCents - platformCents);
    return <div class={panel}><h3 class="mb-3 font-display text-lg font-extrabold">{role === "Tourist" ? "Test payment receipt" : "Coordination settlement"}</h3><dl class="grid gap-2 text-sm">{[["Coordination fee paid", c.payment === "Confirmed" ? peso(totalCents / 100) : peso(0)], ["Platform commission (10%)", peso(c.payment === "Confirmed" ? platformCents / 100 : 0)], ["Coordinator earnings", peso(c.payment === "Confirmed" ? earningsCents / 100 : 0)], ["Refunds recorded", peso(c.adjustment)], ["Payout reference", c.payout || "Not recorded"]].map(([k, v]) => <div key={k} class="flex justify-between gap-3 border-b border-line pb-2"><dt class="text-ink">{k}</dt><dd class="break-words text-right font-bold">{v}</dd></div>)}</dl><div class="mt-3"><Badge>{c.holdReason || (c.dispute && !c.resolution) ? "Payout on hold" : c.payout ? "Test payout recorded" : c.completed ? "Pending payout" : "Awaiting completion"}</Badge></div></div>;
  }

  function landing() {
    const steps = [
      ["ticket", "Register an existing reservation", "Add your confirmed booking with a participating Butuan provider. Your reservation stays with them."],
      ["road", "Report a road disruption", "Tell us what happened and which bookings are affected. Add private evidence if you have it."],
      ["headset", "Request coordination", "An approved coordinator contacts providers and brings options back to you. You decide what to accept."],
    ];
    return <>
      <main class={`${wrap} pb-14`}>
        <section class="relative isolate mt-5 flex min-h-[520px] items-center overflow-hidden rounded-[24px] bg-[#0a2145] sm:mt-7 lg:min-h-[427px]">
          <Photo src="/road-butuan.webp" class="absolute inset-0 -z-20 h-full w-full object-cover object-[64%_50%]"/>
          <div class="absolute inset-0 -z-10 bg-[linear-gradient(90deg,#091f41_0%,#0b2347eb_24%,#0a224ab5_47%,#102d4c24_76%,#102d4c00_100%)] max-sm:bg-[linear-gradient(90deg,#091f41f0_0%,#0a2248b8_100%)]"/>
          <div class="w-full max-w-[680px] px-6 py-10 text-white sm:px-12 lg:px-[56px] lg:py-12">
            <span class="inline-flex items-center gap-2 rounded-full border border-blue-200/40 bg-[#193d6a] px-3 py-1.5 text-xs font-bold tracking-[.11em] text-blue-100"><Icon name="pin" size={15}/> BUTUAN CITY, PHILIPPINES</span>
            <h1 class="mt-5 font-display text-[39px] leading-[1.1] font-extrabold tracking-[-.055em] sm:text-[56px] lg:text-[61px]">When the road<br class="hidden sm:block"/> changes your plans<span class="text-[#8fc1ff]">.</span></h1>
            <p class="mt-5 max-w-[455px] text-base leading-relaxed text-blue-50 sm:text-[17px]">Delayed on the way to Butuan? Get help coordinating changes to your existing bookings with local tourism providers.</p>
            <div class="mt-7 flex flex-wrap gap-3"><Button onClick={browse}>Browse providers <Icon name="arrow" size={17}/></Button><button onClick={() => { setAuthRole("Tourist"); navigate("Create account"); }} class="inline-flex min-h-11 items-center rounded-lg border border-white/45 bg-[#122c4f] px-4 text-sm font-bold text-white hover:bg-[#20436f]">Create account</button></div>
          </div>
          <div class="absolute right-6 bottom-5 hidden items-center gap-1.5 rounded-full bg-[#0c2140] px-3 py-1.5 text-xs font-semibold text-white md:flex"><Icon name="pin" size={14}/> Agusan del Norte</div>
        </section>
        <section id="how" class="mt-10 scroll-mt-6">
          <p class="mb-1 text-xs font-extrabold tracking-[.14em] text-pressed uppercase">From disruption to next steps</p>
          <Title text="Get back on track in three simple steps.">How AgianButuan works</Title>
          <div class="mt-5 grid gap-3.5 md:grid-cols-3">{steps.map(([icon, title, copy], i) => <article key={title} class="relative rounded-2xl border border-line bg-white px-5 py-5 shadow-[0_2px_7px_#172b5207]"><span class="grid size-10 place-items-center rounded-[10px] bg-blue-50 text-pressed"><Icon name={icon}/></span><span class="absolute top-6 right-5 font-display text-xs font-bold tracking-wider text-ink">0{i + 1}</span><h3 class="mt-3 font-display text-[17px] font-extrabold tracking-tight">{title}</h3><p class="mt-1.5 max-w-[335px] text-sm leading-relaxed text-ink">{copy}</p></article>)}</div>
        </section>
        <section id="providers" class="mt-10 scroll-mt-6">
          <div class="flex flex-wrap items-end justify-between gap-3"><div><p class="mb-1 text-xs font-extrabold tracking-[.14em] text-pressed uppercase">The local network</p><Title text="Find approved Butuan City branches that can help with an existing reservation.">Explore approved providers</Title></div><label class="text-sm font-bold"><span class="sr-only">Filter provider category</span><select class={input} value={category} onChange={e => setCategory((e.currentTarget as HTMLSelectElement).value)}>{["All categories", ...new Set(profiles.map(b => b.category))].map(b => <option key={b}>{b}</option>)}</select></label></div>
          <div class="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{profiles.map((b, i) => ({ ...b, i })).filter(b => category === "All categories" || b.category === category).map(b => <article key={b.i} class="overflow-hidden rounded-2xl border border-line bg-white shadow-[0_2px_7px_#172b5207]"><div class="relative"><Photo key={b.i} src={`/provider-${b.i < 4 ? b.i : branches.findIndex(c => c.category === b.category)}.webp`} class="h-[148px] w-full object-cover"/><span class="absolute top-3 right-3"><Badge>Approved</Badge></span></div><div class="p-4"><p class="flex items-center gap-1.5 text-sm font-bold text-pressed"><Icon name={branches.find(c => c.category === b.category)?.icon || "pin"} size={16}/>{b.category}</p><h3 class="mt-1.5 font-display text-[17px] font-extrabold">{b.name}</h3><p class="mt-1 flex items-center gap-1 text-sm text-ink"><Icon name="pin" size={15}/>{b.address || b.barangay}</p><button onClick={() => { setBranch(b.i); navigate("Provider details"); }} class="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-pressed hover:underline">View provider <Icon name="arrow" size={16}/></button></div></article>)}</div>
        </section>
        <div class="mt-8 flex flex-wrap items-center gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-5"><span class="grid size-10 place-items-center rounded-xl bg-white text-pressed"><Icon name="shield"/></span><div><strong>Your original booking stays with the provider.</strong><p class="text-sm text-ink">AgianButuan coordinates requests. Changes are made only after you approve the terms and the provider confirms.</p></div></div>
      </main>
    </>;
  }

  function providerDetail() {
    const b = profiles[branch];
    if (!b) return landing()
    return <main class={`${wrap} grid gap-5 py-8`}><div><Button kind="ghost" onClick={browse}>← Back to providers</Button></div><div class="grid gap-5 md:grid-cols-[1.2fr_1fr]"><Photo key={branch} src={`/provider-${branch < 4 ? branch : branches.findIndex(c => c.category === b.category)}.webp`} class="h-64 w-full rounded-2xl object-cover md:h-full md:min-h-80"/><section class={`${publicPanel} grid gap-4`}><Badge>Approved</Badge><Title text={`${b.category} · ${b.barangay}`}>{b.name}</Title><p class="text-sm text-ink">{b.description}</p><dl class="grid gap-3 text-sm">{[["Location", b.address], ["Public contact", b.contact], ["Support hours", b.hours], ["Booking policy", b.policy]].map(([k,v]) => <div key={k}><dt class="font-bold">{k}</dt><dd class="text-ink">{v}</dd></div>)}</dl><div><Button onClick={() => { if (!session.user) { pendingProviderId = b.apiId || ''; setAuthRole('Tourist'); navigate('Sign in'); } else if (session.user.role !== 'TOURIST') setToast('Only tourist accounts can register an existing reservation.'); else { pendingProviderId = b.apiId || ''; setRole('Tourist'); navigate('Register reservation'); } }}>Register existing reservation <Icon name="arrow" size={16}/></Button></div></section></div><section class={publicPanel}><Title>Listed services</Title><div class="mt-4 grid gap-2">{listings.filter(l => l.branch === branch && !l.archived).map(l => <div key={l.id} class="flex justify-between gap-3 rounded-lg bg-blue-50 p-3 text-sm"><strong>{l.name}</strong><span>{l.price === null ? 'Contact for pricing' : 'Indicative ' + peso(l.price)}</span></div>)}{!listings.some(l => l.branch === branch && !l.archived) && <p class="text-sm text-ink">No active service listings. Contact the branch for information.</p>}</div></section></main>;
  }

  function auth() {
    const signing = view === "Sign in";
    const verify = view === "Verify email";
    const canSimulateVerification = Boolean(backendHealth?.demoMode && verificationToken);

    async function complete(tokenValue = verificationToken) {
      if (apiBusy) return
      if (!email || !tokenValue.trim()) {
        setToast('Enter the verification code sent to your email.');
        return;
      }
      setApiBusy(true);
      try {
        await api('/auth/verify', { method: 'POST', body: { email, token: tokenValue.trim() } });
        setRegistration(null);
        setVerificationToken('');
        try { sessionStorage.removeItem('agianbutuan-registration') } catch { /* Verification has already succeeded. */ }
        await router.replace({ path: '/login', query: { ...authQuery(route.query), email, verified: '1' } })

      } catch (error: any) {
        setToast(error?.message || 'Email verification failed.');
      } finally {
        setApiBusy(false);
      }
    }

    return <main class={`${wrap} py-8 sm:py-12`}><section class={`${publicPanel} mx-auto max-w-2xl`}><Title text={verify ? (canSimulateVerification ? "No email is sent in this prototype." : "Verify your email address to continue.") : signing ? "Sign in to a demo workspace. Production access requires verified role permissions." : "Choose how you’ll use AgianButuan."}>{view}</Title>
      {verify ? <div class="mt-5 grid gap-4">
        <Note>Verify <strong>{email}</strong> to continue. Staff applicants also need administrator approval before using restricted features.</Note>
        {canSimulateVerification
          ? <Button disabled={apiBusy} onClick={() => complete()}>Simulate email verification</Button>
          : <form class="grid gap-3" onSubmit={handle(async d => { await complete(f(d, 'token')); })}>
          <Field label="Verification code"><input class={input} name="token" value={verificationToken} onChange={e => setVerificationToken((e.currentTarget as HTMLInputElement).value)} minlength={64} maxlength={64} required autocomplete="one-time-code"/></Field>
          <Button type="submit" disabled={apiBusy}>{apiBusy ? 'Verifying…' : 'Verify email'}</Button>
        </form>}
        <Button kind="secondary" disabled={apiBusy || !email} onClick={async () => {
          if (apiBusy || !email) return
          setApiBusy(true)
          try {
            const result = await api<any>('/auth/resend', { method: 'POST', body: { email: email.trim().toLowerCase(), ...(demoResendProof ? { demoResendProof } : {}) } })
            if (result.demoVerificationToken) setVerificationToken(result.demoVerificationToken)
            try { sessionStorage.setItem('agianbutuan-registration', JSON.stringify({ registration, email, verificationToken, demoResendProof })) } catch {}
            setToast(result.demoVerificationToken ? 'A new verification code was generated for local testing.' : 'If the account needs verification, check your email for a new code.')
          } catch (error: any) { setToast(error?.message || 'Could not resend the verification code.') }
          finally { setApiBusy(false) }
        }}>Resend verification email</Button>
      </div> :
      <form class="mt-5 grid gap-4" onSubmit={handle(async d => {
        if (apiBusy) return
        const entered = f(d, 'email').toLowerCase();
        const password = String(d.get('password') || '');
        setEmail(entered);
        setApiBusy(true);
        try {
          if (signing) {
            await session.signIn({ email: entered, password });
            const actualRole = apiRoleToUi(session.user?.role || '');
            const current = session.user
            if (!current || actualRole === 'Public') throw new Error('The account does not have a workspace.')
            setRole(actualRole)
            await refreshWorkspace()
            const intended = typeof route.query.next === 'string' ? route.query.next : ''
            const section = intended.match(/^\/workspace\/([a-z-]+)(?:\?.*)?$/)?.[1]
            if (pendingProviderId && current.role === 'TOURIST') navigate('Register reservation')
            else if (section) await router.replace('/workspace/' + portalSection(current.role, section) + (intended.includes('?') ? intended.slice(intended.indexOf('?')) : ''))
            else navigate(nav[actualRole][0]);
            setToast('Signed in successfully.');
            return;
          }

          const name = f(d, 'name');
          const roleCode = uiRoleToApi(authRole);
          const agreement = await api<any>(`/agreements/current?role=${roleCode}`);
          const pickedBranch = authRole === 'Provider Representative';
          const answers = authRole === 'Booking Coordinator' ? assessmentItems.map((_, i) => Number(f(d, `q${i}`))) : undefined;
          const branchData = pickedBranch ? {
            name: f(d, 'branch'),
            barangay: f(d, 'barangay'),
            address: f(d, 'address'),
            contact: f(d, 'contact'),
            supportHours: f(d, 'hours'),
            policy: f(d, 'policy'),
            category: categoryToApi(f(d, 'category')),
          } : undefined;
          const payload: any = {
            name,
            email: entered,
            password,
            role: roleCode,
            acceptedAgreementVersion: agreement.version,
          };
          if (authRole !== 'Tourist') {
            payload.applicationNote = f(d, 'background');
            payload.attachmentRefs = f(d, 'docs') ? [f(d, 'docs')] : [];
          }
          if (branchData) payload.branch = branchData;
          if (answers) payload.answers = answers;
          const result = await api<any>('/auth/register', { method: 'POST', body: payload });
          const pendingRegistration = { signup: true, name };
          setRegistration(pendingRegistration);
          setVerificationToken(result.demoVerificationToken || '');
          setEmail(entered);
          demoResendProof = result.demoResendProof || ''
          try { sessionStorage.setItem('agianbutuan-registration', JSON.stringify({ registration: pendingRegistration, email: entered, verificationToken, demoResendProof })) } catch {}
          navigate('Verify email');
          setToast(result.delivered ? 'Registration received. Check your email for the verification code.' : result.demoVerificationToken ? 'Registration received. Enter the local verification code to continue.' : 'Your account was created, but the verification email could not be sent. Use Resend verification email to try again.');
        } catch (error: any) {
          setToast(error?.message || 'The request could not be completed.');
        } finally {
          setApiBusy(false);
        }
      })}>
        <Field label="Account role"><select class={input} value={authRole} onChange={e => setAuthRole((e.currentTarget as HTMLSelectElement).value as Role)}>{(['Tourist', 'Booking Coordinator', 'Provider Representative'] as const).map(r => <option key={r}>{r}</option>)}</select></Field>
        {!signing && <Field label={authRole === "Provider Representative" ? "Representative’s full name" : "Full name"}><input class={input} name="name" required/></Field>}
        <Field label="Email address"><input class={input} name="email" type="email" placeholder="you@example.com" defaultValue={email} required autocomplete="email"/></Field>
        <Field label="Demo password (do not use a real password)"><input class={input} name="password" type="password" minlength={12} required autocomplete={signing ? 'current-password' : 'new-password'}/></Field>
        {!signing && authRole !== "Tourist" && <><Field label="Application background"><textarea class={input} name="background" required rows={3}/></Field><Field label="Supporting document reference"><input class={input} name="docs" required placeholder="E.g. business-permit.pdf"/></Field></>}
        {!signing && authRole === "Provider Representative" && <div class="grid gap-4 rounded-xl border border-line p-4 sm:grid-cols-2"><h3 class="font-bold sm:col-span-2">Business branch details</h3>{[["Branch name","branch"],["Barangay","barangay"],["Butuan City address","address"],["Public contact","contact"],["Support hours (PHT)","hours"],["Booking policy","policy"]].map(([label,key]) => <Field key={key} label={label}><input class={input} name={key} required/></Field>)}<Field label="Category"><select name="category" class={input}>{branches.map(b => <option key={b.category}>{b.category}</option>)}</select></Field></div>}
        {!signing && authRole === "Booking Coordinator" && <><Note>Test platform fee: ₱50 for the first eligible booking plus ₱30 for each additional booking. The platform commission is 10%; the remaining balance is coordinator earnings before adjustments.</Note><h3 class="font-display text-lg font-extrabold">Ten-question assessment</h3>{assessmentItems.map((entry, i) => <Field key={entry.question} label={`${i + 1}. ${entry.question}`}><select class={input} required name={`q${i}`}><option value="" disabled selected>Select an answer</option>{entry.choices.map((answer, index) => <option key={answer} value={index}>{answer}</option>)}</select></Field>)}</>}
        {!signing && <><details class="rounded-xl bg-blue-50 p-3 text-sm"><summary class="flex min-h-11 items-center gap-2 font-bold">Read the {authRole.toLowerCase()} agreement · v1.2 <Icon name="down" size={16}/></summary><p class="pb-2 leading-relaxed text-ink">{authRole === "Tourist" ? "You authorize an exact scope before checkout and approve any proposed change separately. The coordination fee pays for assistance, not a guaranteed outcome." : authRole === "Booking Coordinator" ? "Keep evidence private, contact only the relevant providers after payment and authorization, and present exact offers without approving on the tourist’s behalf." : "Verify only your branch’s reservations, disclose terms and expiry clearly, and confirm changes only after express tourist approval."}</p></details><label class="flex min-h-11 items-center gap-3 text-sm font-bold"><input type="checkbox" class="size-5 accent-action" required/> I have read and accept this role agreement.</label></>}
        <Button type="submit" disabled={apiBusy}>{apiBusy ? 'Please wait…' : signing ? "Sign in to demo" : "Continue to email verification"} <Icon name="arrow" size={16}/></Button>
        <Button kind="ghost" onClick={() => navigate(signing ? "Create account" : "Sign in")}>{signing ? "Create an account instead" : "Already have an account? Sign in"}</Button>
      </form>}</section></main>;
  }

  function registerBooking() {
    const approved = profiles.map((profile, index) => ({ ...profile, i: index }));
    return <div class="portal-stack">
      {portalPageIntro('The provider still owns your original reservation. This registers it for verification only.')}
      <form class={detailCard} onSubmit={handle(async d => {
      const token = session.token;
      if (apiBusy || !token) return;
      const provider = profiles[Number(f(d, 'branch'))];
      if (!provider?.apiId) { setToast('Choose an approved provider from the directory.'); return; }
      const reference = f(d, 'reference');
      const proof = f(d, 'proof');
      const upload = d.get('receipt');
      const receipt = upload instanceof File && upload.name ? upload : undefined;
      if (!reference && !proof && !receipt) { setToast('Provide a booking reference, written proof, or a receipt.'); return; }
      setApiBusy(true);
      try {
        const serviceName = f(d, 'service');
        const matchingService = listings.find(listing => listing.branch === Number(f(d, 'branch')) && listing.name === serviceName && !listing.archived);
        const attachments = receipt ? [await encodeAttachment(receipt)] : undefined;
        if (token !== session.token) return;
        const created = await session.request<any>('/bookings', { method: 'POST', body: {
          providerId: provider.apiId,
          ...(matchingService?.apiId ? { serviceId: matchingService.apiId } : {}),
          serviceName,
          holder: f(d, 'holder'),
          ...(reference ? { reference } : {}),
          channel: f(d, 'channel'),
          startsAt: fromLocal(f(d, 'schedule')),
          ...(proof ? { proof } : {}),
          ...(attachments ? { attachments } : {}),
        } });
        if (token !== session.token) return;
        pendingProviderId = ''
        setBookingId(created.id);
        await refreshWorkspace();
        navigate('My bookings');
        setToast('Reservation submitted to the provider for verification.');
      } catch (error: any) {
        setToast(error?.message || 'Could not register this reservation.');
      } finally { setApiBusy(false); }
    })}>
      <div class="portal-card-body sm:grid-cols-2">
      <Field label="Approved branch"><select class={input} name="branch" required>{approved.map((p, index) => <option key={p.i} value={p.i} selected={pendingProviderId ? p.apiId === pendingProviderId : index === 0}>{p.name}</option>)}</select></Field>
      <Field label="Reservation holder"><input class={input} name="holder" defaultValue={tourist} maxlength={200} required/></Field>
      <Field label="Booking reference (optional)"><input class={input} name="reference" maxlength={200} placeholder="Confirmation number"/></Field>
      <Field label="Booked service"><input class={input} name="service" maxlength={200} placeholder="E.g. Riverside table for two" required/></Field>
      <Field label="Booking channel"><select class={input} name="channel">{["Direct website", "Direct message", "Phone", "Travel agent", "Walk-in", "Other"].map(c => <option key={c}>{c}</option>)}</select></Field>
      <Field label="Original schedule (PHT)"><input class={input} type="datetime-local" name="schedule" defaultValue={dateInput(3)} required/></Field>
      <Field label="Proof reference (optional)"><input class={input} name="proof" maxlength={3000} placeholder="E.g. confirmation.pdf"/></Field>
      <Field label="Upload receipt (optional)"><input class={input} name="receipt" type="file" accept={attachmentTypes.join(',')}/></Field>
      <p class="text-sm text-ink sm:col-span-2">Provide a booking reference, written proof, or a receipt. Receipt files can be JPEG, PNG, WebP or PDF up to 1 MiB.</p>
      </div>
      <div class="portal-card-actions"><Button type="submit" disabled={!approved.length || apiBusy}>{apiBusy ? 'Submitting…' : 'Submit for verification'}</Button><Button kind="secondary" onClick={() => navigate("My bookings")}>Back to my bookings</Button></div>
    </form></div>;
  }

  function myBookings() {
    const entries = ownedBookings.map(booking => {
      const inCoordination = activeCaseByBooking.has(booking.id)
      const pastSchedule = phtDay(Date.parse(booking.schedule)) < bookingToday.value
      const removed = removedBookings.value?.[booking.id] === (booking.schedule || '')
      const historyReason = inCoordination ? '' : booking.cancelled ? 'Cancelled' : pastSchedule ? 'Past schedule' : removed ? 'Removed from active list' : ''
      return { booking, inCoordination, historyReason }
    })
    const active = entries.filter(entry => !entry.historyReason)
    const history = entries.filter(entry => entry.historyReason)

    function bookingCard({ booking: b, inCoordination, historyReason }: typeof entries[number]) {
      const pending = b.status === 'Pending verification'
      const canDeletePending = pending && !cases.some(c => c.items.some(i => (i.bookingId || i.id) === b.id))
      const status = historyReason || (inCoordination ? 'In coordination' : eligible.some(booking => booking.id === b.id) ? 'Eligible for coordination' : 'Not eligible for coordination')
      return <article class={detailCard} key={b.id}>
        <header class="portal-card-header">
          <h2>{profiles[b.branch]?.name || 'Provider branch'}</h2>
          <div class="portal-statuses"><Badge>{b.status}</Badge><Badge>{status}</Badge></div>
        </header>
        <div class="portal-card-body">
        {bookingSummary(b)}
        {b.policy && <Note>Changes the branch can consider: {b.policy}</Note>}
        {b.reason && <p class="text-sm text-ink">{b.reason}</p>}
        <div><Button kind="secondary" aria-haspopup="dialog" onClick={() => setDialog({
          title: 'Booking receipts', body: <BookingProofPanel key={b.id} bookingId={b.id} editable={pending}/>,
        })}>View proof files</Button></div>
        </div>
        {pending ? <div class="portal-card-actions">
          <Button kind="secondary" aria-haspopup="dialog" disabled={apiBusy} onClick={() => editBooking(b)}>Edit booking</Button>
          {canDeletePending && <Button kind="secondary" onClick={() => confirm('Delete pending submission?', 'Your original reservation stays with the provider.', 'Delete submission', async () => {
          try {
            await session.request(`/bookings/${b.id}`, { method: 'DELETE' })
            await refreshWorkspace()
            setToast('Pending reservation submission deleted.')
          } catch (error: any) { setToast(error?.message || 'Could not delete the pending submission.') }
        })}>Delete pending submission</Button>}</div> : !historyReason && !inCoordination ? <div class="portal-card-actions"><Button kind="secondary" onClick={() => {
          removedBookings.value = { ...removedBookings.value, [b.id]: b.schedule || '' }
          setToast('Booking moved to history in this browser.')
        }}>Remove from active bookings</Button></div> : historyReason === 'Removed from active list' && <div class="portal-card-actions"><Button kind="secondary" onClick={() => {
          const updated = { ...removedBookings.value }
          delete updated[b.id]
          removedBookings.value = updated
          setToast('Booking restored to the active list in this browser.')
        }}>Restore booking</Button></div>}
      </article>
    }

    return <div class="portal-stack">
      {portalPageIntro('Register reservations you already made with local providers.',
        <Button onClick={() => navigate('Register reservation')}>Register existing reservation</Button>)}
      <Note>Your reservations stay with the provider. Verification does not change your booking.</Note>
      {!active.length && <div class={panel}>{ownedBookings.length ? 'No active bookings.' : 'No reservations registered yet.'}</div>}
      {active.map(bookingCard)}
      {history.length > 0 && <details class="rounded-lg border border-line bg-white">
        <summary class="min-h-11 px-4 py-3 text-sm font-bold">Booking history ({history.length})</summary>
        <div class="grid gap-3 px-3 pb-3">{history.map(bookingCard)}</div>
      </details>}
    </div>
  }

  function editBooking(booking: Booking) {
    const token = session.token
    if (!token) return
    setDialog({ title: 'Edit booking', body: () => <BookingForm ref={bookingEditor} key={booking.id} booking={{
      id: booking.id, providerId: booking.providerId || '', serviceId: booking.serviceId, serviceName: booking.service,
      holder: booking.holder, reference: booking.reference, proof: booking.proof, startsAt: booking.schedule, channel: booking.channel,
    }} onRefresh={() => void refreshWorkspace()} onSaved={(updated) => {
      if (token !== session.token) return
      setBookings(previous => previous.map(entry => entry.id === booking.id ? mapBooking(updated, session.user?.id) : entry))
      setDialog(null)
      setToast('Booking changes saved.')
    }}/> })
  }

  function canEditReport(entry: Report | null) {
    return Boolean(entry?.id && !entry.resolved && !cases.some(c => c.report.id === entry.id))
  }

  function canUpdateEvidence(entry: Report) {
    return !!entry.id && !entry.resolved && !cases.some(c =>
      c.report.id === entry.id && ['AWAITING_PAYMENT', 'IN_PROGRESS', 'COMPLETED'].includes(c.apiStatus || ''))
  }

  function selectReport(entry: Report) {
    if (entry.id !== report?.id) setSelected({})
    setReport(entry)
    reportFilter.value = entry.id || ''
    startNewReport.value = false
    editingReportId.value = ''
    reportLocation.value = ''
  }

  async function changeReport(entry: Report, action: 'resolve' | 'delete' | 'evidence', evidence?: string) {
    if (!entry.id || apiBusy || evidenceRemovals.value) return
    setApiBusy(true)
    try {
      const path = `/disruptions/${entry.id}`
      if (action === 'evidence') await session.request(path + '/evidence', { method: 'PATCH', body: { evidence } })
      else if (action === 'resolve') await session.request(path + '/resolved', { method: 'PATCH' })
      else await session.request(path, { method: 'DELETE' })
      if (action === 'delete') {
        if (report?.id === entry.id) setReport(null)
        if (reportFilter.value === entry.id) reportFilter.value = ''
        delete evidenceDrafts.value[entry.id]
      }
      await refreshWorkspace()
      setToast(action === 'resolve' ? 'Disruption marked resolved.' : action === 'delete' ? 'Disruption report deleted.' : 'Written evidence updated.')
    } catch (error) {
      setToast((error as Error).message || 'Could not update the disruption report.')
    } finally { setApiBusy(false) }
  }

  function updateWrittenEvidence(entry: Report) {
    reasonDialog('Update written evidence', 'Evidence reference or explanation', evidence => void changeReport(entry, 'evidence', evidence))
  }

  function reportDetails(entry: Report) {
    const relatedCases = cases.filter(c => entry.id && c.report.id === entry.id)
    return <Note><div class="grid gap-3"><div class="flex flex-wrap items-start justify-between gap-3">
      <div class="min-w-0">
        <strong>{entry.type} · {entry.place}</strong>
        <p>{localTime(entry.time)}</p>
        <p>{entry.impact}</p>
      </div>
      {canEditReport(entry) && <Button kind="secondary" disabled={apiBusy || !!evidenceRemovals.value} onClick={() => {
        if (view !== 'Road disruptions') selectReport(entry)
        editingReportId.value = entry.id!
        startNewReport.value = false
        reportLocation.value = entry.place
        if (view !== 'Road disruptions') navigate('Road disruptions')
        void nextTick(() => document.getElementById('disruption-incident-type')?.focus())
      }}>Edit details</Button>}
    </div>
    <div class="flex flex-wrap items-center gap-2"><span>Report status</span><Badge>{entry.resolved ? 'Resolved' : 'Open'}</Badge></div>
    {relatedCases.length ? <ul class="grid gap-2" aria-label="Linked coordination cases">
      {relatedCases.map(c => <li class="grid gap-1" key={c.id}>
        <div class="flex flex-wrap items-center gap-2"><strong>{c.displayId || c.id}</strong><Badge>{caseGroup(c) === 'Other closed cases' ? caseStatus(c) : caseGroup(c)}</Badge></div>
        {c.incidentUpdates?.length ? <ul class="grid gap-1 pl-4 list-disc" aria-label="Incident updates">
          {c.incidentUpdates.map((update, index) => <li key={index}>{update}</li>)}
        </ul> : null}
      </li>)}
    </ul> : <div class="flex flex-wrap items-center gap-2"><span>Coordination</span><Badge>{entry.resolved ? 'No linked case' : 'Pending'}</Badge></div>}
    </div></Note>
  }

  function disruptionReportForm(saved: Report | null) {
    const draftKey = saved?.id || ''
    const attachments = evidenceDrafts.value[draftKey] || []
    const linked = Boolean(saved?.id && cases.some(c => c.report.id === saved.id))
    const editing = Boolean(saved?.id && canEditReport(saved) && editingReportId.value === saved.id)
    const showSavedDetails = saved && !editing
    const evidenceEditable = !saved || canUpdateEvidence(saved)
    const savedTime = saved && Number.isFinite(Date.parse(saved.time)) ? new Date(Date.parse(saved.time) + 8 * 3600000).toISOString().slice(0, 16) : ''
    const unavailable = apiBusy || !!evidenceRemovals.value
    const columns = showSavedDetails ? 'items-start lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]' : 'sm:grid-cols-2'
    return <form key={saved?.id || 'new-report'} aria-label={saved ? `Disruption report at ${saved.place}` : 'New disruption report'} class={`${panel} grid gap-4 ${columns}`} onSubmit={handle(async d => {
        if (apiBusy || evidenceRemovals.value || saved?.resolved || (linked && (!evidenceEditable || !attachments.length))) return
        const place = f(d, 'place')
        if ((!saved || editing) && (!place || place.length > 200)) {
          setToast('Enter a location of up to 200 characters.')
          return
        }
        const token = session.token
        if (!token) return
        setApiBusy(true)
        try {
          let incident = saved
          const type = f(d, 'type')
          const time = f(d, 'time')
          const impact = f(d, 'impact')
          const corrected = saved && editing && (type !== saved.type || time !== savedTime || place !== saved.place || impact !== saved.impact)
          if (!incident || corrected) {
            const occurredAt = saved && savedTime && time === savedTime ? saved.time : fromLocal(time)
            const body = { type: saved?.type === type && saved.apiType ? saved.apiType : incidentToApi(type), occurredAt, location: place, impact }
            const updated = await session.request<any>(saved ? `/disruptions/${saved.id}` : '/disruptions', {
              method: saved ? 'PATCH' : 'POST', body,
            })
            if (token !== session.token) return
            const nextIncident = mapReport(updated)
            incident = nextIncident
            startNewReport.value = false
            editingReportId.value = ''
            reportLocation.value = ''
            setReports(previous => [nextIncident, ...previous.filter(entry => entry.id !== nextIncident.id)])
          }
          const failed: File[] = []
          for (const file of attachments) {
            try {
              const body = await encodeAttachment(file)
              if (token !== session.token) return
              await session.request(`/disruptions/${incident.id}/files`, { method: 'POST', body })
            } catch {
              failed.push(file)
            }
            if (token !== session.token) return
          }
          if (failed.length) {
            delete evidenceDrafts.value[draftKey]
            evidenceDrafts.value[incident.id!] = failed
            evidenceRevisions.value[incident.id!] = (evidenceRevisions.value[incident.id!] || 0) + 1
            setToast(`Report saved. Retry or remove the files that did not upload: ${failed.map(file => file.name).join(', ')}.`)
            return
          }
          delete evidenceDrafts.value[draftKey]
          editingReportId.value = ''
          if (linked) {
            evidenceRevisions.value[incident.id!] = (evidenceRevisions.value[incident.id!] || 0) + 1
            await refreshWorkspace()
            setToast('Disruption evidence saved.')
            return
          }
          if (incident.id !== report?.id) setSelected({})
          setReport(incident)
          navigate("Create coordination case")
          setToast(corrected ? 'Corrected report saved. Select your verified reservations next.' : 'Road disruption report saved securely. Select your verified reservations next.')
        } catch (error: any) {
          setToast(error?.message || 'Could not save the disruption report.');
        } finally { setApiBusy(false); }
      })}>
        {showSavedDetails ? <div class="grid min-w-0 gap-4">
          {reportDetails(saved)}
          <div class="flex flex-wrap gap-2 empty:hidden">
            {evidenceEditable && <Button kind="secondary" disabled={unavailable} onClick={() => updateWrittenEvidence(saved)}>Update written evidence</Button>}
            {!saved.resolved && <Button kind="secondary" disabled={unavailable} onClick={() => confirm(
              'Mark disruption resolved?', 'The report and its case history will be retained.', 'Mark resolved',
              () => void changeReport(saved, 'resolve'),
            )}>Mark resolved</Button>}
            {!linked && <Button kind="secondary" disabled={unavailable} onClick={() => confirm(
              'Delete unused report?', 'The report and its evidence files will be removed.', 'Delete report',
              () => void changeReport(saved, 'delete'),
            )}>Delete unused report</Button>}
          </div>
        </div> : <>
          <Field label="Incident type"><select id="disruption-incident-type" class={input} name="type" disabled={apiBusy} required>{incidentTypes.map((t, index) => <option key={t} selected={editing ? t === saved?.type : index === 0}>{t}</option>)}</select></Field>
          <Field label="Incident time (PHT)"><input class={input} type="datetime-local" name="time" defaultValue={editing ? savedTime : dateInput(0)} disabled={apiBusy} required/></Field>
          <LocationField class="sm:col-span-2" label="Incident location" placeholder="Road or nearby landmark" name="place" required disabled={apiBusy} modelValue={reportLocation.value} onUpdate:modelValue={value => { reportLocation.value = value }}/>
          <div class="sm:col-span-2"><Field label="How does this affect your arrival?"><textarea class={input} name="impact" rows={3} maxlength={3000} defaultValue={editing ? saved?.impact : ''} disabled={apiBusy} required placeholder="E.g. We expect to arrive two hours late."/></Field></div>
        </>}
        <DisruptionEvidence class={showSavedDetails ? undefined : 'sm:col-span-2'} reportId={saved?.id} references={saved?.evidence} refresh={evidenceRevisions.value[draftKey]}
          editable={evidenceEditable} retainFiles={linked} busy={unavailable} files={attachments}
          onUpdate:files={files => { evidenceDrafts.value[draftKey] = files }}
          onRemoving={active => { evidenceRemovals.value += active ? 1 : -1 }}/>
        <div class="col-span-full flex flex-wrap gap-2 empty:hidden">
          {!saved?.resolved && (!linked || evidenceEditable) && <Button type="submit" disabled={unavailable || (linked && !attachments.length)}>
            {apiBusy ? 'Saving report…' : linked ? 'Save added evidence' : editing ? 'Save corrections and select bookings' : 'Save report and select bookings'} <Icon name="arrow" size={16}/>
          </Button>}
          {editing && <Button kind="secondary" disabled={apiBusy} onClick={() => { editingReportId.value = ''; reportLocation.value = '' }}>Cancel edit</Button>}
        </div>
      </form>;
  }

  function disruptionControls() {
    if (!reports.length) return null
    const selectedId = reports.find(entry => entry.id === reportFilter.value)?.id || ''
    const unavailable = apiBusy || !!evidenceRemovals.value
    return <div class="disruption-controls">
      <div class="disruption-filter"><Field label="Saved disruption reports">
        <select class={`${input} min-w-0`} value={selectedId} disabled={unavailable} onChange={event => {
          const id = (event.currentTarget as HTMLSelectElement).value
          const selectedReport = reports.find(entry => entry.id === id)
          if (selectedReport) selectReport(selectedReport)
          else reportFilter.value = ''
        }}>
          <option value="">All disruptions</option>
          {reports.map(entry => <option key={entry.id} value={entry.id}>{entry.type} · {entry.place}{entry.resolved ? ' · Resolved' : ''}</option>)}
        </select>
      </Field></div>
      <Button kind="secondary" disabled={unavailable} onClick={() => {
        startNewReport.value = !startNewReport.value
        reportFilter.value = ''
        editingReportId.value = ''
        reportLocation.value = ''
      }}>{startNewReport.value ? 'Cancel new report' : 'Start a new report'}</Button>
    </div>
  }

  function roadDisruptions() {
    const filtered = reports.find(entry => entry.id === reportFilter.value)
    return <div class="portal-stack">
      {portalPageIntro('Tell your coordinator what happened and how it affects your arrival.')}
      {(startNewReport.value || !reports.length) && disruptionReportForm(null)}
      {(filtered ? [filtered] : reports).map(entry => disruptionReportForm(entry))}
    </div>
  }

  function createCaseView() {
    const hasVerified = ownedBookings.some(b => b.status === 'Verified')
    const checking = apiBusy && !eligible.length
    const unavailable = ownedBookings.filter(b => bookingUnavailableReason(b))
    const canSubmit = !apiBusy && !bookingLoadError.value && report?.id && eligible.some(b => b.actions?.includes(selected[b.id]))
    return <div class="portal-stack">
      {portalPageIntro('Choose verified bookings and tell us what you need from each provider.',
        <Button kind="secondary" disabled={apiBusy} onClick={refreshCaseBookings}>Refresh bookings</Button>)}
      {!report ? <Note><p>No disruption report yet.</p><Button onClick={() => navigate('Road disruptions')}>Report road disruption</Button></Note> :
        <section class={`${panel} grid gap-4`}>{reportDetails(report)}<DisruptionEvidence reportId={report.id} references={report.evidence}/></section>}
      {checking ? <p role="status" class="text-sm text-ink">Checking booking status…</p> : bookingLoadError.value ?
        <p role="alert" class="text-sm text-red-800">Could not refresh bookings. {bookingLoadError.value}</p> : !eligible.length &&
        <div class={panel}>
          <Title text={hasVerified ? 'Check the status next to each reservation below.' : 'A provider must verify a reservation before you can include it in a case.'}>
            {hasVerified ? 'No bookings available for a new case' : 'No verified bookings yet'}
          </Title>
          <div class="mt-4"><Button onClick={() => navigate('My bookings')}>Go to my bookings</Button></div>
        </div>}
      {ownedBookings.length > 0 && <form onSubmit={handle(newCase)} class="grid gap-3">
        {[...eligible, ...unavailable].map(b => {
          const reason = bookingUnavailableReason(b)
          const existingCase = activeCaseByBooking.get(b.id)
          const selectedAction = !reason && b.actions?.includes(selected[b.id]) ? selected[b.id] : ''
          return <article key={b.id} class="portal-card grid gap-3 border border-line bg-white p-4 sm:grid-cols-2">
            <label class="flex min-h-11 items-center gap-3 text-sm font-bold">
              <input type="checkbox" class="size-5 shrink-0 accent-action" checked={Boolean(selectedAction)} disabled={Boolean(reason) || apiBusy || Boolean(bookingLoadError.value)} onChange={e => {
                const checked = (e.currentTarget as HTMLInputElement).checked
                setSelected(previous => {
                  const next = { ...previous }
                  if (checked) next[b.id] = b.actions![0]!
                  else delete next[b.id]
                  return next
                })
              }}/>
              <span>{profiles.find(p => p.apiId === b.providerId)?.name || 'Provider branch'}<span class="block font-normal text-ink">{b.service}</span></span>
            </label>
            {selectedAction ? <Field label="Requested change"><select class={input} value={selectedAction} onChange={e => setSelected(previous => ({ ...previous, [b.id]: (e.currentTarget as HTMLSelectElement).value }))}>
              {b.actions?.map(action => <option key={action}>{action}</option>)}
            </select></Field> : <div class="flex flex-wrap items-center gap-2">
              {b.status === 'Verified' && reason && <Badge>Verified</Badge>}
              <Badge>{reason || 'Eligible'}</Badge>
              {existingCase && <Button kind="secondary" onClick={() => { setCaseId(existingCase.id); navigate('Coordination cases') }}>View case {existingCase.displayId || ''}</Button>}
            </div>}
          </article>
        })}
        {eligible.length > 0 && <>
          <Note>Coordinator availability and provider affiliations are checked when the case is assigned.</Note>
          <div class={`${panel} grid gap-4 sm:grid-cols-2`}>
            <Field label="Decision deadline (PHT)"><input class={input} name="deadline" type="datetime-local" defaultValue={dateInput(2)} required/></Field>
            <Field label="Preferences (optional)"><input class={input} name="preferences" placeholder="E.g. Any café time after 5 PM"/></Field>
            <div class="sm:col-span-2"><Button type="submit" disabled={!canSubmit}>Create coordination case</Button></div>
          </div>
        </>}
      </form>}
    </div>;
  }

  async function assignment(c: Case) {
    const title = hasCoordinator(c) ? 'Reassign coordinator' : 'Assign coordinator'
    const providerIds = new Set<string>()
    for (const item of c.items) {
      const providerId = bookings.find(booking => booking.id === (item.bookingId || item.id))?.providerId
      if (!providerId) {
        setDialog({ title, body: <Note>Provider details are missing for a booking. Reload the case to check coordinator affiliations.</Note> })
        return
      }
      providerIds.add(providerId)
    }

    const loadingDialog = { title, body: <p role="status">Checking coordinator availability and affiliations…</p> }
    const token = session.token
    setDialog(loadingDialog)
    try {
      const profiles = await session.request<AssignmentCoordinator[]>('/admin/coordinators')
      if (dialog !== loadingDialog || session.token !== token) return
      const available = profiles.filter(profile =>
        profile.userId !== c.coordinatorId && profile.linkUserId?.approval === 'APPROVED' &&
        profile.available && profile.payoutReady &&
        !profile.affiliations?.split(',').some(id => providerIds.has(id.trim())))
      if (!available.length) {
        setDialog({ title, body: <Note>No approved, available, payout-ready coordinator without an affiliation to these branches was found.</Note> })
        return
      }

      const assignmentDialog = { title, body: () => <form class="grid gap-4" onSubmit={handle(async d => {
        const chosen = available.find(profile => profile.userId === f(d, 'coordinator'))
        if (!chosen || apiBusy) return
        setApiBusy(true)
        try {
          await session.request(`/cases/${c.id}/assign`, { method: 'PATCH', body: {
            coordinatorId: chosen.userId,
            reason: hasCoordinator(c) ? 'Administrator reassignment' : 'Administrator assignment',
          } })
          if (session.token !== token) return
          if (dialog === assignmentDialog) setDialog(null)
          await refreshWorkspace()
          setToast(`Coordinator assigned: ${chosen.linkUserId.name}. Tourist authorization is required before work resumes.`)
        } catch (error) {
          if (session.token === token) setToast((error as Error).message || 'Could not assign the coordinator.')
        } finally { setApiBusy(false) }
      })}>
        <Note>Coordinators affiliated with any branch in this case are excluded.</Note>
        {hasCoordinator(c) && <p class="text-sm text-ink">The tourist must authorize the replacement before work resumes. A confirmed payment is retained.</p>}
        <Field label="Coordinator"><select class={input} name="coordinator" required disabled={apiBusy}>
          {available.map(profile => <option key={profile.userId} value={profile.userId}>{profile.linkUserId.name}</option>)}
        </select></Field>
        <Button type="submit" disabled={apiBusy}>Save assignment</Button>
      </form> }
      setDialog(assignmentDialog)
    } catch (error) {
      if (dialog !== loadingDialog || session.token !== token) return
      setDialog({ title, body: <div class="grid gap-3">
        <p role="alert">{(error as Error).message || 'Could not check coordinator affiliations.'}</p>
        <div><Button kind="secondary" onClick={() => void assignment(c)}>Retry</Button></div>
      </div> })
    }
  }

  function checkout() {
    const c = activeCase!
    const simulated = backendHealth?.demoMode && backendHealth?.paymentMode !== 'xendit-test'
    const canStart = ['Not started', 'Expired', 'Failed'].includes(c.payment)
    const error = checkoutErrors.value[c.id]
    return <section class={`${panel} grid gap-4`}>
      <Title text="The fee covers coordination assistance for this case.">{c.payment === 'Not started' ? 'Ready for test checkout' : 'Test checkout'}</Title>
      {c.payment !== 'Not started' && <div><Badge tone={c.payment === 'Confirmed' ? 'green' : ['Expired', 'Failed'].includes(c.payment) ? 'red' : 'amber'}>
        {c.payment === 'Waiting' ? 'Waiting for payment' : c.payment === 'Checking' ? 'Checking payment' : c.payment}
      </Badge></div>}
      {error && <p role="alert" class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-relaxed text-red-900">{error}</p>}
      {c.payment === 'Failed' && !error && <Note>The last checkout attempt failed. Once the test checkout is configured, you can retry here.</Note>}
      {c.payment === 'Expired' && <Note>This test checkout expired. No payment was recorded.</Note>}
      {canStart && <div><Button disabled={checkoutBusy.value} onClick={() => updateCase({ payment: 'Waiting' })}>
        {checkoutBusy.value ? 'Opening checkout…' : `${c.payment === 'Not started' ? 'Start' : 'Retry'} test checkout · ${peso(fee)}`}
      </Button></div>}
      {c.payment === 'Waiting' && <><p class="text-sm text-ink">Pay the test coordination fee of <strong>{peso(fee)}</strong>. Returning from checkout does not mark a payment as confirmed.</p>
        <div class="flex flex-wrap gap-2"><Button onClick={() => updateCase({ payment: 'Checking' }, 'Returned from test checkout')}>Return from test checkout</Button>
          {simulated && <Button kind="secondary" onClick={() => updateCase({ payment: 'Expired' }, 'Test checkout expired')}>Simulate expiration</Button>}</div></>}
      {c.payment === 'Checking' && <><Note>{simulated ? 'Checking payment. Requests remain locked until a simulated backend confirmation is received.' : 'Checking payment. Requests remain locked until the payment service confirms it.'}</Note>
        <div class="flex flex-wrap gap-2"><Button disabled={checkoutBusy.value} onClick={() => updateCase({ payment: simulated ? 'Confirmed' : 'Checking' })}>{simulated ? 'Simulate verified backend confirmation' : checkoutBusy.value ? 'Checking…' : 'Check payment status'}</Button>
          {c.checkoutUrl && <Button kind="secondary" onClick={() => {
            try { openCheckout(c.id, c.checkoutUrl!) }
            catch (error) { checkoutErrors.value[c.id] = (error as Error).message }
          }}>Resume test checkout</Button>}
        </div></>}
      {c.payment === 'Confirmed' && <Note>Payment confirmed. Your coordinator can now contact the providers.</Note>}
    </section>
  }

  function authorization(c: Case) {
    return <div class={`${panel} grid gap-4`}><Title text="Your coordinator contacts providers on your behalf. You still approve each proposed change separately.">Authorize coordinator</Title><div><p class="text-sm text-ink">Assigned coordinator</p><strong>{c.coordinator}</strong></div><ul class="grid gap-2">{c.items.map(i => { const b = bookings.find(b => b.id === (i.bookingId || i.id))!; return <li key={i.id} class="rounded-lg bg-blue-50 p-3 text-sm"><strong>{profiles[b.branch]?.name || 'Provider branch'}</strong><p>{b.service} · {i.action}</p></li>; })}</ul><p class="text-sm">Coordination quote: <strong>{peso(fee)}</strong> <span class="text-ink">· ₱50 first booking + ₱30 each additional booking</span></p>{c.payment === "Confirmed" && <Note>Renewed authorization is required for the replacement coordinator. You do not need to pay again.</Note>}<form class="grid gap-3" onSubmit={handle(() => updateCase({ authorized: true }, `Tourist authorized ${c.coordinator} for the listed scope`))}><label class="flex min-h-11 items-center gap-3 text-sm font-bold"><input type="checkbox" required class="size-5 shrink-0 accent-action"/>I authorize this coordinator for the bookings and actions listed above.</label><div><Button type="submit">Authorize coordinator</Button></div></form></div>;
  }

  function offerForm(item: Item, b: Booking, direct = false) {
    setDialog({ title: direct ? "Approve requested arrangement" : "Make a time-limited offer", body: <form class="grid gap-4" onSubmit={handle(d => {
      const time = f(d, "time"), expires = fromLocal(f(d, "expires"));
      if (Date.parse(expires) <= Date.now()) { setToast("Offer expiration must be in the future."); return; }
      updateItem(item.id, { stage: "Offer available", offer: { time: time ? fromLocal(time) : "", extra: Number(f(d, "extra")), refund: Number(f(d, "refund")), expires, terms: f(d, "terms") } }, `${profiles[b.branch]?.name || 'Provider branch'} sent terms to the coordinator`); setDialog(null);
    })}><Note>The coordinator presents these exact terms to the tourist. No reservation changes until the tourist accepts and you confirm.</Note><Field label="Proposed time (PHT, if applicable)"><input type="datetime-local" class={input} name="time" defaultValue={item.action === "Late arrival" || item.action === "Reschedule" ? dateInput(5) : ""}/></Field><div class="grid gap-3 sm:grid-cols-2"><Field label="Extra charge (₱)"><input class={input} type="number" min="0" name="extra" defaultValue="0" required/></Field><Field label="Refund (₱)"><input class={input} type="number" min="0" name="refund" defaultValue="0" required/></Field></div><Field label="Offer expires (PHT)"><input class={input} type="datetime-local" name="expires" defaultValue={dateInput(1)} required/></Field><Field label="Exact proposed terms"><textarea name="terms" class={input} required rows={2} defaultValue={item.action === "Late arrival" ? "Your table will be held for the proposed arrival time at no extra charge." : ""}/></Field><Button type="submit">Send terms to coordinator</Button></form> });
  }

  function itemCard(c: Case, i: Item, mode: "tourist" | "coordinator" | "provider" | "admin") {
    const b = bookings.find(x => x.id === (i.bookingId || i.id))!;
    const gated = c.authorized && c.payment === "Confirmed" && !c.completed;
    const offerExpired = !!i.offer && Date.parse(i.offer.expires) <= Date.now();
    if (!b) return null;
    const title = profiles[b.branch]?.name || 'Provider branch';
    const decline = (reason: string) => updateItem(i.id, { stage: "Declined", reason }, `${title} declined the requested change. Original reservation unchanged`);
    const canWithdraw = mode === 'tourist' && ['PENDING', 'SENT', 'OFFERED'].includes(i.apiStatus || '')
    const canCloseUnreachable = mode === 'coordinator' && i.apiStatus === 'SENT'
    return <article key={i.id} class={`${panel} portal-booking-outcome grid gap-3`}>
      <header class="portal-card-header">
        <div><h3>{title}</h3><p class="portal-record-subtitle">{b.service} · {b.reference || b.id}</p></div>
        <Badge>{stageLabel(i)}</Badge>
      </header>
      <dl class="portal-case-facts portal-booking-facts">
        <div><dt>Requested change</dt><dd>{i.action}</dd></div>
        <div><dt>{mode === "tourist" ? "Original arrangement" : "Provider response deadline"}</dt><dd>{localTime(mode === "tourist" ? b.schedule : Math.min(Date.parse(b.schedule), Date.parse(c.deadline)))}</dd></div>
      </dl>
      {mode !== "tourist" && <details class="rounded-lg border border-line px-3"><summary class="flex min-h-11 items-center gap-2 text-sm font-bold">Reservation and policy <Icon name="down" size={16}/></summary><div class="grid gap-3 pb-3">{bookingSummary(b)}<p class="text-sm text-ink">{profiles[b.branch]?.policy}</p></div></details>}
      {i.reason && <Note>{i.reason}{i.stage === "Declined" && i.action === actions[3] && <p class="mt-1 font-bold">Original tour reservation stays unchanged. Cancellation would require separate explicit authorization and provider confirmation.</p>}</Note>}
      {i.stage === "Sent" && <p class="text-sm text-ink">{i.offer?.status === 'DECLINED' ? 'The request is open for a new offer.' : 'No provider response yet.'}</p>}
      {i.stage === "Confirmed" && i.offer && <Note><strong>Updated arrangement</strong><p>{i.offer.time ? localTime(i.offer.time) + " · " : ""}{i.offer.terms}</p></Note>}
      {i.offer && (mode !== "tourist" || !["Offer available", "Not sent", "Sent"].includes(i.stage)) && <div class="portal-case-offer grid gap-2 border border-blue-200 bg-blue-50 p-4 text-sm"><strong>{i.stage === "Confirmed" ? "Confirmed terms" : "Review provider offer"}</strong><dl class="portal-case-facts">{[["Original time", localTime(b.schedule)], ["Proposed time", i.offer.time ? localTime(i.offer.time) : "No new time"], ["Extra charge", peso(i.offer.extra)], ["Refund", peso(i.offer.refund)], ["Offer expiration", localTime(i.offer.expires)], ["Exact terms", i.offer.terms]].map(([k,v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></div>}
      {gated && offerExpired && i.apiStatus === 'OFFERED' && (mode !== 'tourist' || i.stage === 'Offer presented') && <Badge>Offer expired</Badge>}
      {mode === "tourist" && gated && i.stage === "Offer presented" && !offerExpired && <div class="flex flex-wrap gap-2">
        <Button onClick={() => confirm("Accept these exact terms?", "The provider must confirm the terms before the change takes effect.", "Accept exact offer", () => updateItem(i.id, { stage: "Awaiting provider confirmation" }, `Tourist accepted exact terms from ${title}`))}>Accept offer</Button>
        <Button kind="secondary" onClick={() => confirm("Decline provider offer?", "Your original booking stays in place.", "Decline offer", () => updateItem(i.id, { stage: "Offer declined" }, `Tourist declined offer from ${title}`))}>Decline offer</Button>
      </div>}
      {mode === "coordinator" && gated && i.stage === "Not sent" && <div><Button onClick={() => updateItem(i.id, { stage: "Sent" }, `Request sent to ${title}: ${i.action}`)}>Send request</Button></div>}
      {mode === "coordinator" && gated && i.stage === "Offer available" && !offerExpired && <div><Button onClick={() => updateItem(i.id, { stage: "Offer presented" }, `Exact offer from ${title} presented to tourist`)}>Present offer to tourist</Button></div>}
      {gated && (canWithdraw || canCloseUnreachable) && <div><Button kind="secondary" disabled={apiBusy} onClick={() => reasonDialog(
        canWithdraw ? 'Withdraw booking request' : 'Close unreachable request',
        canWithdraw ? 'Reason for withdrawing' : 'Attempts to contact the provider',
        reason => void updateItem(i.id, { stage: 'Withdrawn', reason }, canWithdraw ? 'Booking request withdrawn.' : 'Request closed because the provider was unreachable.'),
      )}>{canWithdraw ? 'Withdraw booking request' : 'Close unreachable request'}</Button></div>}
      {mode === "provider" && gated && !endStages.includes(i.stage) && <div class="flex flex-wrap gap-2">
        {i.apiStatus === 'SENT' && <>
          <Button onClick={() => offerForm(i, b, true)}>Approve requested arrangement</Button>
          <Button kind="secondary" onClick={() => offerForm(i, b)}>Make time-limited offer</Button>
          <Button kind="secondary" onClick={() => reasonDialog("Ask for information", "What do you need from the coordinator?", reason => updateItem(i.id, { stage: "Needs information", reason }, `${title} requested more information`))}>Ask for information</Button>
        </>}
        {i.apiStatus === 'OFFERED' && <Button kind="secondary" onClick={() => offerForm(i, b)}>Replace offer</Button>}
        {['SENT', 'OFFERED', 'ACCEPTED'].includes(i.apiStatus || '') && <Button kind="secondary" onClick={() => reasonDialog("Decline request", "Provider decision and policy reason", decline)}>Decline with reason</Button>}
        {i.stage === "Awaiting provider confirmation" && <Button onClick={() => confirm("Confirm the updated arrangement?", "Confirm the terms the tourist accepted for this booking.", "Confirm terms", () => updateItem(i.id, { stage: "Confirmed" }, `${title} confirmed the updated arrangement`))}>Confirm accepted terms</Button>}
      </div>}
      {(mode === 'coordinator' || mode === 'provider') && i.stage !== 'Not sent' &&
        <PortalMessageRecipient name={mode === 'provider' ? c.coordinator || 'Booking coordinator' : title}>
          <Button kind="secondary" onClick={() => openThread(itemThreadKey(i.id))}>{mode === 'provider' ? 'Message coordinator' : 'Message provider'}</Button>
        </PortalMessageRecipient>}
    </article>;
  }

  function caseDetail(mode: "tourist" | "coordinator" | "admin", c: Case) {
    const disputeOpen = Boolean(c.dispute && !c.resolution)
    const changeDispute = async (method: 'PATCH' | 'DELETE', reason?: string) => {
      if (!c.disputeId || apiBusy) return
      setApiBusy(true)
      try {
        await session.request(`/disputes/${c.disputeId}`, { method, ...(reason ? { body: { reason } } : {}) })
        await refreshWorkspace()
        setToast(method === 'PATCH' ? 'Dispute updated.' : 'Dispute withdrawn.')
      } catch (error: any) { setToast(error?.message || 'The dispute could not be updated.') }
      finally { setApiBusy(false) }
    }
    return <div class="portal-case-detail">
      <section class={`${detailCard} portal-case-summary`} aria-labelledby="case-detail-title">
        <header class="portal-card-header">
          <div>
            <p class="portal-record-reference">{c.displayId || c.id}</p>
            <h2 id="case-detail-title">{c.report.type}</h2>
            {c.report.place && <p class="portal-case-location"><Icon name="pin" size={15}/>{c.report.place}</p>}
          </div>
          <div class="portal-statuses"><Badge>{caseStatus(c)}</Badge>{disputeOpen && <Badge>Payout on hold</Badge>}</div>
        </header>
        <div class="portal-card-body portal-case-summary-body">
          <div class="portal-case-overview">
            {c.report.impact && <p class="portal-case-impact">{c.report.impact}</p>}
            <dl class="portal-case-facts">
              <div><dt>Case deadline</dt><dd>{localTime(c.deadline)}</dd></div>
              <div><dt>Incident time</dt><dd>{localTime(c.report.time)}</dd></div>
              <div><dt>Assigned coordinator</dt><dd>{c.coordinator || 'Unassigned'}</dd></div>
              <div><dt>Eligibility review</dt><dd>{c.review}</dd></div>
              <div class="portal-case-preferences"><dt>Preferences</dt><dd>{c.preferences || 'None given'}</dd></div>
            </dl>
            {c.reason && <Note>{c.reason}</Note>}
            {!c.coordinator && <Note>No eligible coordinator is currently assigned. Negotiations cannot start.</Note>}
          </div>
          <DisruptionEvidence class="portal-case-evidence" reportId={c.report.id} references={c.report.evidence}/>
        </div>
        <div class="portal-card-actions">
          {mode === 'admin' && ['SUBMITTED', 'ASSIGNED', 'NEEDS_INFORMATION', 'AWAITING_PAYMENT', 'IN_PROGRESS'].includes(c.apiStatus || '') &&
            <Button disabled={apiBusy} onClick={() => void assignment(c)}>{hasCoordinator(c) ? 'Reassign coordinator' : 'Assign coordinator'}</Button>}
          {mode === 'tourist' && canAssignCoordinator(c) && <Button disabled={apiBusy} onClick={() => void assignFromCase(c)}>Assign coordinator</Button>}
          {mode === 'tourist' && ['SUBMITTED', 'ASSIGNED', 'NEEDS_INFORMATION', 'AWAITING_PAYMENT'].includes(c.apiStatus || '') && c.payment !== 'Confirmed' &&
            <Button kind="secondary" disabled={apiBusy} onClick={() => confirm('Withdraw case?', 'The case will be withdrawn and its reservations released.', 'Withdraw case', async () => {
              try { await session.request(`/cases/${c.id}/withdraw`, { method: 'POST' }); await refreshWorkspace(); setToast('Case withdrawn.'); }
              catch (error: any) { setToast(error?.message || 'The case could not be withdrawn.'); }
            })}>Withdraw case</Button>}
          {mode !== 'admin' && hasCoordinator(c) && <PortalMessageRecipient name={mode === 'tourist' ? c.coordinator || 'Booking coordinator' : c.touristName || 'Tourist'}>
            <Button kind="secondary" onClick={() => openThread(caseThreadKey(c.id))}>{mode === 'tourist' ? 'Message coordinator' : 'Message tourist'}</Button>
          </PortalMessageRecipient>}
          {mode !== 'tourist' && ['ASSIGNED', 'NEEDS_INFORMATION'].includes(c.apiStatus || '') && <>
            {mode === 'coordinator' && c.requiresAdminReview
              ? <Note>An administrator needs to review this case because evidence is missing or the report was submitted late.</Note>
              : <Button disabled={apiBusy} onClick={() => updateCase({ review: 'Eligible', reason: '' }, 'Case marked eligible.', c)}>Mark eligible</Button>}
            <Button kind="secondary" onClick={() => reasonDialog("Request more information", "What information is needed?", reason => updateCase({ review: "Needs more information", reason }, "Coordinator requested additional information", c))}>Needs more information</Button>
            <Button kind="secondary" onClick={() => reasonDialog("Reject case", "Why is this case ineligible?", reason => updateCase({ review: "Rejected", reason }, "Coordinator rejected case", c))}>Reject with reason</Button>
          </>}
      {mode === 'tourist' && canUpdateEvidence(c.report) && <Button kind="secondary" onClick={() => { selectReport(c.report); navigate('Road disruptions') }}>Manage disruption evidence</Button>}
        </div>
      </section>
      {mode === 'tourist' && !['COMPLETED', 'CANCELLED', 'REJECTED'].includes(c.apiStatus || '') && <form key={c.id} class={`${panel} grid gap-3`} onSubmit={handle(d => updateCase({
        incidentUpdate: f(d, 'info'), incidentReference: f(d, 'reference'),
      }, 'Incident update saved.'))}>
        <Field label="Incident update"><textarea class={input} name="info" maxlength={3000} required/></Field>
        <Field label="Supporting reference (optional)"><input class={input} name="reference" maxlength={3000}/></Field>
        <div><Button type="submit" disabled={apiBusy}>Save incident update</Button></div>
      </form>}
      {mode === "tourist" && c.review === "Eligible" && c.coordinator && !c.authorized && !c.completed && authorization(c)}
      {mode === 'tourist' && canAssignCoordinator(c) && <UnassignedCaseEditor key={c.id} caseId={c.id} reportId={c.report.id}
        items={c.items.map(item => ({ id: item.id, bookingId: item.bookingId, action: actions.includes(item.action) ? actionToApi(item.action) : item.action, instructions: item.instructions || '' }))}
        bookings={ownedBookings.filter(booking => c.items.some(item => item.bookingId === booking.id) || !bookingUnavailableReason(booking))
          .map(booking => ({ id: booking.id, service: booking.service, actions: (booking.actions || []).map(action => actions.includes(action) ? actionToApi(action) : action) }))}
        reports={reports.filter((entry): entry is Report & { id: string } => Boolean(entry.id))
          .map(entry => ({ id: entry.id, label: `${entry.type} · ${localTime(entry.time)}` }))}
        refresh={refreshWorkspace}/>}
      {mode === "tourist" && c.authorized && !c.completed && checkout()}
      {mode === "coordinator" && (!c.authorized || c.payment !== "Confirmed") && <Note>Sending provider requests is locked until the tourist authorizes the assigned coordinator and payment is confirmed.</Note>}
      <section class="portal-case-outcomes" aria-labelledby="case-outcomes-title">
        <header><h2 id="case-outcomes-title">Booking outcomes</h2><p>Every reservation has a separate request and outcome.</p></header>
        {c.items.map(i => itemCard(c, i, mode))}
      </section>
      {mode === "coordinator" && !c.completed && <div class={`${panel} grid gap-3`}><Title text="Every booking needs a final outcome before completion.">Complete coordination</Title><div><Button disabled={!c.authorized || c.payment !== "Confirmed" || !c.items.every(i => endStages.includes(i.stage))} onClick={() => updateCase({ completed: true }, "Coordinator completed the case")}>Complete case</Button></div></div>}
      {c.completed && mode === "tourist" && <div class={`${panel} grid gap-3`}><Title text="Provider decisions follow the original reservation terms. Your coordination fee covers assistance.">{caseStatus(c)}</Title>{c.dispute && <Note><strong>{c.resolution ? "Dispute resolved" : "Service dispute open · Payout on hold"}</strong><p>{c.dispute}</p>{c.resolution && <p>{c.resolution}</p>}</Note>}<div class="flex flex-wrap gap-2"><Button disabled={c.acknowledged || disputeOpen || apiBusy} onClick={() => updateCase({ acknowledged: true }, "Tourist acknowledged completion")}>{c.acknowledged ? "Completion acknowledged" : "Acknowledge completion"}</Button><Button kind="secondary" disabled={Boolean(disputeOpen || c.payout || apiBusy)} onClick={() => reasonDialog("File a dispute", "Explain the coordination service issue", reason => updateCase({ dispute: reason }, "Tourist filed a service dispute; payout placed on hold"))}>File a dispute</Button>{c.disputeId && !c.resolution && <><Button kind="secondary" disabled={apiBusy} onClick={() => reasonDialog('Correct dispute', 'Updated dispute reason', reason => void changeDispute('PATCH', reason))}>Correct dispute</Button><Button kind="secondary" disabled={apiBusy} onClick={() => confirm('Withdraw dispute?', 'The dispute will be withdrawn and its record retained.', 'Withdraw dispute', () => void changeDispute('DELETE'))}>Withdraw dispute</Button></>}</div></div>}
      {(c.completed || mode !== "tourist") && fees(c)}
      <div class={panel}><h3 class="mb-3 font-display text-lg font-extrabold">Case timeline</h3><ol class="grid gap-3 border-l-2 border-blue-200 pl-4 text-sm text-ink">{[...c.events].reverse().map((event, j) => <li class="relative before:absolute before:top-1.5 before:-left-[21px] before:size-2 before:rounded-full before:bg-action" key={j}>{event}</li>)}</ol></div>
    </div>;
  }

  function caseRows(entries: Case[], selectedId: string) {
    return <ul class="portal-record-list">
      {entries.map(c => <li key={c.id}><button type="button" aria-pressed={selectedId === c.id} onClick={() => setCaseId(c.id)} class="portal-record-row">
        <span class="portal-record-reference">{c.displayId || c.id}</span>
        <strong>{c.report.type}</strong>
        <span class="portal-record-subtitle">{c.items.length} affected {c.items.length === 1 ? 'booking' : 'bookings'}</span>
        <span class="portal-record-subtitle">{localTime(c.deadline)}</span>
        <span class="portal-statuses"><Badge>{caseStatus(c)}</Badge>{c.dispute && !c.resolution && <Badge>Payout on hold</Badge>}</span>
      </button></li>)}
    </ul>
  }

  function caseQueue(mode: "tourist" | "coordinator" | "admin") {
    const monitoring = mode === 'admin'
    const filter = caseMonitorStatus.value
    const query = caseMonitorSearch.value.trim().toLowerCase()
    const results = monitoring ? cases.filter(entry => {
      const matchesStatus = filter === 'All cases' || (filter === 'Completed' ? entry.completed : caseGroup(entry) === filter)
      return matchesStatus && (!query || [entry.displayId, entry.id, entry.touristName, entry.coordinator, entry.report.type, entry.report.place]
        .some(value => value?.toLowerCase().includes(query)))
    }) : cases
    const selectedCase = results.find(c => c.id === caseId) || results[0]
    const groups = { Pending: [] as Case[], Withdrawn: [] as Case[], Successful: [] as Case[], 'Other closed cases': [] as Case[] }
    if (!monitoring) for (const entry of cases) groups[caseGroup(entry)].push(entry)
    return <div class="portal-stack">
      {portalPageIntro(mode === 'coordinator' ? 'Review deadlines and work through requests assigned to you.' : 'Track the next step and separate booking outcomes.',
        mode === 'tourist' && <Button onClick={() => navigate(report ? 'Create coordination case' : 'Road disruptions')}>New coordination case</Button>)}
      {monitoring && <div class={`${panel} flex flex-wrap items-end gap-x-3 gap-y-2`}>
        <div class="flex flex-wrap gap-2" role="group" aria-label="Case status">
          {caseMonitorStatuses.map(option => <button key={option} type="button" class="portal-filter-button"
            aria-pressed={filter === option} onClick={() => { caseMonitorStatus.value = option }}>{option}</button>)}
        </div>
        <label class="flex w-full min-w-0 items-center gap-2 text-sm font-bold sm:ms-auto sm:w-auto">
          <span class="shrink-0">Search cases</span>
          <input type="search" class="portal-input portal-filter-input sm:max-w-60" placeholder="Case number, name, or incident"
            value={caseMonitorSearch.value} onInput={event => { caseMonitorSearch.value = (event.currentTarget as HTMLInputElement).value }}/>
        </label>
      </div>}
      {!cases.length ? <div class={`${panel} grid gap-3`}>
        <Title text={mode === 'tourist' ? 'Report a disruption and link your verified reservations to get started.' : 'Cases will appear here as tourists submit reports and coordinators are assigned.'}>No cases yet</Title>
        {mode === 'tourist' && <div><Button onClick={() => navigate('Road disruptions')}>Report road disruption</Button></div>}
      </div> : !selectedCase ? <div class={panel} role="status">
        {query ? 'No cases match your search.' : 'No cases in this status.'}
      </div> : <div class="portal-record-layout">
        <div class="portal-case-groups" role="group" aria-label="Case list">
          {monitoring ? caseRows(results, selectedCase.id) : Object.entries(groups).map(([name, entries]) => entries.length > 0 && <section class="portal-case-group" aria-label={`${name} cases`} key={name}>
            <h2>{name}</h2>
            {caseRows(entries, selectedCase.id)}
          </section>)}
        </div>
        {caseDetail(mode, selectedCase)}
      </div>}
    </div>;
  }

  function touristView() {
    if (view === "Register reservation") return registerBooking();
    if (view === "My bookings") return myBookings();
    if (view === "Road disruptions") return roadDisruptions();
    if (view === "Create coordination case") return createCaseView();
    if (view === "Coordination cases") return caseQueue("tourist");
    const reservationStatus = bookingStatusCounts(ownedBookings)
    return <div class="portal-dashboard">
      {portalPageIntro('Track your reservations and get help when a road disruption changes your plans.',
        <Button onClick={() => navigate('Road disruptions')}>Report road disruption <Icon name="arrow" size={16}/></Button>)}
      {dashboardStats([
        { value: ownedBookings.length, label: 'Registered bookings', icon: 'ticket', open: () => navigate('My bookings') },
        { value: reservationStatus.verified, label: 'Verified bookings', icon: 'shield', open: () => navigate('My bookings') },
        { value: cases.length, label: 'Coordination cases', icon: 'file', open: () => navigate('Coordination cases') },
        { value: reports.length, label: 'Reported disruptions', icon: 'road' },
      ])}
      {dashboardActivity('Reservation status', reservationStatus.chart, 'Registered bookings will appear here by verification status.')}
      <section class={`${panel} portal-dashboard-detail`}>
        <div>
          <h2>Booking outcomes</h2>
          <p>{cases.length ? 'See the latest provider offers and decisions for your coordination cases.' : 'Provider offers and decisions appear in your coordination cases.'}</p>
        </div>
        {cases.length > 0 && <Button kind="secondary" onClick={() => navigate('Coordination cases')}>View booking outcomes <Icon name="arrow" size={16}/></Button>}
      </section>
    </div>
  }

  function coordinationDashboardCounts(entries: Case[]) {
    const statuses = entries.map(caseStatus)
    const review = statuses.filter(status => status === 'Pending review' || status === 'Needs more information').length
    const waiting = statuses.filter(status => status === 'Awaiting authorization' || status === 'Awaiting payment').length
    const inProgress = statuses.filter(status => status === 'Coordination in progress').length
    const completed = entries.filter(entry => entry.completed).length
    return {
      inProgress, completed,
      chart: [
        { label: 'Under review', value: review },
        { label: 'Awaiting authorization or payment', value: waiting },
        { label: 'In progress', value: inProgress },
        { label: 'Completed', value: completed },
        { label: 'Rejected', value: statuses.filter(status => status === 'Rejected').length },
      ],
    }
  }

  function coordinatorCommissionSummary() {
    const coordinatorId = session.user?.id
    if (!coordinatorId) return null
    const recordedPayments = cases.filter(entry => entry.payment === 'Confirmed' && (!entry.earningsOwnerId || entry.earningsOwnerId === coordinatorId))
    const commissionCents = recordedPayments.reduce((sum, entry) => sum + (entry.commissionCents ?? 0), 0)
    const earningsCents = recordedPayments.reduce((sum, entry) => sum + (entry.earningsCents ?? 0), 0)
    const paidCents = recordedPayments.reduce((sum, entry) => sum + (entry.paidOutCents ?? 0), 0)
    return <section class={`${panel} portal-settings`} aria-labelledby="coordinator-commission-title">
      <h2 id="coordinator-commission-title"><Icon name="ticket" size={19}/> Payout and commission</h2>
      <dl class="portal-payout-totals" aria-label="Totals for cases shown in this workspace">
        <div><dt>Total platform commission</dt><dd>{money(commissionCents)}</dd></div>
        <div><dt>Total coordinator earnings</dt><dd>{money(earningsCents)}</dd></div>
        <div><dt>Recorded payouts</dt><dd>{money(paidCents)}</dd></div>
      </dl>
    </section>
  }

  function applicationState(a: Application | undefined) {
    return <section class={`${panel} grid gap-4`}><div><Badge>{a?.status || "Pending approval"}</Badge></div><Title text="Production access to case, booking, and listing actions is restricted to approved staff.">{role === "Provider Representative" ? "Branch not approved for workspace actions" : "Coordinator approval required"}</Title>{a?.reason && <Note>{a.reason}</Note>}<div><Button kind="secondary" disabled={apiBusy} onClick={async () => { try { await session.refresh(); await refreshWorkspace() } catch (error: any) { setToast(error?.message || 'Approval status could not be refreshed.') } }}>Check approval status</Button></div>{a && <><p class="text-sm text-ink">{a.details}</p>{['Needs revision', 'Rejected', 'Withdrawn'].includes(a.status) && <ApplicationRevision key={a.status} background={a.details} references={a.references || []} onSaved={async () => { await refreshWorkspace(); setToast('Revised application sent to the administrator.') }}/>}{['Pending', 'Needs revision'].includes(a.status) && <div><Button kind="secondary" disabled={apiBusy} onClick={() => confirm('Withdraw application?', 'Your application will be withdrawn from review.', 'Withdraw application', async () => {
      try { await session.request('/applications/me', { method: 'DELETE' }); await session.refresh(); await refreshWorkspace(); setToast('Application withdrawn.'); }
      catch (error: any) { setToast(error?.message || 'The application could not be withdrawn.'); }
    })}>Withdraw application</Button></div>}</>}</section>;
  }

  function coordinatorView() {
    if (!account && apiBusy) return <p class="text-sm text-ink" role="status">Loading coordinator workspace…</p>
    if (!isApproved) return view === 'Overview' ? <div class="portal-dashboard">{applicationState(account)}{coordinatorCommissionSummary()}<PortalCalendar/></div> : applicationState(account);
    if (view === "Assigned cases") return caseQueue("coordinator");
    if (view === "Availability") return <div class="portal-stack">
      {portalPageIntro('Only approved, available coordinators can receive new assignments.')}
      <section class={panel}>
        {coordinatorProfile ? <CoordinatorAvailability profile={coordinatorProfile}
          providers={profiles.flatMap(profile => profile.apiId ? [{ id: profile.apiId, name: profile.name }] : [])}
          onSaved={profile => {
            setCoordinatorProfile(profile)
            setAvailability({ [coordinatorName]: profile.available })
            setPayoutReady({ [coordinatorName]: profile.payoutReady })
          }}/>
          : <Note>Coordinator settings could not load. <Button kind="secondary" onClick={() => void refreshWorkspace()}>Reload settings</Button></Note>}
      </section>
    </div>;
    const assigned = cases.filter(c => c.coordinator === coordinatorName);
    const caseCounts = coordinationDashboardCounts(assigned)
    return <div class="portal-dashboard">
      {portalPageIntro('Review affected bookings, present provider options, and record final outcomes.',
        <Button onClick={() => navigate('Assigned cases')}>Open assigned cases <Icon name="arrow" size={16}/></Button>)}
      {dashboardStats([
        { value: assigned.length, label: 'Assigned cases', icon: 'file' },
        { value: assigned.filter(c => c.review === 'Pending review').length, label: 'Pending review', icon: 'clock' },
        { value: caseCounts.inProgress, label: 'In progress', icon: 'compass' },
        { value: caseCounts.completed, label: 'Completed', icon: 'check' },
      ])}
      {dashboardActivity('Assigned case progress', caseCounts.chart, 'Assigned cases will appear here by status.')}
      {coordinatorCommissionSummary()}
      <section class={`${panel} portal-dashboard-detail`}>
        <h2>Availability and payout readiness</h2>
        <div class="flex flex-wrap gap-2">
          <Badge tone={availability[coordinatorName] !== false ? 'green' : 'amber'}>{availability[coordinatorName] !== false ? 'Available' : 'Unavailable'}</Badge>
          <Badge tone={payoutReady[coordinatorName] ? 'green' : 'amber'}>{payoutReady[coordinatorName] ? 'Payout ready' : 'Payout readiness pending'}</Badge>
        </div>
      </section>
    </div>
  }

  function listingForm(l?: Listing) {
    const profile = profiles[branchIndex];
    setDialog({ title: l ? "Edit service listing" : "Add a service listing", body: <form class="grid gap-4" onSubmit={handle(async d => {
      const price = f(d, 'price')
      const priceUnit = f(d, 'priceUnit')
      if (price && !priceUnit) { setToast('Enter the pricing unit for the listed price.'); return }
      try {
        const payload = {
          name: f(d, 'name'), description: f(d, 'description'), category: categoryToApi(f(d, 'category')),
          priceCents: price ? Math.round(Number(price) * 100) : null, priceUnit: priceUnit || null,
        };
        if (l?.apiId) await session.request(`/services/${l.apiId}`, { method: 'PATCH', body: payload });
        else await session.request('/services', { method: 'POST', body: payload });
        setDialog(null);
        await refreshWorkspace();
        setToast(l ? "Service listing updated." : "Service listing created.");
      } catch (error: any) { setToast(error?.message || 'Could not save the service listing.'); }
    })}>
      <Field label="Service name"><input class={input} name="name" defaultValue={l?.name} maxlength={200} required/></Field>
      <Field label="Service category"><select class={input} name="category" required>
        {branches.map(({ category }) => <option key={category} selected={category === (l?.category || profile?.category)}>{category}</option>)}
      </select></Field>
      <Field label="Indicative price (₱, optional)"><input class={input} name="price" type="number" min="0" max="1000000" step="0.01" defaultValue={l?.price ?? undefined}/></Field>
      <Field label="Pricing unit (required with a price)"><input class={input} name="priceUnit" defaultValue={l?.priceUnit} maxlength={200}/></Field>
      <Field label="Description"><textarea class={input} name="description" rows={3} maxlength={3000} defaultValue={l?.description || ''} required/></Field>
      <Button type="submit">Save listing</Button>
    </form> });
  }
  function providerView() {
    if (!rep && apiBusy) return <p class="text-sm text-ink" role="status">Loading provider workspace…</p>
    if (!isApproved || !rep || rep.branch === undefined) return view === 'Branch Overview' ? <div class="portal-dashboard">{applicationState(rep)}<PortalCalendar/></div> : applicationState(rep);
    const profile = profiles[branchIndex];
    if (view === "Service listings") {
      const services = providerServices.value;
      return <div class="portal-stack">
        {portalPageIntro(profile.name, <Button onClick={() => listingForm()}>Add service listing</Button>)}
        {providerServicesError.value && <Note><p role="alert">{providerServicesError.value}</p><Button kind="secondary" onClick={() => void refreshWorkspace()}>Reload listings</Button></Note>}
        {!services.length && !providerServicesError.value && <Note>No service listings yet. Add one to appear on the branch’s public profile.</Note>}
        {services.map(l => <section key={l.apiId || l.id} class={detailCard}>
          <header class="portal-card-header"><h2>{l.name}</h2><Badge>{l.archived ? 'Archived' : 'Active'}</Badge></header>
          <div class="portal-card-body"><p class="text-sm text-ink">{l.price === null ? 'Contact the provider for pricing' : `Indicative ${peso(l.price)}${l.priceUnit ? ` / ${l.priceUnit}` : ''}`}</p></div>
          <div class="portal-card-actions">
            <Button kind="secondary" onClick={() => listingForm(l)}>Edit listing</Button>
            <Button kind="secondary" disabled={apiBusy} onClick={() => confirm(
              l.archived ? 'Restore service listing?' : 'Archive service listing?',
              l.archived ? 'It will appear on the public branch profile.' : 'It will be hidden from the public branch profile.',
              l.archived ? 'Restore service' : 'Archive service', async () => {
              try {
                if (!l.apiId) throw new Error("Service record ID is missing.");
                await session.request(`/services/${l.apiId}`, l.archived
                  ? { method: 'PATCH', body: { archived: false } }
                  : { method: 'DELETE' });
                await refreshWorkspace();
                setToast(l.archived ? 'Service listing restored.' : 'Service listing archived.');
              } catch (error: any) { setToast(error?.message || 'Could not change listing visibility.'); }
            })}>{l.archived ? 'Restore listing' : 'Archive service'}</Button>
          </div>
        </section>)}
      </div>;
    }
    if (view === "Booking verification") {
      const queue = bookings.filter(b => b.branch === branchIndex);
      const b = queue.find(b => b.id === bookingId) || queue[0];
      return <div class="portal-stack">
        {portalPageIntro('Verify existing reservations for this branch only. Previously verified records remain accessible.')}
        {!b ? <Note>No reservations have been submitted to this branch yet.</Note> : <div class="portal-record-layout">
          <ul class="portal-record-list" aria-label="Reservations">{queue.map(x => <li key={x.id}>
            <button type="button" class="portal-record-row" aria-pressed={b.id === x.id} onClick={() => setBookingId(x.id)}>
              <span class="portal-record-reference">{x.reference || x.id.slice(0, 8)}</span><strong>{x.holder}</strong><Badge>{x.status}</Badge>
            </button>
          </li>)}</ul>
          <section class={detailCard}>
            <header class="portal-card-header"><h2>{b.service}</h2><Badge>{b.status}</Badge></header>
            <div class="portal-card-body">
              {bookingSummary(b)}
              <BookingProofPanel key={b.id} bookingId={b.id} editable={false}/>
              <Note><strong>Applicable branch policy:</strong> {profile.policy}</Note>
              {b.policy && <Note><strong>Policy recorded for this reservation:</strong> {b.policy}</Note>}
              {b.status === 'Verified' && <div><Button kind="secondary" disabled={apiBusy} onClick={() => reasonDialog(
                'Update booking policy', 'Policy for this verified reservation', async policy => {
                  try {
                    await session.request(`/bookings/${b.id}/policy`, { method: 'PATCH', body: { policy } })
                    await refreshWorkspace()
                    setToast('Booking policy updated.')
                  } catch (error) { setToast((error as Error).message || 'Could not update the booking policy.') }
                },
              )}>Update booking policy</Button></div>}
              {b.reason && <p class="text-sm text-ink">{b.reason}</p>}
              {b.status === 'Pending verification' && <form key={b.id} class="grid gap-3" onSubmit={handle(async d => {
        const selectedActions = d.getAll('actions').map(String).map(actionToApi);
        try {
          await session.request(`/bookings/${b.id}/review`, { method: 'PATCH', body: { decision: 'VERIFIED', policy: f(d, 'policy'), actions: selectedActions } });
          await refreshWorkspace(); setToast('Reservation verified and supported actions recorded.');
        } catch (error: any) { setToast(error?.message || 'Could not verify the reservation.'); }
              })}>
                <Field label="Changes your branch can consider"><textarea class={input} name="policy" rows={3} placeholder="E.g. Late arrival or reschedule, subject to availability" required/></Field>
                <div class="grid gap-2"><strong class="text-sm">Supported coordination actions (optional)</strong>{actions.map(action => <label key={action} class="flex min-h-10 items-center gap-2 text-sm"><input class="size-4 accent-action" type="checkbox" name="actions" value={action}/>{action}</label>)}</div>
                <div class="flex flex-wrap gap-2">
                  <Button type="submit" disabled={apiBusy}>{apiBusy ? 'Saving…' : 'Verify reservation'}</Button>
                  <Button kind="secondary" onClick={() => reasonDialog("Reject reservation", "Reason for rejection", async reason => {
                    try { await session.request(`/bookings/${b.id}/review`, { method: 'PATCH', body: { decision: 'REJECTED', reason } }); await refreshWorkspace(); setToast('Reservation rejected with a reason.'); }
                    catch (error: any) { setToast(error?.message || 'Could not reject the reservation.'); }
                  })}>Reject with reason</Button>
                </div>
              </form>}
            </div>
          </section>
        </div>}
      </div>;
    }
    if (view === "Requests") {
      const items = (c: Case) => c.items.filter(i => i.stage !== "Not sent" && bookings.find(b => b.id === (i.bookingId || i.id))?.branch === branchIndex);
      const queue = cases.filter(c => items(c).length);
      const c = queue.find(c => c.id === activeCase?.id);
      return <div class="portal-stack">
        {portalPageIntro(`Only requests for ${profile.name} are visible here.`)}
        {!queue.length ? <Note>No requests yet. Your inbox will update when a coordinator sends a request for this branch.</Note> : <div class="portal-record-layout">
          <ul class="portal-record-list" aria-label="Provider request list">{queue.map(x => <li key={x.id}>
            <button type="button" class="portal-record-row" aria-pressed={x.id === c?.id} onClick={() => setCaseId(x.id)}>
              <span class="portal-record-reference">{x.displayId || x.id}</span>
              <strong>{x.report.type}</strong>
              <span class="portal-record-subtitle">{items(x).length} branch request(s)</span><Badge>{caseStatus(x)}</Badge>
            </button>
          </li>)}</ul>
          <div class="portal-stack">{c ? <>
            {!c.authorized && <Note>Waiting for renewed tourist authorization before negotiations can resume.</Note>}
            {items(c).map(i => itemCard(c, i, 'provider'))}
          </> : <Note>Select a request to get started.</Note>}</div>
        </div>}
      </div>;
    }
    const reservationStatus = bookingStatusCounts(bookings.filter(booking => booking.branch === branchIndex))
    return <div class="portal-dashboard portal-branch-overview">
      {portalPageIntro(`${profile.category} · ${profile.address || profile.barangay}`,
        <Badge tone="green">Approved branch</Badge>)}
      {dashboardStats([
        { value: listings.filter(listing => listing.branch === branchIndex && !listing.archived).length, label: 'Active service listings', icon: 'file' },
        { value: reservationStatus.pending, label: 'Reservations to verify', icon: 'ticket' },
        { value: reservationStatus.verified, label: 'Verified reservations', icon: 'shield' },
        { value: providerRequests.length, label: 'Provider requests', icon: 'headset' },
      ])}
      {dashboardActivity('Branch reservation status', reservationStatus.chart, 'Reservations submitted to this branch will appear here by status.')}
      <ProviderBranchSettings onSaved={() => void refreshWorkspace()}/>
    </div>
  }

  function adminView() {
    if (view === "Cases") return caseQueue("admin");
    if (view === "Accounts") return <div class="portal-stack">{portalPageIntro('Review and manage account access.')}<HostedUserManagement/></div>;
    if ((view === 'Overview' || view === 'Applications') && backendError) return <div class="portal-stack">
      {portalPageIntro('Administrator records could not be loaded.')}
      <p role="alert">{backendError}</p><div><Button kind="secondary" disabled={apiBusy} onClick={() => void refreshWorkspace()}>Retry</Button></div>
    </div>;
    if ((view === 'Overview' || view === 'Applications') && apiBusy) return <p role="status">Loading administrator records…</p>;
    if (view === "Overview") return <div class="portal-dashboard">
      {portalPageIntro('Monitor applications and coordination activity.',
        <Button onClick={() => navigate('Applications')}>Review applications <Icon name="arrow" size={16}/></Button>)}
      {dashboardStats([
        { value: applications.filter(entry => entry.status === 'Pending').length, label: 'Pending review', icon: 'clock' },
        { value: applications.filter(entry => entry.status === 'Needs revision').length, label: 'Needs revision', icon: 'file' },
        { value: applications.filter(entry => entry.status === 'Approved').length, label: 'Approved', icon: 'check' },
        { value: applications.filter(entry => entry.status === 'Rejected').length, label: 'Rejected', icon: 'shield' },
      ])}
      {dashboardActivity('Coordination case progress', coordinationDashboardCounts(cases).chart, 'Submitted coordination cases will appear here by status.')}
    </div>;
    if (view === "Applications") {
      const selectedRole = applicationRole.value ?? applicationRoles.find(option => applications.some(entry => entry.role === option)) ?? applicationRoles[0]
      const selectedStatus = applicationStatus.value
      const results = applications.filter(entry => entry.role === selectedRole &&
        (selectedStatus === 'All statuses' || entry.status === selectedStatus))
      const a = results.find(entry => (entry.apiId ?? String(entry.id)) === applicationSelection.value) || results[0]
      const decide = async (status: string, reason = '') => {
        if (!a?.apiId) { setToast('Application record ID is missing.'); return }
        const decision = status === 'Approved' ? 'APPROVED' : status === 'Rejected' ? 'REJECTED' : 'NEEDS_REVISION'
        try { await session.request(`/admin/applications/${a.apiId}`, { method: 'PATCH', body: { decision, reason: reason || 'Approved after administrative review.' } }); await refreshWorkspace(); setToast('Application decision recorded.'); }
        catch (error: any) { setToast(error?.message || 'Application decision could not be saved.'); }
      };
      return <div class="portal-dashboard">
        {portalPageIntro('Review applicant documents, assessment results, and role permissions.')}
        <div class={`${panel} flex flex-wrap items-center gap-x-3 gap-y-2`}>
          <div class="flex flex-wrap gap-2" role="group" aria-label="Application roles">
            {applicationRoles.map(option => <button key={option} type="button" class="portal-filter-button"
              aria-pressed={selectedRole === option} onClick={() => { applicationRole.value = option }}>
              {option === 'Booking Coordinator' ? 'Coordinator' : 'Provider'}
            </button>)}
          </div>
          <label class="flex min-w-0 items-center gap-2 text-sm font-bold sm:ms-auto">
            <span class="shrink-0">Application status</span>
            <select class="portal-input portal-filter-input max-w-36" value={selectedStatus} onChange={event => {
              applicationStatus.value = (event.currentTarget as HTMLSelectElement).value as typeof selectedStatus
            }}>
              {applicationStatuses.map(option => <option key={option}>{option}</option>)}
            </select>
          </label>
        </div>
        {!a ? <p class={panel} role="status">No applications match these filters.</p> : <div class="portal-record-layout">
          <ul class="portal-record-list" aria-label="Application list">
            {results.map(x => <li key={x.apiId ?? x.id}>
              <button type="button" class="portal-record-row" aria-pressed={a === x}
                onClick={() => { applicationSelection.value = x.apiId ?? String(x.id) }}>
                <strong>{x.name}</strong><Badge>{x.status}</Badge>
              </button>
            </li>)}
          </ul>
          <section class={detailCard}>
            <header class="portal-card-header">
              <div><h2>{a.name}</h2><p class="portal-record-subtitle">{a.role} · {a.email}</p></div>
              <Badge>{a.status}</Badge>
            </header>
            <div class="portal-card-body">
              <p class="break-words text-sm text-ink">{a.details}</p>
              {a.images && a.images.length > 0 && <section aria-label="Supporting images" class="grid gap-2">
                <h3 class="text-sm font-bold">Supporting images</h3>
                <div class="grid gap-2 sm:grid-cols-2">{a.images.map((image, index) =>
                  <img key={index} src={image} alt={`Application image ${index + 1}`} class="max-h-48 w-full rounded-lg border border-line bg-slate-50 object-contain"/>)}</div>
              </section>}
              {a.score != null && <details class="rounded-md bg-blue-50 p-3 text-sm">
                <summary class="min-h-11 font-bold">Assessment result: {a.score} / 10</summary>
                <ol class="list-decimal space-y-2 pl-5">{a.responses?.map((r, i) => <li key={i}><strong>{assessment[i][0]}</strong><p>{r}</p></li>)}</ol>
              </details>}
              {a.reason && <Note>{a.reason}</Note>}
              <div><h3 class="mb-2 font-bold">Review history</h3><ul class="grid gap-2 text-sm text-ink">{a.history.map((x, i) => <li key={i} class="rounded-md bg-slate-50 p-3">{x}</li>)}</ul></div>
            </div>
            <div class="portal-card-actions">
              <Button disabled={a.status !== "Pending"} onClick={() => confirm("Approve this application?", "Approval enables this account’s restricted workspace actions.", "Approve application", () => decide("Approved"))}>Approve</Button>
              <Button kind="secondary" onClick={() => reasonDialog("Request revision", "Reason shared with applicant", reason => decide("Needs revision", reason))}>Request revision</Button>
              <Button kind="secondary" onClick={() => reasonDialog("Reject application", "Reason shared with applicant", reason => decide("Rejected", reason))}>Reject with reason</Button>
            </div>
          </section>
        </div>}
      </div>;
    }
    if (view === 'Agreements') return <div class="portal-stack">
      {portalPageIntro('Review the current terms for each member role.')}
      <section class={`${panel} grid gap-3`}>
        <AgreementSummary/>
      </section>
    </div>;
    const disputes = view === 'Disputes';
    const queue = cases.filter(entry => disputes ? Boolean(entry.dispute) : entry.payment === 'Confirmed')
    const c = queue.find(entry => entry.id === activeCase?.id) ?? queue[0]
    const reviewWindowOpen = c && !c.acknowledged && (!c.completedAt || Date.now() - Date.parse(c.completedAt) < 172_800_000)
    const payoutBlocked = !c?.completed || Boolean(c.holdReason || (c.dispute && !c.resolution) || reviewWindowOpen) || !c.earningsCents
    const refundable = c ? Math.max(0, (c.paymentAmountCents || c.quoteCents || 0) - Math.round(c.adjustment * 100)) / 100 : 0
    return <div class="portal-stack">
      {portalPageIntro(disputes ? 'Open service disputes pause coordinator payout until a resolution is recorded.' : 'Review separate financial components and record manual test payouts.')}
      {!queue.length ? <Note>{disputes ? 'No disputes filed.' : 'No confirmed test payments yet.'}</Note> : <div class="portal-record-layout">
        <ul class="portal-record-list" aria-label={disputes ? 'Dispute list' : 'Settlement list'}>{queue.map(x => <li key={x.id}>
          <button type="button" class="portal-record-row" aria-pressed={x.id === c?.id} onClick={() => setCaseId(x.id)}>
            <span class="portal-record-reference">{x.displayId || x.id}</span><strong>{x.coordinator}</strong>
            <Badge>{x.holdReason || (x.dispute && !x.resolution) ? 'Payout on hold' : x.payout ? 'Test payout recorded' : caseStatus(x)}</Badge>
          </button>
        </li>)}</ul>
        {!c ? <Note>Select a record to view details.</Note> : <div class="portal-stack">
          {fees(c)}
          {c.dispute && <section class={detailCard}>
            <header class="portal-card-header"><h2>{c.resolution ? 'Resolved dispute' : 'Open service dispute'}</h2></header>
            <div class="portal-card-body">
              <p class="break-words text-sm text-ink">{c.dispute}</p>
              {c.resolution ? <Note>{c.resolution}</Note> : disputes && <form key={c.disputeId} class="grid gap-3" onSubmit={handle(d => updateCase({
                resolution: f(d, 'reason'), refundAmount: f(d, 'refund'), refundReference: f(d, 'refund-reference'),
              }, 'Dispute resolution recorded.', c))}>
                <Field label="Resolution and recorded reason"><textarea class={input} name="reason" required rows={3} maxlength={3000}/></Field>
                <Field label="Coordination fee refunded (₱)"><input class={input} name="refund" type="number" min="0" max={refundable} step="0.01" defaultValue="0"/></Field>
                <Field label="External refund reference (required for a refund)"><input class={input} name="refund-reference" maxlength={200}/></Field>
                <div><Button type="submit" disabled={apiBusy}>Record resolution</Button></div>
              </form>}
            </div>
          </section>}
          {view === 'Settlements' && <section class={detailCard}>
            <header class="portal-card-header"><h2>Record a manual test payout</h2></header>
            <div class="portal-card-body">
              <p class="text-sm text-ink">Coordinator: {c.coordinator} · Test amount: <strong>{peso((c.earningsCents ?? 0) / 100)}</strong></p>
              {!c.payout && <>
                {c.holdReason && <Note><strong>Manual payout hold</strong><p>{c.holdReason}</p></Note>}
                <div class="flex flex-wrap gap-2">
                  <Button kind="secondary" disabled={apiBusy} onClick={() => reasonDialog(
                    c.holdReason ? 'Update payout hold' : 'Place payout hold', 'Reason for the manual hold',
                    reason => void updateCase({ payoutHold: reason }, 'Payout hold saved.', c),
                  )}>{c.holdReason ? 'Update payout hold' : 'Place payout hold'}</Button>
                  {c.holdReason && <Button kind="secondary" disabled={apiBusy} onClick={() => confirm(
                    'Clear manual payout hold?', 'An open dispute will continue to block payout.', 'Clear hold',
                    () => void updateCase({ payoutHold: null }, 'Manual payout hold cleared.', c),
                  )}>Clear payout hold</Button>}
                </div>
                {c.completed && reviewWindowOpen && <Note>Payout requires tourist acknowledgment or the end of the 48-hour review window.</Note>}
                <form key={c.id} class="grid gap-3" onSubmit={handle(d => updateCase({ payout: f(d, 'reference') }, 'Manual test payout recorded.', c))}>
                  <Field label="Test payout reference"><input class={input} name="reference" required maxlength={200} disabled={payoutBlocked || apiBusy} placeholder="E.g. TEST-PAYOUT-1024"/></Field>
                  <div><Button type="submit" disabled={payoutBlocked || apiBusy}>Record test payout</Button></div>
                </form>
              </>}
            </div>
          </section>}
        </div>}
      </div>}
    </div>;
  }

  function workspaceTitle() {
    switch (view) {
      case 'Overview': {
        if (role === 'Administrator') return 'Admin overview'
        if (role === 'Booking Coordinator') return 'Coordinator overview'
        const firstName = (tourist || session.user?.name || '').trim().split(/\s+/)[0]
        return role === 'Tourist' && firstName ? `Welcome, ${firstName}.` : 'Overview'
      }
      case 'Branch Overview': return isApproved && profiles[branchIndex]?.name || 'Branch Overview'
      case 'Register reservation': return 'Register existing reservation'
      case 'Road disruptions': return 'Report road disruption'
      case 'Availability': return 'Availability and payout readiness'
      case 'Requests': return 'Provider requests'
      case 'Cases': return 'Case monitoring'
      default: return view
    }
  }

  const publicView = role === 'Public'
  const labels = role === 'Public' ? [] : nav[role]
  const brand = publicView ? <Logo/> : <span class="portal-brand"><img src="/agianbutuan-wordmark.png" alt="AgianButuan"/></span>
  const brandAction = () => navigate(publicView ? 'Home' : labels[0])
  const brandLabel = publicView ? 'AgianButuan home' : 'AgianButuan workspace'
  return <div class={publicView ? 'min-h-screen' : 'role-portal'}>
    {publicView ? <>
    <header class="bg-white">
      <div class="border-b border-blue-100 bg-[#e7effb]"><div class={`${wrap} flex min-h-[40px] items-center gap-1.5 text-sm font-semibold text-navy`}>
        <Icon name="pin" size={15}/> Butuan City, Agusan del Norte
      </div></div>
      <div class="border-b border-line"><div class={`${wrap} flex min-h-[73px] items-center justify-between gap-3`}>
        <button aria-label={brandLabel} class="min-h-11 text-left" type="button" onClick={brandAction}>{brand}</button>
          <nav class="hidden items-center gap-8 md:flex" aria-label="Public navigation">
            <button onClick={() => navigate('Home')} class="min-h-11 text-sm font-bold text-pressed">Home</button>
            <button onClick={browse} class="min-h-11 text-sm font-bold text-ink hover:text-pressed">Browse providers</button>
            <button onClick={how} class="min-h-11 text-sm font-bold text-ink hover:text-pressed">How it works</button>
          </nav>
          <div class="hidden items-center gap-2 md:flex"><Button kind="ghost" onClick={() => navigate('Sign in')}>Sign in</Button><Button onClick={() => navigate('Create account')}>Create account</Button></div>
          <div class="flex items-center gap-1 md:hidden"><Button kind="ghost" onClick={() => navigate('Sign in')}>Sign in</Button><button aria-label="Toggle public navigation" type="button" aria-expanded={mobile} onClick={() => setMobile(!mobile)} class="grid size-11 place-items-center rounded-lg border border-line"><Icon name={mobile ? 'close' : 'menu'}/></button></div>
      </div></div>
      {mobile && <nav aria-label="Mobile public navigation" class={`${wrap} grid gap-1 pb-4 lg:hidden`}><Button kind="secondary" onClick={() => navigate('Home')}>Home</Button><Button kind="secondary" onClick={browse}>Browse providers</Button><Button kind="secondary" onClick={how}>How it works</Button><Button onClick={() => navigate('Create account')}>Create account</Button></nav>}
    </header>
    {view === 'Home' ? landing() : view === 'Provider details' ? providerDetail() : auth()}
    <footer class="mt-2 border-t border-line bg-white"><div class={`${wrap} flex flex-wrap items-center justify-between gap-4 py-5`}><button onClick={brandAction} aria-label={brandLabel} class="min-h-11">{brand}</button><p class="text-sm text-ink">Butuan City, Philippines · Demo only. No real bookings, payments, refunds, or payouts.</p></div></footer>
    </> : <div class="portal-shell">
        <aside class="portal-sidebar">
          <div class="portal-sidebar-inner">
            <div class="portal-sidebar-heading">
              <button aria-label={brandLabel} class="portal-sidebar-brand" type="button" onClick={brandAction}>{brand}</button>
              <button ref={portalMenuButton} type="button" class="portal-menu-button" aria-controls="portal-navigation" aria-expanded={mobile}
                aria-label={mobile ? 'Close navigation' : 'Open navigation'} onClick={() => setMobile(!mobile)}>
                <Icon name={mobile ? 'close' : 'menu'} size={22}/>
              </button>
            </div>
            {session.user && <PortalAccount ref={accountEditor} key={session.user.id} name={session.user.name} email={session.user.email}/>}
            <nav id="portal-navigation" aria-label={`${role} navigation`} class="portal-navigation" data-expanded={mobile}>
              {labels.map(label => <button key={label} onClick={() => {
                if (mobile) portalMenuButton.value?.focus()
                navigate(label)
              }} aria-current={view === label ? 'page' : undefined}
                class="portal-nav-link">
                <Icon name={navigationIcons[label] ?? 'file'} size={17}/>{label}
              </button>)}
              <a href="/workspace/profile" class="portal-nav-link portal-nav-profile" aria-current={view === 'Profile' ? 'page' : undefined}
                onClick={(event: MouseEvent) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
                  event.preventDefault()
                  navigate('Profile')
                  void nextTick(() => document.getElementById('portal-profile')?.focus({ preventScroll: true }))
                }}><Icon name="users" size={17}/>Profile</a>
              <button type="button" class="portal-nav-link portal-nav-sign-out" onClick={() => void signOut()}><Icon name="signOut" size={17}/>Sign Out</button>
            </nav>
          </div>
        </aside>
        <div class="portal-workspace">
          <header class="portal-header">
            <div class="portal-page-wrap portal-header-row">
              <div class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
                <h1 id="portal-page-title" class="portal-page-location">{workspaceTitle()}</h1>
                {role === 'Tourist' && view === 'Road disruptions' && disruptionControls()}
              </div>
              <div class="flex shrink-0 items-center gap-2">
                {session.user && <PortalNotifications key={session.user.id}/>}
              </div>
            </div>
          </header>
          <main id="main-content" class="portal-page-wrap portal-content">
            {view === 'Profile' && session.user ?
              <PortalProfileSettings key={session.user.id} onSaved={() => void refreshWorkspace()}>{{
                picture: () => <div class="portal-settings-header">
                  <div class="portal-profile-picture">
                    <span class="portal-avatar">{accountEditor.value?.pictureUrl ? <img src={accountEditor.value.pictureUrl} alt="Your profile picture"/> : <span aria-hidden="true">{accountEditor.value?.initials}</span>}</span>
                    <div><h3>Profile picture</h3><p class="text-sm text-ink">{session.user?.name}</p></div>
                  </div>
                  <button type="button" class="portal-settings-toggle" aria-haspopup="dialog" onClick={() => accountEditor.value?.openEditor()}>Change profile picture</button>
                </div>,
              }}</PortalProfileSettings> : view === 'Messages' && role !== 'Administrator' && (role === 'Tourist' || isApproved) ? <PortalMessages key={session.user?.id} threads={messageThreads()}/> :
              role === 'Tourist' ? touristView() : role === 'Booking Coordinator' ? coordinatorView() : role === 'Provider Representative' ? providerView() : adminView()}
          </main>
          <footer class="portal-footer border-t border-line">
            <div class="portal-page-wrap flex flex-wrap items-center justify-between gap-3 py-3">
              <button type="button" onClick={brandAction} aria-label={brandLabel} class="min-h-11">{brand}</button>
              <p class="text-sm text-ink">Butuan City, Philippines</p>
            </div>
          </footer>
        </div>
      </div>}
    {dialog && <Modal title={dialog.title} closeDisabled={Boolean(bookingEditor.value?.busy)} close={() => setDialog(null)}>{typeof dialog.body === 'function' ? dialog.body() : dialog.body}</Modal>}
    {toast && <div role="status" class="fixed right-4 bottom-4 z-50 max-w-[calc(100%-2rem)] rounded-xl bg-navy px-4 py-3 text-sm font-semibold text-white shadow-xl">{toast}</div>}
  </div>;
    }
  },
})
