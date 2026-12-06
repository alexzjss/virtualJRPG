// Som simples: toca /audio/<nome>.mp3 (ex.: 'fx/hit' → /audio/fx/hit.mp3).
// Falhas — arquivo ausente ou autoplay bloqueado — são ignoradas em silêncio.
export function tocarSom(nome: string, opts?: { volume?: number; laco?: boolean }): void {
  try {
    const audio = new Audio(`/audio/${nome}.mp3`);
    if (opts?.volume !== undefined) audio.volume = opts.volume;
    audio.loop = opts?.laco ?? false;
    void audio.play().catch(() => {});
  } catch {
    /* sem som, segue o jogo */
  }
}
