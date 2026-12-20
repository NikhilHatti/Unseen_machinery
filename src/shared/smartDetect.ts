import type { ExtractedRequestDetails, VendorRecord } from './types';
import { SEED_VENDORS } from './seedData';

export interface DetectedKeywordChip {
  text: string;
  kind: 'item' | 'quantity' | 'budget' | 'date' | 'urgency' | 'vendor' | 'department';
}

export interface SmartDetectionSignals {
  detectedItem: string | null;
  keywords: DetectedKeywordChip[];
  ambiguousDateNote: string | null;
  missingFieldsSummary: string[];
}

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  twelve: 12,
  fifteen: 15,
  twenty: 20,
  thirty: 30,
  fifty: 50,
};

const WEEKDAYS: Record<string, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

function toIsoDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function resolveRelativeDate(
  text: string,
  referenceDate: Date = new Date()
): { date: string; matchedPhrase: string | null; isRelative: boolean } {
  const explicitMatch =
    text.match(/Needed By:\s*(\d{4}-\d{2}-\d{2})/i) || text.match(/\b(202\d-\d{2}-\d{2})\b/);
  if (explicitMatch) {
    return { date: explicitMatch[1], matchedPhrase: explicitMatch[1], isRelative: false };
  }

  const lower = text.toLowerCase();

  if (/\btomorrow\b/.test(lower)) {
    const d = new Date(referenceDate);
    d.setDate(d.getDate() + 1);
    return { date: toIsoDate(d), matchedPhrase: 'tomorrow', isRelative: true };
  }

  const weekdayMatch = lower.match(
    /\b(?:by\s+)?(next\s+|this\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/
  );
  if (weekdayMatch) {
    const modifier = (weekdayMatch[1] || '').trim();
    const dayName = weekdayMatch[2];
    const targetDay = WEEKDAYS[dayName];
    const currentDay = referenceDate.getDay();
    let delta = (targetDay - currentDay + 7) % 7;
    if (delta === 0) delta = 7;
    if (modifier === 'next' && delta <= 7) {
      // "next Friday" when today is earlier in the week or same week: move to next week's Friday if <= 3 days away, else upcoming
      if (delta <= 2) delta += 7;
    }
    const d = new Date(referenceDate);
    d.setDate(d.getDate() + delta);
    return {
      date: toIsoDate(d),
      matchedPhrase: weekdayMatch[0].trim(),
      isRelative: true,
    };
  }

  if (/\bnext\s+week\b/.test(lower)) {
    const d = new Date(referenceDate);
    d.setDate(d.getDate() + 7);
    return { date: toIsoDate(d), matchedPhrase: 'next week', isRelative: true };
  }

  const inDaysMatch = lower.match(/\bin\s+(\d+)\s+days?\b/);
  if (inDaysMatch) {
    const d = new Date(referenceDate);
    d.setDate(d.getDate() + Number(inDaysMatch[1]));
    return { date: toIsoDate(d), matchedPhrase: inDaysMatch[0], isRelative: true };
  }

  return { date: '', matchedPhrase: null, isRelative: false };
}

export function parseMonetaryAmount(text: string): {
  amount: number | null;
  matchedPhrase: string | null;
} {
  const costLineMatch = text.match(/Estimated Cost:\s*(?:INR|Rs\.?|₹)?\s*([\d,]+)/i);
  if (costLineMatch) {
    const parsed = Number(costLineMatch[1].replace(/,/g, ''));
    if (Number.isFinite(parsed) && parsed > 0) {
      return { amount: parsed, matchedPhrase: costLineMatch[0] };
    }
  }

  const lakhMatch = text.match(
    /(?:INR|Rs\.?|₹)?\s*(\d+(?:\.\d+)?)\s*(?:lakhs?|lacs?|L)\b/i
  );
  if (lakhMatch) {
    const parsed = Math.round(Number(lakhMatch[1]) * 100_000);
    if (Number.isFinite(parsed) && parsed > 0) {
      return { amount: parsed, matchedPhrase: lakhMatch[0].trim() };
    }
  }

  const kMatch = text.match(/(?:INR|Rs\.?|₹)?\s*(\d+(?:\.\d+)?)\s*k\b/i);
  if (kMatch) {
    const parsed = Math.round(Number(kMatch[1]) * 1_000);
    if (Number.isFinite(parsed) && parsed > 0) {
      return { amount: parsed, matchedPhrase: kMatch[0].trim() };
    }
  }

  const currencyMatch = text.match(/(?:INR|Rs\.?|₹)\s*([\d,]+)/i);
  if (currencyMatch) {
    const parsed = Number(currencyMatch[1].replace(/,/g, ''));
    if (Number.isFinite(parsed) && parsed > 0) {
      return { amount: parsed, matchedPhrase: currencyMatch[0].trim() };
    }
  }

  return { amount: null, matchedPhrase: null };
}

export function parseQuantityAndItem(text: string): {
  quantity: number | null;
  item: string | null;
  matchedPhrase: string | null;
} {
  const qtyLineMatch = text.match(/Quantity:\s*(\d+)/i);
  const itemWords =
    '(?:units?|laptops?|desktops?|monitors?|desks?|chairs?|nodes?|packs?|seats?|licenses?|subscriptions?|servers?|ssds?|interns?)';

  const digitMatch = text.match(new RegExp(`\\b(\\d+)\\s+${itemWords}`, 'i'));
  const wordMatch = text.match(
    new RegExp(
      `\\b(${Object.keys(NUMBER_WORDS).join('|')})\\s+${itemWords}`,
      'i'
    )
  );

  let quantity: number | null = null;
  let matchedPhrase: string | null = null;

  if (qtyLineMatch) {
    quantity = Number(qtyLineMatch[1]);
    matchedPhrase = qtyLineMatch[0];
  } else if (digitMatch) {
    quantity = Number(digitMatch[1]);
    matchedPhrase = digitMatch[0];
  } else if (wordMatch) {
    quantity = NUMBER_WORDS[wordMatch[1].toLowerCase()] ?? null;
    matchedPhrase = wordMatch[0];
  }

  const lower = text.toLowerCase();
  let item: string | null = null;
  if (/\blaptops?\b|\bmacbooks?\b/.test(lower)) item = 'Laptop';
  else if (/\bdesktops?\b/.test(lower)) item = 'Desktop';
  else if (/\bmonitors?\b/.test(lower)) item = 'Monitor';
  else if (/\bservers?\b|\bgpu\b/.test(lower)) item = 'Server / GPU Node';
  else if (/\blicenses?\b|\bsubscriptions?\b|\bsaas\b/.test(lower)) item = 'Software License';
  else if (/\bchairs?\b/.test(lower)) item = 'Office Chair';
  else if (/\bdesks?\b|\bworkstations?\b/.test(lower)) item = 'Workstation / Desk';
  else if (/\bssds?\b/.test(lower)) item = 'SSD / Storage';
  else if (/\bspare parts?\b/.test(lower)) item = 'Spare Parts';

  return { quantity, item, matchedPhrase };
}

export function matchKnownVendor(
  text: string,
  vendors: VendorRecord[] = SEED_VENDORS
): string {
  const vendorLineMatch = text.match(/Vendor:\s*([^\n]+)/i);
  if (vendorLineMatch) return vendorLineMatch[1].trim();

  const lower = text.toLowerCase();
  for (const v of vendors) {
    const fullLower = v.name.toLowerCase();
    const shortName = v.name.split(/\s+/)[0].toLowerCase();
    if (lower.includes(fullLower) || (shortName.length >= 5 && lower.includes(shortName))) {
      return v.name;
    }
  }

  const vendorFromMatch = text.match(
    /from\s+(?:approved vendor\s+)?([A-Z][A-Za-z0-9\s.&]+?(?:Systems|Interiors|India|Labs|SaaS|Supply|Electricals|Works|Logistics|Traders|Stationers|Software|Analytics|Pvt Ltd))/
  );
  return vendorFromMatch?.[1]?.trim() || '';
}

export function detectSmartSignals(
  rawText: string,
  details: ExtractedRequestDetails,
  vendors: VendorRecord[] = SEED_VENDORS
): SmartDetectionSignals {
  const text = rawText.trim();
  const lower = text.toLowerCase();
  const keywords: DetectedKeywordChip[] = [];

  const { item, matchedPhrase: qtyPhrase } = parseQuantityAndItem(text);
  if (item) keywords.push({ text: item, kind: 'item' });
  if (qtyPhrase) keywords.push({ text: qtyPhrase, kind: 'quantity' });

  const { matchedPhrase: costPhrase } = parseMonetaryAmount(text);
  if (costPhrase) keywords.push({ text: costPhrase, kind: 'budget' });

  const dateRes = resolveRelativeDate(text);
  if (dateRes.matchedPhrase) {
    keywords.push({ text: dateRes.matchedPhrase, kind: 'date' });
  }

  const urgencyMatch = lower.match(/\b(urgent|asap|immediately|critical)\b/);
  if (urgencyMatch) {
    keywords.push({ text: urgencyMatch[1], kind: 'urgency' });
  }

  if (details.department) {
    keywords.push({ text: details.department, kind: 'department' });
  }

  const matchedVendor = matchKnownVendor(text, vendors);
  if (matchedVendor) {
    keywords.push({ text: matchedVendor, kind: 'vendor' });
  }

  const ambiguousDateNote =
    dateRes.isRelative && dateRes.matchedPhrase
      ? `Resolved "${dateRes.matchedPhrase}" to ${dateRes.date} — please confirm if needed.`
      : null;

  const missingFieldsSummary: string[] = [];
  if (!details.department) missingFieldsSummary.push('Department');
  if (!details.costCenter) missingFieldsSummary.push('Cost Center');
  if (!details.estimatedCostInr) missingFieldsSummary.push('Estimated Cost');
  if (!details.vendorName) missingFieldsSummary.push('Vendor');
  if (!details.neededByDate) missingFieldsSummary.push('Needed By Date');
  if (!details.businessJustification) missingFieldsSummary.push('Justification');

  return {
    detectedItem: item,
    keywords,
    ambiguousDateNote,
    missingFieldsSummary,
  };
}
