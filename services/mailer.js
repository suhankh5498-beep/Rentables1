const nodemailer = require('nodemailer');

function getConfig() {
  const rawAdmins =
    process.env.ADMIN_NOTIFICATION_EMAILS ||
    process.env.ADMIN_NOTIFICATION_EMAIL ||
    'suhankh5498@gmail.com,elonmusk786k@gmail.com';
  const adminEmails = rawAdmins
    .split(',')
    .map((e) => e.trim())
    .filter(Boolean);

  return {
    gmailUser: (process.env.GMAIL_USER || '').trim(),
    gmailPass: (process.env.GMAIL_APP_PASSWORD || '').trim(),
    adminEmail: adminEmails.join(', '),
    adminEmails,
    appBaseUrl: (
      process.env.APP_URL ||
      process.env.APP_BASE_URL ||
      (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000')
    ).replace(/\/+$/, '')
  };
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function wrapRentablesTemplate(title, accentColor, bodyHtml) {
  return `
  <!DOCTYPE html>
  <html>
  <body style="margin:0; padding:24px; background-color:#FAF5EC; font-family:'Segoe UI',Arial,sans-serif; color:#1E2A2F;">
    <table width="100%" cellpadding="0" cellspacing="0" style="max-width:620px; margin:0 auto; background:#FFFFFF; border-radius:16px; overflow:hidden; border:1px solid #E8DFD1;">
      <tr>
        <td style="background:#14505C; padding:24px 28px; border-bottom:4px solid ${accentColor};">
          <div style="font-size:20px; font-weight:800; color:#FAF5EC; letter-spacing:-0.3px;">RENTABLES</div>
          <div style="font-size:11px; font-weight:700; color:#F2B134; letter-spacing:2px; text-transform:uppercase; margin-top:4px;">Access Over Ownership</div>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;">
          <h2 style="margin:0 0 16px 0; font-size:20px; color:#14505C;">${escapeHtml(title)}</h2>
          ${bodyHtml}
        </td>
      </tr>
      <tr>
        <td style="background:#FAF5EC; padding:16px 28px; font-size:12px; color:#5C6B70; border-top:1px solid #E8DFD1;">
          RENTABLES Hyperlocal Gear Marketplace • Two-Stage Quality &amp; Logistics Pipeline
        </td>
      </tr>
    </table>
  </body>
  </html>`;
}

function createGmailTransporter(gmailUser, gmailPass) {
  return nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: {
      user: gmailUser,
      pass: gmailPass
    }
  });
}

async function sendMail({ to, subject, html, verifyFirst = false }) {
  const { gmailUser, gmailPass } = getConfig();
  if (!gmailUser || !gmailPass) {
    const msg = 'Gmail SMTP credentials (GMAIL_USER / GMAIL_APP_PASSWORD) not configured in .env.local';
    console.warn('[RENTABLES Mailer]', msg);
    return { ok: false, error: msg };
  }
  if (!to) {
    const msg = 'Recipient email missing';
    console.warn('[RENTABLES Mailer]', msg);
    return { ok: false, error: msg };
  }

  try {
    const transporter = createGmailTransporter(gmailUser, gmailPass);
    if (verifyFirst) {
      await transporter.verify();
    }

    const info = await transporter.sendMail({
      from: `"RENTABLES Operations" <${gmailUser}>`,
      to,
      subject,
      html
    });
    return { ok: true, messageId: info.messageId };
  } catch (err) {
    console.error('[RENTABLES Mailer] Failed to send email:', err.message);
    return { ok: false, error: err.message };
  }
}

