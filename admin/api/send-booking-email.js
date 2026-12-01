const nodemailer = require('nodemailer');

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://zecvnqpfgsichtopmlzn.supabase.co';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InplY3ZucXBmZ3NpY2h0b3BtbHpuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMjkyNzcsImV4cCI6MjExMTcwNTI3N30.NTvuQc94RusoJn-VcSNPM5u3zosm-QPepvJ--0H3FN0';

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

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatDate(dateStr) {
    if (!dateStr) return 'N/A';
    const [y, m, d] = dateStr.split('-').map(Number);
    if (!y || !m || !d) return dateStr;
    return new Date(y, m - 1, d).toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric'
    });
}

async function verifyAdminToken(authHeader) {
    if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
    const token = authHeader.slice(7).trim();
    if (!token) return false;

    const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
        headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${token}`
        }
    });
    return res.ok;
}

const BRAND_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="36" height="36" style="display:block;margin:0 auto;">
  <path fill="#D4A574" d="M32 10c-4.5 6.2-7.5 12.2-7.5 17.8 0 3.2 1.8 5.9 4.5 7.4 1.1-2.5 2-4.8 3-7.2 1 2.4 1.9 4.7 3 7.2 2.7-1.5 4.5-4.2 4.5-7.4C39.5 22.2 36.5 16.2 32 10z"/>
  <path fill="#D4A574" d="M8 26c0 14.5 10.5 24 24 24 1.5 0 2.9-.2 4.3-.5C26.5 46.5 19.5 38.2 19.5 28c0-.7 0-1.4.1-2H8z"/>
  <path fill="#D4A574" d="M56 26H44.4c.1.6.1 1.3.1 2 0 10.2-7 18.5-16.8 21.5 1.4.3 2.8.5 4.3.5 13.5 0 24-9.5 24-24z"/>
</svg>`;

function buildEmailContent(appointment, status) {
    const customerName = appointment.customer_name || 'Valued Client';
    const petName = appointment.pet_name || 'your pet';
    const petType = appointment.pet_type || 'Pet';
    const service = SERVICE_LABELS[appointment.service] || appointment.service || 'Pet Service';
    const date = formatDate(appointment.appointment_date);
    const time = TIME_LABELS[appointment.time_slot] || appointment.time_slot || '';
    const schedule = time ? `${date} at ${time}` : date;
    const notes = appointment.admin_notes ? appointment.admin_notes.trim() : '';

    const templates = {
        confirmed: {
            subject: `Appointment Confirmation: ${service} for ${petName} — BATHE Ń BARK`,
            preheader: `Your ${service} appointment for ${petName} on ${schedule} is confirmed.`,
            statusLabel: 'Confirmed',
            badgeBg: '#EBF5EE',
            badgeText: '#1E6B3A',
            heading: 'Appointment Confirmed',
            intro: `Dear ${escapeHtml(customerName)},<br/><br/>We are pleased to confirm your upcoming appointment for <strong>${escapeHtml(petName)}</strong>. Please review your booking details below.`
        },
        cancelled: {
            subject: `Appointment Update: ${service} for ${petName} — BATHE Ń BARK`,
            preheader: `Your ${service} appointment for ${petName} on ${schedule} has been cancelled.`,
            statusLabel: 'Cancelled',
            badgeBg: '#FDF2F2',
            badgeText: '#9B2C2C',
            heading: 'Appointment Cancelled',
            intro: `Dear ${escapeHtml(customerName)},<br/><br/>We regret to inform you that your appointment for <strong>${escapeHtml(petName)}</strong> has been cancelled. Please see the details below or reply to this email to reschedule.`
        },
        completed: {
            subject: `Appointment Completed: ${service} for ${petName} — BATHE Ń BARK`,
            preheader: `Thank you for visiting BATHE Ń BARK with ${petName}.`,
            statusLabel: 'Completed',
            badgeBg: '#F4EDE4',
            badgeText: '#8B7355',
            heading: 'Thank You for Visiting Us',
            intro: `Dear ${escapeHtml(customerName)},<br/><br/>Your appointment for <strong>${escapeHtml(petName)}</strong> has been completed. Thank you for trusting BATHE Ń BARK with your pet's care.`
        }
    };

    const tpl = templates[status];
    if (!tpl) return null;

    const notesHtml = notes
        ? `<tr>
            <td style="padding:16px 24px 0;">
                <div style="background-color:#FBF8F3;border-left:3px solid #D4A574;padding:12px 16px;border-radius:4px;">
                    <div style="font-size:12px;font-weight:600;color:#8B7355;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px;">Note from Our Team</div>
                    <div style="font-size:14px;color:#3D2817;line-height:1.5;">${escapeHtml(notes)}</div>
                </div>
            </td>
        </tr>`
        : '';

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(tpl.subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#FBF8F3;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#3D2817;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(tpl.preheader)}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#FBF8F3;padding:32px 16px;">
        <tr>
            <td align="center">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background-color:#FFFFFF;border:1px solid #E8D4C4;border-radius:16px;overflow:hidden;">
                    <tr>
                        <td style="background-color:#3D2817;padding:24px;text-align:center;">
                            ${BRAND_SVG}
                            <div style="margin-top:8px;font-size:20px;font-weight:700;letter-spacing:1.5px;color:#D4A574;">BATHE Ń BARK</div>
                            <div style="font-size:12px;color:#E8D4C4;margin-top:2px;">Pet Grooming &amp; Care Services</div>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:28px 24px 8px;">
                            <span style="display:inline-block;padding:4px 12px;border-radius:999px;font-size:12px;font-weight:600;background-color:${tpl.badgeBg};color:${tpl.badgeText};">${tpl.statusLabel}</span>
                            <h1 style="margin:12px 0 16px;font-size:22px;font-weight:700;color:#3D2817;">${tpl.heading}</h1>
                            <p style="margin:0;font-size:15px;line-height:1.6;color:#3D2817;">${tpl.intro}</p>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:16px 24px 0;">
                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#FBF8F3;border:1px solid #E8D4C4;border-radius:10px;">
                                <tr>
                                    <td style="padding:16px 20px;">
                                        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-size:14px;line-height:1.8;color:#3D2817;">
                                            <tr>
                                                <td style="width:110px;color:#8B7355;font-weight:600;">Pet</td>
                                                <td>${escapeHtml(petName)} (${escapeHtml(petType)})</td>
                                            </tr>
                                            <tr>
                                                <td style="width:110px;color:#8B7355;font-weight:600;">Service</td>
                                                <td>${escapeHtml(service)}</td>
                                            </tr>
                                            <tr>
                                                <td style="width:110px;color:#8B7355;font-weight:600;">Schedule</td>
                                                <td>${escapeHtml(schedule)}</td>
                                            </tr>
                                        </table>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>
                    ${notesHtml}
                    <tr>
                        <td style="padding:24px;border-top:1px solid #E8D4C4;margin-top:24px;">
                            <p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#8B7355;">
                                If you have any questions or need to make changes to your booking, please reply directly to this email.
                            </p>
                            <p style="margin:0;font-size:12px;color:#8B7355;">
                                Warm regards,<br/>
                                <strong style="color:#3D2817;">The BATHE Ń BARK Team</strong>
                            </p>
                            <p style="margin:14px 0 0;font-size:11px;color:#A69076;">
                                You received this transactional email regarding your appointment request at BATHE Ń BARK.
                            </p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>`;

    const text = [
        `BATHE Ń BARK — ${tpl.heading}`,
        '',
        `Dear ${customerName},`,
        '',
        `Status: ${tpl.statusLabel}`,
        `Pet: ${petName} (${petType})`,
        `Service: ${service}`,
        `Schedule: ${schedule}`,
        notes ? `Note from Our Team: ${notes}` : '',
        '',
        'If you have any questions or need to make changes to your booking, please reply directly to this email.',
        '',
        'Warm regards,',
        'The BATHE Ń BARK Team'
    ].filter(Boolean).join('\n');

    return { subject: tpl.subject, html, text };
}

module.exports = async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    const isAuthorized = await verifyAdminToken(req.headers.authorization);
    if (!isAuthorized) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    const { EMAIL, APP_PASSWORD } = process.env;
    if (!EMAIL || !APP_PASSWORD) {
        return res.status(500).json({ error: 'Email credentials not configured' });
    }

    const { appointment, status } = req.body || {};
    if (!appointment || !appointment.customer_email) {
        return res.status(400).json({ error: 'Missing appointment or customer_email' });
    }

    const emailContent = buildEmailContent(appointment, status);
    if (!emailContent) {
        return res.status(400).json({ error: `Unsupported status: ${status}` });
    }

    try {
        const transporter = nodemailer.createTransport({
            service: 'gmail',
            auth: {
                user: EMAIL,
                pass: APP_PASSWORD
            }
        });

        await transporter.sendMail({
            from: `"BATHE Ń BARK" <${EMAIL}>`,
            replyTo: EMAIL,
            to: appointment.customer_email,
            subject: emailContent.subject,
            text: emailContent.text,
            html: emailContent.html
        });

        return res.status(200).json({ ok: true });
    } catch (err) {
        console.error('Failed to send booking email:', err);
        return res.status(500).json({ error: 'Failed to send email' });
    }
};
