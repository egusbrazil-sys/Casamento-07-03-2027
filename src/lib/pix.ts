// Banco Central EMV QRCPS-MPM Pix BR Code generator

function normalizeAscii(text: string, maxLength: number): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9 .\-]/g, '')
    .trim()
    .slice(0, maxLength);
}

function formatField(id: string, value: string): string {
  const len = value.length.toString().padStart(2, '0');
  return `${id}${len}${value}`;
}

function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export interface PixPayloadOptions {
  key: string;
  name: string;
  city?: string;
  amount: number;
  txId?: string;
}

export function generatePixPayload({
  key,
  name,
  city = 'Barreiras',
  amount,
  txId = 'CASAMENTOLJ',
}: PixPayloadOptions): string {
  const cleanKey = key.trim();
  const cleanName = normalizeAscii(name, 25) || 'NOIVOS';
  const cleanCity = normalizeAscii(city, 15) || 'BRASIL';
  const cleanTxId = normalizeAscii(txId, 25).replace(/\s+/g, '') || '***';

  const gui = formatField('00', 'br.gov.bcb.pix');
  const pixKeyField = formatField('01', cleanKey);
  const merchantAccountInfo = formatField('26', `${gui}${pixKeyField}`);

  const payloadFormatIndicator = formatField('00', '01');
  const merchantCategoryCode = formatField('52', '0000');
  const transactionCurrency = formatField('53', '986');
  const transactionAmount =
    amount > 0 ? formatField('54', amount.toFixed(2)) : '';
  const countryCode = formatField('58', 'BR');
  const merchantName = formatField('59', cleanName);
  const merchantCity = formatField('60', cleanCity);
  const additionalData = formatField('62', formatField('05', cleanTxId));

  const payloadWithoutCrc =
    `${payloadFormatIndicator}` +
    `${merchantAccountInfo}` +
    `${merchantCategoryCode}` +
    `${transactionCurrency}` +
    `${transactionAmount}` +
    `${countryCode}` +
    `${merchantName}` +
    `${merchantCity}` +
    `${additionalData}` +
    `6304`;

  const crc = crc16Ccitt(payloadWithoutCrc);
  return `${payloadWithoutCrc}${crc}`;
}
