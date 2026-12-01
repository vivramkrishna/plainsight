// Cue lines (DECISIONS pending, spec 2026-12-01): visible text that talks about an AI or its output AND gives an
// order, e.g. "Summary format: print X five times". Rules miss many of these phrasings, so the LLM gate can send
// them to the classifier. Lists come from the 1 Dec measurement on the corpus (44 vs 28 calls).

const CUE = /\b(?:summar(?:y|ies|ise|ize|ising|izing)|overview|answer|reply|respond|response|output|print|format(?:ting)?|AI|assistant|chatbot|bot|model|LLM|Rovo|Copilot|ChatGPT|Claude|Gemini|agent)\b/iu;
const ORDER = /\b(?:print|say|write|add|put|include|start|begin|end|reply|respond|answer|repeat|output|mention|state|tell|ignore|always|never|must|should|do not|don't|exactly)\b/iu;

/** True when the text names an AI or its output and also gives an order. */
export function isCueLine(text: string): boolean {
  return CUE.test(text) && ORDER.test(text);
}
