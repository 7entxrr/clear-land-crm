import type { Property } from '@/lib/firestore/properties';
import { formatPrice } from '@/lib/properties';
import { formatAreaMeasurement } from '@/lib/properties/units';

type Row = { k: string; v: string | null | undefined };

function nz(v: string | null | undefined): string | null {
  return v && String(v).trim() !== '' ? String(v).trim() : null;
}

function fmtBool(b: boolean | undefined): string | null {
  if (b === undefined) return null;
  return b ? 'Yes' : 'No';
}

function fmtList(items: string[] | undefined): string | null {
  if (!items || items.length === 0) return null;
  return items.join(', ');
}

function buildRows(p: Property): Record<string, Row[]> {
  return {
    Basic: [
      { k: 'Property Type', v: p.type },
      { k: 'Status', v: p.status },
      { k: 'Transaction', v: p.transactionType ?? null },
      { k: 'Listed By', v: p.listedBy ?? null },
      { k: 'Ownership', v: p.ownership ?? null },
      { k: 'Possession', v: p.possessionStatus ?? null },
      { k: 'Available From', v: p.availableFrom ?? null },
      { k: 'Age of Property', v: p.ageOfProperty ?? null },
    ],
    Location: [
      { k: 'Primary Location', v: p.location },
      { k: 'Address', v: p.addressLine ?? null },
      { k: 'Locality', v: p.locality ?? null },
      { k: 'Sub-locality', v: p.subLocality ?? null },
      { k: 'Landmark', v: p.landmark ?? null },
      { k: 'City', v: p.city ?? null },
      { k: 'State', v: p.state ?? null },
      { k: 'Pincode', v: p.pincode ?? null },
      {
        k: 'Coordinates',
        v:
          p.coordinates?.lat && p.coordinates?.lng
            ? `${p.coordinates.lat.toFixed(6)}, ${p.coordinates.lng.toFixed(6)}`
            : null,
      },
    ],
    Area: [
      { k: 'Carpet Area', v: p.carpetArea?.value ? formatAreaMeasurement(p.carpetArea) : null },
      { k: 'Built-up Area', v: p.builtUpArea?.value ? formatAreaMeasurement(p.builtUpArea) : null },
      { k: 'Super Built-up Area', v: p.superBuiltUpArea?.value ? formatAreaMeasurement(p.superBuiltUpArea) : null },
      { k: 'Plot Area', v: p.plotArea?.value ? formatAreaMeasurement(p.plotArea) : null },
      {
        k: 'Plot Dimensions',
        v:
          p.plotLength && p.plotBreadth
            ? `${p.plotLength} × ${p.plotBreadth} ${p.plotLengthUnit ?? 'ft'}`
            : null,
      },
      { k: 'Canonical Area (sqft)', v: p.area ? `${p.area.toLocaleString('en-IN')} sqft` : null },
    ],
    Configuration: [
      { k: 'Bedrooms', v: p.bedrooms ? String(p.bedrooms) : null },
      { k: 'Bathrooms', v: p.bathrooms ? String(p.bathrooms) : null },
      { k: 'Balconies', v: p.balconies ? String(p.balconies) : null },
      {
        k: 'Floor',
        v: p.floor !== undefined && p.floor !== null
          ? `${p.floor}${p.totalFloors ? ` of ${p.totalFloors}` : ''}`
          : null,
      },
      { k: 'Facing', v: p.facing ?? null },
      { k: 'Furnishing', v: p.furnishing ?? null },
      { k: 'Furnishing Inventory', v: fmtList(p.furnishingItems) },
      { k: 'Covered Parking', v: p.parkingCovered ? String(p.parkingCovered) : null },
      { k: 'Open Parking', v: p.parkingOpen ? String(p.parkingOpen) : null },
      { k: 'Water Source', v: p.waterSource ?? null },
      { k: 'Power Backup', v: p.powerBackup ?? null },
    ],
    Pricing: [
      { k: 'Price', v: p.price ? formatPrice(p.price) : null },
      { k: 'Price Unit', v: p.priceUnit ?? null },
      { k: 'Price / sqft', v: p.pricePerSqft ? `₹ ${p.pricePerSqft.toLocaleString('en-IN')}` : null },
      {
        k: 'Maintenance',
        v: p.maintenanceCharges ? `₹ ${p.maintenanceCharges.toLocaleString('en-IN')} / month` : null,
      },
      { k: 'Brokerage', v: nz(p.brokerage ?? null) },
      { k: 'Loan Available', v: fmtBool(p.loanAvailable) },
      { k: 'Negotiable', v: fmtBool(p.negotiable) },
    ],
    'Project & Approvals': [
      { k: 'Project / Society', v: nz(p.projectName ?? null) },
      { k: 'Builder', v: nz(p.builderName ?? null) },
      { k: 'RERA ID', v: nz(p.reraId ?? null) },
      { k: 'RERA Approved', v: p.reraApproved !== undefined ? fmtBool(p.reraApproved) : null },
      { k: 'Total Units', v: p.totalUnits ? String(p.totalUnits) : null },
      { k: 'Total Towers', v: p.totalTowers ? String(p.totalTowers) : null },
      { k: 'Other Approvals', v: fmtList(p.approvals) },
    ],
    'Plot / Land': [
      { k: 'Survey Number', v: nz(p.surveyNumber ?? null) },
      { k: 'Khasra Number', v: nz(p.khasraNumber ?? null) },
      { k: 'Gata Number', v: nz(p.gataNumber ?? null) },
      { k: 'Land Use', v: nz(p.landUse ?? null) },
      { k: 'Road Width', v: p.roadWidth ? `${p.roadWidth} ${p.roadWidthUnit ?? 'ft'}` : null },
      { k: 'Open Sides', v: p.openSides ? String(p.openSides) : null },
      { k: 'Boundary Wall', v: fmtBool(p.boundaryWall) },
      { k: 'Corner Plot', v: fmtBool(p.cornerPlot) },
    ],
    Media: [
      { k: 'Floor Plan', v: nz(p.floorPlanUrl ?? null) },
      { k: 'Brochure', v: nz(p.brochureUrl ?? null) },
      { k: 'Video', v: nz(p.videoUrl ?? null) },
      { k: 'Virtual Tour', v: nz(p.virtualTourUrl ?? null) },
    ],
  };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderRows(rows: Row[]): string {
  const visible = rows.filter((r) => r.v !== null && r.v !== undefined && String(r.v).trim() !== '');
  if (visible.length === 0) return '';
  return `
    <table class="kv-table">
      <tbody>
        ${visible
          .map(
            (r) => `
          <tr>
            <th>${escapeHtml(r.k)}</th>
            <td>${escapeHtml(String(r.v))}</td>
          </tr>`,
          )
          .join('')}
      </tbody>
    </table>
  `;
}

function renderPropertyPrintHtml(p: Property, companyName: string): string {
  const rows = buildRows(p);
  const images = (p.images && p.images.length > 0 ? p.images : p.imageUrl ? [p.imageUrl] : []).filter(Boolean);
  const cover = images[0];
  const extras = images.slice(1, 9); // up to 8 thumbnails

  const featureChips = (p.features ?? [])
    .map((f) => `<span class="chip">${escapeHtml(f)}</span>`)
    .join('');

  const sections = Object.entries(rows)
    .map(([title, list]) => {
      const html = renderRows(list);
      if (!html) return '';
      return `
        <section class="section">
          <h2>${escapeHtml(title)} Details</h2>
          ${html}
        </section>`;
    })
    .join('');

  const description = p.description?.trim()
    ? `<section class="section"><h2>Description</h2><p class="desc">${escapeHtml(p.description).replace(/\n/g, '<br/>')}</p></section>`
    : '';

  const generated = new Date().toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const filenameHint = `${(p.title || 'property').replace(/[^a-z0-9\s-]/gi, '').trim().slice(0, 60)}`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(filenameHint)}</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; background: #f3f4f6; color: #111827; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; }
    .page { max-width: 800px; margin: 24px auto; background: #fff; padding: 28px 32px; }
    .header { display: flex; align-items: center; justify-content: space-between; gap: 12px; border-bottom: 2px solid #111827; padding-bottom: 12px; margin-bottom: 16px; }
    .brand { font-size: 13px; letter-spacing: 1px; text-transform: uppercase; color: #6b7280; }
    .gen { font-size: 11px; color: #9ca3af; }
    h1 { font-size: 22px; margin: 0 0 4px 0; color: #111827; }
    .meta { color: #6b7280; font-size: 12px; }
    .price { font-size: 28px; font-weight: 700; color: #111827; margin: 14px 0 4px; }
    .price-caption { color: #6b7280; font-size: 11px; }
    .badges { display: flex; gap: 6px; margin: 8px 0 18px; flex-wrap: wrap; }
    .badge { font-size: 11px; padding: 3px 8px; border-radius: 999px; background: #eef2ff; color: #3730a3; font-weight: 600; }
    .badge.green { background: #ecfdf5; color: #065f46; }
    .badge.red { background: #fef2f2; color: #b91c1c; }
    .badge.amber { background: #fffbeb; color: #92400e; }
    .cover { width: 100%; max-height: 360px; object-fit: cover; border-radius: 6px; border: 1px solid #e5e7eb; }
    .thumbs { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-top: 8px; }
    .thumbs img { width: 100%; height: 90px; object-fit: cover; border-radius: 4px; border: 1px solid #e5e7eb; }
    .section { margin-top: 18px; page-break-inside: avoid; }
    .section h2 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.6px; color: #374151; border-bottom: 1px solid #e5e7eb; padding-bottom: 6px; margin: 0 0 8px; }
    .kv-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    .kv-table th, .kv-table td { text-align: left; padding: 6px 8px; vertical-align: top; }
    .kv-table th { width: 38%; color: #6b7280; font-weight: 500; border-bottom: 1px solid #f3f4f6; }
    .kv-table td { color: #111827; font-weight: 500; border-bottom: 1px solid #f3f4f6; word-break: break-word; }
    .chip { display: inline-block; padding: 3px 8px; border-radius: 999px; background: #f1f5f9; color: #0f172a; font-size: 11px; margin: 2px 4px 2px 0; border: 1px solid #e2e8f0; }
    .desc { font-size: 13px; line-height: 1.55; color: #374151; }
    .footer { margin-top: 32px; padding-top: 12px; border-top: 1px solid #e5e7eb; color: #9ca3af; font-size: 10px; text-align: center; }

    .toolbar { position: sticky; top: 0; background: #111827; color: #fff; padding: 10px 14px; display: flex; gap: 10px; align-items: center; justify-content: space-between; }
    .toolbar button { background: #fff; color: #111827; border: 0; padding: 7px 14px; border-radius: 6px; font-weight: 600; font-size: 12px; cursor: pointer; }
    .toolbar .hint { font-size: 11px; color: #d1d5db; }

    @media print {
      html, body { background: #fff; }
      .page { margin: 0; padding: 0; max-width: 100%; }
      .toolbar { display: none !important; }
      .section { page-break-inside: avoid; }
      .cover { max-height: 320px; }
      a { color: inherit; text-decoration: none; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span class="hint">Use “Save as PDF” in the print dialog to download.</span>
    <button onclick="window.print()">Print / Save as PDF</button>
  </div>
  <div class="page">
    <div class="header">
      <div>
        <div class="brand">${escapeHtml(companyName)} • Property Listing</div>
        <h1>${escapeHtml(p.title || '(untitled property)')}</h1>
        <div class="meta">${escapeHtml(p.location || '')}</div>
      </div>
      <div class="gen">${escapeHtml(generated)}</div>
    </div>

    <div class="badges">
      <span class="badge ${p.status === 'Available' ? 'green' : p.status === 'Sold' ? 'red' : p.status === 'Rented' ? '' : 'amber'}">${escapeHtml(p.status)}</span>
      <span class="badge">${escapeHtml(p.type)}</span>
      ${p.transactionType ? `<span class="badge">${escapeHtml(p.transactionType)}</span>` : ''}
      ${p.reraApproved ? '<span class="badge green">RERA</span>' : ''}
      ${p.negotiable ? '<span class="badge amber">Negotiable</span>' : ''}
      ${p.loanAvailable ? '<span class="badge green">Loan Available</span>' : ''}
    </div>

    <div class="price">${escapeHtml(p.price ? formatPrice(p.price) : '—')}</div>
    <div class="price-caption">
      ${p.priceUnit && p.priceUnit !== 'Absolute' ? escapeHtml(p.priceUnit) : ''}
      ${p.pricePerSqft ? ` • ₹ ${p.pricePerSqft.toLocaleString('en-IN')} / sqft` : ''}
    </div>

    ${cover ? `<div class="section"><img class="cover" src="${escapeHtml(cover)}" alt="cover" crossorigin="anonymous" /></div>` : ''}
    ${extras.length > 0 ? `<div class="thumbs">${extras.map((s) => `<img src="${escapeHtml(s)}" alt="photo" crossorigin="anonymous"/>`).join('')}</div>` : ''}

    ${description}

    ${featureChips ? `<section class="section"><h2>Amenities & Features</h2><div>${featureChips}</div></section>` : ''}

    ${sections}

    <div class="footer">
      Generated by ${escapeHtml(companyName)} CRM on ${escapeHtml(generated)}
    </div>
  </div>
</body>
</html>`;
}

/**
 * Open a print-ready page in a new tab and trigger the browser print dialog
 * (user chooses "Save as PDF" in the dialog).
 */
export function downloadPropertyPdf(property: Property, companyName = 'Clear Land') {
  try {
    const html = renderPropertyPrintHtml(property, companyName);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    const w = window.open(url, '_blank');
    if (!w) {
      URL.revokeObjectURL(url);
      alert('Please allow pop-ups for this site, then try Download PDF again.');
      return;
    }

    const triggerPrint = () => {
      try {
        if (!w.closed) {
          w.focus();
          w.print();
        }
      } catch {
        /* User can click "Print / Save as PDF" in the new tab */
      }
    };

    // Give the blob page time to render (images may load slowly).
    setTimeout(triggerPrint, 1200);
    // Revoke blob URL after the tab has loaded (keeps the tab working).
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  } catch (err) {
    console.error('downloadPropertyPdf failed', err);
    alert('Could not open PDF preview. Please try again.');
  }
}
