// Admin Portal logic for BATHE Ń BARK
const SERVICE_LABELS = {
    grooming: 'Pet Grooming',
    foods: 'Pet Foods & Accessories',
    transport: 'Pet Transport Services',
    cakes: 'Dog Cakes',
    stud: 'Stud & Shooter Services',
    boarding: 'Pet Hotel & Boarding'
};

const TIME_LABELS = {
    '9am': '9:00 AM',
    '10am': '10:00 AM',
    '11am': '11:00 AM',
    '2pm': '2:00 PM',
    '3pm': '3:00 PM',
    '4pm': '4:00 PM'
};

let allAppointments = [];
let activeStatusFilter = 'all';
let realtimeChannel = null;

// DOM Elements
const authLoading = document.getElementById('authLoading');
const loginView = document.getElementById('loginView');
const dashboardView = document.getElementById('dashboardView');
const loginForm = document.getElementById('loginForm');
const loginError = document.getElementById('loginError');
const loginSubmitBtn = document.getElementById('loginSubmitBtn');
const logoutBtn = document.getElementById('logoutBtn');
const adminEmailLabel = document.getElementById('adminEmailLabel');

const appointmentsLoading = document.getElementById('appointmentsLoading');
const appointmentsEmpty = document.getElementById('appointmentsEmpty');
const desktopTableWrap = document.getElementById('desktopTableWrap');
const appointmentsTableBody = document.getElementById('appointmentsTableBody');
const mobileCardsWrap = document.getElementById('mobileCardsWrap');

const searchInput = document.getElementById('searchInput');
const serviceFilter = document.getElementById('serviceFilter');
const dateFilter = document.getElementById('dateFilter');
const clearDateBtn = document.getElementById('clearDateBtn');
const refreshBtn = document.getElementById('refreshBtn');

// Helpers
function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatDate(dateStr) {
    if (!dateStr) return '—';
    const [y, m, d] = dateStr.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function showToast(message) {
    const toast = document.getElementById('toast');
    const toastMessage = document.getElementById('toastMessage');
    toastMessage.textContent = message;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 3500);
}

// Auth State Management
async function initAuth() {
    const { data: { session } } = await window.supabaseClient.auth.getSession();
    handleSession(session);

    window.supabaseClient.auth.onAuthStateChange((_event, session) => {
        handleSession(session);
    });
}

function handleSession(session) {
    authLoading.classList.add('hidden');
    if (session && session.user) {
        loginView.classList.add('hidden');
        dashboardView.classList.remove('hidden');
        adminEmailLabel.textContent = session.user.email;
        const mobileEmail = document.getElementById('mobileAdminEmailLabel');
        if (mobileEmail) mobileEmail.textContent = session.user.email;
        loadAppointments();
        subscribeToRealtime();
    } else {
        dashboardView.classList.add('hidden');
        loginView.classList.remove('hidden');
        unsubscribeRealtime();
    }
}

loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    loginError.classList.add('hidden');
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;

    loginSubmitBtn.disabled = true;
    loginSubmitBtn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i> Signing In...';

    const { error } = await window.supabaseClient.auth.signInWithPassword({ email, password });

    loginSubmitBtn.disabled = false;
    loginSubmitBtn.innerHTML = '<i class="fas fa-sign-in-alt mr-2"></i> Sign In';

    if (error) {
        loginError.textContent = error.message || 'Invalid email or password.';
        loginError.classList.remove('hidden');
    } else {
        loginForm.reset();
    }
});

logoutBtn.addEventListener('click', async () => {
    await window.supabaseClient.auth.signOut();
});

// Data Loading & Realtime
async function loadAppointments() {
    appointmentsLoading.classList.remove('hidden');
    appointmentsEmpty.classList.add('hidden');
    desktopTableWrap.classList.add('hidden');
    mobileCardsWrap.classList.add('hidden');

    const { data, error } = await window.supabaseClient
        .from('appointments')
        .select('*')
        .order('appointment_date', { ascending: true })
        .order('created_at', { ascending: false });

    appointmentsLoading.classList.add('hidden');

    if (error) {
        console.error('Error loading appointments:', error);
        showToast('Failed to load appointments.');
        return;
    }

    allAppointments = data || [];
    updateKpis();
    renderAppointments();
}

