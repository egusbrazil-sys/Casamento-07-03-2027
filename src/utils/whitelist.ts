export interface WhitelistMatchResult {
  matched: boolean;
  matchedEntry?: string;
}

export interface RsvpWhitelistPerson {
  roleLabel: string;
  name: string;
}

export interface RsvpWhitelistValidationResult {
  valid: boolean;
  unmatched: RsvpWhitelistPerson[];
}

export interface PresetWhitelistGuest {
  name: string;
  category: 'adult' | 'child';
  initialStatus: 'confirmed' | 'pending';
}

export const PRESET_WHITELIST_GUESTS: PresetWhitelistGuest[] = [
  { name: 'Sabryne', category: 'adult', initialStatus: 'pending' },
  { name: 'Marlon', category: 'adult', initialStatus: 'pending' },
  { name: 'Poliana', category: 'adult', initialStatus: 'pending' },
  { name: 'Paulo Jean', category: 'adult', initialStatus: 'pending' },
  { name: 'Gabriel', category: 'child', initialStatus: 'pending' },
  { name: 'Pedro', category: 'child', initialStatus: 'pending' },
  { name: 'Lucilene', category: 'adult', initialStatus: 'pending' },
  { name: 'Ludmilla', category: 'adult', initialStatus: 'pending' },
  { name: 'Selma', category: 'adult', initialStatus: 'pending' },
  { name: 'Verailsa', category: 'adult', initialStatus: 'confirmed' },
  { name: 'Vanessa', category: 'adult', initialStatus: 'confirmed' },
  { name: 'Rosana', category: 'adult', initialStatus: 'confirmed' },
  { name: 'Gabrielly', category: 'adult', initialStatus: 'pending' },
  { name: 'Antônio Carlos', category: 'adult', initialStatus: 'pending' },
  { name: 'Antônio Moura', category: 'adult', initialStatus: 'pending' },
  { name: 'Kal', category: 'adult', initialStatus: 'pending' },
  { name: 'Larissa', category: 'adult', initialStatus: 'pending' },
  { name: 'Paulo Sena', category: 'adult', initialStatus: 'pending' },
  { name: 'Elisabeth', category: 'adult', initialStatus: 'pending' },
  { name: 'Lívia Vitória', category: 'adult', initialStatus: 'pending' },
];

const KNOWN_MALE_FIRST_NAMES = new Set([
  'marlon', 'paulo', 'antonio', 'kal', 'gabriel', 'pedro', 'joao', 'jose',
  'lucas', 'matheus', 'mateus', 'rafael', 'daniel', 'bruno', 'carlos', 'eduardo',
  'felipe', 'fernando', 'gustavo', 'henrique', 'igor', 'leonardo', 'marcelo',
  'marcos', 'rodrigo', 'thiago', 'tiago', 'vinicius', 'vitor', 'victor',
  'alexandre', 'andre', 'bernardo', 'caio', 'cesar', 'diego', 'diogo', 'fabio',
  'flavio', 'francisco', 'guilherme', 'heitor', 'hugo', 'leandro', 'luiz', 'luis',
  'murilo', 'nicolas', 'otavio', 'renan', 'renato', 'ricardo', 'roberto',
  'samuel', 'sergio', 'william', 'willian', 'yuri', 'arthur', 'artur', 'davi',
  'miguel', 'theo', 'enry', 'enzo', 'breno', 'cauã', 'caua', 'erick', 'eric',
  'everton', 'gilberto', 'ivo', 'jorge', 'juliano', 'julio', 'kaio', 'kauan',
  'kleber', 'luan', 'luciano', 'manoel', 'manuel', 'mauricio', 'maycon',
  'murillo', 'natan', 'nathan', 'osvaldo', 'patrick', 'pablo', 'raul', 'regis',
  'robinson', 'rodolfo', 'rogerio', 'ronaldo', 'sandro', 'saulo', 'sebastiao',
  'silvio', 'tales', 'thales', 'valdir', 'valter', 'vanderlei', 'wagner',
  'waldir', 'wallace', 'wellington', 'wesley', 'yago', 'iago', 'junior',
  'filho', 'neto',
]);

