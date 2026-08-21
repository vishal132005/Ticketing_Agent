/**
 * Concurrency utility for processing arrays of items with a limit.
 */

export async function mapConcurrent<T, R>(
    items: T[],
    limit: number,
    mapper: (item: T, index: number) => Promise<R>
): Promise<R[]> {
    const results: R[] = new Array(items.length)
    let currentIndex = 0

    const worker = async () => {
        while (currentIndex < items.length) {
            const index = currentIndex++
            const item = items[index]
            try {
                results[index] = await mapper(item, index)
            } catch (err) {
                // If the mapper itself throws (which it shouldn't for allSettled flows),
                // we reject the whole promise like Promise.all
                throw err
            }
        }
    }

    const workers = Array.from({ length: Math.min(limit, items.length) }, () => worker())
    await Promise.all(workers)

    return results
}
