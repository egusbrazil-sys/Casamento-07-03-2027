import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';
const DEFAULT_INFINITEPAY_API_URL = 'https://api.checkout.infinitepay.io/links';

const ADMIN_EMAILS = ['laiannylealmelo@gmail.com', 'leallaianny071@gmail.com'];
const ADMIN_UIDS = ['OPy0EcqEcwgP49pDivshfptzNpt1', 'JXk2GPDbgOZzJjXhtkzvCjdQlxf2'];
const UPLOAD_DIR = path.resolve(__dirname, 'uploaded_media');
const PUBLIC_DIR = path.resolve(__dirname, 'public');
const PUBLIC_UPLOADS_DIR = path.resolve(PUBLIC_DIR, 'uploads');
const PUBLIC_SITE_DATA_DIR = path.resolve(PUBLIC_DIR, 'site-data');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(PUBLIC_UPLOADS_DIR, { recursive: true });
fs.mkdirSync(PUBLIC_SITE_DATA_DIR, { recursive: true });

let FIREBASE_PROJECT_ID = (process.env.FIREBASE_PROJECT_ID || '').trim();
let FIREBASE_CONFIG_API_KEY = '';
try {
  const cfgRaw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
  const cfg = JSON.parse(cfgRaw) as { projectId?: string; apiKey?: string };
  if (cfg?.projectId && !FIREBASE_PROJECT_ID) {
    FIREBASE_PROJECT_ID = cfg.projectId.trim();
  }
  if (cfg?.apiKey) {
    FIREBASE_CONFIG_API_KEY = cfg.apiKey.trim();
  }
} catch {
  // ignore if config file missing
}
const FIREBASE_ENV_WEB_API_KEY = (process.env.FIREBASE_WEB_API_KEY || '').trim();

const GITHUB_OWNER_REGEX = /^[a-zA-Z0-9-]+$/;
const GITHUB_REPO_REGEX = /^[a-zA-Z0-9._-]+$/;
const GITHUB_BRANCH_REGEX = /^[a-zA-Z0-9._/-]+$/;
const GITHUB_MAX_COMMIT_BYTES = 25 * 1024 * 1024; // 25 MB GitHub Contents API safe limit

function getServerGitHubConfig() {
  const token = (process.env.GITHUB_TOKEN || '').trim();
  const rawOwner = (process.env.GITHUB_OWNER || '').trim();
  const rawRepo = (process.env.GITHUB_REPO || '').trim();
  const rawBranch = (process.env.GITHUB_BRANCH || 'main').trim() || 'main';
  const rawBasePath = (process.env.GITHUB_BASE_PATH || '').trim().replace(/^\/+|\/+$/g, '');

  const owner = GITHUB_OWNER_REGEX.test(rawOwner) ? rawOwner : '';
  const repo = GITHUB_REPO_REGEX.test(rawRepo) ? rawRepo : '';
  const branch = GITHUB_BRANCH_REGEX.test(rawBranch) && !rawBranch.includes('..') ? rawBranch : 'main';
  const basePath = rawBasePath && !rawBasePath.includes('..') && /^[a-zA-Z0-9._/-]+$/.test(rawBasePath) ? rawBasePath : '';

  const missing: string[] = [];
  if (!token) missing.push('GITHUB_TOKEN');
  if (!owner) missing.push('GITHUB_OWNER');
  if (!repo) missing.push('GITHUB_REPO');

  return {
    configured: Boolean(token && owner && repo),
    token,
    owner,
    repo,
    branch,
    basePath,
    missing,
  };
}

function buildGitHubRepoPath(subPath: string, basePath: string): string {
  const cleanSub = subPath.replace(/^\/+/, '');
  if (!cleanSub || cleanSub.includes('..') || !/^[a-zA-Z0-9._/-]+$/.test(cleanSub)) {
    throw new Error('Caminho de arquivo inválido para o repositório GitHub.');
  }
  return basePath ? `${basePath}/${cleanSub}` : cleanSub;
}

function encodeGitHubRepoPath(repoPath: string): string {
  return repoPath.split('/').map((seg) => encodeURIComponent(seg)).join('/');
}

async function fetchGitHubFileSha(params: {
  token: string;
  owner: string;
  repo: string;
  branch: string;
  repoPath: string;
}): Promise<string | undefined> {
  const url = `https://api.github.com/repos/${encodeURIComponent(params.owner)}/${encodeURIComponent(params.repo)}/contents/${encodeGitHubRepoPath(params.repoPath)}?ref=${encodeURIComponent(params.branch)}&_ts=${Date.now()}`;
  const resp = await fetch(url, {
    method: 'GET',
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${params.token}`,
      Accept: 'application/vnd.github+json',
      'Cache-Control': 'no-cache',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'CasamentoSiteSync/1.0',
    },
  });
  if (resp.status === 404) return undefined;
  if (!resp.ok) {
    const errData = await resp.json().catch(() => ({}));
    const err: any = new Error(errData?.message || `Falha ao consultar GitHub (${resp.status}).`);
    err.status = resp.status;
    throw err;
  }
  const data = (await resp.json()) as { sha?: string };
  return typeof data?.sha === 'string' ? data.sha : undefined;
}

const githubCommitMutexByBranch = new Map<string, Promise<unknown>>();

function runSerializedByGitHubBranch<T>(branchKey: string, fn: () => Promise<T>): Promise<T> {
  const previous = githubCommitMutexByBranch.get(branchKey) || Promise.resolve();
  const nextPromise = previous.catch(() => undefined).then(fn);
  githubCommitMutexByBranch.set(branchKey, nextPromise);
  nextPromise.finally(() => {
    if (githubCommitMutexByBranch.get(branchKey) === nextPromise) {
      githubCommitMutexByBranch.delete(branchKey);
    }
  });
  return nextPromise;
}

type GitHubCommitErrorCode =
  | 'GITHUB_UNCONFIGURED'
  | 'GITHUB_FILE_TOO_LARGE'
  | 'GITHUB_TOKEN_INVALID'
  | 'GITHUB_PERMISSION_DENIED'
  | 'GITHUB_REPO_NOT_FOUND'
  | 'GITHUB_API_ERROR'
  | 'GITHUB_NETWORK_ERROR';

function classifyGitHubApiFailure(status: number, rawMessage?: string): { errorCode: GitHubCommitErrorCode; message: string } {
  const details = rawMessage ? ` (${rawMessage})` : '';
  if (status === 401) {
    return {
      errorCode: 'GITHUB_TOKEN_INVALID',
      message: `Token do GitHub (GITHUB_TOKEN) inválido ou expirado no servidor${details}. Sua sessão de administrador está ok, mas o token do GitHub precisa ser atualizado nas variáveis de ambiente.`,
    };
  }
  if (status === 403) {
    return {
      errorCode: 'GITHUB_PERMISSION_DENIED',
      message: `Permissão negada pela API do GitHub${details}. Confirme se o GITHUB_TOKEN possui permissão de escrita (Contents: Read and write) neste repositório.`,
    };
  }
  if (status === 404) {
    return {
      errorCode: 'GITHUB_REPO_NOT_FOUND',
      message: `Repositório ou branch do GitHub não encontrado${details}. Confira GITHUB_OWNER, GITHUB_REPO e GITHUB_BRANCH.`,
    };
  }
  return {
    errorCode: 'GITHUB_API_ERROR',
    message: `Erro na API do GitHub (${status})${details || ': não foi possível gravar o arquivo no repositório.'}`,
  };
}

async function commitBufferToGitHub(params: {
  repoRelativePath: string;
  contentBuffer: Buffer;
  message: string;
  assumeNewFile?: boolean;
}): Promise<{
  ok: boolean;
  commitSha?: string;
  repoPath?: string;
  rawUrl?: string;
  htmlUrl?: string;
  error?: string;
  errorCode?: GitHubCommitErrorCode;
}> {
  const cfg = getServerGitHubConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      errorCode: 'GITHUB_UNCONFIGURED',
      error: `Sincronização GitHub não configurada (${cfg.missing.join(', ')}).`,
    };
  }
  if (params.contentBuffer.length > GITHUB_MAX_COMMIT_BYTES) {
    return {
      ok: false,
      errorCode: 'GITHUB_FILE_TOO_LARGE',
      error: 'Arquivo maior que 25 MB excede o limite de commit direto na API do GitHub.',
    };
  }

  const repoPath = buildGitHubRepoPath(params.repoRelativePath, cfg.basePath);
  const branchKey = `${cfg.owner}/${cfg.repo}#${cfg.branch}`;

  return runSerializedByGitHubBranch(branchKey, async () => {
    const contentBase64 = params.contentBuffer.toString('base64');
    const endpoint = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${encodeGitHubRepoPath(repoPath)}`;

    const attemptPut = async (attempt: number): Promise<{ resp: Response; data: any }> => {
      const shouldFetchSha = !(params.assumeNewFile && attempt === 0);
      const sha = shouldFetchSha
        ? await fetchGitHubFileSha({
            token: cfg.token,
            owner: cfg.owner,
            repo: cfg.repo,
            branch: cfg.branch,
            repoPath,
          })
        : undefined;

      const resp = await fetch(endpoint, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${cfg.token}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'CasamentoSiteSync/1.0',
        },
        body: JSON.stringify({
          message: params.message.slice(0, 180),
          content: contentBase64,
          branch: cfg.branch,
          ...(sha ? { sha } : {}),
        }),
      });

      const data = await resp.json().catch(() => ({}));
      const msgLower = String(data?.message || '').toLowerCase();
      const isShaRace =
        resp.status === 409 ||
        (resp.status === 422 && (msgLower.includes('sha') || msgLower.includes('expected')));

      if (isShaRace && attempt < 3) {
        const delayMs = 200 * (attempt + 1) + Math.floor(Math.random() * 100);
        await new Promise((r) => setTimeout(r, delayMs));
        return attemptPut(attempt + 1);
      }
      return { resp, data };
    };

    try {
      const { resp, data } = await attemptPut(0);
      if (!resp.ok) {
        const classified = classifyGitHubApiFailure(resp.status, data?.message);
        return {
          ok: false,
          errorCode: classified.errorCode,
          error: classified.message,
        };
      }

      const cleanRawUrl = `https://raw.githubusercontent.com/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/${encodeURIComponent(cfg.branch)}/${encodeGitHubRepoPath(repoPath)}`;
      return {
        ok: true,
        commitSha: data?.commit?.sha,
        repoPath,
        rawUrl: cleanRawUrl,
        htmlUrl: data?.content?.html_url || data?.commit?.html_url,
      };
    } catch (err: any) {
      if (typeof err?.status === 'number') {
        const classified = classifyGitHubApiFailure(err.status, err?.message);
        return {
          ok: false,
          errorCode: classified.errorCode,
          error: classified.message,
        };
      }
      return {
        ok: false,
        errorCode: 'GITHUB_NETWORK_ERROR',
        error: err?.message || 'Erro de rede ao enviar arquivo para o GitHub.',
      };
    }
  });
}

function mirrorFileToDistIfBuilt(relativeFromPublic: string, sourceFilePath: string) {
  try {
    const distDir = path.resolve(__dirname, 'dist');
    if (!fs.existsSync(distDir)) return;
    const target = path.resolve(distDir, relativeFromPublic);
    if (!target.startsWith(distDir + path.sep)) return;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(sourceFilePath, target);
  } catch {
    // Non-fatal in dev mode
  }
}

const MIME_BY_EXT: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.ogv': 'video/ogg',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.jfif': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
  '.svg': 'image/svg+xml',
  '.bmp': 'image/bmp',
  '.tif': 'image/tiff',
  '.tiff': 'image/tiff',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
};

