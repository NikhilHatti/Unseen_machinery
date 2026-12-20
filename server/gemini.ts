import { GoogleGenAI } from '@google/genai';
import type { ExtractedRequestDetails, RequestCategory, RequestPriority } from '../src/shared/types';

const VALID_CATEGORIES: RequestCategory[] = [
  'procurement',
  'workspace_capacity',
  'software_saas',
  'security_audit',
  'hardware_it',
];

const VALID_PRIORITIES: RequestPriority[] = ['critical', 'high', 'normal', 'low'];

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new Error('GEMINI_API_KEY is not configured in server environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'flowledger-server' } },
  });
}

function coerceString(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val.trim() : fallback;
}

function coerceNullableNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) return val;
  if (typeof val === 'string') {
    const cleaned = val.replace(/[₹,\s]/g, '');
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return null;
}

export async function extractRequestWithGemini(rawText: string): Promise<ExtractedRequestDetails> {
  const ai = getGeminiClient();

  const schema = {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Short descriptive request title (max 80 chars).' },
      category: {
        type: 'string',
        enum: VALID_CATEGORIES,
        description: 'Best matching operational category.',
      },
      department: {
        type: 'string',
        description: 'Requesting department name (e.g. HR & People, Engineering, Operations, Facilities, Security). Empty string if not stated.',
      },
      requestorName: { type: 'string', description: 'Name of requestor inferred from message or email.' },
      requestorEmail: { type: 'string', description: 'Email address of requestor if stated, else empty string.' },
      estimatedCostInr: {
        type: ['number', 'null'],
        description: 'Total estimated cost in INR as a plain number, or null if not provided.',
      },
      quantity: {
        type: ['number', 'null'],
        description: 'Number of units/items/desks/seats requested, or null if omitted.',
      },
      vendorName: {
        type: 'string',
        description: 'Vendor name explicitly mentioned in the request, or empty string if missing.',
      },
      neededByDate: {
        type: 'string',
        description: 'Target date in YYYY-MM-DD format if stated, else empty string.',
      },
      priority: {
        type: 'string',
        enum: VALID_PRIORITIES,
        description: 'Detected priority level. Use "normal" when the email does not mention any priority or urgency.',
      },
      hasExplicitPriority: {
        type: 'boolean',
        description:
          'True ONLY if the email/request explicitly mentions priority, urgency (e.g., urgent, ASAP, critical, line down, immediately, routine, low priority), or an urgent deadline; false if no priority or urgency is mentioned.',
      },
      prioritySignal: {
        type: 'string',
        description:
          'The exact phrase or cue from the email indicating priority (e.g. "Urgent, the line is down"), or "No priority mentioned in email (defaulted to Normal)" if none.',
      },
      urgencyReason: {
        type: 'string',
        description: 'Business impact reason for critical/urgent priority if provided, else empty string.',
      },
      businessJustification: {
        type: 'string',
        description: 'Concise rationale explaining why the request is needed, or empty string if missing.',
      },
      costCenter: {
        type: 'string',
        description: 'Cost center code (e.g. CC-HR-2026-Q1) if stated, else empty string.',
      },
      includesSensitiveData: {
        type: 'boolean',
        description: 'True only if the request touches customer PII, production auth/credentials, payroll, or external security audits.',
      },
      headcountImpact: {
        type: ['number', 'null'],
        description: 'Number of employees or interns affected if mentioned, else null.',
      },
      confidenceNote: {
        type: 'string',
        description: 'One concise sentence explaining what details were clearly found vs missing.',
      },
    },
    required: [
      'title',
      'category',
      'department',
      'requestorName',
      'requestorEmail',
      'estimatedCostInr',
      'quantity',
      'vendorName',
      'neededByDate',
      'priority',
      'hasExplicitPriority',
      'prioritySignal',
      'urgencyReason',
      'businessJustification',
      'costCenter',
      'includesSensitiveData',
      'headcountImpact',
      'confidenceNote',
    ],
  };

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction:
      'You are an enterprise operations workflow intake extractor. Extract ONLY facts explicitly present in the incoming request text. Never invent or guess missing fields like cost, vendor, cost center, quantity, or target dates — return null or an empty string when omitted. For priority: detect whether the email actually specifies a priority or urgency (set hasExplicitPriority=true and quote the signal in prioritySignal); if no priority or urgency is stated, set hasExplicitPriority=false, priority="normal", and prioritySignal="No priority mentioned in email (defaulted to Normal)".',
    input: rawText,
    generation_config: { thinking_level: 'low' },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema,
    },
    store: false,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('Gemini returned an empty extraction response.');
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error('Failed to parse structured JSON returned by Gemini.');
  }

  const categoryCandidate = coerceString(parsed.category) as RequestCategory;
  const priorityCandidate = coerceString(parsed.priority) as RequestPriority;

  return {
    title: coerceString(parsed.title, 'Untitled Workflow Request').slice(0, 120),
    category: VALID_CATEGORIES.includes(categoryCandidate) ? categoryCandidate : 'procurement',
    department: coerceString(parsed.department),
    requestorName: coerceString(parsed.requestorName, 'Unknown Requestor'),
    requestorEmail: coerceString(parsed.requestorEmail),
    estimatedCostInr: coerceNullableNumber(parsed.estimatedCostInr),
    quantity: coerceNullableNumber(parsed.quantity),
    vendorName: coerceString(parsed.vendorName),
    neededByDate: /^\d{4}-\d{2}-\d{2}$/.test(coerceString(parsed.neededByDate))
      ? coerceString(parsed.neededByDate)
      : '',
    priority: VALID_PRIORITIES.includes(priorityCandidate) ? priorityCandidate : 'normal',
    hasExplicitPriority: Boolean(parsed.hasExplicitPriority),
    prioritySignal: coerceString(
      parsed.prioritySignal,
      parsed.hasExplicitPriority
        ? 'Priority signal detected in email.'
        : 'No priority mentioned in email (defaulted to Normal).'
    ),
    urgencyReason: coerceString(parsed.urgencyReason),
    businessJustification: coerceString(parsed.businessJustification),
    costCenter: coerceString(parsed.costCenter).toUpperCase(),
    includesSensitiveData: Boolean(parsed.includesSensitiveData),
    headcountImpact: coerceNullableNumber(parsed.headcountImpact),
    confidenceNote: coerceString(parsed.confidenceNote, 'Extracted via Gemini structured schema.'),
  };
}