export function isLikelyMaleGuestName(name: string): boolean {
  const norm = normalizeNameString(name);
  if (!norm) return false;
  const firstToken = norm.split(' ')[0];
  return KNOWN_MALE_FIRST_NAMES.has(firstToken);
}

export function isAdultWomanGuest(
  name: string,
  category?: 'adult' | 'child'
): boolean {
  const norm = normalizeNameString(name);
  if (!norm) return false;
  const preset = PRESET_WHITELIST_GUESTS.find((p) => normalizeNameString(p.name) === norm);
  const resolvedCategory = category || preset?.category || 'adult';
  if (resolvedCategory === 'child') return false;
  return !isLikelyMaleGuestName(name);
}

export function deriveAdultWomenWhitelist(
  names: string[],
  profiles: Array<{ name: string; category?: 'adult' | 'child'; phone?: string }> = []
): string[] {
  const categoryByNorm = new Map<string, 'adult' | 'child'>();
  profiles.forEach((p) => {
    const norm = normalizeNameString(p.name);
    if (norm && p.category) {
      categoryByNorm.set(norm, p.category);
    }
  });
  const seen = new Set<string>();
  const result: string[] = [];
  for (const rawName of names) {
    const trimmed = String(rawName || '').trim();
    const norm = normalizeNameString(trimmed);
    if (!norm || seen.has(norm)) continue;
    const cat = categoryByNorm.get(norm);
    if (!isAdultWomanGuest(trimmed, cat)) continue;
    seen.add(norm);
    result.push(trimmed);
  }
  return result;
}

const NAME_CONNECTORS = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);

/**
 * Normalizes a person's name: lowercases, removes diacritics/accents, strips
 * punctuation, and collapses repeated whitespace.
 */
export function normalizeNameString(raw: string): string {
  return String(raw || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getCoreTokens(normalized: string): string[] {
  if (!normalized) return [];
  const all = normalized.split(' ').filter(Boolean);
  const withoutConnectors = all.filter((t) => !NAME_CONNECTORS.has(t));
  return withoutConnectors.length > 0 ? withoutConnectors : all;
}

function orthographicFold(token: string): string {
  if (token.length < 4) return token;
  return token
    .replace(/ph/g, 'f')
    .replace(/th/g, 't')
    .replace(/y/g, 'i')
    .replace(/(.)\1+/g, '$1');
}

function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + cost);
      }
    }
  }
  return dp[m][n];
}

function tokensMatchSafely(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length < 4 || b.length < 4) return false;
  return orthographicFold(a) === orthographicFold(b);
}

function tokensMatchPrefix(a: string, b: string): boolean {
  if (tokensMatchSafely(a, b)) return true;
  if (a.length < 4 || b.length < 4) return false;
  const foldA = orthographicFold(a);
  const foldB = orthographicFold(b);
  return (
    a.startsWith(b) ||
    b.startsWith(a) ||
    foldA.startsWith(foldB) ||
    foldB.startsWith(foldA)
  );
}

function tokensMatchWithTypo(a: string, b: string): boolean {
  if (tokensMatchSafely(a, b)) return true;
  const foldA = orthographicFold(a);
  const foldB = orthographicFold(b);
  const minLen = Math.min(foldA.length, foldB.length);
  const maxLen = Math.max(foldA.length, foldB.length);
  if (minLen < 5 || maxLen - minLen > 2) return false;

  const sameStart =
    foldA[0] === foldB[0] ||
    (foldA.length > 1 && foldB.length > 1 && foldA[0] === foldB[1] && foldA[1] === foldB[0]);
  if (!sameStart) return false;

  const dist = damerauLevenshtein(foldA, foldB);
  const maxDist = maxLen >= 7 ? 2 : 1;
  if (dist > maxDist) return false;

  const similarity = 1 - dist / maxLen;
  return similarity >= 0.65;
}

