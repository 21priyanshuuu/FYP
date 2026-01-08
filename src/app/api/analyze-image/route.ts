import { NextRequest, NextResponse } from "next/server";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { ClaimRecord, FraudAnalysisResult } from "@/lib/types/claims";
import { apiRateLimiter } from "@/lib/rateLimiting/rateLimiter";

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in environment variables.");
  }
  return new GoogleGenerativeAI(apiKey);
}

const IMAGE_FRAUD_PROMPT = `
You are an expert Indian medical insurance fraud risk auditor.

You will receive a hospital bill image directly. Your job is to:

1. EXTRACT billing and clinical information from the image
2. ASSESS fraud or abuse risk based on visible content
3. NORMALIZE the data into structured JSON
4. PROVIDE fraud analysis with confidence assessment

Extract and analyze:
• Hospital name and details
• Patient information (ID, age, etc.)
• Billing amounts and charges
• Dates of service/admission/discharge
• Diagnosis and procedure information
• Insurance details (TPA, insurer, policy)
• Room type, length of stay
• Package details and consumables
• Any handwritten notes or modifications

Look for Indian billing fraud patterns:
• Inflated room or ICU charges
• Overbilling for procedures/services
• Unnecessary admissions or investigations
• Duplicate billing or phantom charges
• Consumable padding or overcharging
• Investigation/pharmacy overuse
• Mismatch between diagnosis and billed services
• Suspicious discounts or write-offs
• Claims after patient death
• Package unbundling when applicable
• Approval amounts exceeding insurer norms

Return ONLY JSON in this EXACT structure:

{
 "extractedData": {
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
 },
 "fraud_detected": true | false,
 "fraud_probability_percent": number,
 "risk_tier": "LOW" | "MEDIUM" | "HIGH",
 "explanation": [
  "bullet points referencing SPECIFIC visible elements",
  "state uncertainty when image quality affects analysis"
 ],
 "recommended_refund_amount": number,
 "billing_anomalies_detected": [
  "specific item-level anomalies detected in image"
 ],
 "requires_human_audit": true | false,
 "ocr_confidence_note": "direct image analysis - no intermediate OCR step"
}

STRICT RULES:
• Extract ONLY what is clearly visible in the image
• Never hallucinate values that aren't visible
• Be conservative with uncertain or missing information
• Convert Indian currency (₹, Rs) to plain numbers
• Handle various date formats naturally found in images
• If image quality is poor, clearly state limitations
• DO NOT legally declare fraud — only risk assessment
• Output ONLY JSON — no extra text
`;

interface ImageAnalysisResult {
  success: boolean;
  extractedData?: Partial<ClaimRecord>;
  result?: FraudAnalysisResult;
  errorMessage?: string;
}

export async function POST(request: NextRequest) {
  try {
    // Apply rate limiting
    const clientIdentifier = request.headers.get('x-forwarded-for') || 
                       request.headers.get('x-real-ip') || 
                       'unknown-client';
    const rateLimitResult = apiRateLimiter.isAllowed(clientIdentifier);
    
    if (!rateLimitResult.allowed) {
      return NextResponse.json({
        success: false,
        errorMessage: `Rate limit exceeded. Try again in ${rateLimitResult.resetTime} seconds.`
      }, { 
        status: 429,
        headers: {
          'X-RateLimit-Limit': String(10),
          'X-RateLimit-Remaining': String(rateLimitResult.remaining || 0),
          'X-RateLimit-Reset': String(rateLimitResult.resetTime || 0)
        }
      });
    }

    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json({
        success: false,
        errorMessage: "No file provided"
      }, { status: 400 });
    }

    // Validate file size (10MB limit)
    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json({
        success: false,
        errorMessage: `File size ${(file.size / 1024 / 1024).toFixed(2)}MB exceeds maximum allowed size of 10MB`
      }, { status: 400 });
    }

    // Validate file type (only allow images for direct analysis)
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png'];
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json({
        success: false,
        errorMessage: `Invalid file type: ${file.type}. Only JPG and PNG images are allowed for direct analysis.`
      }, { status: 400 });
    }

    // Convert file to buffer
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Perform direct image analysis with Gemini
    let genAI;
    try {
      genAI = getGeminiClient();
    } catch (error) {
      console.error("Failed to initialize Gemini client:", error);
      return NextResponse.json({
        success: false,
        errorMessage: "AI service configuration error. Please contact support."
      }, { status: 500 });
    }

    const model = genAI.getGenerativeModel({
      model: "gemini-2.5-flash"   // stable, free-tier model
    });

    const imagePart = {
      inlineData: {
        data: buffer.toString("base64"),
        mimeType: file.type,
      },
    };

    const result = await model.generateContent([IMAGE_FRAUD_PROMPT, imagePart]);
    const responseText = result.response.text().trim();

    // Extract JSON from response
    const jsonStart = responseText.indexOf("{");
    const jsonEnd = responseText.lastIndexOf("}");

    if (jsonStart === -1 || jsonEnd === -1 || jsonEnd <= jsonStart) {
      return NextResponse.json({
        success: false,
        errorMessage: "AI model returned invalid response format"
      }, { status: 500 });
    }

    const jsonString = responseText.slice(jsonStart, jsonEnd + 1);
    let parsed;
    try {
      parsed = JSON.parse(jsonString);
    } catch (error: unknown) {
      return NextResponse.json({
        success: false,
        errorMessage: `Failed to parse AI response as JSON: ${error instanceof Error ? error.message : String(error)}`
      }, { status: 500 });
    }

    const { extractedData, ...fraudResult } = parsed;

    // Validate and normalize the response
    const analysisResult: ImageAnalysisResult = {
      success: true,
      extractedData: extractedData || {},
      result: fraudResult as FraudAnalysisResult,
    };

    return NextResponse.json(analysisResult);

  } catch (error) {
    console.error("Direct image analysis error:", error);
    
    return NextResponse.json({
      success: false,
      errorMessage: error instanceof Error ? error.message : "Direct image analysis failed"
    }, { status: 500 });
  }
}
