/** The part of Durable Object storage this needs. */
type AlarmStorage = {
  get<T>(key: string): Promise<T | undefined>
  put(key: string, value: unknown): Promise<void>
  setAlarm(at: number): Promise<void>
  deleteAlarm(): Promise<void>
}

const STORAGE_WAKEUPS = 'imposter:wakeups:v1'

/**
 * Long waits that must not keep a table awake: a pending `setTimeout` does, and an open table costs money.
 * A room has one alarm, set for whichever wait ends first. Waits are kept by name, because the room forgets everything else while asleep.
 */
export class Wakeups {
  private times = new Map<string, number>()
  private readonly storage: AlarmStorage

  constructor(storage: AlarmStorage) {
    this.storage = storage
  }

  async load(): Promise<void> {
    this.times = new Map(await this.storage.get<[string, number][]>(STORAGE_WAKEUPS))
  }

  has(name: string): boolean {
    return this.times.has(name)
  }

  /** `slack`: how much later than planned is not worth a write. */
  set(name: string, at: number, slack = 0): void {
    const planned = this.times.get(name)
    if (planned !== undefined && at >= planned && at - planned <= slack) return
    this.times.set(name, at)
    this.save()
  }

  clear(name: string): void {
    if (this.times.delete(name)) this.save()
  }

  /** For a room about to delete everything, the alarm included. */
  reset(): void {
    this.times.clear()
  }

  /** The waits that are over. Each is told once. */
  due(now: number): string[] {
    const over = [...this.times].filter(([, at]) => at <= now).map(([name]) => name)
    for (const name of over) this.times.delete(name)
    this.save()
    return over
  }

  private save(): void {
    const next = Math.min(...this.times.values())
    Promise.all([
      this.storage.put(STORAGE_WAKEUPS, [...this.times]),
      Number.isFinite(next) ? this.storage.setAlarm(next) : this.storage.deleteAlarm(),
    ]).catch(() => {
      /* storage failures should not crash the room */
    })
  }
}