function subscribeToRealtime() {
    if (realtimeChannel) return;
    realtimeChannel = window.supabaseClient
        .channel('appointments-live')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'appointments' }, (payload) => {
            if (payload.eventType === 'INSERT') {
                allAppointments.unshift(payload.new);
                showToast(`New booking from ${payload.new.customer_name} (${payload.new.pet_name})!`);
            } else if (payload.eventType === 'UPDATE') {
                allAppointments = allAppointments.map(item => item.id === payload.new.id ? payload.new : item);
            } else if (payload.eventType === 'DELETE') {
                allAppointments = allAppointments.filter(item => item.id !== payload.old.id);
            }
            updateKpis();
            renderAppointments();
        })
        .subscribe();
}

function unsubscribeRealtime() {
    if (realtimeChannel) {
        window.supabaseClient.removeChannel(realtimeChannel);
        realtimeChannel = null;
    }
}

function updateKpis() {
    document.getElementById('kpiTotal').textContent = allAppointments.length;
    document.getElementById('kpiPending').textContent = allAppointments.filter(a => a.status === 'pending').length;
    document.getElementById('kpiConfirmed').textContent = allAppointments.filter(a => a.status === 'confirmed').length;
    document.getElementById('kpiCompleted').textContent = allAppointments.filter(a => a.status === 'completed').length;
}

function getFilteredAppointments() {
    const query = searchInput.value.trim().toLowerCase();
    const service = serviceFilter.value;
    const dateVal = dateFilter.value;

    return allAppointments.filter(item => {
        if (activeStatusFilter !== 'all' && item.status !== activeStatusFilter) return false;
        if (service !== 'all' && item.service !== service) return false;
        if (dateVal && item.appointment_date !== dateVal) return false;

        if (query) {
            const haystack = [
                item.customer_name,
                item.customer_email,
                item.customer_phone,
                item.pet_name
            ].join(' ').toLowerCase();
            if (!haystack.includes(query)) return false;
        }
        return true;
    });
}

function buildActionButtons(item, isMobile = false) {
    const pad = isMobile ? 'px-3 py-2 min-h-[40px]' : 'px-2.5 py-1.5';
    const buttons = [];
    if (item.status === 'pending') {
        buttons.push(`<button onclick="updateStatus('${item.id}', 'confirmed')" class="${pad} rounded-xl text-xs font-semibold bg-blue-50 text-blue-700 hover:bg-blue-100 transition cursor-pointer" title="Confirm"><i class="fas fa-check mr-1"></i>Confirm</button>`);
    }
    if (item.status === 'pending' || item.status === 'confirmed') {
        buttons.push(`<button onclick="updateStatus('${item.id}', 'completed')" class="${pad} rounded-xl text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition cursor-pointer" title="Complete"><i class="fas fa-check-double mr-1"></i>Done</button>`);
        buttons.push(`<button onclick="updateStatus('${item.id}', 'cancelled')" class="${pad} rounded-xl text-xs font-semibold bg-amber-50 text-amber-700 hover:bg-amber-100 transition cursor-pointer" title="Cancel"><i class="fas fa-ban${isMobile ? ' mr-1' : ''}"></i>${isMobile ? 'Cancel' : ''}</button>`);
    }
    buttons.push(`<button onclick="openNotesModal('${item.id}')" class="${pad} rounded-xl text-xs font-semibold bg-stone-100 text-stone-700 hover:bg-stone-200 transition cursor-pointer" title="Details & Notes"><i class="fas fa-sticky-note${isMobile ? ' mr-1' : ''}"></i>${isMobile ? 'Notes' : ''}</button>`);
    buttons.push(`<button onclick="openDeleteModal('${item.id}')" class="${pad} rounded-xl text-xs font-semibold bg-red-50 text-red-700 hover:bg-red-100 transition cursor-pointer" title="Delete"><i class="fas fa-trash-alt"></i></button>`);
    return buttons.join('');
}

