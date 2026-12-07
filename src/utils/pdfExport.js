import { STANDBY_FIXED_BASE_SALARY, formatRupiah } from "./payrollCalculator.js";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Builds clean A4-landscape printable HTML for the monthly payroll summary PDF.
 */
export function buildPayrollPdfHtml({
  selectedMonth = "",
  periodLabel = "",
  items = [],
  signatureQrUrl = "/qr-ttd-owner.png",
}) {
  const totalGajiPokok = items.reduce((s, i) => s + (i.gajiPokok || 0), 0);
  const totalUangMakan = items.reduce((s, i) => s + (i.uangMakan || 0), 0);
  const totalUangTransport = items.reduce((s, i) => s + (i.uangTransport || 0), 0);
  const totalUangTertib = items.reduce((s, i) => s + (i.uangTertib || 0), 0);
  const totalUangJabatan = items.reduce((s, i) => s + (i.uangJabatan || 0), 0);
  const totalJamLembur = items.reduce((s, i) => s + (i.jamLembur || 0), 0);
  const totalUangLembur = items.reduce((s, i) => s + (i.uangLembur || 0), 0);
  const totalBonus = items.reduce((s, i) => s + (i.bonus || 0), 0);
  const totalDeductions = items.reduce((s, i) => s + (i.deductions || 0) + (i.potonganTerlambatLama || 0), 0);
  const totalTakeHomePay = items.reduce((s, i) => s + (i.totalGaji || 0), 0);

  const printedAt = new Date().toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const rowsHtml = items
    .map((item, idx) => {
      const hasAdj = (item.bonus || 0) > 0 || (item.deductions || 0) > 0 || (item.potonganTerlambatLama || 0) > 0;
      const adjHtml = hasAdj
        ? [
            item.bonus > 0 ? `<span class="pos">+${escapeHtml(formatRupiah(item.bonus))}</span>` : "",
            (item.potonganTerlambatLama || 0) > 0
              ? `<span class="neg">-${escapeHtml(formatRupiah(item.potonganTerlambatLama))}</span><div class="sub">${item.jamTerlambatLama || 0}j telat lama</div>`
              : "",
            item.deductions > 0 ? `<span class="neg">-${escapeHtml(formatRupiah(item.deductions))}</span>` : "",
          ]
            .filter(Boolean)
            .join("<br/>")
        : `<span class="muted">-</span>`;

      const noteHtml = item.notes
        ? `<div class="note">Ket: ${escapeHtml(item.notes)}</div>`
        : "";

      return `
        <tr>
          <td class="center">${idx + 1}</td>
          <td>
            <div class="name">${escapeHtml(item.staffName)}</div>
            <div class="sub">${escapeHtml(item.jobTitle)}</div>
            ${noteHtml}
          </td>
          <td>
            <div class="scen">${escapeHtml(item.scenarioName)}</div>
            <div class="sub">${item.isStandby24h ? "Tanpa Uang Jabatan" : `Simbol ${escapeHtml(item.positionSymbol)}`}</div>
          </td>
          <td class="center mono">
            <span class="h">${item.hariMasuk}H</span> / <span class="${item.hariTerlambat > 0 ? "t" : "muted"}">${item.hariTerlambat}T</span> / <span class="${item.hariIzin > 0 ? "iz" : "muted"}">${item.hariIzin}I</span>
          </td>
          <td class="num">${escapeHtml(formatRupiah(item.gajiPokok))}</td>
          <td class="num">${escapeHtml(formatRupiah(item.uangMakan))}</td>
          <td class="num">${escapeHtml(formatRupiah(item.uangTransport))}</td>
          <td class="num">${item.isStandby24h ? `<span class="muted">-</span>` : item.uangTertib > 0 ? escapeHtml(formatRupiah(item.uangTertib)) : `<span class="muted">Rp 0</span>`}</td>
          <td class="num">${item.isStandby24h ? `<span class="muted">-</span>` : escapeHtml(formatRupiah(item.uangJabatan))}</td>
          <td class="num">
            ${item.isStandby24h
              ? `<div class="muted">-</div><div class="sub">24j standby</div>`
              : `<div>${escapeHtml(formatRupiah(item.uangLembur))}</div><div class="sub">${item.jamLembur} jam</div>`}
          </td>
          <td class="num">${adjHtml}</td>
          <td class="num thp">${escapeHtml(formatRupiah(item.totalGaji))}</td>
        </tr>`;
    })
    .join("");

  const totalAdjHtml =
    totalBonus > 0 || totalDeductions > 0
      ? [
          totalBonus > 0 ? `<span class="pos">+${escapeHtml(formatRupiah(totalBonus))}</span>` : "",
          totalDeductions > 0 ? `<span class="neg">-${escapeHtml(formatRupiah(totalDeductions))}</span>` : "",
        ]
          .filter(Boolean)
          .join("<br/>")
      : "-";

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Rekap_Gaji_Umara_${escapeHtml(selectedMonth)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Segoe UI', Arial, Helvetica, sans-serif;
      color: #0f172a;
      background: #ffffff;
      padding: 18px 22px;
      font-size: 10px;
      line-height: 1.35;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      padding-bottom: 10px;
      border-bottom: 2px solid #1e3a8a;
      margin-bottom: 12px;
    }
    .brand h1 {
      font-size: 15px;
      font-weight: 800;
      color: #1e3a8a;
      letter-spacing: 0.3px;
    }
    .brand p {
      font-size: 10px;
      color: #475569;
      margin-top: 2px;
    }
    .meta {
      text-align: right;
    }
    .meta .badge {
      display: inline-block;
      background: #eff6ff;
      color: #1e40af;
      border: 1px solid #bfdbfe;
      border-radius: 4px;
      padding: 3px 8px;
      font-weight: 700;
      font-size: 10px;
    }
    .meta .sub {
      margin-top: 4px;
      font-size: 9px;
      color: #64748b;
    }
    .kpi-bar {
      display: flex;
      gap: 10px;
      margin-bottom: 12px;
    }
    .kpi {
      flex: 1;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 7px 10px;
      background: #f8fafc;
    }
    .kpi.accent {
      background: #ecfdf5;
      border-color: #a7f3d0;
    }
    .kpi .label {
      font-size: 8.5px;
      text-transform: uppercase;
      color: #64748b;
      font-weight: 700;
    }
    .kpi .val {
      font-size: 13px;
      font-weight: 800;
      color: #0f172a;
      margin-top: 2px;
    }
    .kpi.accent .val { color: #047857; }
    table {
      width: 100%;
      border-collapse: collapse;
      table-layout: auto;
    }
    thead th {
      background: #1e40af;
      color: #ffffff;
      font-weight: 700;
      font-size: 9px;
      padding: 7px 6px;
      border: 1px solid #1e3a8a;
      text-align: center;
      vertical-align: middle;
    }
    tbody td {
      padding: 6px 6px;
      border: 1px solid #cbd5e1;
      vertical-align: middle;
      font-size: 9.2px;
    }
    tbody tr:nth-child(even) { background: #f8fafc; }
    tfoot td {
      background: #eff6ff;
      font-weight: 800;
      font-size: 9.5px;
      padding: 7px 6px;
      border: 1px solid #94a3b8;
      border-top: 2px solid #1e40af;
      color: #0f172a;
    }
    .center { text-align: center; }
    .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .mono { font-family: ui-monospace, Consolas, monospace; white-space: nowrap; font-size: 9px; }
    .name { font-weight: 700; color: #0f172a; }
    .scen { font-weight: 600; color: #1e293b; white-space: nowrap; }
    .sub { font-size: 8px; color: #64748b; margin-top: 1px; }
    .note { font-size: 8px; color: #475569; font-style: italic; margin-top: 2px; }
    .h { color: #047857; font-weight: 700; }
    .t { color: #e11d48; font-weight: 700; }
    .iz { color: #0284c7; font-weight: 700; }
    .pos { color: #047857; font-weight: 600; }
    .neg { color: #e11d48; font-weight: 600; }
    .muted { color: #94a3b8; }
    .thp {
      background: #ecfdf5 !important;
      color: #047857;
      font-weight: 800;
    }
    tfoot td.thp-total {
      background: #d1fae5 !important;
      color: #065f46;
      font-size: 10px;
    }
    .footer-sign {
      margin-top: 16px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      font-size: 9px;
      color: #475569;
    }
    .sign-box {
      text-align: center;
      width: 190px;
    }
    .sign-qr {
      display: block;
      width: 68px;
      height: 68px;
      object-fit: contain;
      margin: 6px auto 4px;
    }
    .sign-name {
      border-top: 1px solid #94a3b8;
      padding-top: 4px;
    }
    @media print {
      @page { size: A4 landscape; margin: 10mm; }
      body { padding: 0; }
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">
      <h1>UMARA TAX CONSULTANT — REKAP PENGGAJIAN STAFF</h1>
      <p>${escapeHtml(periodLabel)} • Formula Lembur: 1/173 × (Gaji Pokok + Tunjangan Tetap)</p>
    </div>
    <div class="meta">
      <div class="badge">Periode ${escapeHtml(selectedMonth)}</div>
      <div class="sub">Dicetak: ${escapeHtml(printedAt)}</div>
    </div>
  </div>

  <div class="kpi-bar">
    <div class="kpi">
      <div class="label">Jumlah Staff</div>
      <div class="val">${items.length} Orang</div>
    </div>
    <div class="kpi">
      <div class="label">Total Lembur</div>
      <div class="val">${totalJamLembur} Jam (${escapeHtml(formatRupiah(totalUangLembur))})</div>
    </div>
    <div class="kpi accent">
      <div class="label">Total Take Home Pay</div>
      <div class="val">${escapeHtml(formatRupiah(totalTakeHomePay))}</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="width:26px">No</th>
        <th style="text-align:left">Nama Staff &amp; Jabatan</th>
        <th style="text-align:left">Skenario / Simbol</th>
        <th>Presensi<br/><span style="font-weight:400;font-size:7.8px">H / T / I</span></th>
        <th>Gaji Pokok</th>
        <th>Uang Makan</th>
        <th>Transport</th>
        <th>Uang Tertib</th>
        <th>Jabatan</th>
        <th>Lembur</th>
        <th>Bonus / Pot.</th>
        <th>Take Home Pay</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
    <tfoot>
      <tr>
        <td colspan="4" class="center">TOTAL KESELURUHAN (${items.length} STAFF)</td>
        <td class="num">${escapeHtml(formatRupiah(totalGajiPokok))}</td>
        <td class="num">${escapeHtml(formatRupiah(totalUangMakan))}</td>
        <td class="num">${escapeHtml(formatRupiah(totalUangTransport))}</td>
        <td class="num">${escapeHtml(formatRupiah(totalUangTertib))}</td>
        <td class="num">${escapeHtml(formatRupiah(totalUangJabatan))}</td>
        <td class="num">
          <div>${escapeHtml(formatRupiah(totalUangLembur))}</div>
          <div class="sub">${totalJamLembur} jam</div>
        </td>
        <td class="num">${totalAdjHtml}</td>
        <td class="num thp-total">${escapeHtml(formatRupiah(totalTakeHomePay))}</td>
      </tr>
    </tfoot>
  </table>

  <div class="footer-sign">
    <div>
      Keterangan Presensi: <strong>H</strong> = Total Hari Masuk, <strong>T</strong> = Terlambat, <strong>I</strong> = Izin. Potongan Terlambat Lama = <strong>Rp 10.000 / jam</strong>.
      <br />
      <span style="color:#64748b">Khusus Tegar Darmawan (24 jam standby): gaji pokok tetap ${escapeHtml(formatRupiah(STANDBY_FIXED_BASE_SALARY))} (non-harian), tanpa uang jabatan &amp; uang tertib (-), bebas potongan keterlambatan datang (hanya potong tunjangan makan &amp; transport), uang lembur (-).</span>
    </div>
    <div class="sign-box">
      <div>Disetujui Oleh,</div>
      <img class="sign-qr" src="${escapeHtml(signatureQrUrl)}" alt="QR Tanda Tangan Owner" onerror="this.style.display='none'" />
      <div class="sign-name"><strong>Umatun Markhumah</strong> (Owner)</div>
    </div>
  </div>

  <script>
    window.onload = function () {
      var imgs = Array.prototype.slice.call(document.images || []);
      var pending = imgs.filter(function (img) { return !img.complete; });
      function triggerPrint() {
        setTimeout(function () {
          window.focus();
          window.print();
        }, 150);
      }
      if (pending.length === 0) {
        triggerPrint();
        return;
      }
      var left = pending.length;
      var done = false;
      function onFinish() {
        if (done) return;
        left -= 1;
        if (left <= 0) {
          done = true;
          triggerPrint();
        }
      }
      pending.forEach(function (img) {
        img.addEventListener("load", onFinish);
        img.addEventListener("error", onFinish);
      });
      setTimeout(function () {
        if (!done) {
          done = true;
          triggerPrint();
        }
      }, 2500);
    };
  </script>
</body>
</html>`;
}

/**
 * Opens a clean print-ready landscape PDF preview window for the payroll table.
 */
export function exportPayrollPdf(options) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const html = buildPayrollPdfHtml({
    ...options,
    signatureQrUrl: options.signatureQrUrl || `${origin}/qr-ttd-owner.png`,
  });
  const printWindow = window.open("", "_blank", "width=1200,height=820");
  if (!printWindow) {
    return false;
  }
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  return true;
}
