// Shared booking form handler for all public pages
document.addEventListener('DOMContentLoaded', () => {
    const dateInputs = document.querySelectorAll('#bookingForm input[type="date"]');
    const today = new Date().toISOString().split('T')[0];
    dateInputs.forEach(input => {
        input.setAttribute('min', today);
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
        const successModal = document.getElementById('successModal');
        if (successModal) {
            successModal.classList.remove('hidden');
            document.body.style.overflow = 'hidden';
        }
    } catch (err) {
        console.error('Booking submission error:', err);
        showBookingError(form, 'Could not submit your booking. Please check your details and try again.');
    } finally {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = originalBtnHtml;
        }
    }
}
