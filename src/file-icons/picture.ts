// Apart from reading packs, because every GitHub page loads this.

/** The picture as the browser loads it: as an image, in which scripts do not run and nothing else is loaded. */
export function pictureUrl(picture: string): string {
  return /^data:image\/png;base64,[\w+/=]*$/.test(picture) ? picture : `data:image/svg+xml,${encodeURIComponent(picture)}`;
}

export function toBase64(bytes: Uint8Array): string {
  let text = "";
  // In parts, because a function only takes so many arguments.
  for (let start = 0; start < bytes.length; start += 0x8000) {
    text += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
  }
  return btoa(text);
}
