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

logoutBtn.addEventListener('click', openLogoutConfirmModal);

const togglePasswordBtn = document.getElementById('togglePasswordBtn');
const loginPasswordInput = document.getElementById('loginPassword');
const togglePasswordIcon = document.getElementById('togglePasswordIcon');
if (togglePasswordBtn && loginPasswordInput && togglePasswordIcon) {
    togglePasswordBtn.addEventListener('click', () => {
        const isPassword = loginPasswordInput.type === 'password';
        loginPasswordInput.type = isPassword ? 'text' : 'password';
        togglePasswordIcon.classList.toggle('fa-eye', !isPassword);
        togglePasswordIcon.classList.toggle('fa-eye-slash', isPassword);
        togglePasswordBtn.setAttribute('aria-label', isPassword ? 'Hide password' : 'Show password');
    });
}

function openLogoutConfirmModal() {
    document.getElementById('logoutConfirmModal').classList.remove('hidden');
}

function closeLogoutConfirmModal() {
    document.getElementById('logoutConfirmModal').classList.add('hidden');
}

document.getElementById('confirmLogoutBtn').addEventListener('click', async () => {
    const btn = document.getElementById('confirmLogoutBtn');
    btn.disabled = true;
    await window.supabaseClient.auth.signOut();
    btn.disabled = false;
    closeLogoutConfirmModal();
});

