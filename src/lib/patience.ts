/** Waits this long for something that may never answer, then goes on without it. */
export function withPatience<T>(work: Promise<T>, ms: number, instead: () => T | Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  const enough = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(instead()), ms)
  })
  return Promise.race([work, enough]).finally(() => clearTimeout(timer))
}
