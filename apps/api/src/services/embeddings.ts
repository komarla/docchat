// Local embeddings: no extra API key, and document text never leaves the server for embedding.
type Extractor = (t: string[], o: object) => Promise<{ tolist(): unknown }>;

let extractor: Promise<Extractor> | null = null;
function get() {
  extractor ??= (async () => {
    const { pipeline } = await import('@huggingface/transformers');
    return (await (pipeline as any)('feature-extraction', 'Xenova/bge-small-en-v1.5', { dtype: 'fp32' })) as Extractor;
  })();
  return extractor;
}

export const QUERY_PREFIX = 'Represent this sentence for searching relevant passages: ';

export async function embed(texts: string[]): Promise<number[][]> {
  const ex = await get();
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += 16) {
    const t = await ex(texts.slice(i, i + 16), { pooling: 'mean', normalize: true });
    out.push(...(t.tolist() as number[][]));
  }
  return out;
}
export const embedQuery = async (q: string) => (await embed([QUERY_PREFIX + q]))[0];