function renderAppointments() {
    const filtered = getFilteredAppointments();

    if (filtered.length === 0) {
        appointmentsEmpty.classList.remove('hidden');
        desktopTableWrap.classList.add('hidden');
        mobileCardsWrap.classList.add('hidden');
        return;
    }

    appointmentsEmpty.classList.add('hidden');
    desktopTableWrap.classList.remove('hidden');
    mobileCardsWrap.classList.remove('hidden');

    // Desktop Table Rows
    appointmentsTableBody.innerHTML = filtered.map(item => {
        const petIcon = item.pet_type === 'cat' ? 'fa-cat' : 'fa-dog';
        const serviceLabel = SERVICE_LABELS[item.service] || item.service;
        const timeLabel = TIME_LABELS[item.time_slot] || item.time_slot;
        const hasNotes = item.admin_notes && item.admin_notes.trim().length > 0;

        return `
            <tr class="hover:bg-white/60 transition">
                <td class="py-4 px-5 align-top">
                    <div class="font-semibold text-sm">${escapeHtml(formatDate(item.appointment_date))}</div>
                    <div class="text-xs" style="color: var(--secondary);">${escapeHtml(timeLabel)}</div>
                </td>
                <td class="py-4 px-5 align-top">
                    <div class="font-semibold text-sm">${escapeHtml(item.customer_name)}</div>
                    <div class="text-xs" style="color: var(--secondary);">${escapeHtml(item.customer_phone)}</div>
                    <div class="text-xs text-gray-500">${escapeHtml(item.customer_email)}</div>
                </td>
                <td class="py-4 px-5 align-top">
                    <div class="font-semibold text-sm">${escapeHtml(item.pet_name)}</div>
                    <span class="inline-flex items-center gap-1 text-xs capitalize" style="color: var(--secondary);">
                        <i class="fas ${petIcon}"></i> ${escapeHtml(item.pet_type)}
                    </span>
                </td>
                <td class="py-4 px-5 align-top">
                    <div class="text-sm font-medium">${escapeHtml(serviceLabel)}</div>
                    ${hasNotes ? '<span class="text-xs text-amber-700"><i class="fas fa-sticky-note mr-1"></i>Has notes</span>' : ''}
                </td>
                <td class="py-4 px-5 align-top">
                    <span class="status-badge status-${escapeHtml(item.status)}">${escapeHtml(item.status)}</span>
                </td>
                <td class="py-4 px-5 align-top text-right">
                    <div class="inline-flex flex-wrap justify-end gap-1.5">
                        ${buildActionButtons(item)}
                    </div>
                </td>
            </tr>
        `;
    }).join('');

    // Mobile Cards (separate rounded glass-effect cards with tap-to-call/email)
    mobileCardsWrap.innerHTML = filtered.map(item => {
        const petIcon = item.pet_type === 'cat' ? 'fa-cat' : 'fa-dog';
        const serviceLabel = SERVICE_LABELS[item.service] || item.service;
        const timeLabel = TIME_LABELS[item.time_slot] || item.time_slot;
        const hasNotes = item.admin_notes && item.admin_notes.trim().length > 0;
        const telHref = `tel:${encodeURIComponent(item.customer_phone || '')}`;
        const mailHref = `mailto:${encodeURIComponent(item.customer_email || '')}`;

        return `
            <div class="glass-effect p-4 space-y-3">
                <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0">
                        <div class="font-bold text-base truncate">${escapeHtml(item.customer_name)}</div>
                        <div class="text-xs font-medium mt-0.5" style="color: var(--secondary);">
                            <i class="fas fa-calendar-day mr-1" style="color: var(--primary);"></i>${escapeHtml(formatDate(item.appointment_date))} • ${escapeHtml(timeLabel)}
                        </div>
                    </div>
                    <span class="status-badge status-${escapeHtml(item.status)} flex-shrink-0">${escapeHtml(item.status)}</span>
                </div>

                <div class="text-sm space-y-1.5 pt-1 border-t" style="border-color: var(--accent);">
                    <div class="flex items-center justify-between gap-2">
                        <span><i class="fas ${petIcon} mr-1.5" style="color: var(--primary);"></i><strong>${escapeHtml(item.pet_name)}</strong> <span class="capitalize text-xs" style="color: var(--secondary);">(${escapeHtml(item.pet_type)})</span></span>
                        ${hasNotes ? '<span class="text-xs font-medium text-amber-700"><i class="fas fa-sticky-note mr-1"></i>Notes</span>' : ''}
                    </div>
                    <div><i class="fas fa-spa mr-1.5" style="color: var(--primary);"></i>${escapeHtml(serviceLabel)}</div>
                    <div class="flex flex-wrap gap-3 text-xs pt-0.5">
                        <a href="${telHref}" class="inline-flex items-center gap-1 font-medium underline decoration-dotted" style="color: var(--secondary);">
                            <i class="fas fa-phone" style="color: var(--primary);"></i>${escapeHtml(item.customer_phone)}
                        </a>
                        <a href="${mailHref}" class="inline-flex items-center gap-1 font-medium underline decoration-dotted truncate max-w-full" style="color: var(--secondary);">
                            <i class="fas fa-envelope" style="color: var(--primary);"></i>${escapeHtml(item.customer_email)}
                        </a>
                    </div>
                </div>

                <div class="flex flex-wrap gap-2 pt-2 border-t" style="border-color: var(--accent);">
                    ${buildActionButtons(item, true)}
                </div>
            </div>
        `;
    }).join('');
}

