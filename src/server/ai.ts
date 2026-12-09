import { GoogleGenAI, Type } from '@google/genai';
import { rupeesToPaise } from '../shared/money.ts';
import type { AiAssistResponse, AiAssistSuggestedItem, AiTone } from '../shared/types.ts';

interface AssistRequest {
  summary: string;
  clientName?: string;
  tone?: AiTone;
}

interface RawAiPayload {
  lineItems?: Array<{
    description?: string;
    quantity?: number;
    unitPriceRupees?: number;
  }>;
  paymentNotes?: {
    polite?: string;
    concise?: string;
    warm?: string;
  };
}

function buildFallbackNotes(clientName?: string): Record<AiTone, string> {
  const recipient = clientName?.trim();
  const politePrefix = recipient ? `Thank you for your business, ${recipient}.` : 'Thank you for your business.';
  const warmPrefix = recipient
    ? `Loved collaborating with you on this project, ${recipient}!`
    : 'Loved collaborating with you on this project!';

  return {
    polite: `${politePrefix} Kindly settle this invoice within 7 days via UPI or bank transfer. Please let me know if any clarification is needed.`,
    concise: 'Payment due within 7 days via UPI or NEFT. Thank you.',
    warm: `${warmPrefix} Whenever convenient over the next 7 days, you can settle via UPI or bank transfer. Looking forward to working together again!`,
  };
}

function buildMockFallback(summary: string, clientName?: string, tone: AiTone = 'polite'): AiAssistResponse {
  const lower = summary.toLowerCase();
  const items: AiAssistSuggestedItem[] = [];

  if (/(web|site|landing|react|app|ui|ux|figma|frontend|dashboard)/.test(lower)) {
    items.push(
      { description: 'UI/UX Wireframes & Interface Design (Figma)', quantity: 1, unit_price_paise: 650000 },
      { description: 'Responsive Frontend Implementation & QA Testing', quantity: 1, unit_price_paise: 950000 },
    );
  } else if (/(poster|logo|brand|graphic|social|reel|video|edit|thumbnail)/.test(lower)) {
    items.push(
      { description: 'Visual Concepting & Brand Layout Design', quantity: 1, unit_price_paise: 350000 },
      { description: 'Final Print & Social Media Export Deliverables', quantity: 3, unit_price_paise: 120000 },
    );
  } else if (/(tutor|workshop|mentoring|session|content|article|blog|copy)/.test(lower)) {
    items.push(
      { description: 'Structured Session / Content Preparation & Research', quantity: 1, unit_price_paise: 250000 },
      { description: 'Live Delivery / Written Deliverable Units', quantity: 4, unit_price_paise: 100000 },
    );
  } else {
    items.push(
      { description: `Freelance Project Discovery & Setup (${summary.slice(0, 48).trim()})`, quantity: 1, unit_price_paise: 300000 },
      { description: 'Core Deliverable Execution & Revisions', quantity: 2, unit_price_paise: 250000 },
    );
  }

  const paymentNotesByTone = buildFallbackNotes(clientName);

  return {
    mode: 'mock-fallback',
    modeLabel: 'Demo Fallback (No GEMINI_API_KEY configured)',
    tone,
    lineItems: items,
    paymentNote: paymentNotesByTone[tone],
    paymentNotesByTone,
  };
}

export async function generateInvoiceAssist(req: AssistRequest): Promise<AiAssistResponse> {
  const summary = req.summary.trim();
  const tone: AiTone = req.tone === 'concise' || req.tone === 'warm' ? req.tone : 'polite';
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const hasLiveKey = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');

  if (!hasLiveKey) {
    return buildMockFallback(summary, req.clientName, tone);
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const clientContext = req.clientName?.trim() ? `Client name: ${req.clientName.trim()}.` : '';

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: [
      `Convert this student freelancer / small service provider job summary into:`,
      `1) 2 to 4 clear, itemized invoice line items priced realistically in Indian Rupees (INR).`,
      `2) Three genuinely distinct invoice payment notes—one for each tone ("polite", "concise", "warm")—strictly following these style rules:`,
      `- polite: Courteous, formal, and respectful phrasing in 2 sentences (e.g., "Thank you for your business. Kindly settle within 7 days via UPI or bank transfer.").`,
      `- concise: Short, direct, single-sentence billing instruction with zero fluff or filler (max 15 words, e.g., "Payment due within 7 days via UPI or NEFT. Thank you.").`,
      `- warm: Friendly, appreciative, relationship-focused wording in 2 conversational sentences (e.g., "Loved collaborating with you on this project! Whenever convenient over the next 7 days, you can settle via UPI or bank transfer.").`,
      `Primary requested tone: ${tone}.`,
      clientContext,
      `Job summary: "${summary}"`,
      `Do NOT give tax, GST, legal, or compliance advice in any payment note.`,
    ]
      .filter(Boolean)
      .join('\n'),
    config: {
      systemInstruction:
        'You assist student freelancers and small service studios in India by turning short plain-text work summaries into clean invoice line items (in INR) and three distinctly styled payment notes (polite, concise, warm). Never blend the tones—each tone must read clearly different in formality and length.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          lineItems: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                description: {
                  type: Type.STRING,
                  description: 'Clear professional deliverable description (max 90 chars).',
                },
                quantity: {
                  type: Type.INTEGER,
                  description: 'Positive integer quantity (1 to 20).',
                },
                unitPriceRupees: {
                  type: Type.NUMBER,
                  description: 'Unit price in Indian Rupees (INR), positive number.',
                },
              },
              required: ['description', 'quantity', 'unitPriceRupees'],
            },
          },
          paymentNotes: {
            type: Type.OBJECT,
            properties: {
              polite: {
                type: Type.STRING,
                description: 'Courteous, formal, respectful payment note (2 sentences).',
              },
              concise: {
                type: Type.STRING,
                description: 'Short, direct, single-sentence billing instruction with zero fluff (<= 15 words).',
              },
              warm: {
                type: Type.STRING,
                description: 'Friendly, appreciative, relationship-focused payment note (2 sentences).',
              },
            },
            required: ['polite', 'concise', 'warm'],
          },
        },
        required: ['lineItems', 'paymentNotes'],
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText) as RawAiPayload;

  const lineItems: AiAssistSuggestedItem[] = (parsed.lineItems ?? [])
    .map((item) => {
      const desc = typeof item.description === 'string' ? item.description.trim() : '';
      const qty = Number.isFinite(item.quantity) ? Math.max(1, Math.round(item.quantity!)) : 1;
      const paise = rupeesToPaise(item.unitPriceRupees ?? 0);
      if (!desc || !paise || paise <= 0) return null;
      return {
        description: desc.slice(0, 240),
        quantity: qty,
        unit_price_paise: paise,
      };
    })
    .filter((x): x is AiAssistSuggestedItem => x !== null);

  if (lineItems.length === 0) {
    throw new Error('Gemini returned no valid line items. Please refine your job summary and try again.');
  }

  const fallbackNotes = buildFallbackNotes(req.clientName);
  const paymentNotesByTone: Record<AiTone, string> = {
    polite: parsed.paymentNotes?.polite?.trim() || fallbackNotes.polite,
    concise: parsed.paymentNotes?.concise?.trim() || fallbackNotes.concise,
    warm: parsed.paymentNotes?.warm?.trim() || fallbackNotes.warm,
  };

  return {
    mode: 'live-gemini',
    modeLabel: 'Live Gemini API (gemini-4-hydrogen)',
    model: 'gemini-4-hydrogen',
    tone,
    lineItems,
    paymentNote: paymentNotesByTone[tone],
    paymentNotesByTone,
  };
}
