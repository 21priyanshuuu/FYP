import { GoogleGenerativeAI } from "@google/generative-ai";
import { AIPageReviewResult, DetectedComponents } from "@/lib/types/documentCheck";

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in environment variables.");
  }
  return new GoogleGenerativeAI(apiKey);
}

const AI_REVIEW_PROMPT = `
You are an expert medical document reviewer for Indian hospitals.

You will receive partial extracted text and limited page info. 
Your job is to help verify whether these pages appear to represent:

• discharge summary
• lab test report
• radiology scan report
• admission note
• prescription
• billing document
• general hospital paperwork
• unknown / inconclusive

Return JSON ONLY in this structure:

{
 "pageType": "one_of_above_values",
 "confidence": 0-100,
 "reasoning": "short explanation"
}

NEVER invent details.
If unsure → return pageType = "unknown".
`;

export class AIReviewHelper {
  /**
   * Use AI to review uncertain pages only
   */
  static async reviewPage(text: string, pageNumber: number): Promise<AIPageReviewResult> {
    try {
      const genAI = getGeminiClient();
      const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

      const prompt = `${AI_REVIEW_PROMPT}

Page ${pageNumber} text sample:
${text.substring(0, 1000)}${text.length > 1000 ? '...' : ''}

Page context: This is page ${pageNumber} from a multi-page medical document.`;

      const result = await model.generateContent(prompt);
      const responseText = result.response.text().trim();

      // Extract JSON from response
      const jsonStart = responseText.indexOf("{");
      const jsonEnd = responseText.lastIndexOf("}");

      if (jsonStart === -1 || jsonEnd === -1 || jsonEnd <= jsonStart) {
        throw new Error("AI returned invalid response format");
      }

      const jsonString = responseText.slice(jsonStart, jsonEnd + 1);
      let parsed;
      try {
        parsed = JSON.parse(jsonString);
      } catch {
        throw new Error("Failed to parse AI response as JSON");
      }

      // Validate response structure
      const { pageType, confidence, reasoning } = parsed;

      return {
        pageType: pageType || 'unknown',
        confidence: typeof confidence === 'number' ? Math.min(Math.max(confidence, 0), 100) : 0,
        reasoning: typeof reasoning === 'string' ? reasoning : 'No reasoning provided'
      };

    } catch (err: unknown) {
      console.error(`AI review failed for page ${pageNumber}:`, err);
      return {
        pageType: 'unknown',
        confidence: 0,
        reasoning: `AI review failed: ${err instanceof Error ? err.message : 'Unknown error'}`
      };
    }
  }

  /**
   * Check if AI review is needed based on analysis results
   */
  static shouldUseAIReview(analysisResult: { detectedComponents?: DetectedComponents; textPages?: number; pages?: number }): boolean {
    // Use AI only when:
    // 1. OCR confidence is low (many uncertain classifications)
    // 2. Component classification is uncertain
    // 3. Page type detection is unclear
    
    const uncertainComponents = Object.entries(analysisResult.detectedComponents || {})
      .filter(([, status]) => status === 'uncertain')
      .length;

    const lowTextQuality = (analysisResult.textPages || 0) < (analysisResult.pages || 0) * 0.5;
    
    return uncertainComponents > 2 || lowTextQuality;
  }

  /**
   * Batch review multiple pages efficiently
   */
  static async reviewMultiplePages(pages: { pageNumber: number; hasText: boolean; textContent?: string; suspectedType?: string }[], maxPages: number = 3): Promise<AIPageReviewResult[]> {
    const results: AIPageReviewResult[] = [];
    
    // Review only the most uncertain pages up to the limit
    for (let i = 0; i < Math.min(pages.length, maxPages); i++) {
      const page = pages[i];
      if (page.hasText && page.suspectedType === 'unknown') {
        const review = await this.reviewPage(page.textContent || '', page.pageNumber);
        results.push(review);
        
        // Add delay to avoid rate limiting
        if (i < Math.min(pages.length, maxPages) - 1) {
          await new Promise(resolve => setTimeout(resolve, 1000)); // 1 second delay
        }
      }
    }
    
    return results;
  }
}