async function sendAdminListingRequestEmail(listing, ownerEmail) {
  const { adminEmail, appBaseUrl } = getConfig();
  const reviewUrl = `${appBaseUrl}/admin/listings/${encodeURIComponent(listing.id)}`;
  const imagesHtml = (listing.images || []).length
    ? listing.images.map((img, i) => {
        const fullUrl = img.startsWith('http') ? img : `${appBaseUrl}${img}`;
        return `<a href="${escapeHtml(fullUrl)}" style="color:#14505C; font-weight:600; margin-right:10px;">Photo ${i + 1}</a>`;
      }).join('')
    : '<span style="color:#64748B;">No images uploaded</span>';

  const html = wrapRentablesTemplate(
    'New Listing Request Pending Approval',
    '#F2B134',
    `
    <p style="font-size:14px; line-height:1.6; margin:0 0 18px 0;">
      A new rental listing has been submitted and is awaiting admin review and courier pickup assignment.
    </p>
    <table width="100%" cellpadding="8" cellspacing="0" style="background:#FAF5EC; border-radius:10px; font-size:13px; margin-bottom:18px;">
      <tr><td style="font-weight:700; width:170px;">Product Title</td><td>${escapeHtml(listing.title)}</td></tr>
      <tr><td style="font-weight:700;">Category</td><td>${escapeHtml(listing.category)}</td></tr>
      <tr><td style="font-weight:700;">Description</td><td>${escapeHtml(listing.description)}</td></tr>
      <tr><td style="font-weight:700;">Daily Rate</td><td>&#8377;${escapeHtml(listing.daily_rate)} / day</td></tr>
      <tr><td style="font-weight:700;">Security Deposit</td><td>&#8377;${escapeHtml(listing.security_deposit)}</td></tr>
      <tr><td style="font-weight:700;">Condition Notes</td><td>${escapeHtml(listing.condition_notes)}</td></tr>
      <tr><td style="font-weight:700;">Product Photos</td><td>${imagesHtml}</td></tr>
    </table>

    <table width="100%" cellpadding="8" cellspacing="0" style="background:#F8FAFC; border:1px solid #E2E8F0; border-radius:10px; font-size:13px; margin-bottom:22px;">
      <tr><td style="font-weight:700; width:170px;">Owner Name</td><td>${escapeHtml(listing.owner_display_name)} (${listing.owner_verified ? 'KYC Verified' : 'Unverified'})</td></tr>
      <tr><td style="font-weight:700;">Owner Email</td><td>${escapeHtml(ownerEmail || 'N/A')}</td></tr>
      <tr><td style="font-weight:700;">Owner Phone</td><td>${escapeHtml(listing.owner_phone)}</td></tr>
      <tr><td style="font-weight:700;">Pickup Address</td><td>${escapeHtml(listing.pickup_full_address)} — ${escapeHtml(listing.pickup_pincode)}</td></tr>
      <tr><td style="font-weight:700;">Preferred Pickup Slot</td><td>${escapeHtml(listing.preferred_pickup_date)} (${escapeHtml(listing.preferred_pickup_slot)})</td></tr>
    </table>

    <a href="${escapeHtml(reviewUrl)}" style="display:inline-block; background:#F2B134; color:#1E2A2F; font-weight:800; font-size:14px; padding:12px 24px; border-radius:8px; text-decoration:none;">
      Review &amp; Schedule Pickup &rarr;
    </a>
    `
  );

  return await sendMail({
    to: adminEmail,
    subject: `[RENTABLES Listing Request] ${listing.title} — by ${listing.owner_display_name}`,
    html
  });
}

async function sendOwnerApprovedPickupEmail(listing, ownerEmail) {
  const { appBaseUrl } = getConfig();
  const trackerUrl = `${appBaseUrl}/owner`;
  const html = wrapRentablesTemplate(
    'Your Listing Request Was Approved — Courier Pickup Scheduled',
    '#F2B134',
    `
    <p style="font-size:14px; line-height:1.6;">
      Hi <strong>${escapeHtml(listing.owner_display_name)}</strong>, great news! Your listing <strong>${escapeHtml(listing.title)}</strong> has been approved for pickup &amp; quality inspection.
    </p>
    <table width="100%" cellpadding="8" cellspacing="0" style="background:#FAF5EC; border-radius:10px; font-size:13px; margin:18px 0;">
      <tr><td style="font-weight:700; width:170px;">Courier Partner</td><td>${escapeHtml(listing.courier_partner)}</td></tr>
      <tr><td style="font-weight:700;">Tracking ID</td><td><code>${escapeHtml(listing.courier_tracking_id)}</code></td></tr>
      <tr><td style="font-weight:700;">Scheduled Pickup</td><td>${escapeHtml(listing.pickup_scheduled_at || listing.preferred_pickup_date)} (${escapeHtml(listing.preferred_pickup_slot)})</td></tr>
    </table>
    <a href="${escapeHtml(trackerUrl)}" style="display:inline-block; background:#14505C; color:#FAF5EC; font-weight:700; font-size:13px; padding:11px 22px; border-radius:8px; text-decoration:none;">
      Track My Listing &rarr;
    </a>
    `
  );

  return await sendMail({
    to: ownerEmail,
    subject: `[RENTABLES] Pickup Scheduled for "${listing.title}"`,
    html
  });
}

