/**
 * The hire-to-pay proof video (decision 213, item 6): at the top of the
 * home page's Proof section and as the intro on /demo, lazy-loaded, never in
 * the hero. No video exists yet, so `PROOF_VIDEO.src` is null and the slot
 * renders nothing. Setting the two values below (the file and its poster) turns it on everywhere.
 */
export const PROOF_VIDEO: { src: string | null; poster: string | null; heading: string } = {
  src: null,
  poster: null,
  heading: 'Watch the 3-minute walk',
}

/** Pax, 2026-12-13: a video with no poster draws an empty frame, so the slot needs both or is absent. */
export function ProofVideo({ src = PROOF_VIDEO.src, poster = PROOF_VIDEO.poster }: { src?: string | null; poster?: string | null } = {}) {
  if (!src || !poster) return null
  return (
    <figure data-proof-video="" className="mb-8">
      <figcaption className="mb-3 text-[15px] font-semibold text-etyme-ink">{PROOF_VIDEO.heading}</figcaption>
      <video src={src} poster={poster} controls preload="none" playsInline className="aspect-video w-full rounded-2xl border border-etyme-rule bg-etyme-sunk" />
    </figure>
  )
}