// Data Loading & Realtime
async function loadAppointments() {
    appointmentsLoading.classList.remove('hidden');
    appointmentsEmpty.classList.add('hidden');
    desktopTableWrap.classList.remove('md:block');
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

function buildActionButtons(item) {
    const buttons = [];
    if (item.status === 'pending') {
        buttons.push(`<button onclick="openActionConfirmModal('${item.id}', 'confirmed')" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-50 text-blue-700 hover:bg-blue-100 transition cursor-pointer" title="Confirm"><i class="fas fa-check mr-1"></i>Confirm</button>`);
    }
    if (item.status === 'pending' || item.status === 'confirmed') {
        buttons.push(`<button onclick="openActionConfirmModal('${item.id}', 'completed')" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition cursor-pointer" title="Complete"><i class="fas fa-check-double mr-1"></i>Done</button>`);
        buttons.push(`<button onclick="openActionConfirmModal('${item.id}', 'cancelled')" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 text-amber-700 hover:bg-amber-100 transition cursor-pointer" title="Cancel"><i class="fas fa-ban"></i></button>`);
    }
    buttons.push(`<button onclick="openNotesModal('${item.id}')" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-stone-100 text-stone-700 hover:bg-stone-200 transition cursor-pointer" title="Details & Notes"><i class="fas fa-sticky-note"></i></button>`);
    buttons.push(`<button onclick="openDeleteModal('${item.id}')" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-red-50 text-red-700 hover:bg-red-100 transition cursor-pointer" title="Delete"><i class="fas fa-trash-alt"></i></button>`);
    return buttons.join('');
}

function buildMobileActions(item) {
    const primaryBtn = item.status === 'pending'
        ? `<button onclick="openActionConfirmModal('${item.id}', 'confirmed')" class="flex-1 min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold bg-blue-50 text-blue-700 hover:bg-blue-100 transition cursor-pointer flex items-center justify-center gap-1.5"><i class="fas fa-check"></i> Confirm</button>`
        : item.status === 'confirmed'
            ? `<button onclick="openActionConfirmModal('${item.id}', 'completed')" class="flex-1 min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition cursor-pointer flex items-center justify-center gap-1.5"><i class="fas fa-check-double"></i> Mark Done</button>`
            : '';

    const notesBtn = `<button onclick="openNotesModal('${item.id}')" class="${primaryBtn ? '' : 'flex-1 '}min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold bg-stone-100 text-stone-700 hover:bg-stone-200 transition cursor-pointer flex items-center justify-center gap-1.5"><i class="fas fa-sticky-note"></i> Notes</button>`;
    const moreBtn = `<button onclick="openNotesModal('${item.id}')" class="min-h-[42px] w-[42px] rounded-xl text-xs font-semibold bg-stone-100 text-stone-700 hover:bg-stone-200 transition cursor-pointer flex items-center justify-center" aria-label="More actions"><i class="fas fa-ellipsis-h"></i></button>`;

    return `${primaryBtn}${notesBtn}${moreBtn}`;
}

function renderAppointments() {
    const filtered = getFilteredAppointments();
    const swipeHint = document.getElementById('mobileSwipeHint');

    if (filtered.length === 0) {
        appointmentsEmpty.classList.remove('hidden');
        desktopTableWrap.classList.remove('md:block');
        mobileCardsWrap.classList.add('hidden');
        if (swipeHint) swipeHint.classList.add('hidden');
        return;
    }

    appointmentsEmpty.classList.add('hidden');
    desktopTableWrap.classList.add('md:block');
    mobileCardsWrap.classList.remove('hidden');
    if (swipeHint) swipeHint.classList.remove('hidden');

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

    // Mobile Cards (1-row footer + swipe-to-act wrapper)
    mobileCardsWrap.innerHTML = filtered.map(item => {
        const petIcon = item.pet_type === 'cat' ? 'fa-cat' : 'fa-dog';
        const serviceLabel = SERVICE_LABELS[item.service] || item.service;
        const timeLabel = TIME_LABELS[item.time_slot] || item.time_slot;
        const hasNotes = item.admin_notes && item.admin_notes.trim().length > 0;
        const telHref = `tel:${encodeURIComponent(item.customer_phone || '')}`;
        const mailHref = `mailto:${encodeURIComponent(item.customer_email || '')}`;

        const canRightSwipe = item.status === 'pending' || item.status === 'confirmed';
        const rightLabel = item.status === 'pending' ? 'Confirm' : 'Mark Done';
        const leftIsCancel = item.status === 'pending' || item.status === 'confirmed';
        const leftLabel = leftIsCancel ? 'Cancel' : 'Delete';

        return `
            <div class="swipe-card-wrapper" data-id="${item.id}" data-status="${escapeHtml(item.status)}">
                <div class="swipe-actions-bg">
                    <div class="swipe-tray-left">
                        ${canRightSwipe ? `<i class="fas fa-check-circle text-lg"></i><span>${rightLabel}</span>` : ''}
                    </div>
                    <div class="swipe-tray-right">
                        <span>${leftLabel}</span><i class="fas ${leftIsCancel ? 'fa-ban' : 'fa-trash-alt'} text-lg"></i>
                    </div>
                </div>

                <div class="swipe-card-fg glass-effect p-4 space-y-3" style="background: rgba(255, 255, 255, 0.94);">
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

                    <div class="flex items-center gap-2 pt-2 border-t" style="border-color: var(--accent);">
                        ${buildMobileActions(item)}
                    </div>
                </div>
            </div>
        `;
    }).join('');

    attachSwipeHandlers();
}

function attachSwipeHandlers() {
    const wrappers = mobileCardsWrap.querySelectorAll('.swipe-card-wrapper');
    wrappers.forEach(wrapper => {
        const fg = wrapper.querySelector('.swipe-card-fg');
        const bg = wrapper.querySelector('.swipe-actions-bg');
        const leftTray = wrapper.querySelector('.swipe-tray-left');
        const rightTray = wrapper.querySelector('.swipe-tray-right');
        const id = wrapper.dataset.id;
        const status = wrapper.dataset.status;
        const canRightSwipe = status === 'pending' || status === 'confirmed';

        let startX = 0;
        let startY = 0;
        let currentDx = 0;
        let isHorizontal = null;
        let tracking = false;

        fg.addEventListener('touchstart', (e) => {
            if (e.target.closest('button, a')) return;
            tracking = true;
            startX = e.touches[0].clientX;
            startY = e.touches[0].clientY;
            currentDx = 0;
            isHorizontal = null;
            fg.classList.add('swiping');
        }, { passive: true });

        fg.addEventListener('touchmove', (e) => {
            if (!tracking) return;
            const dx = e.touches[0].clientX - startX;
            const dy = e.touches[0].clientY - startY;

            if (isHorizontal === null) {
                if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
                isHorizontal = Math.abs(dx) > Math.abs(dy);
            }
            if (!isHorizontal) return;

            if (dx > 0 && !canRightSwipe) {
                currentDx = 0;
                return;
            }

            currentDx = Math.max(-160, Math.min(130, dx));
            fg.style.transform = `translateX(${currentDx}px)`;

            if (currentDx > 10) {
                bg.style.background = status === 'pending' ? '#DBEAFE' : '#D1FAE5';
                leftTray.style.opacity = Math.min(1, currentDx / 70);
                rightTray.style.opacity = 0;
            } else if (currentDx < -10) {
                bg.style.background = '#FEE2E2';
                rightTray.style.opacity = Math.min(1, Math.abs(currentDx) / 110);
                leftTray.style.opacity = 0;
            } else {
                bg.style.background = 'transparent';
                leftTray.style.opacity = 0;
                rightTray.style.opacity = 0;
            }
        }, { passive: true });

        fg.addEventListener('touchend', () => {
            if (!tracking) return;
            tracking = false;
            fg.classList.remove('swiping');
            fg.style.transform = 'translateX(0px)';
            leftTray.style.opacity = 0;
            rightTray.style.opacity = 0;
            setTimeout(() => { bg.style.background = 'transparent'; }, 220);

            if (!isHorizontal) return;
            if (canRightSwipe && currentDx >= 70) {
                const nextStatus = status === 'pending' ? 'confirmed' : 'completed';
                openActionConfirmModal(id, nextStatus);
            } else if (currentDx <= -120) {
                if (status === 'pending' || status === 'confirmed') {
                    openActionConfirmModal(id, 'cancelled');
                } else {
                    openDeleteModal(id);
                }
            }
            currentDx = 0;
            isHorizontal = null;
        });
    });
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

    const targetAppointment = allAppointments.find(item => item.id === id);
    allAppointments = allAppointments.map(item => item.id === id ? { ...item, status: newStatus } : item);
    updateKpis();
    renderAppointments();

    const emailStatuses = ['confirmed', 'cancelled', 'completed'];
    if (emailStatuses.includes(newStatus) && targetAppointment?.customer_email) {
        const sent = await sendBookingStatusEmail(targetAppointment, newStatus);
        showToast(sent
            ? `Appointment marked as ${newStatus} and email sent.`
            : `Appointment marked as ${newStatus}, but email failed to send.`
        );
    } else {
        showToast(`Appointment marked as ${newStatus}.`);
    }
}

async function sendBookingStatusEmail(appointment, status) {
    try {
        const { data: { session } } = await window.supabaseClient.auth.getSession();
        const token = session?.access_token;
        if (!token) return false;

        const res = await fetch('/api/send-booking-email', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ appointment, status })
        });
        return res.ok;
    } catch (err) {
        console.error('Email notification error:', err);
        return false;
    }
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

    const secActions = document.getElementById('modalSecondaryActions');
    if (secActions) {
        const canCancel = item.status === 'pending' || item.status === 'confirmed';
        secActions.innerHTML = `
            ${canCancel ? `<button type="button" onclick="closeNotesModal(); openActionConfirmModal('${item.id}', 'cancelled')" class="px-3.5 py-2 rounded-xl text-xs font-semibold bg-amber-50 text-amber-800 hover:bg-amber-100 transition cursor-pointer"><i class="fas fa-ban mr-1"></i>Cancel Booking</button>` : '<span></span>'}
            <button type="button" onclick="closeNotesModal(); openDeleteModal('${item.id}')" class="px-3.5 py-2 rounded-xl text-xs font-semibold bg-red-50 text-red-700 hover:bg-red-100 transition cursor-pointer"><i class="fas fa-trash-alt mr-1"></i>Delete</button>
        `;
    }

    document.getElementById('notesModal').classList.remove('hidden');
}

