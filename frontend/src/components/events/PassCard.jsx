/**
 * The event pass: one QR for the whole registration, plus what the gate needs
 * to see. Download saves it as a PDF; Copy link copies the pass page link.
 * There is no email or SMS, so this is how a pass reaches the attendee.
 *
 * The pass itself is laid out with plain blocks, a table and inline colours
 * (no flex, gradients-as-classes or ring shadows): html2canvas, which makes the
 * PDF, mis-measures text inside flex rows and drops inset shadows, which
 * jumbled the dates and lost the status pill in downloaded passes.
 */
import React, { useRef, useState } from 'react';
import { QRCode, message } from 'antd';
import { Check, Copy, Download } from 'lucide-react';
import { copyText, fmtDate, fmtTime, REG_STATUS } from './eventUtils';

const INK = '#191970';
const MUTED = '#45458D';
const SUBTLE = '#62669F';
const LINE = '#DDE3FF';

const STATUS_STYLE = {
  CONFIRMED: { background: '#DCFCE7', color: '#15803D', border: '1px solid #86EFAC' },
  PENDING: { background: '#FEF3C7', color: '#B45309', border: '1px solid #FCD34D' },
  REJECTED: { background: '#FEE2E2', color: '#B91C1C', border: '1px solid #FCA5A5' },
  CANCELLED: { background: '#EEF0FF', color: SUBTLE, border: `1px solid ${LINE}` },
};

