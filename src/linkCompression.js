// Compressed share links: the share object as JSON, deflated with the
// browser's built-in CompressionStream and written as base64url in #z=.
// Browsers without CompressionStream (Safari before 16.4) fall back to
// the uncompressed forms.
//
const FORMAT = "deflate-raw";

export const canCompress = function () {
  return (
    typeof CompressionStream !== "undefined" &&
    typeof DecompressionStream !== "undefined"
  );
};

const readAll = async function (readable) {
  const reader = readable.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.length;
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  chunks.forEach((chunk) => {
    bytes.set(chunk, offset);
    offset += chunk.length;
  });
  return bytes;
};

// A failure (e.g. damaged input) surfaces through readAll; the writer's
// promises reject with the same error, so they are caught here rather
// than left as unhandled rejections.
//
const ignore = function () {};

const pipeBytes = async function (bytes, stream) {
  const writer = stream.writable.getWriter();
  writer.write(bytes).catch(ignore);
  writer.close().catch(ignore);
  return readAll(stream.readable);
};

// base64url: "+" and "/" become "-" and "_", padding is dropped, so the
// value needs no escaping in a URL
//
const toBase64Url = function (bytes) {
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
};

const fromBase64Url = function (text) {
  const base64 = text.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
};

export const compressText = async function (text) {
  const bytes = new TextEncoder().encode(text);
  return toBase64Url(await pipeBytes(bytes, new CompressionStream(FORMAT)));
};

export const decompressText = async function (encoded) {
  const bytes = fromBase64Url(encoded);
  const inflated = await pipeBytes(bytes, new DecompressionStream(FORMAT));
  return new TextDecoder().decode(inflated);
};

// Called before the app renders: turns #z= into JSON text, so the rest
// of the link handling can stay synchronous. Returns null when the
// address has no #z=.
//
export const readCompressedHash = async function (hash) {
  const value = new URLSearchParams(hash.replace(/^#/, "")).get("z");
  if (value === null) return null;
  if (!canCompress()) {
    return { error: "This browser can't open compressed links (#z=)" };
  }
  try {
    return { json: await decompressText(value) };
  } catch {
    return { error: "The z= value is damaged or incomplete" };
  }
};