let pendingConfirmAction = null;

function openActionConfirmModal(id, targetStatus) {
    const item = allAppointments.find(a => a.id === id);
    if (!item) return;

    const modal = document.getElementById('actionConfirmModal');
    const iconWrap = document.getElementById('actionConfirmIconWrap');
    const icon = document.getElementById('actionConfirmIcon');
    const title = document.getElementById('actionConfirmTitle');
    const desc = document.getElementById('actionConfirmDesc');
    const btn = document.getElementById('actionConfirmBtn');
    const secDeleteBtn = document.getElementById('actionSecondaryDeleteBtn');

    pendingConfirmAction = { id, targetStatus };

    if (targetStatus === 'confirmed') {
        iconWrap.className = 'w-14 h-14 mx-auto mb-4 rounded-full bg-blue-100 flex items-center justify-center';
        icon.className = 'fas fa-check text-xl text-blue-600';
        title.textContent = 'Confirm Appointment?';
        desc.textContent = `Confirm ${item.pet_name}'s booking for ${item.customer_name} on ${formatDate(item.appointment_date)}?`;
        btn.className = 'px-5 py-2.5 rounded-full text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white transition cursor-pointer w-full sm:w-auto';
        btn.textContent = 'Yes, Confirm';
        secDeleteBtn.classList.add('hidden');
    } else if (targetStatus === 'completed') {
        iconWrap.className = 'w-14 h-14 mx-auto mb-4 rounded-full bg-emerald-100 flex items-center justify-center';
        icon.className = 'fas fa-check-double text-xl text-emerald-600';
        title.textContent = 'Mark as Completed?';
        desc.textContent = `Mark ${item.pet_name}'s appointment for ${item.customer_name} as completed?`;
        btn.className = 'px-5 py-2.5 rounded-full text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition cursor-pointer w-full sm:w-auto';
        btn.textContent = 'Yes, Complete';
        secDeleteBtn.classList.add('hidden');
    } else {
        iconWrap.className = 'w-14 h-14 mx-auto mb-4 rounded-full bg-amber-100 flex items-center justify-center';
        icon.className = 'fas fa-ban text-xl text-amber-600';
        title.textContent = 'Cancel Appointment?';
        desc.textContent = `Cancel ${item.pet_name}'s booking for ${item.customer_name}?`;
        btn.className = 'px-5 py-2.5 rounded-full text-sm font-semibold bg-amber-600 hover:bg-amber-700 text-white transition cursor-pointer w-full sm:w-auto';
        btn.textContent = 'Yes, Cancel';
        secDeleteBtn.classList.remove('hidden');
        secDeleteBtn.onclick = () => {
            closeActionConfirmModal();
            openDeleteModal(id);
        };
    }

    modal.classList.remove('hidden');
}

function closeActionConfirmModal() {
    document.getElementById('actionConfirmModal').classList.add('hidden');
    pendingConfirmAction = null;
}

document.getElementById('actionConfirmBtn').addEventListener('click', async () => {
    if (!pendingConfirmAction) return;
    const { id, targetStatus } = pendingConfirmAction;
    const btn = document.getElementById('actionConfirmBtn');
    btn.disabled = true;
    await updateStatus(id, targetStatus);
    btn.disabled = false;
    closeActionConfirmModal();
});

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
    mobileLogoutBtn.addEventListener('click', () => {
        if (mobileMenu) mobileMenu.classList.add('hidden');
        openLogoutConfirmModal();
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
    if (e.target.id === 'actionConfirmModal') closeActionConfirmModal();
    if (e.target.id === 'logoutConfirmModal') closeLogoutConfirmModal();
});

initAuth();
