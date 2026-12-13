// What the commercial humanizers actually do, as far as it is documented, and
// which parts a rule engine can copy without damaging the text.
//
// Sources:
// - DAMAGE (Masrour, Emi & Spero, GenAIDetect 2025) audited 19 humanizers:
//   https://aclanthology.org/2025.genaidetect-1.9.pdf
//   Findings: good tools rewrite whole sentences, add or delete redundant
//   sentences, and re-check with a detector. Bad ones leave typos, nonsense and
//   distorted meaning. At 5% false positives, GPTZero's true-positive rate fell
//   from 99.73% to 60.04% on humanized text.
// - Undetectable AI documents a detect -> rewrite flagged parts -> recheck loop:
//   https://help.undetectable.ai/en/article/humanization-api-v2-p28b2n
// - Phrasly documents detector feedback in training:
//   https://phrasly.ai/technology
// - ModernOps/humaniser strips zero-width characters and does template rewrites:
//   https://github.com/ModernOps888/humaniser
// - Paraphrase attacks: full-text paraphrase cut mean detector AUROC from 0.96
//   to 0.60 (https://www.sciencedirect.com/science/article/pii/S2667305326000840).
//
// What is copied here: (1) invisible-character and spacing hygiene, (2) removal
// of a sentence that only repeats the one before it, (3) the loop the app already
// runs (repair, then re-score). What is NOT copied: typos, invented citations,
// zero-width padding, and synonym-only swapping. Those either break the text or
// do not survive a re-check.

// ==================== TEXT HYGIENE ====================

/**
 * Characters that some generators and copy-paste paths leave behind. They are
 * invisible to a reader, they break search and spell-check, and a detector
 * treats a padded word as a different token. Strip them, and normalise the
 * spacing a paste can damage.
 */
export function cleanInvisible(text: string): string {
  return text
    // Zero-width space, joiner, non-joiner, word joiner, BOM, soft hyphen.
    .replace(/[\u200B-\u200F\u2060\uFEFF\u00AD]/g, '')
    // Directional marks.
    .replace(/[\u202A-\u202E\u2066-\u2069]/g, '')
    // Non-breaking and odd spaces -> plain space.
    .replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, ' ')
    // Spacing damage from a paste.
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+([,.;:!?])/g, '$1')
    .replace(/([,;:])(?=[^\s\d])/g, '$1 ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// ==================== REDUNDANCY ====================

const STOP = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'if', 'of', 'to', 'in', 'on', 'at', 'for', 'with', 'by',
  'as', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'it', 'its', 'this', 'that', 'these',
  'those', 'he', 'she', 'they', 'we', 'you', 'i', 'his', 'her', 'their', 'our', 'your', 'my',
  'not', 'no', 'so', 'than', 'then', 'there', 'here', 'from', 'into', 'about', 'can', 'could',
  'will', 'would', 'may', 'might', 'must', 'have', 'has', 'had', 'do', 'does', 'did',
]);

function contentWords(sentence: string): Set<string> {
  return new Set(
    sentence
      .toLowerCase()
      .match(/[a-z']+/g)
      ?.filter(w => w.length > 2 && !STOP.has(w)) ?? [],
  );
}

/**
 * Drop a sentence when it says nothing new. "The tools are useful. These tools
 * are useful." is one sentence in two shapes, and it is one of the strongest
 * length-and-repetition signals a rewrite leaves behind. A sentence is only
 * removed when at least 80% of its content words already appeared in the
 * previous sentence AND it adds no number, name or quote.
 */
export function dropRedundantSentences(text: string): string {
  return text
    .split(/\n\s*\n/)
    .map(paragraph => {
      const sentences = paragraph.split(/(?<=[.!?])\s+/).filter(Boolean);
      const kept: string[] = [];
      for (const sentence of sentences) {
        const prev = kept[kept.length - 1];
        if (prev) {
          const a = contentWords(prev);
          const b = contentWords(sentence);
          if (b.size > 0) {
            let shared = 0;
            for (const w of b) if (a.has(w)) shared += 1;
            const overlap = shared / b.size;
            const hasFact = /\d|[A-Z][a-z]/.test(sentence.replace(/^[A-Z]/, ''));
            if (overlap >= 0.8 && !hasFact) continue;
          }
        }
        kept.push(sentence);
      }
      return kept.join(' ');
    })
    .join('\n\n');
}

// ==================== TARGETED REWRITE ====================

/**
 * The flagged-sentence rule, as the products describe it: only the sentences a
 * detector marks are worth another pass, and a rewrite that fails the re-check
 * must not be used. This helper picks the sentences to send back.
 */
export interface SentenceScore {
  text: string;
  score: number;
}

export function sentencesToRewrite(scored: SentenceScore[], minimum = 70): string[] {
  return scored
    .filter(s => s.score < minimum && s.text.split(/\s+/).length >= 4)
    .map(s => s.text);
}
