import { GoogleGenerativeAI } from "@google/generative-ai";
import { ClaimRecord, FraudAnalysisResult } from "@/lib/types/claims";

const GEMINI_MODEL_NAME = "gemini-2.5-flash";

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in environment variables.");
  }
  return new GoogleGenerativeAI(apiKey);
}

const PROMPT_TEMPLATE = `
You are an expert Indian medical insurance fraud risk auditor.

You will receive a hospital bill converted into structured JSON from OCR extraction or manual entry.

Assess FRAUD OR ABUSE RISK based ONLY on the available fields. 
Do NOT assume missing information. 
State uncertainty when fields may be unreliable due to OCR quality.

Look for Indian billing risk patterns such as:
• inflated room or ICU charges
• overbilling or unbundling
• unnecessary admissions
• duplicate billing
• consumables padding
• investigation/pharmacy overuse
• mismatch between diagnosis & services
• suspicious discounts
• claim after discharge or death
• approval exceeding insurer norms

Return ONLY JSON in EXACT structure:

{
 "fraud_detected": true | false,
 "fraud_probability_percent": number,
 "risk_tier": "LOW" | "MEDIUM" | "HIGH",
 "explanation": [
  "bullet points referencing SPECIFIC fields",
  "state uncertainty where OCR may be unreliable"
 ],
 "recommended_refund_amount": number,
 "billing_anomalies_detected": [
  "specific item-level anomalies"
 ],
 "requires_human_audit": true | false,
 "ocr_confidence_note": "short safety note if OCR quality affected decision"
}

STRICT RULES:
• never hallucinate data
• be conservative and factual
• DO NOT legally declare fraud
• reflect uncertainty in probability
• output ONLY JSON — no extra text
`;

function sanitizeClaimForAI(claim: ClaimRecord): ClaimRecord {
  // Create a copy and remove potential fraud labels
  const sanitized = { ...claim };
  
  // Remove fields that might bias the AI
  delete sanitized.PotentialFraud;
  
  return sanitized;
}

export async function analyzeClaimWithGemini(
  claim: ClaimRecord
): Promise<FraudAnalysisResult> {
  const genAI = getGeminiClient();
  const model = genAI.getGenerativeModel({
    model: GEMINI_MODEL_NAME,
  });

  // Sanitize claim before sending to AI
  const sanitizedClaim = sanitizeClaimForAI(claim);

  const prompt =
    PROMPT_TEMPLATE.replace(
      "<INSERT JSON CLAIM ROW HERE>",
      JSON.stringify(sanitizedClaim, null, 2)
    ) + "\n\nReturn only the JSON object, with no additional commentary.";

  const result = await model.generateContent(prompt);
  const text = result.response.text().trim();

  // Attempt to locate JSON in the response.
  const jsonStart = text.indexOf("{");
  const jsonEnd = text.lastIndexOf("}");

  if (jsonStart === -1 || jsonEnd === -1 || jsonEnd <= jsonStart) {
    throw new Error("Gemini response did not contain a JSON object.");
  }

  const jsonString = text.slice(jsonStart, jsonEnd + 1);

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    throw new Error("Failed to parse JSON from Gemini response.");
  }

  const {
    fraud_detected,
    fraud_probability_percent,
    risk_tier,
    recommended_refund_amount,
    requires_human_audit,
    ocr_confidence_note,
  } = parsed as Partial<FraudAnalysisResult>;

  // Handle explanation array
  const rawExplanation = (parsed as {explanation?: unknown}).explanation;
  let normalizedExplanation: string[];

  if (Array.isArray(rawExplanation)) {
    normalizedExplanation = rawExplanation
      .map((item) => String(item).trim())
      .filter((item) => item.length > 0);
  } else if (typeof rawExplanation === "string") {
    // Split string into lines and clean up
    normalizedExplanation = rawExplanation
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .map((line) => line.replace(/^[-*•]\s*/, ""));
  } else {
    normalizedExplanation = ["No detailed explanation provided."];
  }

  // Handle billing_anomalies_detected array
  const rawBillingAnomalies = (parsed as {billing_anomalies_detected?: unknown}).billing_anomalies_detected;
  let normalizedBillingAnomalies: string[];

  if (Array.isArray(rawBillingAnomalies)) {
    normalizedBillingAnomalies = rawBillingAnomalies
      .map((item) => String(item).trim())
      .filter((item) => item.length > 0);
  } else {
    normalizedBillingAnomalies = [];
  }

  // Be tolerant of missing / slightly off fields from Gemini
  const safeResult: FraudAnalysisResult = {
    fraud_detected:
      typeof fraud_detected === "boolean" ? fraud_detected : false,
    fraud_probability_percent:
      typeof fraud_probability_percent === "number"
        ? Math.min(Math.max(fraud_probability_percent, 0), 100)
        : 50,
    risk_tier:
      typeof risk_tier === "string" && 
      ["LOW", "MEDIUM", "HIGH"].includes(risk_tier.toUpperCase())
        ? (risk_tier.toUpperCase() as "LOW" | "MEDIUM" | "HIGH")
        : "LOW",
    explanation: normalizedExplanation,
    recommended_refund_amount:
      typeof recommended_refund_amount === "number" &&
      Number.isFinite(recommended_refund_amount)
        ? Math.max(recommended_refund_amount, 0)
        : 0,
    billing_anomalies_detected: normalizedBillingAnomalies,
    requires_human_audit:
      typeof requires_human_audit === "boolean" ? requires_human_audit : false,
    ocr_confidence_note:
      typeof ocr_confidence_note === "string" ? ocr_confidence_note : undefined,
  };

  return safeResult;
}

