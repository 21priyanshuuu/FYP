import { ClaimRecord } from "@/lib/types/claims";

/**
 * Small CSV parser tailored to the claims use-case.
 * Expects a header row and at least one data row.
 * Returns one ClaimRecord per data row.
 */
export async function parseClaimsCsv(
  file: File
): Promise<ClaimRecord[]> {
  const text = await file.text();
  const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);

  if (lines.length < 2) {
    throw new Error("CSV must contain a header row and at least one data row.");
  }

  const headers = lines[0].split(",").map((h) => h.trim());

  // Convert to ClaimRecord with basic numeric coercion where appropriate.
  const numericFields = new Set([
    "InscClaimAmtReimbursed",
    "DeductibleAmtPaid",
    "AdmitForDays",
    "IPAnnualReimbursementAmt",
    "IPAnnualDeductibleAmt",
    "OPAnnualReimbursementAmt",
    "OPAnnualDeductibleAmt",
    "Age",
  ]);

  const binaryFields = new Set([
    "PotentialFraud",
    "ChronicCond_Alzheimer",
    "ChronicCond_Heartfailure",
    "ChronicCond_KidneyDisease",
    "ChronicCond_Cancer",
    "ChronicCond_ObstrPulmonary",
    "ChronicCond_Depression",
    "ChronicCond_Diabetes",
    "ChronicCond_IschemicHeart",
    "ChronicCond_Osteoporasis",
    "ChronicCond_rheumatoidarthritis",
    "ChronicCond_stroke",
    "WhetherDead",
  ]);

  const records: ClaimRecord[] = [];

  for (let i = 1; i < lines.length; i += 1) {
    const row = lines[i].split(",");
    if (row.every((cell) => cell.trim().length === 0)) continue;

    const raw: Record<string, string> = {};
    headers.forEach((header, index) => {
      raw[header] = (row[index] ?? "").trim();
    });

    const claim: ClaimRecord = {
      Provider: raw["Provider"] ?? "",
    };

    for (const [key, value] of Object.entries(raw)) {
      if (key === "Provider") continue;
      if (numericFields.has(key)) {
        const num = Number(value);
        if (!Number.isNaN(num)) {
          (claim as Record<string, unknown>)[key] = num;
        }
      } else if (binaryFields.has(key)) {
        const num = Number(value);
        if (num === 0 || num === 1) {
          (claim as Record<string, unknown>)[key] = num;
        }
      } else if (value !== "") {
        (claim as Record<string, unknown>)[key] = value;
      }
    }

    // Do not hard-fail if Provider is missing; allow partial rows.
    records.push(claim);
  }

  return records;
}

