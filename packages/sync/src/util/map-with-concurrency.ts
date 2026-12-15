export async function mapWithConcurrency<T, R>(
  values: readonly T[],
  concurrency: number,
  map: (value: T) => Promise<R>,
): Promise<R[]> {
  if (!Array.isArray(values)) {
    throw new TypeError("values must be an array");
  }
  if (!Number.isInteger(concurrency) || concurrency < 1) {
    throw new RangeError("concurrency must be a positive integer");
  }

  const itemCount = values.length;
  const results = new Array<R>(itemCount);
  let nextIndex = 0;
  const worker = async () => {
    while (nextIndex < itemCount) {
      const index = nextIndex++;
      results[index] = await map(values[index] as T);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(concurrency, itemCount) }, worker),
  );
  return results;
}
