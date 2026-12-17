import { jsPDF } from 'jspdf';
import { PayrollItem } from '../types/hris';
import { formatRupiah } from './formatters';

function getEntityUnitText(slip: PayrollItem, compact = false): string {
  if (slip.companyId === 'AOZORA') {
    if (compact) {
      return slip.channel === 'MT' ? 'Aozora (MT)' : 'Aozora (Luck Milk)';
    }
    return slip.channel === 'MT'
      ? 'PT Aozora (Bisnis MT)'
      : 'PT Aozora (Bisnis Luck Milk)';
  }
  return slip.companyId;
}

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1)}...`;
}

function drawDashedRect(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  strokeRgb: [number, number, number] = [148, 163, 184]
) {
  doc.setDrawColor(...strokeRgb);
  doc.setLineWidth(0.35);
  doc.setLineDashPattern([2, 1.5], 0);
  doc.rect(x, y, w, h);
  doc.setLineDashPattern([], 0);
}

function drawPageHeader(
  doc: jsPDF,
  titleRight: string,
  pageNum: number,
  totalPages: number,
  payrollPeriod: string
) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(11, 31, 58);
  doc.text(`ARATAJAYA GRUP - ${titleRight}`, 9, 9.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Hal ${pageNum}/${totalPages} | Periode ${payrollPeriod} | Bayar Tgl 6 | Asia/Jakarta | SIMULASI`,
    201,
    9.5,
    { align: 'right' }
  );

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.line(9, 11.8, 201, 11.8);
}

function drawCutLineHorizontal(doc: jsPDF, y: number, label: string) {
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.35);
  doc.setLineDashPattern([2.5, 2], 0);
  doc.line(9, y, 201, y);
  doc.setLineDashPattern([], 0);

  const badgeW = 68;
  doc.setFillColor(255, 255, 255);
  doc.rect(105 - badgeW / 2, y - 2.3, badgeW, 4.6, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(100, 116, 139);
  doc.text(label, 105, y + 0.8, { align: 'center' });
}

function drawCutLineVertical(doc: jsPDF, x: number, yStart: number, yEnd: number) {
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.35);
  doc.setLineDashPattern([2.5, 2], 0);
  doc.line(x, yStart, x, yEnd);
  doc.setLineDashPattern([], 0);
}