// Actions
async function updateStatus(id, newStatus) {
    const { error } = await window.supabaseClient
        .from('appointments')
        .update({ status: newStatus })
        .eq('id', id);

    if (error) {
        console.error('Status update error:', error);
        showToast('Could not update status.');
        return;
    }

    allAppointments = allAppointments.map(item => item.id === id ? { ...item, status: newStatus } : item);
    updateKpis();
    renderAppointments();
    showToast(`Appointment marked as ${newStatus}.`);
}

function openNotesModal(id) {
    const item = allAppointments.find(a => a.id === id);
    if (!item) return;

    document.getElementById('notesAppointmentId').value = item.id;
    document.getElementById('notesTextarea').value = item.admin_notes || '';
    document.getElementById('modalDetailsSummary').innerHTML = `
        <div><strong>Customer:</strong> ${escapeHtml(item.customer_name)} (${escapeHtml(item.customer_phone)})</div>
        <div><strong>Email:</strong> ${escapeHtml(item.customer_email)}</div>
        <div><strong>Pet:</strong> ${escapeHtml(item.pet_name)} (${escapeHtml(item.pet_type)})</div>
        <div><strong>Service:</strong> ${escapeHtml(SERVICE_LABELS[item.service] || item.service)}</div>
        <div><strong>Schedule:</strong> ${escapeHtml(formatDate(item.appointment_date))} at ${escapeHtml(TIME_LABELS[item.time_slot] || item.time_slot)}</div>
    `;
    document.getElementById('notesModal').classList.remove('hidden');
}

function closeNotesModal() {
    document.getElementById('notesModal').classList.add('hidden');
}

document.getElementById('notesForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('notesAppointmentId').value;
    const admin_notes = document.getElementById('notesTextarea').value.trim();
    const saveBtn = document.getElementById('saveNotesBtn');

    saveBtn.disabled = true;
    const { error } = await window.supabaseClient
        .from('appointments')
        .update({ admin_notes })
        .eq('id', id);
    saveBtn.disabled = false;

    if (error) {
        showToast('Could not save notes.');
        return;
    }

    allAppointments = allAppointments.map(item => item.id === id ? { ...item, admin_notes } : item);
    renderAppointments();
    closeNotesModal();
    showToast('Admin notes saved.');
});