const EXT_BY_MIME: Record<string, string> = {
  'video/mp4': '.mp4',
  'video/x-m4v': '.m4v',
  'video/quicktime': '.mov',
  'video/webm': '.webm',
  'video/x-matroska': '.mkv',
  'video/ogg': '.ogv',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/pjpeg': '.jpg',
  'image/png': '.png',
  'image/x-png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/avif': '.avif',
  'image/heic': '.heic',
  'image/heif': '.heif',
  'image/x-heic': '.heic',
  'image/x-heif': '.heif',
  'image/heic-sequence': '.heic',
  'image/heif-sequence': '.heif',
  'image/svg+xml': '.svg',
  'image/bmp': '.bmp',
  'image/x-ms-bmp': '.bmp',
  'image/tiff': '.tiff',
  'image/x-icon': '.ico',
  'image/vnd.microsoft.icon': '.ico',
  'audio/mpeg': '.mp3',
  'audio/mp3': '.mp3',
  'audio/mp4': '.m4a',
  'audio/x-m4a': '.m4a',
  'audio/aac': '.aac',
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
  'audio/ogg': '.ogg',
};

function resolveUploadExtensionAndMime(
  rawFileName: string,
  rawMime: string,
  hintMediaType?: string
): { ext: string; mime: string; subdir: 'images' | 'videos' | 'audio' } | null {
  const cleanMime = String(rawMime || '').split(';')[0].trim().toLowerCase();
  const rawExt = path.extname(String(rawFileName || '')).toLowerCase();

  let ext = MIME_BY_EXT[rawExt] ? rawExt : EXT_BY_MIME[cleanMime] || '';
  if (!ext) {
    if (cleanMime.startsWith('image/')) ext = '.jpg';
    else if (cleanMime.startsWith('video/')) ext = '.mp4';
    else if (cleanMime.startsWith('audio/')) ext = '.mp3';
    else if (hintMediaType === 'video') ext = '.mp4';
    else if (hintMediaType === 'audio') ext = '.mp3';
    else if (hintMediaType === 'image') ext = '.jpg';
  }
  if (!ext || !MIME_BY_EXT[ext]) return null;

  const mime = MIME_BY_EXT[ext];
  const subdir: 'images' | 'videos' | 'audio' = mime.startsWith('video/')
    ? 'videos'
    : mime.startsWith('audio/')
    ? 'audio'
    : 'images';

  return { ext, mime, subdir };
}

type AuthVerifyErrorCode =
  | 'FIREBASE_SESSION_MISSING'
  | 'FIREBASE_SESSION_EXPIRED'
  | 'FIREBASE_SERVER_KEY_INVALID'
  | 'FIREBASE_ADMIN_FORBIDDEN'
  | 'FIREBASE_EMAIL_UNVERIFIED'
  | 'FIREBASE_AUTH_VERIFY_FAILED';

const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedFirebaseCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getFirebasePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && cachedFirebaseCerts && cachedFirebaseCerts.expiresAt > now) {
    return cachedFirebaseCerts.certs;
  }

  const resp = await fetch(FIREBASE_CERTS_URL, {
    method: 'GET',
    cache: 'no-store',
    signal: AbortSignal.timeout(6000),
    headers: { Accept: 'application/json' },
  });

  if (!resp.ok) {
    throw new Error(`Falha ao obter certificados públicos do Firebase (${resp.status}).`);
  }

  const certs = (await resp.json()) as Record<string, string>;
  if (!certs || typeof certs !== 'object' || Object.keys(certs).length === 0) {
    throw new Error('Certificados públicos do Firebase vazios.');
  }

  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.min(86400, Math.max(60, parseInt(maxAgeMatch[1], 10))) : 3600;
  cachedFirebaseCerts = {
    certs,
    expiresAt: now + maxAgeSec * 1000,
  };
  return certs;
}

function decodeBase64UrlJson<T>(segment: string): T | null {
  try {
    const padded = segment.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(segment.length / 4) * 4, '=');
    const jsonStr = Buffer.from(padded, 'base64').toString('utf8');
    return JSON.parse(jsonStr) as T;
  } catch {
    return null;
  }
}

interface VerifiedFirebaseJwtClaims {
  aud?: string;
  iss?: string;
  sub?: string;
  exp?: number;
  iat?: number;
  auth_time?: number;
  email?: string;
  email_verified?: boolean;
  firebase?: { sign_in_provider?: string };
}

type CryptoVerifyOutcome =
  | { status: 'ok'; claims: VerifiedFirebaseJwtClaims }
  | { status: 'expired'; message: string }
  | { status: 'invalid'; message: string }
  | { status: 'certs_unavailable'; message: string };

async function verifyFirebaseJwtCryptographically(
  idToken: string,
  projectId: string
): Promise<CryptoVerifyOutcome> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    return { status: 'invalid', message: 'Token de login inválido ou malformado.' };
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  const payload = decodeBase64UrlJson<VerifiedFirebaseJwtClaims>(payloadB64);

  if (!header || !payload || header.alg !== 'RS256' || !header.kid) {
    return { status: 'invalid', message: 'Assinatura do token Firebase inválida.' };
  }

  let certs: Record<string, string>;
  try {
    certs = await getFirebasePublicCerts(false);
    if (!certs[header.kid]) {
      certs = await getFirebasePublicCerts(true);
    }
  } catch (err: any) {
    return { status: 'certs_unavailable', message: err?.message || 'Certificados públicos indisponíveis.' };
  }

  const certPem = certs[header.kid];
  if (!certPem) {
    return { status: 'invalid', message: 'Chave pública do token Firebase não reconhecida.' };
  }

  let signatureValid = false;
  try {
    const paddedSig = signatureB64
      .replace(/-/g, '+')
      .replace(/_/g, '/')
      .padEnd(Math.ceil(signatureB64.length / 4) * 4, '=');
    const signatureBuf = Buffer.from(paddedSig, 'base64');
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    signatureValid = verifier.verify(certPem, signatureBuf);
  } catch {
    signatureValid = false;
  }

  if (!signatureValid) {
    return { status: 'invalid', message: 'Assinatura criptográfica do token inválida.' };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec - 60) {
    return { status: 'expired', message: 'Sua sessão de login expirou. Clique em "Entrar novamente" para renovar.' };
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    return { status: 'invalid', message: 'Data de emissão do token inválida.' };
  }
  if (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + 300) {
    return { status: 'invalid', message: 'Horário de autenticação do token inválido.' };
  }
  if (payload.aud !== projectId || payload.iss !== `https://securetoken.google.com/${projectId}`) {
    return { status: 'invalid', message: 'Token não pertence ao projeto Firebase configurado.' };
  }
  if (typeof payload.sub !== 'string' || !payload.sub.trim() || payload.sub.length > 128) {
    return { status: 'invalid', message: 'Identificador de usuário ausente no token.' };
  }
  if (payload.firebase?.sign_in_provider === 'anonymous') {
    return { status: 'invalid', message: 'Sessões anônimas não têm permissão de administrador.' };
  }

  return { status: 'ok', claims: payload };
}

async function verifyFirebaseTokenViaIdentityToolkitFallback(idToken: string): Promise<{
  ok: boolean;
  status: number;
  error?: string;
  errorCode?: AuthVerifyErrorCode;
  uid?: string;
  email?: string;
  emailVerified?: boolean;
}> {
  const candidateKeys = Array.from(new Set([FIREBASE_CONFIG_API_KEY, FIREBASE_ENV_WEB_API_KEY].filter(Boolean)));
  if (candidateKeys.length === 0) {
    return {
      ok: false,
      status: 502,
      errorCode: 'FIREBASE_AUTH_VERIFY_FAILED',
      error: 'Não foi possível validar sua sessão no Firebase agora. Tente novamente em instantes.',
    };
  }

  for (const apiKey of candidateKeys) {
    try {
      const resp = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          signal: AbortSignal.timeout(6000),
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        }
      );
      const data = (await resp.json().catch(() => ({}))) as {
        users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
        error?: { message?: string; code?: number };
      };

      if (!resp.ok) {
        const firebaseErrCode = String(data?.error?.message || '').trim().toUpperCase();
        const isApiKeyRejection =
          firebaseErrCode.includes('API_KEY') ||
          firebaseErrCode.includes('API KEY') ||
          firebaseErrCode.includes('KEY NOT VALID') ||
          firebaseErrCode.includes('PERMISSION_DENIED') ||
          firebaseErrCode.includes('IP_ADDRESS_BLOCKED') ||
          firebaseErrCode.includes('REFERER_BLOCKED');

        if (isApiKeyRejection) {
          continue;
        }

        if (
          firebaseErrCode.includes('TOKEN_EXPIRED') ||
          firebaseErrCode.includes('INVALID_ID_TOKEN') ||
          firebaseErrCode.includes('USER_NOT_FOUND') ||
          firebaseErrCode.includes('USER_DISABLED') ||
          firebaseErrCode.includes('CREDENTIAL_TOO_OLD')
        ) {
          return {
            ok: false,
            status: 401,
            errorCode: 'FIREBASE_SESSION_EXPIRED',
            error: 'Sua sessão de login expirou ou foi invalidada. Clique em "Entrar novamente" para renovar e concluir o upload.',
          };
        }

        return {
          ok: false,
          status: resp.status >= 500 ? 502 : 401,
          errorCode: 'FIREBASE_AUTH_VERIFY_FAILED',
          error: `Não foi possível validar a sessão no Firebase (${firebaseErrCode || resp.status}). Tente novamente.`,
        };
      }

      const user = data?.users?.[0];
      return {
        ok: true,
        status: 200,
        uid: user?.localId,
        email: user?.email,
        emailVerified: user?.emailVerified,
      };
    } catch {
      continue;
    }
  }

  return {
    ok: false,
    status: 503,
    errorCode: 'FIREBASE_SERVER_KEY_INVALID',
    error: 'Falha temporária na verificação do Firebase no servidor. Tente enviar novamente em alguns segundos.',
  };
}