function matchAllTokensDistinct(
  requiredTokens: string[],
  availableTokens: string[],
  matcher: (a: string, b: string) => boolean = tokensMatchSafely
): boolean {
  if (requiredTokens.length === 0 || availableTokens.length < requiredTokens.length) {
    return false;
  }
  const used = new Set<number>();
  for (const req of requiredTokens) {
    let foundIdx = availableTokens.findIndex((tok, idx) => !used.has(idx) && tok === req);
    if (foundIdx === -1) {
      foundIdx = availableTokens.findIndex(
        (tok, idx) => !used.has(idx) && matcher(tok, req)
      );
    }
    if (foundIdx === -1) return false;
    used.add(foundIdx);
  }
  return true;
}

/**
 * Checks whether `candidateName` strictly matches `entry` (case & accent insensitive),
 * allowing full-name containment of all registered tokens.
 */
export function isExactWhitelistMatch(candidateName: string, entry: string): boolean {
  const normCandidate = normalizeNameString(candidateName);
  const normEntry = normalizeNameString(entry);
  if (!normCandidate || !normEntry) return false;
  if (normCandidate === normEntry) return true;

  const candCompact = normCandidate.replace(/\s+/g, '');
  const entryCompact = normEntry.replace(/\s+/g, '');
  if (candCompact === entryCompact) return true;

  const candTokens = getCoreTokens(normCandidate);
  const entryTokens = getCoreTokens(normEntry);
  if (candTokens.length === 0 || entryTokens.length === 0) return false;

  if (entryTokens.length === 1) {
    const target = entryTokens[0];
    if (candTokens.length === 1) {
      return candTokens[0] === target;
    }
    return (
      candTokens[0] === target ||
      (target.length >= 4 && candTokens.includes(target))
    );
  }

  // Entry has >= 2 core tokens: candidate must contain every exact core token of entry
  if (candTokens.length >= entryTokens.length) {
    return matchAllTokensDistinct(entryTokens, candTokens, (a, b) => a === b);
  }

  return false;
}

function doesNameMatchWithTokenMatcher(
  candidateName: string,
  entry: string,
  tokenMatcher: (a: string, b: string) => boolean,
  allowSingleTokenPrefixOnMultiWord = false
): boolean {
  const normCandidate = normalizeNameString(candidateName);
  const normEntry = normalizeNameString(entry);
  if (!normCandidate || !normEntry) return false;

  // Reject meaningless 1-2 character fragments unless entry is literally the same
  if (normCandidate.length < 3 && normCandidate !== normEntry) return false;

  if (normCandidate === normEntry) return true;

  const candCompact = normCandidate.replace(/\s+/g, '');
  const entryCompact = normEntry.replace(/\s+/g, '');
  if (candCompact === entryCompact) return true;

  const candTokens = getCoreTokens(normCandidate);
  const entryTokens = getCoreTokens(normEntry);
  if (candTokens.length === 0 || entryTokens.length === 0) return false;

  // Single-word whitelist entry (e.g. "Verailsa", "Sabryne", "Gabriel", "Kal")
  if (entryTokens.length === 1) {
    const target = entryTokens[0];
    if (candTokens.length === 1) {
      return tokenMatcher(candTokens[0], target);
    }
    return (
      tokenMatcher(candTokens[0], target) ||
      (target.length >= 4 && candTokens.some((ct) => tokenMatcher(ct, target)))
    );
  }

  // Multi-word whitelist entry (e.g. "Paulo Jean", "Antônio Carlos", "Lívia Vitória")
  if (candTokens.length >= entryTokens.length) {
    return matchAllTokensDistinct(entryTokens, candTokens, tokenMatcher);
  }

  if (allowSingleTokenPrefixOnMultiWord && candTokens.length === 1 && candTokens[0].length >= 4) {
    return tokenMatcher(candTokens[0], entryTokens[0]);
  }

  if (entryTokens.length >= 3 && candTokens.length >= 2) {
    return (
      tokenMatcher(candTokens[0], entryTokens[0]) &&
      matchAllTokensDistinct(candTokens, entryTokens, tokenMatcher)
    );
  }

  return false;
}