function openDeleteModal(id) {
    document.getElementById('deleteAppointmentId').value = id;
    document.getElementById('deleteModal').classList.remove('hidden');
}

function closeDeleteModal() {
    document.getElementById('deleteModal').classList.add('hidden');
}

document.getElementById('confirmDeleteBtn').addEventListener('click', async () => {
    const id = document.getElementById('deleteAppointmentId').value;
    const btn = document.getElementById('confirmDeleteBtn');
    btn.disabled = true;

    const { error } = await window.supabaseClient
        .from('appointments')
        .delete()
        .eq('id', id);

    btn.disabled = false;
    if (error) {
        showToast('Could not delete appointment.');
        return;
    }

    allAppointments = allAppointments.filter(item => item.id !== id);
    updateKpis();
    renderAppointments();
    closeDeleteModal();
    showToast('Appointment deleted.');
});

function setStatusFilter(status) {
    activeStatusFilter = status;
    document.querySelectorAll('.filter-pill').forEach(p => {
        p.classList.toggle('active', p.dataset.status === status);
    });
    renderAppointments();
}

function updateActiveFiltersBadge() {
    const badge = document.getElementById('activeFiltersBadge');
    if (!badge) return;
    let count = 0;
    if (serviceFilter.value !== 'all') count++;
    if (dateFilter.value) count++;
    badge.textContent = count;
    badge.classList.toggle('hidden', count === 0);
}

// Filter Listeners
document.getElementById('statusFilters').addEventListener('click', (e) => {
    const pill = e.target.closest('.filter-pill');
    if (!pill) return;
    setStatusFilter(pill.dataset.status);
});

// Clickable KPI quick-filters
document.querySelectorAll('.kpi-card[data-kpi-status]').forEach(card => {
    card.addEventListener('click', () => setStatusFilter(card.dataset.kpiStatus));
});

// Mobile menu & collapsible filters
const mobileMenuBtn = document.getElementById('mobileMenuBtn');
const mobileMenu = document.getElementById('mobileMenu');
if (mobileMenuBtn && mobileMenu) {
    mobileMenuBtn.addEventListener('click', () => mobileMenu.classList.toggle('hidden'));
}

const mobileRefreshBtn = document.getElementById('mobileRefreshBtn');
if (mobileRefreshBtn) {
    mobileRefreshBtn.addEventListener('click', () => {
        loadAppointments();
        if (mobileMenu) mobileMenu.classList.add('hidden');
    });
}

const mobileLogoutBtn = document.getElementById('mobileLogoutBtn');
if (mobileLogoutBtn) {
    mobileLogoutBtn.addEventListener('click', async () => {
        await window.supabaseClient.auth.signOut();
    });
}

const mobileFiltersToggle = document.getElementById('mobileFiltersToggle');
const extraFiltersWrap = document.getElementById('extraFiltersWrap');
if (mobileFiltersToggle && extraFiltersWrap) {
    mobileFiltersToggle.addEventListener('click', () => {
        const isHidden = extraFiltersWrap.classList.toggle('hidden');
        mobileFiltersToggle.setAttribute('aria-expanded', String(!isHidden));
    });
}

searchInput.addEventListener('input', renderAppointments);
serviceFilter.addEventListener('change', () => {
    updateActiveFiltersBadge();
    renderAppointments();
});
dateFilter.addEventListener('change', () => {
    updateActiveFiltersBadge();
    renderAppointments();
});
clearDateBtn.addEventListener('click', () => {
    dateFilter.value = '';
    updateActiveFiltersBadge();
    renderAppointments();
});
refreshBtn.addEventListener('click', loadAppointments);

// Close modals on backdrop click
window.addEventListener('click', (e) => {
    if (e.target.id === 'notesModal') closeNotesModal();
    if (e.target.id === 'deleteModal') closeDeleteModal();
});

initAuth();
