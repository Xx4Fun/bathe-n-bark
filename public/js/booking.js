// Shared booking form handler & date-based slot availability for all public pages
const TIME_SLOTS = [
    { value: '9am', label: '9:00 AM' },
    { value: '10am', label: '10:00 AM' },
    { value: '11am', label: '11:00 AM' },
    { value: '2pm', label: '2:00 PM' },
    { value: '3pm', label: '3:00 PM' },
    { value: '4pm', label: '4:00 PM' }
];

function resetTimeSlotSelect(selectEl, placeholderText = 'Select a date first', disabled = true) {
    if (!selectEl) return;
    selectEl.innerHTML = `<option value="">${placeholderText}</option>`;
    selectEl.disabled = disabled;
}

function renderTimeSlotOptions(selectEl, bookedSet) {
    if (!selectEl) return;
    const previousValue = selectEl.value;
    selectEl.disabled = false;
    selectEl.innerHTML = '<option value="">Select Time Slot</option>';

    TIME_SLOTS.forEach(slot => {
        const isBooked = bookedSet.has(slot.value);
        const option = document.createElement('option');
        option.value = slot.value;
        option.disabled = isBooked;
        option.textContent = isBooked ? `${slot.label} (Booked)` : slot.label;
        selectEl.appendChild(option);
    });

    if (previousValue && !bookedSet.has(previousValue)) {
        selectEl.value = previousValue;
    } else {
        selectEl.value = '';
    }
}

async function refreshSlotAvailability(form) {
    const dateInput = form.querySelector('input[name="appointment_date"]');
    const slotSelect = form.querySelector('select[name="time_slot"]');
    if (!dateInput || !slotSelect) return;

    const selectedDate = dateInput.value;
    if (!selectedDate) {
        resetTimeSlotSelect(slotSelect, 'Select a date first', true);
        return;
    }

    if (!window.supabaseClient) {
        renderTimeSlotOptions(slotSelect, new Set());
        return;
    }

    resetTimeSlotSelect(slotSelect, 'Checking availability...', true);

    try {
        const { data, error } = await window.supabaseClient
            .rpc('get_booked_slots', { p_date: selectedDate });

        if (error) throw error;

        const bookedSet = new Set((data || []).map(row => row.time_slot));
        renderTimeSlotOptions(slotSelect, bookedSet);
    } catch (err) {
        console.error('Error checking slot availability:', err);
        renderTimeSlotOptions(slotSelect, new Set());
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const today = new Date().toISOString().split('T')[0];
    document.querySelectorAll('#bookingForm').forEach(form => {
        const dateInput = form.querySelector('input[name="appointment_date"]');
        const slotSelect = form.querySelector('select[name="time_slot"]');

        if (slotSelect) {
            resetTimeSlotSelect(slotSelect, 'Select a date first', true);
        }

        if (dateInput) {
            dateInput.setAttribute('min', today);
            dateInput.addEventListener('change', () => {
                clearBookingError(form);
                refreshSlotAvailability(form);
            });
        }
    });
});

function showBookingError(form, message) {
    let errorBox = form.querySelector('#bookingError');
    if (!errorBox) {
        errorBox = document.createElement('div');
        errorBox.id = 'bookingError';
        errorBox.className = 'p-3 mb-3 text-sm text-red-700 bg-red-100 border border-red-300 rounded-lg';
        form.prepend(errorBox);
    }
    errorBox.textContent = message;
    errorBox.classList.remove('hidden');
}

function clearBookingError(form) {
    const errorBox = form.querySelector('#bookingError');
    if (errorBox) {
        errorBox.classList.add('hidden');
        errorBox.textContent = '';
    }
}

async function handleBooking(event) {
    event.preventDefault();
    const form = event.target;
    clearBookingError(form);

    const submitBtn = form.querySelector('button[type="submit"]');
    const originalBtnHtml = submitBtn ? submitBtn.innerHTML : '';

    const formData = new FormData(form);
    const payload = {
        customer_name: (formData.get('customer_name') || '').trim(),
        customer_email: (formData.get('customer_email') || '').trim(),
        customer_phone: (formData.get('customer_phone') || '').trim(),
        pet_name: (formData.get('pet_name') || '').trim(),
        pet_type: formData.get('pet_type'),
        service: formData.get('service'),
        appointment_date: formData.get('appointment_date'),
        time_slot: formData.get('time_slot'),
        status: 'pending'
    };

    if (!window.supabaseClient) {
        showBookingError(form, 'Booking service is currently unavailable. Please try again later.');
        return;
    }

    try {
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i> Confirming...';
        }

        const { error } = await window.supabaseClient
            .from('appointments')
            .insert([payload]);

        if (error) {
            throw error;
        }

        if (typeof closeBookingModal === 'function') {
            closeBookingModal();
        }
        form.reset();
        const slotSelect = form.querySelector('select[name="time_slot"]');
        resetTimeSlotSelect(slotSelect, 'Select a date first', true);

        const successModal = document.getElementById('successModal');
        if (successModal) {
            successModal.classList.remove('hidden');
            document.body.style.overflow = 'hidden';
        }
    } catch (err) {
        console.error('Booking submission error:', err);
        if (err && err.code === '23505') {
            showBookingError(form, 'Sorry, that time slot was just booked! Please select another available time.');
            refreshSlotAvailability(form);
        } else {
            showBookingError(form, 'Could not submit your booking. Please check your details and try again.');
        }
    } finally {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = originalBtnHtml;
        }
    }
}
