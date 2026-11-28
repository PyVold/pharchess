/* Serve the original WASM as a stream assembled from deployable asset sizes. */
const assets = new URL('./full-19.0.1/', self.location.href);
importScripts(new URL('parts.js', assets).href);

const fetchAsset = self.fetch.bind(self);
const wasmUrl = new URL('./stockfish-full-worker.wasm', self.location.href).href;
self.fetch = (resource, options) => {
  if (resource !== wasmUrl) return fetchAsset(resource, options);

  let part = 0;
  let reader;
  const compressed = new ReadableStream({
    async pull(controller) {
      while (true) {
        if (!reader) {
          if (part === stockfishParts.length) {
            controller.close();
            return;
          }
          const response = await fetchAsset(new URL(stockfishParts[part++], assets));
          if (!response.ok || !response.body) throw new Error('Stockfish asset unavailable');
          reader = response.body.getReader();
        }
        const {done, value} = await reader.read();
        if (!done) {
          controller.enqueue(value);
          return;
        }
        reader.releaseLock();
        reader = undefined;
      }
    },
    cancel(reason) {
      return reader?.cancel(reason);
    },
  });

  return Promise.resolve(new Response(compressed.pipeThrough(new DecompressionStream('gzip')), {
    headers: {'Content-Type': 'application/wasm'},
  }));
};

importScripts(new URL('stockfish-19-single.js', assets).href);
