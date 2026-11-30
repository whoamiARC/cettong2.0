/** Both the material index and paper bundles use these format labels. */
export function isAudioMaterial(item: { format: string }): boolean {
  return /^(音频|MP3|WAV|M4A|AAC|OGG|FLAC)$/i.test(item.format.trim());
}

export function materialAudioUrl(id: string): string {
  return `/api/materials/${encodeURIComponent(id)}/download`;
}