/**
 * Checks whether `candidateName` clearly and flexibly matches an authorized `entry`
 * from the wedding whitelist:
 * - exact normalized match (case/accent/preposition insensitive)
 * - full name containing registered name
 * - strong initial prefix / nickname (>= 4 letters, e.g. "Vera" -> "Verailsa")
 * - 1-2 character typo in 5+ letter names (e.g. "Veraisa" / "Verailza" -> "Verailsa")
 * Unrelated or unknown names are strictly rejected.
 */
export function doesNameMatchWhitelistEntry(candidateName: string, entry: string): boolean {
  return (
    doesNameMatchWithTokenMatcher(candidateName, entry, tokensMatchSafely) ||
    doesNameMatchWithTokenMatcher(candidateName, entry, tokensMatchPrefix) ||
    doesNameMatchWithTokenMatcher(candidateName, entry, tokensMatchWithTypo)
  );
}

export function matchNameAgainstWhitelist(candidateName: string, whitelist: string[]): WhitelistMatchResult {
  const cleaned = String(candidateName || '').trim();
  if (!cleaned || !Array.isArray(whitelist) || whitelist.length === 0) {
    return { matched: false };
  }

  const entries = whitelist.map((e) => String(e || '').trim()).filter(Boolean);
  const normCleaned = normalizeNameString(cleaned);

  // Pass 1: exact normalized match takes strict priority (e.g. "Gabriel" != "Gabrielly")
  for (const entry of entries) {
    if (normCleaned === normalizeNameString(entry)) {
      return { matched: true, matchedEntry: entry };
    }
  }

  // Pass 2: full name containing exact registered tokens (e.g. "Verailsa Silva Leal" -> "Verailsa")
  for (const entry of entries) {
    if (isExactWhitelistMatch(cleaned, entry)) {
      return { matched: true, matchedEntry: entry };
    }
  }

  // Pass 3: orthographic folding + strong initial prefix/nickname (e.g. "Vera" -> "Verailsa")
  for (const entry of entries) {
    if (doesNameMatchWithTokenMatcher(cleaned, entry, tokensMatchSafely)) {
      return { matched: true, matchedEntry: entry };
    }
  }
  for (const entry of entries) {
    if (doesNameMatchWithTokenMatcher(cleaned, entry, tokensMatchPrefix)) {
      return { matched: true, matchedEntry: entry };
    }
  }

  // Pass 4: tolerant 1-2 char typo matching on 5+ letter names (e.g. "Veraisa" / "Verailza" -> "Verailsa")
  for (const entry of entries) {
    if (doesNameMatchWithTokenMatcher(cleaned, entry, tokensMatchWithTypo)) {
      return { matched: true, matchedEntry: entry };
    }
  }

  return { matched: false };
}

export function validatePeopleAgainstWhitelist(
  people: RsvpWhitelistPerson[],
  whitelist: string[]
): RsvpWhitelistValidationResult {
  const unmatched: RsvpWhitelistPerson[] = [];
  for (const person of people) {
    const trimmed = String(person.name || '').trim();
    if (!trimmed) continue;
    const res = matchNameAgainstWhitelist(trimmed, whitelist);
    if (!res.matched) {
      unmatched.push({ roleLabel: person.roleLabel, name: trimmed });
    }
  }
  return {
    valid: unmatched.length === 0,
    unmatched,
  };
}