const Row = ({ label, children }) => (
  <tr>
    <td style={{ padding: '0 12px 10px 0', verticalAlign: 'top', whiteSpace: 'nowrap', color: SUBTLE, fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
      {label}
    </td>
    <td style={{ padding: '0 0 10px', verticalAlign: 'top', color: INK, fontSize: 14, lineHeight: '20px', wordBreak: 'break-word' }}>{children}</td>
  </tr>
);

const PassCard = ({ pass, link, compact = false }) => {
  const ref = useRef(null);
  const [copied, setCopied] = useState(false);
  const status = REG_STATUS[pass.status] || REG_STATUS.PENDING;
  const event = pass.event || {};
  const start = event.start_at;
  const end = event.end_at;
  const sameDay = start && end && start.slice(0, 10) === end.slice(0, 10);
  const qrSize = compact ? 168 : 184;

  const download = async () => {
    const { default: html2pdf } = await import('html2pdf.js');
    html2pdf()
      .set({
        margin: 10,
        filename: `pass-${pass.registration_number}.pdf`,
        image: { type: 'png', quality: 1 },
        html2canvas: { scale: 2, backgroundColor: '#ffffff', letterRendering: true },
        jsPDF: { unit: 'mm', format: 'a5', orientation: 'portrait' },
      })
      .from(ref.current)
      .save();
  };

  const copy = async () => {
    if (await copyText(link)) {
      setCopied(true);
      message.success('Pass link copied');
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const qrBlock = (
    <div style={{ textAlign: 'center' }}>
      {pass.qr ? (
        <div style={{ display: 'inline-block', padding: 8, border: `1px solid ${LINE}`, borderRadius: 12, background: '#ffffff' }}>
          <QRCode value={pass.qr} size={qrSize} bordered={false} color={INK} bgColor="#ffffff" errorLevel="M" />
        </div>
      ) : (
        <div style={{ display: 'inline-block', width: qrSize + 18, padding: '48px 16px', border: '2px dashed #C3C8F0', borderRadius: 12, color: SUBTLE, fontSize: 13, lineHeight: '18px' }}>
          {pass.status === 'PENDING' ? 'Your QR code appears here once the organiser approves.' : 'No QR code: this pass can’t be used.'}
        </div>
      )}
      <div style={{ marginTop: 8, fontFamily: 'JetBrains Mono, Consolas, monospace', fontSize: 18, fontWeight: 700, letterSpacing: '0.12em', color: INK }}>
        {pass.registration_number}
      </div>
      <div style={{ fontSize: 11, color: SUBTLE }}>Registration number</div>
    </div>
  );

  const details = (
    <div>
      {/* Coloured text with a dot, no filled box: html2canvas draws text a few
          pixels low inside boxes, which looked off-centre in downloaded passes */}
      <div style={{ fontSize: 14, fontWeight: 700, lineHeight: '20px', color: (STATUS_STYLE[pass.status] || STATUS_STYLE.PENDING).color }}>
        <span style={{ fontSize: 16, marginRight: 6 }}>●</span>{status.label}
      </div>
      {event.status === 'CANCELLED' && (
        <div style={{ marginTop: 10, padding: '8px 12px', borderRadius: 8, background: '#FEF2F2', color: '#B91C1C', fontWeight: 600, fontSize: 13 }}>
          This event has been cancelled.
        </div>
      )}
      <table style={{ marginTop: 14, borderCollapse: 'collapse', width: '100%' }}>
        <tbody>
          <Row label="When">
            {sameDay ? (
              <>
                <div style={{ fontWeight: 600 }}>{fmtDate(start)}</div>
                <div>{fmtTime(start)} – {fmtTime(end)}</div>
              </>
            ) : (
              <>
                <div><span style={{ fontWeight: 600 }}>{fmtDate(start)}</span>, {fmtTime(start)}</div>
                <div style={{ color: MUTED }}>to {fmtDate(end)}, {fmtTime(end)}</div>
              </>
            )}
          </Row>
          {event.venue && <Row label="Where">{event.venue}</Row>}
          <Row label="Who">
            <div style={{ fontWeight: 600 }}>{pass.company_name || pass.contact_name}</div>
            <div style={{ color: MUTED }}>
              {pass.registration_type} · {pass.participant_count} {pass.participant_count === 1 ? 'person' : 'people'}
            </div>
          </Row>
        </tbody>
      </table>
      {pass.participants?.length > 1 && (
        <ol style={{ margin: '0 0 0 18px', padding: 0, color: MUTED, fontSize: 13, lineHeight: '19px' }}>
          {pass.participants.slice(0, 12).map((name, i) => <li key={i}>{name}</li>)}
          {pass.participants.length > 12 && <li style={{ listStyle: 'none' }}>+ {pass.participants.length - 12} more</li>}
        </ol>
      )}
    </div>
  );

  return (
    <div className="space-y-3">
      {/* Fixed light colours: this block is what gets saved as the PDF */}
      <div ref={ref} style={{ overflow: 'hidden', borderRadius: 16, border: `1px solid ${LINE}`, background: '#ffffff', color: INK, fontFamily: 'Inter, Segoe UI, sans-serif' }}>
        <div style={{ padding: '16px 20px', color: '#ffffff', backgroundColor: '#B42AA8', backgroundImage: 'linear-gradient(120deg, #DB2777 0%, #9333EA 100%)', backgroundRepeat: 'no-repeat', backgroundSize: '100% 100%' }}>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.16em', textTransform: 'uppercase', opacity: 0.9 }}>Event pass</div>
          <div style={{ marginTop: 4, fontSize: 19, fontWeight: 700, lineHeight: '24px' }}>{event.title}</div>
          {event.organization_name && <div style={{ fontSize: 13, opacity: 0.9 }}>{event.organization_name}</div>}
        </div>

        {/* Side by side on wider screens, stacked on phones and in compact panels */}
        <div className={compact ? '' : 'hidden sm:block'} style={{ padding: 20 }}>
          {compact ? (
            <>
              {qrBlock}
              <div style={{ marginTop: 18 }}>{details}</div>
            </>
          ) : (
            <table style={{ borderCollapse: 'collapse', width: '100%' }}>
              <tbody>
                <tr>
                  <td style={{ verticalAlign: 'top', paddingRight: 24, width: qrSize + 24 }}>{qrBlock}</td>
                  <td style={{ verticalAlign: 'top' }}>{details}</td>
                </tr>
              </tbody>
            </table>
          )}
        </div>
        {!compact && (
          <div className="sm:hidden" style={{ padding: 20 }}>
            {qrBlock}
            <div style={{ marginTop: 18 }}>{details}</div>
          </div>
        )}

        <div style={{ borderTop: `1px dashed ${LINE}`, padding: '10px 20px', fontSize: 12, color: SUBTLE, background: '#F8F9FF' }}>
          {pass.qr && (pass.participant_count > 1
            ? 'One QR for everyone on this registration. At the entrance, staff tick who has arrived.'
            : 'Show this QR code at the entrance.')}
          {!pass.qr && pass.status === 'PENDING' && 'Keep this pass. The QR code appears here once the organiser approves.'}
          {!pass.qr && pass.status !== 'PENDING' && 'This pass can’t be used for entry.'}
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <button type="button" onClick={download} className="ah-btn ah-btn-md ah-btn-primary w-full sm:w-auto">
          <Download className="h-4 w-4" aria-hidden="true" /> Download pass (PDF)
        </button>
        {link && (
          <button type="button" onClick={copy} className="ah-btn ah-btn-md ah-btn-secondary w-full sm:w-auto">
            {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
            {copied ? 'Copied' : 'Copy pass link'}
          </button>
        )}
      </div>
    </div>
  );
};

export default PassCard;
