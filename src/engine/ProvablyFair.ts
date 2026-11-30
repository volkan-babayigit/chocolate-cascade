export async function sha256(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);

  return Array.from(new Uint8Array(hashBuffer))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function createRoundHash(
  serverSeed: string,
  clientSeed: string,
  nonce: number
): Promise<string> {
  return sha256(`${serverSeed}:${clientSeed}:${nonce}`);
}