function drawTwoPerA4SlipCard(
  doc: jsPDF,
  slip: PayrollItem,
  x: number,
  y: number,
  slipOrderOnPage: number
) {
  const cardW = 192;
  const cardH = 131;

  // White card background + crisp dashed cut border
  doc.setFillColor(255, 255, 255);
  doc.rect(x, y, cardW, cardH, 'F');
  drawDashedRect(doc, x, y, cardW, cardH);

  // Navy header bar
  doc.setFillColor(11, 31, 58);
  doc.rect(x + 2, y + 2, cardW - 4, 16.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(212, 175, 55);
  doc.text('SLIP GAJI RESMI (SIMULASI) · OTORISASI CETAK CFO', x + 5, y + 6.4);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text(truncateText(slip.employeeName, 44), x + 5, y + 11.4);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(203, 213, 225);
  doc.text(
    truncateText(
      `${slip.nip} · ${slip.position} · ${getEntityUnitText(slip)}`,
      74
    ),
    x + 5,
    y + 15.8
  );

  // Right metadata inside header bar
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.3);
  doc.setTextColor(255, 255, 255);
  doc.text(slip.periodLabel, x + cardW - 5, y + 7.2, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.9);
  doc.setTextColor(212, 175, 55);
  doc.text(`Bayar: ${slip.paydayDate}`, x + cardW - 5, y + 11.5, { align: 'right' });

  doc.setTextColor(203, 213, 225);
  doc.text('Zona Waktu: Asia/Jakarta (WIB)', x + cardW - 5, y + 15.8, {
    align: 'right',
  });

  // Two balanced columns: A. PENDAPATAN & B. POTONGAN
  const colTopY = y + 21;
  const colH = 88.5;
  const leftX = x + 3;
  const colW = 91.5;
  const rightX = x + cardW - 3 - colW;

  // Column boxes
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.25);
  doc.rect(leftX, colTopY, colW, colH, 'FD');
  doc.rect(rightX, colTopY, colW, colH, 'FD');

  // --- LEFT COLUMN: A. PENDAPATAN ---
  let cy = colTopY + 4.8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(11, 31, 58);
  doc.text('A. PENDAPATAN', leftX + 3, cy);
  doc.setFontSize(6.4);
  doc.setTextColor(146, 64, 14);
  doc.text('[Tarif DB*]', leftX + colW - 3, cy, { align: 'right' });

  cy += 2;
  doc.setDrawColor(226, 232, 240);
  doc.line(leftX + 3, cy, leftX + colW - 3, cy);

  cy += 4.2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.4);
  doc.setTextColor(100, 116, 139);
  doc.text('1. Pendapatan Otomatis (Database)', leftX + 3, cy);

  const hasReserve =
    slip.reserveIncomeAmount > 0 || slip.reserveIncomeLabel.trim() !== '';
  const bonusLabel = slip.fullWeeksMet
    ? slip.sickLetterConvertedToLeave
      ? 'Bonus Absensi* (Sakit->Cuti)'
      : 'Bonus Absensi* (Penuh)'
    : 'Bonus Absensi* (Tdk Penuh)';

  const autoRows: Array<{ label: string; value: string; highlight?: boolean }> = [
    { label: 'Gaji Pokok*', value: formatRupiah(slip.baseSalary) },
    { label: 'Uang Harian*', value: formatRupiah(slip.dailyAllowance) },
    { label: 'BPJS (Tunj. Perusahaan)*', value: formatRupiah(slip.bpjsAllowance) },
    { label: bonusLabel, value: formatRupiah(slip.attendanceBonus) },
    { label: 'Tunjangan Jabatan*', value: formatRupiah(slip.positionAllowance) },
    { label: 'Tunjangan Lainnya*', value: formatRupiah(slip.otherAllowance) },
    {
      label: hasReserve
        ? truncateText(slip.reserveIncomeLabel.trim() || 'Cadangan DB', 30)
        : 'Kolom Cadangan DB (Kosong)',
      value: formatRupiah(slip.reserveIncomeAmount),
      highlight: hasReserve,
    },
  ];

  cy += 4.3;
  for (const row of autoRows) {
    if (row.highlight) {
      doc.setFillColor(251, 248, 238);
      doc.rect(leftX + 2.5, cy - 3, colW - 5, 4.1, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(139, 107, 17);
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(51, 65, 85);
    }
    doc.setFontSize(6.7);
    doc.text(row.label, leftX + 3, cy);
    doc.setTextColor(row.highlight ? 139 : 11, row.highlight ? 107 : 31, row.highlight ? 17 : 58);
    doc.text(row.value, leftX + colW - 3, cy, { align: 'right' });
    cy += 4.5;
  }

  cy += 0.8;
  doc.setDrawColor(226, 232, 240);
  doc.line(leftX + 3, cy - 2.3, leftX + colW - 3, cy - 2.3);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.4);
  doc.setTextColor(139, 107, 17);
  doc.text('2. Pendapatan Manual (Input Center)', leftX + 3, cy + 0.8);
  cy += 5;

  const manualIncomeRows: Array<{ label: string; value: string; accent?: boolean }> = [
    {
      label: 'Insentif Penjualan',
      value: formatRupiah(slip.salesIncentive),
      accent: true,
    },
    { label: 'Bonus Penjualan', value: formatRupiah(slip.salesBonus) },
    { label: 'Lemburan', value: formatRupiah(slip.overtimePay) },
    { label: 'Point Delivery', value: formatRupiah(slip.deliveryPointPay) },
  ];

  for (const row of manualIncomeRows) {
    doc.setFont('helvetica', row.accent ? 'bold' : 'normal');
    doc.setFontSize(6.7);
    doc.setTextColor(row.accent ? 11 : 51, row.accent ? 31 : 65, row.accent ? 58 : 85);
    doc.text(row.label, leftX + 3, cy);
    if (row.accent) {
      doc.setTextColor(139, 107, 17);
    } else {
      doc.setTextColor(11, 31, 58);
    }
    doc.text(row.value, leftX + colW - 3, cy, { align: 'right' });
    cy += 4.5;
  }

  // Gross Total at bottom of left column
  const colBottomLineY = colTopY + colH - 6.8;
  doc.setDrawColor(203, 213, 225);
  doc.line(leftX + 3, colBottomLineY, leftX + colW - 3, colBottomLineY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(11, 31, 58);
  doc.text('Total Pendapatan (Bruto)', leftX + 3, colTopY + colH - 2.3);
  doc.text(formatRupiah(slip.totalGrossEarnings), leftX + colW - 3, colTopY + colH - 2.3, {
    align: 'right',
  });

  // --- RIGHT COLUMN: B. POTONGAN ---
  let ry = colTopY + 4.8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(159, 18, 57);
  doc.text('B. POTONGAN', rightX + 3, ry);
  doc.setFontSize(6.4);
  doc.setTextColor(146, 64, 14);
  doc.text('[BPJS/Kasbon*]', rightX + colW - 3, ry, { align: 'right' });

  ry += 2;
  doc.setDrawColor(226, 232, 240);
  doc.line(rightX + 3, ry, rightX + colW - 3, ry);

  ry += 4.2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.4);
  doc.setTextColor(100, 116, 139);
  doc.text('3. Potongan Otomatis (Sistem & DB)', rightX + 3, ry);
  ry += 4.3;

  const autoDeductRows = [
    {
      label: `Telat >10 Menit (${slip.lateOver10Count}x @ Rp5.000)`,
      value: `-${formatRupiah(slip.totalLatePenalty)}`,
    },
    {
      label: 'Premi BPJS Kesehatan (DB)*',
      value: `-${formatRupiah(slip.bpjsKesehatanDeduction)}`,
    },
    {
      label: 'Premi BPJS TK (DB)*',
      value: `-${formatRupiah(slip.bpjsTkDeduction)}`,
    },
    {
      label: 'PPh 21 (Database)*',
      value: `-${formatRupiah(slip.pph21Deduction)}`,
    },
  ];

  for (const row of autoDeductRows) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.7);
    doc.setTextColor(51, 65, 85);
    doc.text(row.label, rightX + 3, ry);
    doc.setTextColor(190, 18, 60);
    doc.text(row.value, rightX + colW - 3, ry, { align: 'right' });
    ry += 4.7;
  }

  ry += 2;
  doc.setDrawColor(226, 232, 240);
  doc.line(rightX + 3, ry - 2.3, rightX + colW - 3, ry - 2.3);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.4);
  doc.setTextColor(159, 18, 57);
  doc.text('4. Potongan Manual (Input Center)', rightX + 3, ry + 0.8);
  ry += 5.2;

  const manualDeductRows = [
    {
      label: 'Pinjaman / Kasbon [NEEDS CONF.]',
      value: slip.kasbonAmount > 0 ? `-${formatRupiah(slip.kasbonAmount)}` : 'Rp0',
      note: 'Awal: Tanpa Kasbon Rp0',
    },
    {
      label: 'ST / SP / Faktur',
      value:
        slip.stSpFakturDeduction > 0
          ? `-${formatRupiah(slip.stSpFakturDeduction)}`
          : 'Rp0',
    },
    {
      label: 'Denda Retur',
      value:
        slip.returnPenaltyDeduction > 0
          ? `-${formatRupiah(slip.returnPenaltyDeduction)}`
          : 'Rp0',
    },
  ];

  for (const row of manualDeductRows) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.7);
    doc.setTextColor(51, 65, 85);
    doc.text(row.label, rightX + 3, ry);
    doc.setTextColor(190, 18, 60);
    doc.text(row.value, rightX + colW - 3, ry, { align: 'right' });
    if (row.note) {
      ry += 3.4;
      doc.setFontSize(5.7);
      doc.setTextColor(146, 64, 14);
      doc.text(row.note, rightX + 3, ry);
    }
    ry += 4.8;
  }

  // Total Deductions at bottom of right column
  doc.setDrawColor(203, 213, 225);
  doc.line(rightX + 3, colBottomLineY, rightX + colW - 3, colBottomLineY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(159, 18, 57);
  doc.text('Total Potongan', rightX + 3, colTopY + colH - 2.3);
  doc.text(`-${formatRupiah(slip.totalDeductions)}`, rightX + colW - 3, colTopY + colH - 2.3, {
    align: 'right',
  });

  // Take Home Pay Box
  const thpY = y + 111.5;
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(167, 243, 208);
  doc.setLineWidth(0.3);
  doc.rect(x + 3, thpY, cardW - 6, 11.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(6, 78, 59);
  doc.text('Gaji Bersih Diterima - Transfer Tanggal 6 (SIMULASI)', x + 6, thpY + 4.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.1);
  doc.setTextColor(4, 120, 87);
  doc.text(
    '* Tarif DB & kebijakan Pinjaman/Kasbon bertanda [NEEDS CONFIRMATION]',
    x + 6,
    thpY + 9
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(6, 78, 59);
  doc.text(formatRupiah(slip.netSalary), x + cardW - 6, thpY + 7.4, {
    align: 'right',
  });

  // Card micro footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Otorisasi Cetak: CFO | Asia/Jakarta | Slip #${slipOrderOnPage}`,
    x + 3,
    y + cardH - 2.8
  );
  doc.text('Batas Potong Kertas A4 (2 Slip/Halaman)', x + cardW - 3, y + cardH - 2.8, {
    align: 'right',
  });
}

function drawFourPerA4SlipCard(
  doc: jsPDF,
  slip: PayrollItem,
  x: number,
  y: number,
  slipOrderOnPage: number
) {
  const cardW = 92.5;
  const cardH = 131;

  // Card background & crisp dashed cut border
  doc.setFillColor(255, 255, 255);
  doc.rect(x, y, cardW, cardH, 'F');
  drawDashedRect(doc, x, y, cardW, cardH);

  // Navy compact header bar
  doc.setFillColor(11, 31, 58);
  doc.rect(x + 1.5, y + 1.5, cardW - 3, 14.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.8);
  doc.setTextColor(212, 175, 55);
  doc.text('SLIP GAJI (SIMULASI) · CFO', x + 3.5, y + 5.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.6);
  doc.setTextColor(203, 213, 225);
  doc.text(`Bayar ${slip.paydayDate}`, x + cardW - 3.5, y + 5.2, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(255, 255, 255);
  doc.text(truncateText(slip.employeeName, 26), x + 3.5, y + 9.6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.8);
  doc.setTextColor(203, 213, 225);
  doc.text(
    truncateText(`${slip.nip} · ${getEntityUnitText(slip, true)}`, 36),
    x + 3.5,
    y + 13.6
  );
  doc.text('Asia/Jakarta', x + cardW - 3.5, y + 13.6, { align: 'right' });

  // Section A: Pendapatan (top stacked box)
  const padX = x + 3;
  const innerW = cardW - 6;
  let cy = y + 19.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(11, 31, 58);
  doc.text('A. PENDAPATAN (Otomatis & Manual)', padX, cy);
  doc.setFontSize(5.6);
  doc.setTextColor(146, 64, 14);
  doc.text('[DB*]', x + cardW - 3, cy, { align: 'right' });

  cy += 1.4;
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.2);
  doc.line(padX, cy, x + cardW - 3, cy);
  cy += 3.3;

  const hasReserve =
    slip.reserveIncomeAmount > 0 || slip.reserveIncomeLabel.trim() !== '';

  const earningsRows: Array<{ label: string; value: string; accent?: boolean }> = [
    { label: 'Gaji Pokok*', value: formatRupiah(slip.baseSalary) },
    { label: 'Uang Harian*', value: formatRupiah(slip.dailyAllowance) },
    { label: 'BPJS (Perusahaan)*', value: formatRupiah(slip.bpjsAllowance) },
    {
      label: slip.fullWeeksMet
        ? slip.sickLetterConvertedToLeave
          ? 'Bonus Absensi* (Sakit->Cuti)'
          : 'Bonus Absensi* (Penuh)'
        : 'Bonus Absensi* (Rp0)',
      value: formatRupiah(slip.attendanceBonus),
    },
    { label: 'Tunjangan Jabatan*', value: formatRupiah(slip.positionAllowance) },
    { label: 'Tunjangan Lainnya*', value: formatRupiah(slip.otherAllowance) },
    {
      label: hasReserve
        ? truncateText(slip.reserveIncomeLabel.trim() || 'Cadangan DB', 26)
        : 'Cadangan DB (Kosong)',
      value: formatRupiah(slip.reserveIncomeAmount),
      accent: hasReserve,
    },
    {
      label: 'Insentif Penjualan (Manual)',
      value: formatRupiah(slip.salesIncentive),
      accent: true,
    },
    { label: 'Bonus Penjualan (Manual)', value: formatRupiah(slip.salesBonus) },
    { label: 'Lemburan (Manual)', value: formatRupiah(slip.overtimePay) },
    { label: 'Point Delivery (Manual)', value: formatRupiah(slip.deliveryPointPay) },
  ];

  for (const row of earningsRows) {
    doc.setFont('helvetica', row.accent ? 'bold' : 'normal');
    doc.setFontSize(5.9);
    doc.setTextColor(row.accent ? 139 : 51, row.accent ? 107 : 65, row.accent ? 17 : 85);
    doc.text(row.label, padX, cy);
    doc.setTextColor(row.accent ? 139 : 11, row.accent ? 107 : 31, row.accent ? 17 : 58);
    doc.text(row.value, x + cardW - 3, cy, { align: 'right' });
    cy += 3.65;
  }

  // Gross subtotal
  doc.setDrawColor(226, 232, 240);
  doc.line(padX, cy - 1.8, x + cardW - 3, cy - 1.8);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(11, 31, 58);
  doc.text('Total Bruto', padX, cy + 1.2);
  doc.text(formatRupiah(slip.totalGrossEarnings), x + cardW - 3, cy + 1.2, {
    align: 'right',
  });

  // Section B: Potongan (bottom stacked box)
  cy += 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(159, 18, 57);
  doc.text('B. POTONGAN (Otomatis & Manual)', padX, cy);
  doc.setFontSize(5.6);
  doc.setTextColor(146, 64, 14);
  doc.text('[DB/Kasbon*]', x + cardW - 3, cy, { align: 'right' });

  cy += 1.4;
  doc.setDrawColor(203, 213, 225);
  doc.line(padX, cy, x + cardW - 3, cy);
  cy += 3.3;

  const deductRows = [
    {
      label: `Telat >10m (${slip.lateOver10Count}x @ Rp5.000)`,
      value: `-${formatRupiah(slip.totalLatePenalty)}`,
    },
    {
      label: 'Premi BPJS Kes (DB)*',
      value: `-${formatRupiah(slip.bpjsKesehatanDeduction)}`,
    },
    {
      label: 'Premi BPJS TK (DB)*',
      value: `-${formatRupiah(slip.bpjsTkDeduction)}`,
    },
    {
      label: 'PPh 21 (DB)*',
      value: `-${formatRupiah(slip.pph21Deduction)}`,
    },
    {
      label: 'Kasbon [NEEDS CONF.]',
      value: slip.kasbonAmount > 0 ? `-${formatRupiah(slip.kasbonAmount)}` : 'Rp0',
    },
    {
      label: 'ST / SP / Faktur (Manual)',
      value:
        slip.stSpFakturDeduction > 0
          ? `-${formatRupiah(slip.stSpFakturDeduction)}`
          : 'Rp0',
    },
    {
      label: 'Denda Retur (Manual)',
      value:
        slip.returnPenaltyDeduction > 0
          ? `-${formatRupiah(slip.returnPenaltyDeduction)}`
          : 'Rp0',
    },
  ];

  for (const row of deductRows) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.9);
    doc.setTextColor(51, 65, 85);
    doc.text(row.label, padX, cy);
    doc.setTextColor(190, 18, 60);
    doc.text(row.value, x + cardW - 3, cy, { align: 'right' });
    cy += 3.65;
  }

  // Deductions subtotal
  doc.setDrawColor(226, 232, 240);
  doc.line(padX, cy - 1.8, x + cardW - 3, cy - 1.8);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(159, 18, 57);
  doc.text('Total Potongan', padX, cy + 1.2);
  doc.text(`-${formatRupiah(slip.totalDeductions)}`, x + cardW - 3, cy + 1.2, {
    align: 'right',
  });

  // Take-Home Pay strip pinned at bottom of card
  const thpY = y + cardH - 15.8;
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(167, 243, 208);
  doc.setLineWidth(0.25);
  doc.rect(padX, thpY, innerW, 10, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(6, 78, 59);
  doc.text('Gaji Bersih (Tgl 6) · SIMULASI', padX + 2.2, thpY + 3.9);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.1);
  doc.setTextColor(4, 120, 87);
  doc.text(`Periode ${slip.periodLabel}`, padX + 2.2, thpY + 7.6);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(6, 78, 59);
  doc.text(formatRupiah(slip.netSalary), padX + innerW - 2.2, thpY + 6.4, {
    align: 'right',
  });

  // Micro cut mark
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.3);
  doc.setTextColor(100, 116, 139);
  doc.text(`Otorisasi: CFO | Slip #${slipOrderOnPage}`, padX, y + cardH - 2.3);
  doc.text('Batas Potong 4/A4', x + cardW - 3, y + cardH - 2.3, { align: 'right' });
}

