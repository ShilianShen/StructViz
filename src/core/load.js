import { LIMITS } from './validation.js';

export function parseJSON(text, name = 'JSON') {
  if (new TextEncoder().encode(text).byteLength > LIMITS.bytes) throw new Error(`${name} exceeds the 10 MiB file limit.`);
  try { return JSON.parse(text.replace(/^\uFEFF/, '')); }
  catch (error) { throw new Error(`${name} is not valid JSON: ${error.message}`); }
}

export async function readFile(file) {
  if (!file) throw new Error('Choose a JSON file first.');
  if (file.size > LIMITS.bytes) throw new Error('File exceeds the 10 MiB file limit.');
  return parseJSON(await file.text(), file.name);
}

export function parseOptions(search) {
  const params = new URLSearchParams(search);
  const embed = params.get('embed') ?? 'false';
  const sizing = params.get('sizing') ?? 'weight';
  const direction = params.get('direction') ?? 'down';
  if (!['true', 'false'].includes(embed)) throw new Error('embed must be true or false.');
  if (!['weight', 'leaves'].includes(sizing)) throw new Error('sizing must be weight or leaves.');
  if (!['down', 'right'].includes(direction)) throw new Error('direction must be down or right.');
  return { data: params.get('data'), theme: params.get('theme'), embed: embed === 'true', sizing, direction };
}

export function resolveURL(value, base) {
  if (typeof value !== 'string' || !value.trim()) throw new Error('Enter a JSON URL.');
  let url;
  try { url = new URL(value, base); }
  catch { throw new Error('Invalid JSON URL.'); }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('URL loading requires an HTTP(S) JSON URL. For local files, drop a data file or paste JSON. Hold Shift while dropping a theme.');
  }
  if (url.username || url.password) throw new Error('JSON URLs must not contain credentials.');
  return url;
}

export async function readURL(value, base = location.href, { signal } = {}) {
  const url = resolveURL(value, base);
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(abort, 15000);
  try {
    const response = await fetch(url, { signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    if (Number(response.headers.get('content-length')) > LIMITS.bytes) throw new Error('Response exceeds 10 MiB.');
    const reader = response.body.getReader();
    const chunks = [];
    let bytes = 0;
    while (true) {
      const { value: chunk, done } = await reader.read();
      if (done) break;
      bytes += chunk.byteLength;
      if (bytes > LIMITS.bytes) { await reader.cancel(); throw new Error('Response exceeds 10 MiB.'); }
      chunks.push(chunk);
    }
    const buffer = new Uint8Array(bytes);
    let offset = 0;
    for (const chunk of chunks) { buffer.set(chunk, offset); offset += chunk.length; }
    return parseJSON(new TextDecoder().decode(buffer), 'URL response');
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('URL loading was cancelled or timed out after 15 seconds.');
    throw new Error(`Could not load JSON (${error.message}). Check the URL and server CORS permissions. For file:// pages, drop a data file or paste JSON.`);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