async function sendOwnerNowLiveEmail(listing, ownerEmail) {
  const { appBaseUrl } = getConfig();
  const liveUrl = `${appBaseUrl}/product?id=${encodeURIComponent(listing.id)}`;
  const html = wrapRentablesTemplate(
    'Your Gear Passed Inspection & Is Now LIVE!',
    '#14505C',
    `
    <p style="font-size:14px; line-height:1.6;">
      Hi <strong>${escapeHtml(listing.owner_display_name)}</strong>, your item <strong>${escapeHtml(listing.title)}</strong> has completed courier pickup and RENTABLES quality inspection. It is now <strong>LIVE</strong> on the marketplace!
    </p>
    <p style="font-size:13px; color:#475569;">
      Your verified owner identity is displayed publicly on the product page while your pickup address and phone remain strictly private.
    </p>
    <a href="${escapeHtml(liveUrl)}" style="display:inline-block; margin-top:12px; background:#F2B134; color:#1E2A2F; font-weight:800; font-size:14px; padding:12px 24px; border-radius:8px; text-decoration:none;">
      View Live Product Page &rarr;
    </a>
    `
  );

  return await sendMail({
    to: ownerEmail,
    subject: `[RENTABLES] "${listing.title}" is now LIVE!`,
    html
  });
}

async function sendOwnerRejectedEmail(listing, ownerEmail) {
  const { appBaseUrl } = getConfig();
  const html = wrapRentablesTemplate(
    'Update on Your Listing Request',
    '#D9674A',
    `
    <p style="font-size:14px; line-height:1.6;">
      Hi <strong>${escapeHtml(listing.owner_display_name)}</strong>, unfortunately your listing request for <strong>${escapeHtml(listing.title)}</strong> could not be approved at this time.
    </p>
    <div style="background:#FEF2F2; border-left:4px solid #D9674A; padding:14px 16px; border-radius:6px; margin:16px 0; font-size:13px; color:#7F1D1D;">
      <strong>Reason:</strong> ${escapeHtml(listing.rejection_reason)}
    </div>
    <a href="${escapeHtml(appBaseUrl)}/owner" style="display:inline-block; background:#14505C; color:#FAF5EC; font-weight:700; font-size:13px; padding:11px 22px; border-radius:8px; text-decoration:none;">
      View My Listings &rarr;
    </a>
    `
  );

  return await sendMail({
    to: ownerEmail,
    subject: `[RENTABLES] Listing Request Declined: "${listing.title}"`,
    html
  });
}

async function sendGearApprovalRequestEmail(listing, actionLinks = {}) {
  const { adminEmail, appBaseUrl } = getConfig();
  const listingId = listing?.id || '';
  const dashboardUrl = `${appBaseUrl}/admin/approvals${
    listingId ? `?highlight=${encodeURIComponent(listingId)}` : ''
  }`;
  const approveUrl = actionLinks.approveUrl || dashboardUrl;
  const rejectUrl = actionLinks.rejectUrl || dashboardUrl;

  const rawThumb =
    (Array.isArray(listing?.images) && listing.images[0]) || listing?.image_url || '';
  const thumbUrl =
    typeof rawThumb === 'string' && rawThumb.startsWith('http') ? rawThumb : '';

  const html = `
  <!DOCTYPE html>
  <html>
  <body style="margin:0; padding:24px; background-color:#F8FAFC; font-family:'Segoe UI',Arial,sans-serif; color:#134252;">
    <table width="100%" cellpadding="0" cellspacing="0" style="max-width:620px; margin:0 auto; background:#FFFFFF; border-radius:18px; overflow:hidden; border:1px solid #E2E8F0;">
      <tr>
        <td style="background:#134252; padding:24px 28px; border-bottom:4px solid #28B49E;">
          <div style="font-size:20px; font-weight:800; color:#FFFFFF; letter-spacing:-0.3px;">RENTABLES</div>
          <div style="font-size:11px; font-weight:700; color:#28B49E; letter-spacing:1.8px; text-transform:uppercase; margin-top:4px;">Direct Admin Approval Request</div>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;">
          <h2 style="margin:0 0 10px 0; font-size:20px; color:#134252;">New Product Request: ${escapeHtml(listing?.title || 'Untitled Product')}</h2>
          <p style="font-size:14px; line-height:1.6; color:#475569; margin:0 0 18px 0;">
            A seller submitted a new gear listing. It stays <strong>hidden from the storefront</strong> until an Admin approves it.
          </p>
          ${
            thumbUrl
              ? `<div style="margin-bottom:18px;"><img src="${escapeHtml(thumbUrl)}" alt="${escapeHtml(listing?.title || 'Product')}" style="width:100%; max-height:240px; object-fit:cover; border-radius:12px; border:1px solid #E2E8F0;" /></div>`
              : ''
          }
          <table width="100%" cellpadding="9" cellspacing="0" style="background:#F8FAFC; border:1px solid #E2E8F0; border-radius:12px; font-size:13px; margin-bottom:20px;">
            <tr><td style="font-weight:700; width:165px; color:#134252;">Product Title</td><td>${escapeHtml(listing?.title)}</td></tr>
            <tr><td style="font-weight:700; color:#134252;">Category</td><td>${escapeHtml(listing?.category)}</td></tr>
            <tr><td style="font-weight:700; color:#134252;">Condition</td><td>${escapeHtml(listing?.condition)}</td></tr>
            <tr><td style="font-weight:700; color:#134252;">Daily Rent</td><td>&#8377;${escapeHtml(listing?.price_per_day)} / day</td></tr>
            <tr><td style="font-weight:700; color:#134252;">Refundable Deposit</td><td>&#8377;${escapeHtml(listing?.security_deposit || 0)}</td></tr>
            <tr><td style="font-weight:700; color:#134252;">Pickup Location</td><td>${escapeHtml(listing?.pickup_location)}</td></tr>
            <tr><td style="font-weight:700; color:#134252;">Description</td><td>${escapeHtml(listing?.description || 'N/A')}</td></tr>
            <tr><td style="font-weight:700; color:#134252;">Submitted By</td><td>${escapeHtml(listing?.owner_name || 'Rentables Member')} (${escapeHtml(listing?.owner_email || 'N/A')})</td></tr>
          </table>

          <div style="margin-bottom:18px;">
            <a href="${escapeHtml(approveUrl)}" style="display:inline-block; background:#28B49E; color:#FFFFFF; font-weight:800; font-size:14px; padding:13px 22px; border-radius:10px; text-decoration:none; margin-right:10px; margin-bottom:8px;">
              &#10003; Approve &amp; Publish Live
            </a>
            <a href="${escapeHtml(rejectUrl)}" style="display:inline-block; background:#E2664B; color:#FFFFFF; font-weight:800; font-size:14px; padding:13px 22px; border-radius:10px; text-decoration:none; margin-bottom:8px;">
              &#10005; Reject Listing
            </a>
          </div>

          <a href="${escapeHtml(dashboardUrl)}" style="font-size:12px; font-weight:700; color:#134252; text-decoration:underline;">
            Open Admin Dashboard &rarr;
          </a>
        </td>
      </tr>
      <tr>
        <td style="background:#F8FAFC; padding:16px 28px; font-size:12px; color:#64748B; border-top:1px solid #E2E8F0;">
          Rentables Admin Gate &bull; Sent to ${escapeHtml(adminEmail)}
        </td>
      </tr>
    </table>
  </body>
  </html>`;

  return await sendMail({
    to: adminEmail,
    subject: `[Rentables Approval] New Product Request: ${listing?.title || 'Product'} (₹${listing?.price_per_day || 0}/day)`,
    html
  });
}