export function downloadMultiSlipA4Pdf(params: {
  slips: PayrollItem[];
  slipsPerSheet: 2 | 4;
  payrollPeriod: string;
  companyCode: string;
}) {
  const { slips, slipsPerSheet, payrollPeriod, companyCode } = params;
  if (slips.length === 0) return;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pages: PayrollItem[][] = [];
  for (let i = 0; i < slips.length; i += slipsPerSheet) {
    pages.push(slips.slice(i, i + slipsPerSheet));
  }

  pages.forEach((pageSlips, pageIdx) => {
    if (pageIdx > 0) {
      doc.addPage('a4', 'portrait');
    }

    drawPageHeader(
      doc,
      `MULTI-SLIP A4 (${slipsPerSheet} SLIP/HAL) · OTORISASI CFO`,
      pageIdx + 1,
      pages.length,
      payrollPeriod
    );

    if (slipsPerSheet === 2) {
      // Top slip (y = 15.5) and Bottom slip (y = 157.5), dashed scissor cut line at y = 152
      pageSlips.forEach((slip, idx) => {
        const yPos = idx === 0 ? 15.5 : 157.5;
        drawTwoPerA4SlipCard(doc, slip, 9, yPos, idx + 1);
      });
      if (pageSlips.length === 2) {
        drawCutLineHorizontal(
          doc,
          152,
          'BATAS POTONG SLIP GAJI - ARATAJAYA GRUP'
        );
      }
    } else {
      // 4 slips / A4 (2x2 locked grid)
      const colPositions = [9, 108.5];
      const rowPositions = [15.5, 157.5];
      pageSlips.forEach((slip, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        drawFourPerA4SlipCard(
          doc,
          slip,
          colPositions[col],
          rowPositions[row],
          idx + 1
        );
      });

      // Vertical cut guide down center (x = 105)
      if (pageSlips.length > 1) {
        drawCutLineVertical(doc, 105, 14.5, 290);
      }
      // Horizontal cut guide across center (y = 152)
      if (pageSlips.length > 2) {
        drawCutLineHorizontal(
          doc,
          152,
          'BATAS POTONG HORIZONTAL (4 SLIP/A4)'
        );
      }
    }
  });

  const safePeriod = payrollPeriod.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '');
  doc.save(
    `SlipGaji_MultiA4_${slipsPerSheet}perLembar_${companyCode}_${safePeriod}_SIMULASI.pdf`
  );
}

export function downloadSingleSlipA4Pdf(slip: PayrollItem) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  drawPageHeader(
    doc,
    'SLIP GAJI INDIVIDU · ARATAJAYA GRUP',
    1,
    1,
    slip.periodLabel
  );

  // Use the spacious full-width detailed slip card layout at top of A4
  drawTwoPerA4SlipCard(doc, slip, 9, 16, 1);

  // Explanatory footer note below single slip on A4
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Dokumen ini diterbitkan secara elektronik oleh ARATAJAYA HRIS (SIMULASI) · Zona Waktu Asia/Jakarta (WIB).',
    9,
    154
  );
  doc.text(
    'Periode cut-off tanggal 3 s.d. 2 · Tanggal pembayaran resmi tanggal 6 · Kebijakan telat >10 menit = Rp5.000.',
    9,
    158.5
  );

  const safeName = slip.employeeName.replace(/[^a-zA-Z0-9]+/g, '_');
  doc.save(`SlipGaji_${slip.nip}_${safeName}_SIMULASI.pdf`);
}
