export interface PhoneAlertResult {
  delivered: boolean;
  channel: 'whatsapp' | 'sms' | 'whatsapp_sim' | 'sms_sim';
  provider: string;
  detail: string;
}

function normalizePhone(raw: string): string {
  const cleaned = raw.replace(/[^\d+]/g, '');
  if (!cleaned) return '';
  return cleaned.startsWith('+') ? cleaned : `+91${cleaned}`;
}

/**
 * Sends an urgent overdue alert to an approver's phone via:
 *  1) Twilio WhatsApp (if TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN & TWILIO_WHATSAPP_FROM are set)
 *  2) Twilio SMS      (if TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN & TWILIO_FROM_NUMBER are set)
 *  3) Fast2SMS India  (if FAST2SMS_API_KEY is set)
 *  4) Offline simulation fallback (logged to MongoDB & console)
 */
export async function sendPhoneAlert(params: {
  toPhone?: string;
  recipientName: string;
  message: string;
  preferredChannel?: 'whatsapp' | 'sms';
}): Promise<PhoneAlertResult> {
  const toPhone = params.toPhone ? normalizePhone(params.toPhone) : '';
  const preferred =
    params.preferredChannel ??
    (process.env.ALERT_CHANNEL === 'sms' ? 'sms' : 'whatsapp');

  if (!toPhone) {
    return {
      delivered: false,
      channel: preferred === 'sms' ? 'sms_sim' : 'whatsapp_sim',
      provider: 'offline_sim',
      detail: `No phone number configured for ${params.recipientName}; saved as in-app simulated alert.`,
    };
  }

  const twilioSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const twilioToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const twilioWaFrom = process.env.TWILIO_WHATSAPP_FROM?.trim();
  const twilioSmsFrom = process.env.TWILIO_FROM_NUMBER?.trim();
  const fast2SmsKey = process.env.FAST2SMS_API_KEY?.trim();

  // 1) Twilio WhatsApp
  if (twilioSid && twilioToken && twilioWaFrom && preferred === 'whatsapp') {
    try {
      const from = twilioWaFrom.startsWith('whatsapp:')
        ? twilioWaFrom
        : `whatsapp:${twilioWaFrom}`;
      const to = `whatsapp:${toPhone}`;
      const body = new URLSearchParams({ From: from, To: to, Body: params.message });
      const auth = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body,
        }
      );
      if (res.ok) {
        return {
          delivered: true,
          channel: 'whatsapp',
          provider: 'twilio_whatsapp',
          detail: `WhatsApp alert delivered to ${toPhone}.`,
        };
      }
      const errText = await res.text();
      return {
        delivered: false,
        channel: 'whatsapp_sim',
        provider: 'twilio_whatsapp',
        detail: `Twilio WhatsApp failed (${res.status}): ${errText.slice(0, 140)}`,
      };
    } catch (err) {
      return {
        delivered: false,
        channel: 'whatsapp_sim',
        provider: 'twilio_whatsapp',
        detail: `Offline/network error sending WhatsApp to ${toPhone}: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  // 2) Twilio SMS
  if (twilioSid && twilioToken && twilioSmsFrom) {
    try {
      const body = new URLSearchParams({
        From: twilioSmsFrom,
        To: toPhone,
        Body: params.message,
      });
      const auth = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body,
        }
      );
      if (res.ok) {
        return {
          delivered: true,
          channel: 'sms',
          provider: 'twilio_sms',
          detail: `SMS alert delivered to ${toPhone}.`,
        };
      }
      const errText = await res.text();
      return {
        delivered: false,
        channel: 'sms_sim',
        provider: 'twilio_sms',
        detail: `Twilio SMS failed (${res.status}): ${errText.slice(0, 140)}`,
      };
    } catch (err) {
      return {
        delivered: false,
        channel: 'sms_sim',
        provider: 'twilio_sms',
        detail: `Offline/network error sending SMS to ${toPhone}: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  // 3) Fast2SMS (India)
  if (fast2SmsKey) {
    try {
      const localDigits = toPhone.replace(/^\+91/, '').replace(/\D/g, '');
      const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
        method: 'POST',
        headers: {
          authorization: fast2SmsKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          route: 'q',
          message: params.message,
          language: 'english',
          flash: 0,
          numbers: localDigits,
        }),
      });
      if (res.ok) {
        return {
          delivered: true,
          channel: 'sms',
          provider: 'fast2sms',
          detail: `SMS alert delivered via Fast2SMS to ${toPhone}.`,
        };
      }
    } catch {
      // Fall through to offline simulation
    }
  }

  // 4) Offline simulation fallback
  console.log(`[SLA ${preferred.toUpperCase()} SIM] To ${params.recipientName} (${toPhone}): ${params.message}`);
  return {
    delivered: false,
    channel: preferred === 'sms' ? 'sms_sim' : 'whatsapp_sim',
    provider: 'offline_sim',
    detail: `Simulated ${preferred.toUpperCase()} alert queued for ${params.recipientName} (${toPhone}). Add Twilio or Fast2SMS keys in .env for real delivery.`,
  };
}