async function verifyFirebaseAdminToken(
  authHeader?: string
): Promise<{ ok: boolean; status: number; error?: string; errorCode?: AuthVerifyErrorCode }> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      status: 401,
      errorCode: 'FIREBASE_SESSION_MISSING',
      error: 'Sessão de administrador não encontrada. Entre no painel antes de enviar mídias.',
    };
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 8192) {
    return {
      ok: false,
      status: 401,
      errorCode: 'FIREBASE_SESSION_EXPIRED',
      error: 'Token de login inválido ou malformado. Clique em "Entrar novamente" no painel.',
    };
  }

  let verifiedUid = '';
  let verifiedEmail = '';
  let verifiedEmailFlag = false;

  if (FIREBASE_PROJECT_ID) {
    const cryptoResult = await verifyFirebaseJwtCryptographically(idToken, FIREBASE_PROJECT_ID);
    if (cryptoResult.status === 'ok') {
      verifiedUid = String(cryptoResult.claims.sub || '').trim();
      verifiedEmail = String(cryptoResult.claims.email || '').trim().toLowerCase();
      verifiedEmailFlag = cryptoResult.claims.email_verified === true;
    } else if (cryptoResult.status === 'expired' || cryptoResult.status === 'invalid') {
      return {
        ok: false,
        status: 401,
        errorCode: 'FIREBASE_SESSION_EXPIRED',
        error: cryptoResult.message,
      };
    } else {
      const fallbackRes = await verifyFirebaseTokenViaIdentityToolkitFallback(idToken);
      if (!fallbackRes.ok) {
        return {
          ok: false,
          status: fallbackRes.status,
          errorCode: fallbackRes.errorCode,
          error: fallbackRes.error,
        };
      }
      verifiedUid = String(fallbackRes.uid || '').trim();
      verifiedEmail = String(fallbackRes.email || '').trim().toLowerCase();
      verifiedEmailFlag = fallbackRes.emailVerified === true;
    }
  } else {
    const fallbackRes = await verifyFirebaseTokenViaIdentityToolkitFallback(idToken);
    if (!fallbackRes.ok) {
      return {
        ok: false,
        status: fallbackRes.status,
        errorCode: fallbackRes.errorCode,
        error: fallbackRes.error,
      };
    }
    verifiedUid = String(fallbackRes.uid || '').trim();
    verifiedEmail = String(fallbackRes.email || '').trim().toLowerCase();
    verifiedEmailFlag = fallbackRes.emailVerified === true;
  }

  const isAuthorizedByUid = Boolean(verifiedUid && ADMIN_UIDS.includes(verifiedUid));
  const isAuthorizedByEmail = Boolean(verifiedEmail && ADMIN_EMAILS.includes(verifiedEmail));

  if (!isAuthorizedByUid && !isAuthorizedByEmail) {
    return {
      ok: false,
      status: 403,
      errorCode: 'FIREBASE_ADMIN_FORBIDDEN',
      error: 'Apenas administradores autorizados podem enviar arquivos.',
    };
  }
  if (!isAuthorizedByUid && !verifiedEmailFlag) {
    return {
      ok: false,
      status: 403,
      errorCode: 'FIREBASE_EMAIL_UNVERIFIED',
      error: 'Verifique seu e-mail de administrador antes de enviar arquivos.',
    };
  }
  return { ok: true, status: 200 };
}

interface MusicPreviewCacheEntry {
  previewUrl?: string;
  youtubeVideoId?: string;
  artworkUrl?: string;
  trackName?: string;
  artistName?: string;
  source: string;
  expiresAt: number;
}
const musicPreviewCache = new Map<string, MusicPreviewCacheEntry>();
const MUSIC_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

const VERIFIED_YOUTUBE_TRACKS: Record<string, string> = {
  'those eyes': 'b_CpWmkhwq0',
  'golden hour': '8XZ7dKan--4',
  'je te laisserai des mots': 'XZfyyk0_Yqs',
  "i guess i'm in love": 'XaaofqtzhHQ',
  'quando bate aquela saudade': 'lFxXFq2zWOo',
};

