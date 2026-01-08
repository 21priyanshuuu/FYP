import { GoogleGenerativeAI } from "@google/generative-ai";
import { ClaimRecord, OCRResult } from "@/lib/types/claims";

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in environment variables.");
  }
  return new GoogleGenerativeAI(apiKey);
}

// Layer 1: Raw text extraction prompt
const RAW_TEXT_EXTRACTION_PROMPT = `
Extract ALL visible text from this hospital bill image. 

Your task is to capture:
- Every line of text
- All numbers and amounts
- Hospital names, dates, patient details
- Descriptions of services/charges
- Any handwritten notes
- Headers, footers, stamps

Return the extracted text exactly as it appears, without formatting or interpretation.

IMPORTANT:
- Do NOT try to identify or categorize fields
- Do NOT structure as JSON
- Do NOT translate or interpret
- Capture everything readable, even if fragmented
- Preserve original line breaks and spacing
- Include currency symbols, commas, etc.

Output ONLY the raw extracted text.
`;

// Layer 2: Field extraction and normalization prompt
const FIELD_EXTRACTION_PROMPT = `
You are an expert in Indian hospital billing and insurance claim document interpretation.

You will receive noisy OCR-extracted text from a hospital bill. 
Your job is to identify meaningful billing and clinical fields — even when labels are missing — and convert them into a normalized JSON schema.

Read free-form text carefully. 
Infer values only when reasonably clear. 
If unsure, return null.

Return JSON ONLY in this EXACT schema:

{
 "HospitalName": string | null,
 "HospitalType": string | null,
 "PatientID": string | null,
 "PolicyID": string | null,
 "BillNumber": string | null,
 "ClaimID": string | null,
 "BillDate": string | null,
 "AdmissionDate": string | null,
 "DischargeDate": string | null,
 "LengthOfStay": number | null,
 "RoomType": string | null,
 "Package": string | null,
 "BedCharges": number | null,
 "ConsultationCharges": number | null,
 "NursingCharges": number | null,
 "OTCharges": number | null,
 "ProcedureCharges": number | null,
 "ImplantCharges": number | null,
 "PharmacyCharges": number | null,
 "LabCharges": number | null,
 "RadiologyCharges": number | null,
 "Consumables": number | null,
 "DoctorFees": number | null,
 "InvestigationCharges": number | null,
 "OtherCharges": number | null,
 "Discounts": number | null,
 "ClaimedAmount": number | null,
 "ApprovedAmount": number | null,
 "CoPay": number | null,
 "TPA": string | null,
 "Insurer": string | null,
 "Diagnosis": string | null,
 "Procedure": string | null,
 "Age": number | null,
 "DischargeStatus": string | null,
 "WhetherDead": boolean | null,
 "Currency": string | null,
 "TotalBillAmount": number | null
}

RULES:
• Never fabricate values
• If uncertain → return null
• Convert ₹ values to plain numbers (remove currency symbols, commas)
• Handle mixed case, abbreviations, spelling errors
• Do not add extra fields
• Keep a conservative approach
• Parse dates in DD/MM/YYYY, DD-MM-YYYY, or YYYY-MM-DD formats
• Extract currency symbol if visible (₹, Rs, etc.)
`;

// Layer 1: Extract raw text from image
async function extractRawText(imageBuffer: Buffer, mimeType: string): Promise<string> {
  const genAI = getGeminiClient();
  const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

  const imagePart = {
    inlineData: {
      data: imageBuffer.toString("base64"),
      mimeType,
    },
  };

  const result = await model.generateContent([RAW_TEXT_EXTRACTION_PROMPT, imagePart]);
  return result.response.text().trim();
}

// Layer 2: Extract and normalize fields from raw text
async function extractFieldsFromText(rawText: string): Promise<Partial<ClaimRecord>> {
  const genAI = getGeminiClient();
  const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

  const result = await model.generateContent(FIELD_EXTRACTION_PROMPT + "\n\nRaw OCR Text:\n" + rawText);
  const responseText = result.response.text().trim();

  // Extract JSON from response
  const jsonStart = responseText.indexOf("{");
  const jsonEnd = responseText.lastIndexOf("}");

  if (jsonStart === -1 || jsonEnd === -1 || jsonEnd <= jsonStart) {
    throw new Error("No valid JSON found in field extraction response");
  }

  const jsonString = responseText.slice(jsonStart, jsonEnd + 1);
  let parsed;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    throw new Error("Failed to parse JSON from field extraction response");
  }

  return parsed as Partial<ClaimRecord>;
}

export async function extractTextFromImage(imageBuffer: Buffer, mimeType: string): Promise<OCRResult> {
  try {
    // Layer 1: Extract raw text
    const rawText = await extractRawText(imageBuffer, mimeType);
    
    // Layer 2: Extract and normalize fields
    const extractedData = await extractFieldsFromText(rawText);
    
    // Evaluate confidence based on extraction quality
    const criticalFields = ['HospitalName', 'PatientID', 'UHID', 'BillNumber', 'BillDate', 'ClaimedAmount'];
    const missingCritical = criticalFields.filter(field => !extractedData[field as keyof ClaimRecord]);
    
    let confidence: "HIGH" | "MEDIUM" | "LOW" | "VERY_LOW" = "HIGH";
    
    if (missingCritical.length >= 5) {
      confidence = "VERY_LOW";
    } else if (missingCritical.length >= 4) {
      confidence = "LOW";
    } else if (missingCritical.length >= 2) {
      confidence = "MEDIUM";
    } else {
      confidence = "HIGH";
    }
    
    const missingFields = criticalFields.filter(field => !extractedData[field as keyof ClaimRecord]);
    
    return {
      success: true,
      confidence,
      extractedData,
      missingFields,
      lowConfidenceFields: [],
      rawText,
    };
  } catch (error) {
    return {
      success: false,
      confidence: "VERY_LOW",
      extractedData: {},
      missingFields: [],
      lowConfidenceFields: [],
      errorMessage: error instanceof Error ? error.message : "OCR processing failed",
    };
  }
}
