export type ApprovalLevel = "L1" | "L2" | "L3" | "L4" | "L5" | "L6" | "L7";

export interface ApprovalStep {
  level: ApprovalLevel;
  label: string;
  approver: string;
  nik?: string;
}

export interface RawApprovalFields {
  l1?: string | null;
  l2?: string | null;
  l3?: string | null;
  l4?: string | null;
  l5?: string | null;
  l6?: string | null; // CFO terpusat lintas PT
  l7?: string | null; // CEO
}

const LEVEL_META: Array<{
  key: keyof RawApprovalFields;
  level: ApprovalLevel;
  label: string;
  fallback?: string;
}> = [
  { key: "l1", level: "L1", label: "FL / SPV Admin" },
  { key: "l2", level: "L2", label: "ASM" },
  { key: "l3", level: "L3", label: "SM" },
  { key: "l4", level: "L4", label: "Head HRD" },
  { key: "l5", level: "L5", label: "GM", fallback: "GM" },
  { key: "l6", level: "L6", label: "CFO", fallback: "CFO" },
  { key: "l7", level: "L7", label: "CEO", fallback: "CEO" },
];

function cleanApprover(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  if (!trimmed || ["-", "na", "n/a", "null", "undefined"].includes(trimmed.toLowerCase())) {
    return null;
  }
  return trimmed;
}

function extractNik(approver: string): string | undefined {
  const match = approver.match(/\(?\s*(\d{3,})\s*\)?$/);
  return match ? match[1] : undefined;
}

export function buildApprovalChain(fields: RawApprovalFields): ApprovalStep[] {
  const steps: ApprovalStep[] = [];

  for (const meta of LEVEL_META) {
    const value = cleanApprover(fields[meta.key]) ?? meta.fallback ?? null;
    if (!value) continue; // skip level kosong agar tidak macet

    steps.push({
      level: meta.level,
      label: meta.label,
      approver: value,
      nik: extractNik(value),
    });
  }

  return steps;
}

export function getNextPendingStep(
  chain: ApprovalStep[],
  approvedLevels: Set<ApprovalLevel>
): ApprovalStep | null {
  return chain.find((step) => !approvedLevels.has(step.level)) ?? null;
}

export function formatApprovalSummary(chain: ApprovalStep[]): string {
  if (chain.length === 0) return "-";
  return chain.map((s) => `${s.level}:${s.approver}`).join(" -> ");
}