async function resolveEmbeddableYouTubeId(title: string, artist: string): Promise<string | undefined> {
  const normalized = title.trim().toLowerCase();
  for (const [key, id] of Object.entries(VERIFIED_YOUTUBE_TRACKS)) {
    if (normalized.includes(key)) {
      return id;
    }
  }
  const q = `${title} ${artist} official audio`.trim();
  if (!q) return undefined;
  try {
    const resp = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });
    if (!resp.ok) return undefined;
    const html = await resp.text();
    const candidateIds = [...new Set([...html.matchAll(/"videoId":"([a-zA-Z0-9_-]{11})"/g)].map((m) => m[1]))].slice(0, 4);
    for (const id of candidateIds) {
      try {
        const oembed = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${id}&format=json`);
        if (oembed.ok) return id;
      } catch {
        // try next candidate
      }
    }
  } catch {
    // non-fatal fallback
  }
  return undefined;
}

function isValidExternalHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '::1' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function getServerInfinitePayConfig() {
  const apiKey = (process.env.INFINITEPAY_API_KEY || '').trim();
  const rawEnvHandle = (process.env.INFINITEPAY_HANDLE || '').trim().replace(/^@|^\$/, '');
  // Ignore if user accidentally placed an inchk_ API key inside INFINITEPAY_HANDLE
  const serverHandle = rawEnvHandle && !rawEnvHandle.startsWith('inchk_') ? rawEnvHandle : '';
  const rawApiUrl = (process.env.INFINITEPAY_API_URL || DEFAULT_INFINITEPAY_API_URL).trim();
  const defaultApiUrl = isValidExternalHttpsUrl(rawApiUrl) ? rawApiUrl : DEFAULT_INFINITEPAY_API_URL;
  return { apiKey, serverHandle, defaultApiUrl };
}

interface OrderStatusRecord {
  order_nsu: string;
  paid: boolean;
  amount?: number;
  paid_amount?: number;
  installments?: number;
  capture_method?: string;
  transaction_nsu?: string;
  slug?: string;
  receipt_url?: string;
  createdAt: number;
  updatedAt: number;
}

const ORDER_TTL_MS = 24 * 60 * 60 * 1000;
const orderStatuses = new Map<string, OrderStatusRecord>();

function pruneExpiredOrders() {
  const cutoff = Date.now() - ORDER_TTL_MS;
  for (const [key, record] of orderStatuses.entries()) {
    if (record.updatedAt < cutoff) {
      orderStatuses.delete(key);
    }
  }
}

function isValidOrderNsu(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9._-]{4,64}$/.test(value.trim());
}

async function verifyInfinitePayPayment(params: {
  order_nsu: string;
  transaction_nsu: string;
  slug: string;
}) {
  const { apiKey, serverHandle } = getServerInfinitePayConfig();
  if (!apiKey) {
    return { ok: false, status: 503, paid: false, data: null as any };
  }

  const body: Record<string, string> = {
    order_nsu: params.order_nsu.slice(0, 64),
    transaction_nsu: params.transaction_nsu.slice(0, 128),
    slug: params.slug.slice(0, 128),
  };
  if (serverHandle) {
    body.handle = serverHandle;
  }

  const response = await fetch('https://api.checkout.infinitepay.io/payment_check', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'User-Agent': 'CasamentoCheckout/1.0',
      'X-Api-Key': apiKey,
    },
    body: JSON.stringify(body),
  });

  const data = await response.json().catch(() => ({}));
  return {
    ok: response.ok,
    status: response.status,
    paid: Boolean(response.ok && data?.paid === true),
    data,
  };
}

function streamVideoOrMediaFile(req: express.Request, res: express.Response, resolvedPath: string, fileName: string) {
  fs.stat(resolvedPath, (err, stats) => {
    if (err || !stats.isFile()) {
      return res.status(404).json({ error: 'Mídia não encontrada.' });
    }

    const ext = path.extname(fileName).toLowerCase();
    const contentType = MIME_BY_EXT[ext] || 'application/octet-stream';
    const fileSize = stats.size;
    const rangeHeader = req.headers.range;

    if (rangeHeader) {
      const match = rangeHeader.match(/bytes=(\d*)-(\d*)/);
      if (!match) {
        return res.status(416).set('Content-Range', `bytes */${fileSize}`).end();
      }
      const start = match[1] ? parseInt(match[1], 10) : 0;
      const maxChunk = 4 * 1024 * 1024;
      const requestedEnd = match[2] ? parseInt(match[2], 10) : Math.min(start + maxChunk - 1, fileSize - 1);
      const end = Math.min(requestedEnd, fileSize - 1);

      if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= fileSize) {
        return res.status(416).set('Content-Range', `bytes */${fileSize}`).end();
      }

      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
      });
      fs.createReadStream(resolvedPath, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, {
      'Content-Length': fileSize,
      'Accept-Ranges': 'bytes',
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=31536000, immutable',
    });
    fs.createReadStream(resolvedPath).pipe(res);
  });
}

async function handlePersistentMediaUpload(
  req: express.Request,
  res: express.Response,
  options?: { commitToGitHub?: boolean }
) {
  const authCheck = await verifyFirebaseAdminToken(req.headers.authorization);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({
      error: authCheck.error,
      errorCode: authCheck.errorCode,
    });
  }

  const isJsonUpload =
    typeof req.body === 'object' &&
    req.body !== null &&
    typeof (req.body as Record<string, unknown>).base64 === 'string';

  const bodyObj = isJsonUpload ? (req.body as Record<string, unknown>) : null;
  const rawFileName = isJsonUpload
    ? String(bodyObj?.fileName || 'media.jpg').slice(0, 128)
    : decodeURIComponent(String(req.headers['x-file-name'] || 'media.mp4')).slice(0, 128);
  const rawMime = isJsonUpload
    ? String(bodyObj?.mimeType || req.headers['x-file-mime'] || '')
    : String(req.headers['x-file-mime'] || '');
  const hintMediaType = isJsonUpload ? String(bodyObj?.mediaType || '') : '';

  const resolvedMedia = resolveUploadExtensionAndMime(rawFileName, rawMime, hintMediaType);
  if (!resolvedMedia) {
    return res.status(400).json({ error: 'Formato de arquivo não suportado.' });
  }

  const rawFolderHeader = isJsonUpload
    ? String(bodyObj?.folder || req.headers['x-upload-folder'] || 'geral')
    : String(req.headers['x-upload-folder'] || 'geral');

  const safeFolderRaw =
    rawFolderHeader
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_')
      .slice(0, 32) || 'geral';

  const finalExt = resolvedMedia.ext;
  const finalMime = resolvedMedia.mime;
  const finalSubdir = resolvedMedia.subdir;
  const uniqueStamp = `${safeFolderRaw}-${Date.now()}-${crypto.randomUUID()}`;
  const safeFileName = `${uniqueStamp}${finalExt}`;
  const targetSubdir = path.resolve(PUBLIC_UPLOADS_DIR, finalSubdir);
  fs.mkdirSync(targetSubdir, { recursive: true });
  const targetPath = path.resolve(targetSubdir, safeFileName);
  if (!targetPath.startsWith(PUBLIC_UPLOADS_DIR + path.sep)) {
    return res.status(400).json({ error: 'Nome de arquivo inválido.' });
  }

  const finalizeWrittenBuffer = async (rawBuffer: Buffer) => {
    const buffer = rawBuffer;
    mirrorFileToDistIfBuilt(`uploads/${finalSubdir}/${safeFileName}`, targetPath);

    let githubSynced = false;
    let commitSha: string | undefined;
    let githubRawUrl: string | undefined;
    let githubError: string | undefined;
    let githubErrorCode: GitHubCommitErrorCode | undefined;

    const shouldTryGitHub = options?.commitToGitHub !== false;
    const ghCfg = getServerGitHubConfig();
    if (shouldTryGitHub && ghCfg.configured && buffer.length <= GITHUB_MAX_COMMIT_BYTES) {
      try {
        const ghRes = await commitBufferToGitHub({
          repoRelativePath: `public/uploads/${finalSubdir}/${safeFileName}`,
          contentBuffer: buffer,
          message: `chore(media): upload ${finalSubdir}/${safeFileName} via Painel Admin`,
          assumeNewFile: true,
        });
        githubSynced = ghRes.ok;
        commitSha = ghRes.commitSha;
        githubRawUrl = ghRes.rawUrl;
        githubError = ghRes.error;
        githubErrorCode = ghRes.errorCode;
      } catch (err: any) {
        githubErrorCode = 'GITHUB_NETWORK_ERROR';
        githubError = err?.message || 'Erro ao enviar mídia para o GitHub.';
      }
    } else if (shouldTryGitHub && ghCfg.configured && buffer.length > GITHUB_MAX_COMMIT_BYTES) {
      githubErrorCode = 'GITHUB_FILE_TOO_LARGE';
      githubError = 'Arquivo maior que 25 MB salvo localmente no servidor.';
    }

    return res.status(201).json({
      url: `/uploads/${finalSubdir}/${safeFileName}`,
      fileName: safeFileName,
      subdir: finalSubdir,
      size: buffer.length,
      mime: finalMime,
      githubSynced,
      commitSha,
      githubRawUrl,
      githubError,
      githubErrorCode,
    });
  };

  if (isJsonUpload) {
    try {
      const cleanBase64 = String(bodyObj?.base64 || '')
        .replace(/^data:[^;]*;base64,/i, '')
        .replace(/\s+/g, '');
      if (!cleanBase64) {
        return res.status(400).json({ error: 'Conteúdo Base64 da mídia está vazio.' });
      }
      const buffer = Buffer.from(cleanBase64, 'base64');
      if (!buffer || buffer.length === 0) {
        return res.status(400).json({ error: 'Não foi possível decodificar o Base64 da mídia.' });
      }
      await fs.promises.writeFile(targetPath, buffer);
      return await finalizeWrittenBuffer(buffer);
    } catch (err: any) {
      console.error('JSON base64 media write error:', err);
      fs.unlink(targetPath, () => {});
      return res.status(500).json({ error: err?.message || 'Erro ao gravar arquivo de mídia no servidor.' });
    }
  }

  let bytesWritten = 0;
  let finished = false;
  const writeStream = fs.createWriteStream(targetPath, { flags: 'wx' });

  const cleanupOnAbort = () => {
    if (finished) return;
    finished = true;
    writeStream.destroy();
    fs.unlink(targetPath, () => {});
  };

  req.on('aborted', cleanupOnAbort);
  req.on('data', (chunk: Buffer) => {
    bytesWritten += chunk.length;
  });

  writeStream.on('error', (err) => {
    console.error('Media stream write error:', err);
    if (!finished) {
      finished = true;
      fs.unlink(targetPath, () => {});
      if (!res.headersSent) {
        res.status(500).json({ error: 'Erro ao gravar arquivo de mídia no servidor.' });
      }
    }
  });

  writeStream.on('finish', async () => {
    if (finished) return;
    finished = true;
    try {
      const buffer = await fs.promises.readFile(targetPath);
      await finalizeWrittenBuffer(buffer);
    } catch (err: any) {
      console.error('Media finalize error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Erro ao finalizar envio de mídia.' });
      }
    }
  });

  req.pipe(writeStream);
}

let cachedRemoteSiteData: { jsonText: string; fetchedAt: number } | null = null;
const SITE_DATA_REMOTE_CACHE_MS = 5000;

async function startServer() {
  const app = express();

  /**
   * Sincronização oficial (Preview ais-dev <-> Site publicado ais-pre):
   * 1. O site lê em tempo real do Firestore compartilhado (banco ai-studio-casamento-057bb63d-6428-4d75-bfb4-43e78daa8624).
   * 2. Como camada redundante e para snapshot versionado no GitHub, GET /site-data/wedding-state.json
   *    sempre envia Cache-Control: no-store e busca a versão mais recente commitada no GitHub (quando configurado)
   *    antes de recorrer ao arquivo local em public/site-data ou dist/site-data.
   */
  app.get('/site-data/wedding-state.json', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    const localSnapshotPath = path.resolve(PUBLIC_SITE_DATA_DIR, 'wedding-state.json');
    const distSnapshotPath = path.resolve(__dirname, 'dist', 'site-data', 'wedding-state.json');
    const forceRefresh = req.query.refresh === '1';

    const ghCfg = getServerGitHubConfig();
    if (ghCfg.configured) {
      if (!forceRefresh && cachedRemoteSiteData && Date.now() - cachedRemoteSiteData.fetchedAt < SITE_DATA_REMOTE_CACHE_MS) {
        return res.type('application/json').send(cachedRemoteSiteData.jsonText);
      }

      try {
        const repoPath = buildGitHubRepoPath('public/site-data/wedding-state.json', ghCfg.basePath);
        const ghResp = await fetch(
          `https://api.github.com/repos/${encodeURIComponent(ghCfg.owner)}/${encodeURIComponent(ghCfg.repo)}/contents/${encodeGitHubRepoPath(repoPath)}?ref=${encodeURIComponent(ghCfg.branch)}`,
          {
            method: 'GET',
            signal: AbortSignal.timeout(4000),
            headers: {
              Authorization: `Bearer ${ghCfg.token}`,
              Accept: 'application/vnd.github.raw',
              'X-GitHub-Api-Version': '2022-11-28',
              'User-Agent': 'CasamentoSiteSync/1.0',
            },
          }
        );
        if (ghResp.ok) {
          const jsonText = await ghResp.text();
          JSON.parse(jsonText); // validate JSON before caching/serving
          cachedRemoteSiteData = { jsonText, fetchedAt: Date.now() };
          await fs.promises.writeFile(localSnapshotPath, jsonText, 'utf8').catch(() => {});
          mirrorFileToDistIfBuilt('site-data/wedding-state.json', localSnapshotPath);
          return res.type('application/json').send(jsonText);
        }
      } catch {
        // Fall through to local file snapshot
      }
    }

    const candidatePath = fs.existsSync(localSnapshotPath)
      ? localSnapshotPath
      : fs.existsSync(distSnapshotPath)
      ? distSnapshotPath
      : null;

    if (candidatePath) {
      return res.sendFile(candidatePath);
    }
    return res.status(404).json({ error: 'Snapshot inicial ainda não gerado.' });
  });

  // Serve permanent uploads and committed site-data snapshots in BOTH dev and production
  app.use('/site-data', express.static(PUBLIC_SITE_DATA_DIR, { maxAge: 0 }));

  const ALLOWED_UPLOAD_SUBDIRS = new Set(['images', 'videos', 'audio', 'shared_album']);

  const inFlightGitHubMediaFetches = new Map<string, Promise<boolean>>();

  const serveUploadedMedia = async (
    req: express.Request,
    res: express.Response,
    relSegments: string[],
    fileName: string
  ) => {
    const localPublicPath = path.resolve(PUBLIC_UPLOADS_DIR, ...relSegments);
    if (!localPublicPath.startsWith(PUBLIC_UPLOADS_DIR + path.sep)) {
      return res.status(403).json({ error: 'Acesso negado.' });
    }

    if (fs.existsSync(localPublicPath)) {
      return streamVideoOrMediaFile(req, res, localPublicPath, fileName);
    }

    // Also check flat vs subdirectory variants locally before querying GitHub
    if (relSegments.length === 1) {
      for (const sub of ALLOWED_UPLOAD_SUBDIRS) {
        const candidate = path.resolve(PUBLIC_UPLOADS_DIR, sub, fileName);
        if (fs.existsSync(candidate)) {
          return streamVideoOrMediaFile(req, res, candidate, fileName);
        }
      }
    }

    const ghCfg = getServerGitHubConfig();
    if (ghCfg.configured) {
      const fetchKey = relSegments.join('/');
      let pendingFetch = inFlightGitHubMediaFetches.get(fetchKey);
      if (!pendingFetch) {
        pendingFetch = (async () => {
          const candidateRepoPaths =
            relSegments.length > 1
              ? [`public/uploads/${relSegments.join('/')}`, `public/uploads/${fileName}`]
              : [
                  `public/uploads/${fileName}`,
                  'images',
                  'videos',
                  'audio',
                  'shared_album',
                ].map((sub) =>
                  sub.startsWith('public/') ? sub : `public/uploads/${sub}/${fileName}`
                );

          for (const candidateRel of candidateRepoPaths) {
            try {
              const repoPath = buildGitHubRepoPath(candidateRel, ghCfg.basePath);
              const ghResp = await fetch(
                `https://api.github.com/repos/${encodeURIComponent(ghCfg.owner)}/${encodeURIComponent(ghCfg.repo)}/contents/${encodeGitHubRepoPath(repoPath)}?ref=${encodeURIComponent(ghCfg.branch)}`,
                {
                  method: 'GET',
                  headers: {
                    Authorization: `Bearer ${ghCfg.token}`,
                    Accept: 'application/vnd.github.raw',
                    'X-GitHub-Api-Version': '2022-11-28',
                    'User-Agent': 'CasamentoSiteSync/1.0',
                  },
                }
              );
              if (ghResp.ok) {
                const arrBuf = await ghResp.arrayBuffer();
                const buf = Buffer.from(arrBuf);
                fs.mkdirSync(path.dirname(localPublicPath), { recursive: true });
                await fs.promises.writeFile(localPublicPath, buf);
                mirrorFileToDistIfBuilt(`uploads/${relSegments.join('/')}`, localPublicPath);
                return true;
              }
            } catch {
              // try next path candidate
            }
          }
          return false;
        })().finally(() => {
          if (inFlightGitHubMediaFetches.get(fetchKey) === pendingFetch) {
            inFlightGitHubMediaFetches.delete(fetchKey);
          }
        });
        inFlightGitHubMediaFetches.set(fetchKey, pendingFetch);
      }

      const ok = await pendingFetch;
      if (ok && fs.existsSync(localPublicPath)) {
        return streamVideoOrMediaFile(req, res, localPublicPath, fileName);
      }
    }

    return res.status(404).json({ error: 'Mídia não encontrada.' });
  };

  app.get('/uploads/:subdir/:fileName', (req, res) => {
    const subdir = String(req.params.subdir || '');
    const fileName = String(req.params.fileName || '');
    if (!ALLOWED_UPLOAD_SUBDIRS.has(subdir) || !/^[a-zA-Z0-9._-]+$/.test(fileName)) {
      return res.status(400).json({ error: 'Arquivo inválido.' });
    }
    return void serveUploadedMedia(req, res, [subdir, fileName], fileName);
  });

  app.get('/uploads/:fileName', (req, res) => {
    const fileName = String(req.params.fileName || '');
    if (!/^[a-zA-Z0-9._-]+$/.test(fileName)) {
      return res.status(400).json({ error: 'Arquivo inválido.' });
    }
    return void serveUploadedMedia(req, res, [fileName], fileName);
  });

  const mediaJsonParser = express.json({ limit: '45mb' });

  // Streaming or clean-base64 JSON upload endpoint -> saved in public/uploads/{images,videos,audio} + committed to GitHub
  app.post('/api/media/upload', mediaJsonParser, (req, res) => {
    const skipGitHub = String(req.headers['x-skip-github'] || '').trim() === '1';
    void handlePersistentMediaUpload(req, res, { commitToGitHub: !skipGitHub });
  });

  app.post('/api/github/upload-media', mediaJsonParser, (req, res) => {
    void handlePersistentMediaUpload(req, res, { commitToGitHub: true });
  });

  // Public guest upload endpoint for Álbum Compartilhado -> saved in public/uploads/shared_album + committed to GitHub
  app.post('/api/github/upload-shared-media', mediaJsonParser, async (req, res) => {
    try {
      const bodyObj =
        typeof req.body === 'object' && req.body !== null ? (req.body as Record<string, unknown>) : null;
      const cleanBase64 = String(bodyObj?.base64 || '')
        .replace(/^data:[^;]*;base64,/i, '')
        .replace(/\s+/g, '');

      if (!cleanBase64) {
        return res.status(400).json({
          error: 'Arquivo de mídia vazio.',
          errorCode: 'SHARED_MEDIA_EMPTY',
        });
      }

      const rawFileName = String(bodyObj?.fileName || 'recordacao.jpg').slice(0, 128);
      const rawMime = String(bodyObj?.mimeType || '');
      const hintMediaType = String(bodyObj?.mediaType || '');
      const resolved = resolveUploadExtensionAndMime(rawFileName, rawMime, hintMediaType);

      if (!resolved || resolved.subdir === 'audio') {
        return res.status(400).json({
          error: 'Formato não suportado para o Álbum Compartilhado. Envie fotos ou vídeos.',
          errorCode: 'SHARED_MEDIA_UNSUPPORTED',
        });
      }

      const buffer = Buffer.from(cleanBase64, 'base64');
      if (!buffer || buffer.length === 0) {
        return res.status(400).json({
          error: 'Não foi possível decodificar o arquivo enviado.',
          errorCode: 'SHARED_MEDIA_INVALID',
        });
      }
      if (buffer.length > GITHUB_MAX_COMMIT_BYTES) {
        return res.status(413).json({
          error: 'Arquivo maior que 25 MB. Comprima ou escolha um arquivo menor.',
          errorCode: 'GITHUB_FILE_TOO_LARGE',
        });
      }

      const safeFileName = `shared-${Date.now()}-${crypto.randomUUID().slice(0, 8)}${resolved.ext}`;
      const sharedDir = path.resolve(PUBLIC_UPLOADS_DIR, 'shared_album');
      fs.mkdirSync(sharedDir, { recursive: true });
      const targetPath = path.resolve(sharedDir, safeFileName);
      if (!targetPath.startsWith(PUBLIC_UPLOADS_DIR + path.sep)) {
        return res.status(400).json({ error: 'Caminho de arquivo inválido.', errorCode: 'SHARED_MEDIA_BAD_PATH' });
      }

      await fs.promises.writeFile(targetPath, buffer);
      mirrorFileToDistIfBuilt(`uploads/shared_album/${safeFileName}`, targetPath);

      let githubSynced = false;
      let commitSha: string | undefined;
      let githubRawUrl: string | undefined;
      let githubError: string | undefined;
      let githubErrorCode: GitHubCommitErrorCode | undefined;

      const ghCfg = getServerGitHubConfig();
      if (ghCfg.configured) {
        try {
          const ghRes = await commitBufferToGitHub({
            repoRelativePath: `public/uploads/shared_album/${safeFileName}`,
            contentBuffer: buffer,
            message: `chore(shared-album): upload ${safeFileName} by guest`,
            assumeNewFile: true,
          });
          githubSynced = ghRes.ok;
          commitSha = ghRes.commitSha;
          githubRawUrl = ghRes.rawUrl;
          githubError = ghRes.error;
          githubErrorCode = ghRes.errorCode;
        } catch (err: any) {
          githubErrorCode = 'GITHUB_NETWORK_ERROR';
          githubError = err?.message || 'Erro ao enviar arquivo do Álbum Compartilhado para o GitHub.';
        }
      }

      return res.status(201).json({
        ok: true,
        url: `/uploads/shared_album/${safeFileName}`,
        fileName: safeFileName,
        mediaType: resolved.subdir === 'videos' ? 'video' : 'image',
        size: buffer.length,
        mime: resolved.mime,
        githubSynced,
        commitSha,
        githubRawUrl,
        githubError,
        githubErrorCode,
      });
    } catch (err: any) {
      console.error('Shared album upload error:', err);
      return res.status(500).json({
        error: err?.message || 'Erro ao processar arquivo para o Álbum Compartilhado.',
        errorCode: 'SHARED_MEDIA_SERVER_ERROR',
      });
    }
  });

  // Admin-only authenticated proxy for CORS-safe single photo & ZIP batch download
  app.get('/api/admin/fetch-media', async (req, res) => {
    const authCheck = await verifyFirebaseAdminToken(req.headers.authorization);
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({
        error: authCheck.error,
        errorCode: authCheck.errorCode,
      });
    }

    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const normalizedHttpsUrl = rawUrl.startsWith('http://') ? `https://${rawUrl.slice(7)}` : rawUrl;
    if (!normalizedHttpsUrl || !isValidExternalHttpsUrl(normalizedHttpsUrl)) {
      return res.status(400).json({ error: 'URL de mídia inválida ou não permitida.' });
    }

    try {
      const targetParsed = new URL(normalizedHttpsUrl);
      const upstream = await fetch(normalizedHttpsUrl, {
        method: 'GET',
        redirect: 'follow',
        signal: AbortSignal.timeout(25000),
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
          'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
          Referer: `${targetParsed.origin}/`,
        },
      });
      if (upstream.url && !isValidExternalHttpsUrl(upstream.url)) {
        return res.status(400).json({ error: 'Redirecionamento para endereço não permitido.' });
      }
      if (!upstream.ok) {
        return res.status(upstream.status).json({ error: `Falha ao baixar mídia (${upstream.status}).` });
      }
      const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
      if (contentType.toLowerCase().includes('text/html')) {
        return res.status(422).json({ error: 'O link retornou uma página HTML em vez de imagem.' });
      }
      const contentLength = Number(upstream.headers.get('content-length') || '0');
      if (contentLength > 25 * 1024 * 1024) {
        return res.status(413).json({ error: 'Arquivo muito grande para download em lote.' });
      }
      const arrBuf = await upstream.arrayBuffer();
      const buf = Buffer.from(arrBuf);
      if (buf.byteLength > 25 * 1024 * 1024) {
        return res.status(413).json({ error: 'Arquivo muito grande para download em lote.' });
      }
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'no-store');
      return res.send(buf);
    } catch {
      return res.status(502).json({ error: 'Não foi possível buscar a mídia remota.' });
    }
  });

  // HTTP 206 Partial Content Byte-Range streaming endpoint (checks legacy uploaded_media + public/uploads)
  app.get('/api/media/:fileName', (req, res) => {
    const fileName = String(req.params.fileName || '');
    if (!/^[a-zA-Z0-9._-]+$/.test(fileName)) {
      return res.status(400).json({ error: 'Arquivo inválido.' });
    }
    const legacyPath = path.resolve(UPLOAD_DIR, fileName);
    const publicPath = path.resolve(PUBLIC_UPLOADS_DIR, fileName);
    if (!legacyPath.startsWith(UPLOAD_DIR + path.sep) || !publicPath.startsWith(PUBLIC_UPLOADS_DIR + path.sep)) {
      return res.status(403).json({ error: 'Acesso negado.' });
    }
    const targetPath = fs.existsSync(legacyPath) ? legacyPath : publicPath;
    return streamVideoOrMediaFile(req, res, targetPath, fileName);
  });

  app.use(express.json({ limit: '4mb' }));

  // Check GitHub Auto-Sync configuration status (never exposes GITHUB_TOKEN)
  app.get('/api/github/status', (_req, res) => {
    const cfg = getServerGitHubConfig();
    res.json({
      configured: cfg.configured,
      owner: cfg.owner || undefined,
      repo: cfg.repo || undefined,
      branch: cfg.branch,
      basePath: cfg.basePath || undefined,
      missing: cfg.missing,
    });
  });

  // List recent uploaded images/videos from local public/uploads + public/gifts + GitHub repository
  app.get('/api/github/list-uploads', async (_req, res) => {
    const imageMap = new Map<string, { name: string; url: string; path: string; source: 'github' | 'local' }>();
    const videoMap = new Map<string, { name: string; url: string; path: string; source: 'github' | 'local' }>();

    const registerEntry = (
      name: string,
      publicUrl: string,
      repoPath: string,
      source: 'github' | 'local'
    ) => {
      if (!name || name.startsWith('.')) return;
      if (/\.(mp4|webm|mov|m4v|mkv|ogv)$/i.test(name)) {
        if (!videoMap.has(publicUrl)) {
          videoMap.set(publicUrl, { name, url: publicUrl, path: repoPath, source });
        }
      } else if (/\.(jpe?g|jfif|png|webp|gif|avif|svg|heic|heif|bmp|tiff?|ico)$/i.test(name)) {
        if (!imageMap.has(publicUrl) || source === 'github') {
          imageMap.set(publicUrl, { name, url: publicUrl, path: repoPath, source });
        }
      }
    };

    const scanLocalDir = async (dirPath: string, urlPrefix: string, repoPrefix: string) => {
      try {
        const entries = await fs.promises.readdir(dirPath, { withFileTypes: true });
        for (const entry of entries) {
          if (!entry.isFile()) continue;
          registerEntry(entry.name, `${urlPrefix}/${entry.name}`, `${repoPrefix}/${entry.name}`, 'local');
        }
      } catch {
        // Directory may not exist yet
      }
    };

    await Promise.all([
      scanLocalDir(path.resolve(PUBLIC_UPLOADS_DIR, 'images'), '/uploads/images', 'public/uploads/images'),
      scanLocalDir(path.resolve(PUBLIC_UPLOADS_DIR, 'videos'), '/uploads/videos', 'public/uploads/videos'),
      scanLocalDir(path.resolve(PUBLIC_UPLOADS_DIR, 'shared_album'), '/uploads/shared_album', 'public/uploads/shared_album'),
      scanLocalDir(PUBLIC_UPLOADS_DIR, '/uploads', 'public/uploads'),
      scanLocalDir(path.resolve(PUBLIC_DIR, 'gifts'), '/gifts', 'public/gifts'),
    ]);

    const cfg = getServerGitHubConfig();
    if (cfg.configured) {
      const remoteDirs = [
        { repoDir: 'public/uploads/images', urlPrefix: '/uploads/images' },
        { repoDir: 'public/uploads/videos', urlPrefix: '/uploads/videos' },
        { repoDir: 'public/uploads/shared_album', urlPrefix: '/uploads/shared_album' },
        { repoDir: 'public/gifts', urlPrefix: '/gifts' },
      ];
      await Promise.all(
        remoteDirs.map(async ({ repoDir, urlPrefix }) => {
          try {
            const fullRepoDir = buildGitHubRepoPath(repoDir, cfg.basePath);
            const ghResp = await fetch(
              `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${encodeGitHubRepoPath(fullRepoDir)}?ref=${encodeURIComponent(cfg.branch)}`,
              {
                method: 'GET',
                signal: AbortSignal.timeout(4500),
                headers: {
                  Authorization: `Bearer ${cfg.token}`,
                  Accept: 'application/vnd.github+json',
                  'X-GitHub-Api-Version': '2022-11-28',
                  'User-Agent': 'CasamentoSiteSync/1.0',
                },
              }
            );
            if (!ghResp.ok) return;
            const list = (await ghResp.json()) as Array<{ name?: string; type?: string; path?: string }>;
            if (!Array.isArray(list)) return;
            for (const item of list) {
              if (item?.type !== 'file' || !item?.name) continue;
              registerEntry(
                item.name,
                `${urlPrefix}/${item.name}`,
                item.path || `${repoDir}/${item.name}`,
                'github'
              );
            }
          } catch {
            // Non-fatal fallback to local listing
          }
        })
      );
    }

    return res.json({
      ok: true,
      githubConfigured: cfg.configured,
      images: Array.from(imageMap.values()),
      videos: Array.from(videoMap.values()),
    });
  });

  // Automatically commit complete site state snapshot (settings, gifts, songs, album, whitelist) to GitHub & public/site-data
  app.post('/api/github/sync-state', async (req, res) => {
    const authCheck = await verifyFirebaseAdminToken(req.headers.authorization);
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({
        error: authCheck.error,
        errorCode: authCheck.errorCode,
      });
    }

    const { settings, gifts, songs, albumItems, whitelist, reason } = req.body || {};
    if (!settings || typeof settings !== 'object') {
      return res.status(400).json({ error: 'Dados do site ausentes para sincronização.' });
    }

    const snapshot = {
      schemaVersion: 2,
      updatedAt: new Date().toISOString(),
      reason: typeof reason === 'string' ? reason.slice(0, 120) : 'admin_save',
      settings,
      gifts: Array.isArray(gifts) ? gifts : [],
      songs: Array.isArray(songs) ? songs : [],
      albumItems: Array.isArray(albumItems) ? albumItems : [],
      whitelist: Array.isArray(whitelist) ? whitelist : [],
    };

    const jsonText = JSON.stringify(snapshot, null, 2);
    if (Buffer.byteLength(jsonText, 'utf8') > 3 * 1024 * 1024) {
      return res.status(400).json({ error: 'Snapshot muito grande para sincronização JSON.' });
    }

    const localSnapshotPath = path.resolve(PUBLIC_SITE_DATA_DIR, 'wedding-state.json');
    try {
      await fs.promises.writeFile(localSnapshotPath, jsonText, 'utf8');
      mirrorFileToDistIfBuilt('site-data/wedding-state.json', localSnapshotPath);
      cachedRemoteSiteData = { jsonText, fetchedAt: Date.now() };
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Falha ao salvar snapshot local.' });
    }

    const ghCfg = getServerGitHubConfig();
    if (!ghCfg.configured) {
      return res.status(200).json({
        ok: true,
        localSaved: true,
        githubSynced: false,
        reason: `Sincronização automática no GitHub pendente: defina ${ghCfg.missing.join(', ')} no servidor.`,
      });
    }

    const commitRes = await commitBufferToGitHub({
      repoRelativePath: 'public/site-data/wedding-state.json',
      contentBuffer: Buffer.from(jsonText, 'utf8'),
      message: `chore(site-data): atualizar dados do casamento (${snapshot.reason})`,
    });

    if (!commitRes.ok) {
      return res.status(502).json({
        ok: false,
        localSaved: true,
        githubSynced: false,
        errorCode: commitRes.errorCode,
        error: commitRes.error || 'Erro ao gravar atualização no GitHub.',
      });
    }

    return res.status(200).json({
      ok: true,
      localSaved: true,
      githubSynced: true,
      commitSha: commitRes.commitSha,
      repoPath: commitRes.repoPath,
      htmlUrl: commitRes.htmlUrl,
    });
  });

  // Dynamic full-track YouTube ID + audio preview resolver (allows seeking to exact chorus timestamps like 4:02 / 0:45)
  app.get('/api/music/preview', async (req, res) => {
    const title = typeof req.query.title === 'string' ? req.query.title.trim().slice(0, 100) : '';
    const artist = typeof req.query.artist === 'string' ? req.query.artist.trim().slice(0, 100) : '';

    if (!title && !artist) {
      return res.status(400).json({ error: 'Informe título ou artista da música.' });
    }

    const cacheKey = `${title.toLowerCase()}::${artist.toLowerCase()}`;
    const cached = musicPreviewCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return res.json(cached);
    }

    const searchTerm = `${title} ${artist}`.trim();

    try {
      const youtubeVideoId = await resolveEmbeddableYouTubeId(title, artist);
      let previewUrl: string | undefined;
      let artworkUrl: string | undefined;
      let trackName: string | undefined;
      let artistName: string | undefined;
      let source = youtubeVideoId ? 'youtube' : '';

      // 1. iTunes Search API (official HTTPS AAC/M4A fallback previews)
      try {
        const itunesResp = await fetch(
          `https://itunes.apple.com/search?term=${encodeURIComponent(searchTerm)}&media=music&entity=song&limit=6`,
          { headers: { Accept: 'application/json' } }
        );
        if (itunesResp.ok) {
          const itunesData = (await itunesResp.json()) as {
            results?: Array<{
              previewUrl?: string;
              artworkUrl100?: string;
              trackName?: string;
              artistName?: string;
            }>;
          };
          const results = Array.isArray(itunesData?.results) ? itunesData.results : [];
          const normalizedTitle = title.toLowerCase();
          const bestMatch =
            results.find(
              (r) =>
                r.previewUrl &&
                isValidExternalHttpsUrl(r.previewUrl) &&
                r.trackName?.toLowerCase().includes(normalizedTitle)
            ) || results.find((r) => r.previewUrl && isValidExternalHttpsUrl(r.previewUrl));

          if (bestMatch?.previewUrl) {
            previewUrl = bestMatch.previewUrl;
            artworkUrl =
              bestMatch.artworkUrl100 && isValidExternalHttpsUrl(bestMatch.artworkUrl100)
                ? bestMatch.artworkUrl100
                : undefined;
            trackName = bestMatch.trackName;
            artistName = bestMatch.artistName;
            source = youtubeVideoId ? 'youtube+itunes' : 'itunes';
          }
        }
      } catch {
        // continue to Deezer fallback
      }

      // 2. Fallback: Deezer public search API
      if (!previewUrl) {
        try {
          const deezerResp = await fetch(
            `https://api.deezer.com/search?q=${encodeURIComponent(searchTerm)}&limit=5`,
            { headers: { Accept: 'application/json' } }
          );
          if (deezerResp.ok) {
            const deezerData = (await deezerResp.json()) as {
              data?: Array<{
                preview?: string;
                title?: string;
                artist?: { name?: string };
                album?: { cover_medium?: string };
              }>;
            };
            const match = (deezerData?.data || []).find(
              (item) => item.preview && isValidExternalHttpsUrl(item.preview)
            );
            if (match?.preview) {
              previewUrl = match.preview;
              artworkUrl =
                match.album?.cover_medium && isValidExternalHttpsUrl(match.album.cover_medium)
                  ? match.album.cover_medium
                  : undefined;
              trackName = match.title;
              artistName = match.artist?.name;
              source = youtubeVideoId ? 'youtube+deezer' : 'deezer';
            }
          }
        } catch {
          // ignore
        }
      }

      if (youtubeVideoId || previewUrl) {
        const entry: MusicPreviewCacheEntry = {
          previewUrl,
          youtubeVideoId,
          artworkUrl,
          trackName,
          artistName,
          source: source || 'youtube',
          expiresAt: Date.now() + MUSIC_CACHE_TTL_MS,
        };
        if (musicPreviewCache.size >= 400) {
          const firstKey = musicPreviewCache.keys().next().value;
          if (firstKey) musicPreviewCache.delete(firstKey);
        }
        musicPreviewCache.set(cacheKey, entry);
        return res.json(entry);
      }

      return res.status(404).json({ error: 'Áudio não encontrado para esta faixa.' });
    } catch (error) {
      console.error('Music preview lookup error:', error);
      return res.status(500).json({ error: 'Erro ao buscar áudio da música.' });
    }
  });

  // Check if server-level InfinitePay API key or handle is configured
  app.get('/api/infinitepay/status', (_req, res) => {
    const { apiKey, serverHandle, defaultApiUrl } = getServerInfinitePayConfig();
    res.json({
      configured: Boolean(apiKey || serverHandle),
      hasApiKey: Boolean(apiKey),
      hasServerHandle: Boolean(serverHandle),
      serverHandle,
      defaultApiUrl,
    });
  });

  // InfinitePay Checkout Link Proxy (supports Pix & Card with automatic webhook notification)
  app.post('/api/infinitepay/checkout', async (req, res) => {
    try {
      const { handle, items, order_nsu, redirect_url, webhook_url, apiUrl } = req.body || {};
      const { apiKey, serverHandle, defaultApiUrl } = getServerInfinitePayConfig();

      const customApiUrl = typeof apiUrl === 'string' && apiUrl.trim() ? apiUrl.trim() : '';
      if (customApiUrl && !isValidExternalHttpsUrl(customApiUrl)) {
        return res.status(400).json({ error: 'URL da API de pagamento inválida. Utilize um endereço HTTPS válido.' });
      }
      const targetUrl = customApiUrl || defaultApiUrl;
      const targetHost = new URL(targetUrl).hostname.toLowerCase();
      const isInfinitePayHost = targetHost === 'infinitepay.io' || targetHost.endsWith('.infinitepay.io');

      const requestedHandle =
        typeof handle === 'string' && handle.trim()
          ? handle.trim().replace(/^@|^\$/, '')
          : '';
      const validRequestedHandle =
        requestedHandle && !requestedHandle.startsWith('inchk_') && /^[a-zA-Z0-9._-]+$/.test(requestedHandle)
          ? requestedHandle
          : '';

      const resolvedHandle = validRequestedHandle || serverHandle;
      const useApiKey = Boolean(apiKey && isInfinitePayHost);

      if (!useApiKey && !resolvedHandle) {
        return res.status(400).json({ error: 'Chave da API InfinitePay (INFINITEPAY_API_KEY) não configurada no servidor.' });
      }

      if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'Carrinho vazio.' });
      }

      const normalizedItems = items
        .map((item: { quantity?: unknown; price?: unknown; description?: unknown }) => {
          const quantity = Math.max(1, Math.floor(Number(item.quantity) || 1));
          const price = Math.round(Number(item.price) || 0);
          const description = String(item.description || 'Presente de Casamento').slice(0, 120);
          return { quantity, price, description };
        })
        .filter((item) => item.price > 0);

      if (normalizedItems.length === 0) {
        return res.status(400).json({ error: 'Itens inválidos para pagamento.' });
      }

      const payload: Record<string, unknown> = {
        items: normalizedItems,
      };

      // When X-Api-Key is used on InfinitePay, handle is resolved automatically from the merchant API key unless explicitly overridden
      if (!useApiKey || validRequestedHandle) {
        if (resolvedHandle) {
          payload.handle = resolvedHandle;
        }
      }

      const cleanOrderNsu = isValidOrderNsu(order_nsu) ? order_nsu.trim().slice(0, 64) : `casamento-${Date.now()}`;
      payload.order_nsu = cleanOrderNsu;

      if (typeof redirect_url === 'string' && /^https?:\/\//i.test(redirect_url.trim())) {
        payload.redirect_url = redirect_url.trim();
      }

      const reqHostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
      const inferredWebhookUrl = reqHostHeader ? `https://${reqHostHeader}/api/infinitepay/webhook` : '';
      const candidateWebhookUrl =
        typeof webhook_url === 'string' && webhook_url.trim()
          ? webhook_url.trim()
          : inferredWebhookUrl;
      if (candidateWebhookUrl && isValidExternalHttpsUrl(candidateWebhookUrl)) {
        payload.webhook_url = candidateWebhookUrl;
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'User-Agent': 'CasamentoCheckout/1.0',
      };
      if (useApiKey) {
        headers['X-Api-Key'] = apiKey;
      }

      const response = await fetch(targetUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.url) {
        return res.status(response.status || 502).json({
          error: data?.message || data?.error || 'Não foi possível gerar o link na API de pagamento.',
        });
      }

      pruneExpiredOrders();
      const now = Date.now();
      orderStatuses.set(cleanOrderNsu, {
        order_nsu: cleanOrderNsu,
        paid: false,
        createdAt: now,
        updatedAt: now,
      });

      return res.json({ url: data.url, order_nsu: cleanOrderNsu });
    } catch (error) {
      console.error('InfinitePay checkout error:', error);
      return res.status(500).json({ error: 'Erro interno ao conectar com a API de pagamento.' });
    }
  });

  // InfinitePay automatic webhook notification — always verifies payment server-side via payment_check before confirming
  app.post('/api/infinitepay/webhook', async (req, res) => {
    try {
      const { order_nsu, transaction_nsu, invoice_slug, slug, receipt_url } = req.body || {};
      const resolvedSlug = typeof invoice_slug === 'string' && invoice_slug.trim() ? invoice_slug.trim() : typeof slug === 'string' ? slug.trim() : '';

      if (!isValidOrderNsu(order_nsu) || typeof transaction_nsu !== 'string' || !transaction_nsu.trim() || !resolvedSlug) {
        return res.status(400).json({ error: 'Dados incompletos no webhook.' });
      }

      const check = await verifyInfinitePayPayment({
        order_nsu: order_nsu.trim(),
        transaction_nsu: transaction_nsu.trim(),
        slug: resolvedSlug,
      });

      if (!check.paid) {
        return res.status(400).json({ received: true, verified: false });
      }

      pruneExpiredOrders();
      const now = Date.now();
      const existing = orderStatuses.get(order_nsu.trim());
      orderStatuses.set(order_nsu.trim(), {
        order_nsu: order_nsu.trim(),
        paid: true,
        amount: check.data?.amount,
        paid_amount: check.data?.paid_amount,
        installments: check.data?.installments,
        capture_method: check.data?.capture_method,
        transaction_nsu: transaction_nsu.trim().slice(0, 128),
        slug: resolvedSlug.slice(0, 128),
        receipt_url:
          typeof receipt_url === 'string' && isValidExternalHttpsUrl(receipt_url)
            ? receipt_url
            : existing?.receipt_url,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      });

      return res.status(200).json({ received: true, verified: true });
    } catch (error) {
      console.error('InfinitePay webhook error:', error);
      return res.status(500).json({ error: 'Erro ao processar webhook de pagamento.' });
    }
  });

  // Poll automatic confirmation status for an order_nsu
  app.get('/api/infinitepay/order-status/:orderNsu', (req, res) => {
    const rawOrderNsu = req.params.orderNsu || '';
    if (!isValidOrderNsu(rawOrderNsu)) {
      return res.status(400).json({ error: 'Identificador de pedido inválido.', paid: false });
    }

    pruneExpiredOrders();
    const record = orderStatuses.get(rawOrderNsu.trim());
    if (!record) {
      return res.json({ order_nsu: rawOrderNsu.trim(), paid: false });
    }

    return res.json({
      order_nsu: record.order_nsu,
      paid: record.paid,
      amount: record.amount,
      paid_amount: record.paid_amount,
      installments: record.installments,
      capture_method: record.capture_method,
      receipt_url: record.receipt_url,
    });
  });

  // Verify payment status via InfinitePay payment_check when API Key is configured
  app.post('/api/infinitepay/payment-check', async (req, res) => {
    try {
      const { order_nsu, transaction_nsu, slug } = req.body || {};

      if (!isValidOrderNsu(order_nsu) || typeof transaction_nsu !== 'string' || !transaction_nsu.trim() || typeof slug !== 'string' || !slug.trim()) {
        return res.status(400).json({ verified: false, paid: false });
      }

      const check = await verifyInfinitePayPayment({
        order_nsu: order_nsu.trim(),
        transaction_nsu: transaction_nsu.trim(),
        slug: slug.trim(),
      });

      if (!check.ok) {
        return res.status(check.status || 502).json({ verified: false, paid: false });
      }

      if (check.paid) {
        pruneExpiredOrders();
        const now = Date.now();
        const existing = orderStatuses.get(order_nsu.trim());
        orderStatuses.set(order_nsu.trim(), {
          order_nsu: order_nsu.trim(),
          paid: true,
          amount: check.data?.amount,
          paid_amount: check.data?.paid_amount,
          installments: check.data?.installments,
          capture_method: check.data?.capture_method,
          transaction_nsu: transaction_nsu.trim().slice(0, 128),
          slug: slug.trim().slice(0, 128),
          receipt_url: existing?.receipt_url,
          createdAt: existing?.createdAt || now,
          updatedAt: now,
        });
      }

      return res.json({
        verified: check.paid,
        paid: check.paid,
        amount: check.data?.amount,
        paid_amount: check.data?.paid_amount,
        installments: check.data?.installments,
        capture_method: check.data?.capture_method,
      });
    } catch {
      return res.status(500).json({ verified: false, paid: false });
    }
  });

  // Product photo search proxy for Gift Admin (DuckDuckGo primary + Bing & Openverse fallbacks)
  app.get('/api/search-images', async (req, res) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!rawQuery) {
      return res.status(400).json({ error: 'Digite o nome do produto para pesquisar fotos.', images: [] });
    }
    const query = rawQuery.slice(0, 120);
    const seen = new Set<string>();
    const images: Array<{ url: string; thumbUrl: string; title: string }> = [];

    const addCandidate = (rawUrl?: string, rawThumb?: string, rawTitle?: string) => {
      if (images.length >= 18) return;
      const url = String(rawUrl || '').trim();
      const thumbUrl = String(rawThumb || '').trim();
      if (!url || url.length > 2048 || !isValidExternalHttpsUrl(url)) return;
      if (seen.has(url)) return;
      seen.add(url);
      images.push({
        url,
        thumbUrl: thumbUrl && thumbUrl.length <= 2048 && isValidExternalHttpsUrl(thumbUrl) ? thumbUrl : url,
        title: String(rawTitle || query).trim().slice(0, 80) || query,
      });
    };

    const userAgent =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

    try {
      // 1. Primary: DuckDuckGo Image Search (vqd token + i.js JSON)
      try {
        const ddgInit = await fetch(
          `https://duckduckgo.com/?q=${encodeURIComponent(query)}&iax=images&ia=images`,
          {
            signal: AbortSignal.timeout(8000),
            headers: {
              'User-Agent': userAgent,
              'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
            },
          }
        );
        if (ddgInit.ok) {
          const ddgHtml = await ddgInit.text();
          const vqd =
            ddgHtml.match(/vqd=([^&"']+)/i)?.[1] ||
            ddgHtml.match(/vqd%3D([^&"']+)/i)?.[1] ||
            ddgHtml.match(/"vqd"\s*:\s*"([^"]+)"/i)?.[1];
          if (vqd) {
            const ddgResp = await fetch(
              `https://duckduckgo.com/i.js?l=br-pt&o=json&q=${encodeURIComponent(query)}&vqd=${encodeURIComponent(vqd)}&f=,,,,,&p=1`,
              {
                signal: AbortSignal.timeout(8000),
                headers: {
                  'User-Agent': userAgent,
                  Referer: 'https://duckduckgo.com/',
                  Accept: 'application/json',
                },
              }
            );
            if (ddgResp.ok) {
              const ddgJson = (await ddgResp.json().catch(() => null)) as {
                results?: Array<{ image?: string; thumbnail?: string; title?: string }>;
              } | null;
              for (const item of ddgJson?.results || []) {
                addCandidate(item?.image, item?.thumbnail, item?.title);
                if (images.length >= 18) break;
              }
            }
          }
        }
      } catch {
        // Fall through to Bing/Openverse fallbacks
      }

      // 2. Fallback: Bing Image Search HTML/JSON extraction
      if (images.length < 6) {
        try {
          const bingResp = await fetch(
            `https://www.bing.com/images/search?q=${encodeURIComponent(query)}&form=HDRSC2&first=1&mkt=pt-BR`,
            {
              signal: AbortSignal.timeout(8000),
              headers: {
                'User-Agent': userAgent,
                'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
                Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
              },
            }
          );
          if (bingResp.ok) {
            const html = await bingResp.text();
            const decodeHtmlEntities = (str: string) =>
              str
                .replace(/&quot;/g, '"')
                .replace(/&amp;/g, '&')
                .replace(/&#39;/g, "'")
                .replace(/&lt;/g, '<')
                .replace(/&gt;/g, '>');

            for (const match of html.matchAll(/class="iusc"[^>]*m="([^"]+)"/gi)) {
              try {
                const meta = JSON.parse(decodeHtmlEntities(match[1])) as {
                  murl?: string;
                  turl?: string;
                  t?: string;
                };
                addCandidate(meta.murl, meta.turl, meta.t);
              } catch {
                // ignore malformed entry
              }
            }

            if (images.length < 6) {
              for (const match of html.matchAll(/murl(?:&quot;|")?\s*:\s*(?:&quot;|")(https?:\/\/[^"&]+?)(?:&quot;|")/gi)) {
                addCandidate(decodeHtmlEntities(match[1]), undefined, query);
              }
            }
          }
        } catch {
          // Fall through to Openverse fallback
        }
      }

      // 3. Fallback: Openverse public image search API
      if (images.length === 0) {
        try {
          const ovResp = await fetch(
            `https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}&page_size=18`,
            {
              signal: AbortSignal.timeout(8000),
              headers: { Accept: 'application/json', 'User-Agent': 'CasamentoSiteSync/1.0' },
            }
          );
          if (ovResp.ok) {
            const ovJson = (await ovResp.json().catch(() => null)) as {
              results?: Array<{ url?: string; thumbnail?: string; title?: string }>;
            } | null;
            for (const item of ovJson?.results || []) {
              addCandidate(item?.url, item?.thumbnail, item?.title);
            }
          }
        } catch {
          // ignore
        }
      }

      return res.json({ images });
    } catch (error) {
      console.error('Image search error:', error);
      return res.status(500).json({ error: 'Erro ao pesquisar imagens do produto.', images: [] });
    }
  });

  const LEGACY_ASSET_REDIRECTS: Record<string, string> = {
    '/assets/aistudio/Roupas_de_dorama_20261216_124723_0000_e5e8e583.png':
      '/assets/aistudio/Roupas_de_dorama_20261216_124723_0000_e5e8e583.webp',
    '/assets/aistudio/8_20250413_214156_0002_4d91bac3.png':
      '/assets/aistudio/8_20250413_214156_0002_4d91bac3.webp',
  };
  app.use((req, res, next) => {
    const target = LEGACY_ASSET_REDIRECTS[req.path];
    if (target) {
      return res.redirect(301, target);
    }
    return next();
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const COMPRESSIBLE_EXT_MIME: Record<string, string> = {
      '.js': 'application/javascript; charset=utf-8',
      '.mjs': 'application/javascript; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.svg': 'image/svg+xml',
      '.json': 'application/json; charset=utf-8',
      '.html': 'text/html; charset=utf-8',
      '.txt': 'text/plain; charset=utf-8',
    };
    const gzipAssetCache = new Map<string, { mtimeMs: number; buf: Buffer }>();

    // Zero-dependency gzip + immutable cache for hashed Vite build assets (cuts first-load JS/CSS by ~74%)
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      if (req.path.startsWith('/api/') || req.path.startsWith('/site-data/')) return next();
      const acceptEnc = String(req.headers['accept-encoding'] || '');
      if (!acceptEnc.includes('gzip')) return next();

      const relPath = req.path === '/' ? 'index.html' : req.path.replace(/^\/+/, '');
      const ext = path.extname(relPath).toLowerCase();
      const mime = COMPRESSIBLE_EXT_MIME[ext];
      if (!mime) return next();

      const absPath = path.resolve(distDir, relPath);
      if (!absPath.startsWith(distDir + path.sep) && absPath !== path.join(distDir, 'index.html')) {
        return next();
      }
      try {
        const stat = fs.statSync(absPath);
        if (!stat.isFile() || stat.size < 1024) return next();
        let cached = gzipAssetCache.get(absPath);
        if (!cached || cached.mtimeMs !== stat.mtimeMs) {
          const raw = fs.readFileSync(absPath);
          const gz = zlib.gzipSync(raw, { level: 6 });
          cached = { mtimeMs: stat.mtimeMs, buf: gz };
          if (gzipAssetCache.size > 120) {
            const firstKey = gzipAssetCache.keys().next().value;
            if (firstKey) gzipAssetCache.delete(firstKey);
          }
          gzipAssetCache.set(absPath, cached);
        }
        res.setHeader('Content-Type', mime);
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        if (ext === '.html') {
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        } else if (req.path.startsWith('/assets/')) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else {
          res.setHeader('Cache-Control', 'public, max-age=86400');
        }
        res.setHeader('Content-Length', String(cached.buf.length));
        if (req.method === 'HEAD') return res.end();
        return res.end(cached.buf);
      } catch {
        return next();
      }
    });

    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
