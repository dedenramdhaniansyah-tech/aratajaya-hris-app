export interface ShiftWindow {
  code: string;
  checkInSenJum: string; // "HH:mm"
  checkInSabtu: string;  // "HH:mm"
  defaultDurationHours: number;
  checkOutSenJum?: string; // opsional kalau mau dikunci jam pasti
  checkOutSabtu?: string;
  isOvernight?: boolean;
}

export const SHIFT_WINDOWS: Record<string, ShiftWindow> = {
  REGULAR: {
    code: "REGULAR",
    checkInSenJum: "08:00",
    checkInSabtu: "08:00",
    defaultDurationHours: 8,
  },
  SATPAM_PAGI: {
    code: "SATPAM_PAGI",
    checkInSenJum: "07:00",
    checkInSabtu: "07:00",
    defaultDurationHours: 12,
    checkOutSenJum: "19:00",
    checkOutSabtu: "19:00",
  },
  SATPAM_MALAM: {
    code: "SATPAM_MALAM",
    checkInSenJum: "19:00",
    checkInSabtu: "19:00",
    defaultDurationHours: 12,
    checkOutSenJum: "07:00",
    checkOutSabtu: "07:00",
    isOvernight: true,
  },
};

function addHoursToTime(hhmm: string, hours: number): string {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr ?? 0);
  if (Number.isNaN(h) || Number.isNaN(m)) return "17:00";

  const totalMinutes = (h * 60 + Math.round(hours * 60) + m) % (24 * 60);
  const normMinutes = (totalMinutes + 24 * 60) % (24 * 60);
  const outH = String(Math.floor(normMinutes / 60)).padStart(2, "0");
  const outM = String(normMinutes % 60).padStart(2, "0");
  return `${outH}:${outM}`;
}

export function resolveCheckOutTime(params: {
  dayOfWeek: number; // 0=Min, 1=Sen ... 6=Sab
  polaShift?: string | null;
  jamMasukSenJum?: string | null;
  jamMasukSabtu?: string | null;
  overrideCheckOut?: string | null;
}): { checkOut: string; isOvernight: boolean; source: "override" | "preset" | "computed" } {
  if (params.overrideCheckOut) {
    return { checkOut: params.overrideCheckOut, isOvernight: false, source: "override" };
  }

  const key = (params.polaShift || "REGULAR").trim().toUpperCase().replace(/\s+/g, "_");
  const preset = SHIFT_WINDOWS[key];
  const isSaturday = params.dayOfWeek === 6;

  if (preset) {
    const fixed = isSaturday ? preset.checkOutSabtu : preset.checkOutSenJum;
    if (fixed) {
      return {
        checkOut: fixed,
        isOvernight: Boolean(preset.isOvernight),
        source: "preset",
      };
    }
    const baseIn = (isSaturday ? params.jamMasukSabtu : params.jamMasukSenJum) || preset.checkInSenJum;
    return {
      checkOut: addHoursToTime(baseIn, preset.defaultDurationHours),
      isOvernight: Boolean(preset.isOvernight),
      source: "computed",
    };
  }

  const baseIn = (isSaturday ? params.jamMasukSabtu : params.jamMasukSenJum) || "08:00";
  return {
    checkOut: addHoursToTime(baseIn, 8),
    isOvernight: false,
    source: "computed",
  };
}