async function sendTestApprovalEmail(customRecipients) {
  const { adminEmail, appBaseUrl } = getConfig();
  const recipients = customRecipients || adminEmail;
  const html = `
  <!DOCTYPE html>
  <html>
  <body style="margin:0; padding:24px; background-color:#F8FAFC; font-family:'Segoe UI',Arial,sans-serif; color:#134252;">
    <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px; margin:0 auto; background:#FFFFFF; border-radius:18px; overflow:hidden; border:1px solid #E2E8F0;">
      <tr>
        <td style="background:#134252; padding:22px 26px; border-bottom:4px solid #28B49E;">
          <div style="font-size:18px; font-weight:800; color:#FFFFFF;">RENTABLES SMTP HEALTH CHECK</div>
        </td>
      </tr>
      <tr>
        <td style="padding:26px; font-size:14px; line-height:1.6;">
          <p style="margin:0 0 12px 0;"><strong>Success!</strong> Your Gmail SMTP connection (<code>smtp.gmail.com:465</code>) is working and delivering approval alerts to:</p>
          <p style="margin:0 0 18px 0; font-family:monospace; background:#F8FAFC; padding:10px 12px; border-radius:8px; border:1px solid #E2E8F0;">${escapeHtml(recipients)}</p>
          <a href="${escapeHtml(appBaseUrl)}/admin/approvals" style="display:inline-block; background:#28B49E; color:#FFFFFF; font-weight:800; font-size:13px; padding:11px 20px; border-radius:10px; text-decoration:none;">
            Return to Admin Approvals &rarr;
          </a>
        </td>
      </tr>
    </table>
  </body>
  </html>`;

  const res = await sendMail({
    to: recipients,
    subject: '[Rentables] Test Admin Approval Email — SMTP Connected ✓',
    html,
    verifyFirst: true
  });
  return { ...res, recipients };
}

module.exports = {
  sendAdminListingRequestEmail,
  sendOwnerApprovedPickupEmail,
  sendOwnerNowLiveEmail,
  sendOwnerRejectedEmail,
  sendGearApprovalRequestEmail,
  sendTestApprovalEmail
};