/**
 * Extracts main guest name + companion/child names written inside `observacoes`
 * (e.g. "Adultos adicionais: Maria, João | Crianças: Pedro — Recado").
 */
export function extractGuestNamesFromRsvp(rsvp: { nome: string; observacoes?: string }): string[] {
  const names: string[] = [];
  if (rsvp.nome && rsvp.nome.trim()) {
    names.push(rsvp.nome.trim());
  }
  const obs = String(rsvp.observacoes || '');
  if (!obs) return names;

  const mainSection = obs.split('—')[0] || '';
  const adultMatch = mainSection.match(/Adultos adicionais:\s*([^|]+)/i);
  if (adultMatch && adultMatch[1]) {
    adultMatch[1]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((n) => names.push(n));
  }

  const childMatch = mainSection.match(/Crianças:\s*([^|]+)/i);
  if (childMatch && childMatch[1]) {
    childMatch[1]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((n) => names.push(n));
  }

  return names;
}

export function isTestJaciariaName(name?: string): boolean {
  const norm = normalizeNameString(name || '');
  if (!norm) return false;
  return norm === 'jaciaria' || norm.split(' ').includes('jaciaria');
}

/**
 * Formats any phone string into international digits suitable for https://wa.me/...
 */
export function normalizeBrazilPhoneDigits(phone?: string): string | null {
  let digits = String(phone || '').replace(/\D+/g, '');
  if (!digits) return null;

  // Strip international exit code 00 or trunk 0
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('0') && digits.length >= 11) {
    digits = digits.slice(1);
  }

  if (digits.length < 8) return null;

  // Standard Brazilian number (10 or 11 digits without DDI 55)
  if ((digits.length === 10 || digits.length === 11) && !digits.startsWith('55')) {
    return `55${digits}`;
  }

  return digits;
}

export const OFFICIAL_WEDDING_SITE_URL = 'https://casamentolaiannyejoao.ai.studio/';

export function buildRsvpReminderWhatsAppMessage(params: {
  guestName: string;
  deadline?: string;
  siteUrl?: string;
  coupleNames?: string;
}): string {
  const guestName = String(params.guestName || 'convidado(a)').trim();
  const deadline = String(params.deadline || '07 de fevereiro de 2027').trim() || '07 de fevereiro de 2027';
  const coupleNames = String(params.coupleNames || 'Laianny & João').trim();
  const officialUrl = String(params.siteUrl || OFFICIAL_WEDDING_SITE_URL).trim() || OFFICIAL_WEDDING_SITE_URL;

  return [
    `Olá, ${guestName}! Tudo bem?`,
    ``,
    `Estamos passando com muito carinho para lembrar da sua confirmação de presença para o nosso casamento (${coupleNames}), no dia 07/03/2027 na Cachoeira Acaba Vida.`,
    ``,
    `Para confirmar é super rápido — basta seguir o passo a passo no site:`,
    `1. Acesse o link oficial do site: ${officialUrl}`,
    `2. Na seção *"Sua Presença"*, preencha seu nome (*${guestName}*), seu WhatsApp e escolha *"Sim"* ou *"Não"*.`,
    `3. Se for levar acompanhantes adultos ou crianças, informe a quantidade e o nome de cada um.`,
    `4. Clique em *"Confirmar Presença"* para finalizar.`,
    ``,
    `O prazo máximo para confirmação é até *${deadline}*.`,
    `Caso não haja confirmação até essa data limite, infelizmente não será possível incluí-lo(a) nos custos e no planejamento do casamento.`,
    ``,
    `Contamos muito com a sua resposta!`,
    `Com carinho, ${coupleNames}`,
  ].join('\n');
}

export function formatWhatsAppUrl(phone?: string, message?: string): string | null {
  const digits = normalizeBrazilPhoneDigits(phone);
  if (!digits) return null;
  const textParam = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${digits}${textParam}`;
}
