import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenerativeAI } from '@google/generative-ai';

// Initialize Gemini AI
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');

// Structured prompt for medical PDF analysis
const MEDICAL_PDF_ANALYSIS_PROMPT = `
Analyze this medical PDF document and provide a structured JSON response. 

Please analyze the PDF for the following medical document components:
1. Admission Records (patient registration, admission forms, patient details)
2. Discharge Summaries (discharge reports, treatment summaries, final diagnosis)
3. Lab Reports (blood tests, pathology reports, laboratory results)
4. Radiology Reports (X-rays, CT scans, MRIs, ultrasounds, imaging reports)
5. Prescriptions (medication orders, drug prescriptions)
6. Billing Documents (hospital bills, invoices, itemized bills, final bills)
7. Insurance Forms (insurance claims, TPA forms, policy details)

For each component, determine if it is:
- "present" (clearly found in the document)
- "missing" (clearly not found in the document) 
- "uncertain" (cannot be clearly determined)

Also count:
- Total pages in the PDF
- How many pages contain text content
- How many pages appear to be images/scanned content
- How many pages appear to be blank
- How many lab reports are suspected
- How many radiology reports are suspected
- How many prescriptions are suspected
- How many bills are suspected
- How many discharge summaries are suspected

Respond with ONLY valid JSON in this exact format:
{
  "pages": number,
  "textPages": number,
  "imagePages": number,
  "blankPages": number,
  "suspectedLabReports": number,
  "suspectedRadiologyReports": number,
  "suspectedPrescriptions": number,
  "suspectedBills": number,
  "suspectedDischargeSummaries": number,
  "detectedComponents": {
    "admissionRecord": "present" | "missing" | "uncertain",
    "dischargeSummary": "present" | "missing" | "uncertain",
    "labReports": "present" | "missing" | "uncertain",
    "radiologyReports": "present" | "missing" | "uncertain",
    "prescription": "present" | "missing" | "uncertain",
    "finalBill": "present" | "missing" | "uncertain",
    "itemizedBill": "present" | "missing" | "uncertain",
    "insuranceForm": "present" | "missing" | "uncertain"
  },
  "completenessScore": number,
  "warnings": string[]
}

Do not include any explanations or text outside the JSON structure. Be thorough in your analysis.
`;

export async function POST(request: NextRequest) {
  try {
    console.log('🤖 AI PDF Analysis Started');
    
    // Check if Gemini API key is configured
    if (!process.env.GEMINI_API_KEY) {
      console.error('❌ Gemini API key not configured');
      return NextResponse.json(
        { error: 'AI service not configured' },
        { status: 500 }
      );
    }

    // Parse multipart form data
    const formData = await request.formData();
    const file = formData.get('pdf') as File;
    
    if (!file) {
      console.error('❌ No PDF file provided');
      return NextResponse.json(
        { error: 'No PDF file provided' },
        { status: 400 }
      );
    }

    // Validate file type
    if (file.type !== 'application/pdf') {
      console.error('❌ Invalid file type:', file.type);
      return NextResponse.json(
        { error: 'Only PDF files are allowed' },
        { status: 400 }
      );
    }

    // Validate file size (15MB limit)
    const maxSize = 15 * 1024 * 1024; // 15MB
    if (file.size > maxSize) {
      console.error('❌ File too large:', file.size);
      return NextResponse.json(
        { error: 'File size exceeds 15MB limit' },
        { status: 400 }
      );
    }

    console.log('📄 PDF received:', {
      name: file.name,
      size: file.size,
      type: file.type
    });

    // Convert file to buffer
    const buffer = Buffer.from(await file.arrayBuffer());
    console.log('📊 PDF buffer size:', buffer.length, 'bytes');

    try {
      // Initialize Gemini model
      console.log('🤖 Initializing Gemini model...');
      const model = genAI.getGenerativeModel({
      model: "gemini-2.5-flash"   // stable, free-tier model
    });


      // Prepare file for Gemini
      const filePart = {
        inlineData: {
          data: buffer.toString('base64'),
          mimeType: 'application/pdf'
        }
      };

      console.log('🔍 Sending PDF to Gemini for analysis...');
      
      // Send PDF to Gemini with analysis prompt
      const result = await model.generateContent([
        MEDICAL_PDF_ANALYSIS_PROMPT,
        filePart
      ]);

      console.log('✅ Gemini analysis completed');

      // Extract response text
      const responseText = result.response.text();
      console.log('📝 Gemini response length:', responseText.length);

      // Parse JSON response
      let analysisResult;
      try {
        // Clean up response text (remove any markdown formatting)
        const cleanResponse = responseText.replace(/```json\n?|\n?```/g, '').trim();
        analysisResult = JSON.parse(cleanResponse);
        console.log('✅ JSON parsing successful');
      } catch (parseError) {
        console.error('❌ Failed to parse Gemini JSON response:', parseError);
        console.log('📝 Raw response:', responseText);
        return NextResponse.json(
          { error: 'Failed to parse AI response' },
          { status: 500 }
        );
      }

      // Validate response structure
      const requiredFields = [
        'pages', 'textPages', 'imagePages', 'blankPages',
        'suspectedLabReports', 'suspectedRadiologyReports', 'suspectedPrescriptions',
        'suspectedBills', 'suspectedDischargeSummaries', 'detectedComponents',
        'completenessScore', 'warnings'
      ];

      for (const field of requiredFields) {
        if (!(field in analysisResult)) {
          console.error('❌ Missing required field in AI response:', field);
          return NextResponse.json(
            { error: 'Invalid AI response structure' },
            { status: 500 }
          );
        }
      }

      console.log('✅ AI PDF Analysis Completed');
      console.log('📊 Analysis result:', analysisResult);

      return NextResponse.json({
        success: true,
        data: analysisResult,
        metadata: {
          fileName: file.name,
          fileSize: file.size,
          analyzedAt: new Date().toISOString()
        }
      });

    } catch (geminiError: any) {
      console.error('❌ Gemini API error:', geminiError);
      
      // Check for quota exceeded error
      if (geminiError.message?.includes('quota') || geminiError.status === 429) {
        const retryAfter = geminiError.details?.find((detail: any) => 
          detail?.['@type'] === 'type.googleapis.com/google.rpc.RetryInfo'
        )?.retryDelay || '60';
        
        return NextResponse.json({
          error: 'API quota exceeded. Please try again later.',
          retryAfter: retryAfter,
          suggestion: 'Consider upgrading your Gemini API plan for higher quotas.'
        }, { 
          status: 429,
          headers: {
            'Retry-After': retryAfter,
            'X-RateLimit-Limit': 'quota-exceeded'
          }
        });
      }
      
      return NextResponse.json(
        { error: 'AI analysis failed' },
        { status: 500 }
      );
    }

  } catch (error) {
    console.error('❌ AI PDF Analysis Error:', error);
    return NextResponse.json(
      { error: 'Analysis failed' },
      { status: 500 }
    );
  }
}

export async function GET() {
  return NextResponse.json(
    { error: 'Method not allowed' },
    { status: 405 }
  );
}
