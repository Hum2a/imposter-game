import type { FullConfig, Reporter, Suite, TestCase } from '@playwright/test/reporter'

/** Says out loud when a test needed a second try, so nobody learns to ignore it. See docs/CI.md. */
export default class FlakyReporter implements Reporter {
  private root?: Suite

  onBegin(_config: FullConfig, suite: Suite) {
    this.root = suite
  }

  onEnd() {
    const shaky: TestCase[] = this.root?.allTests().filter((test) => test.outcome() === 'flaky') ?? []
    for (const test of shaky) {
      const file = test.location.file.replaceAll('\\', '/').replace(/^.*\/e2e\//, 'e2e/')
      console.log(`::warning file=${file},line=${test.location.line},title=Flaky test::"${test.title}" passed only on a second try. Fix it, or tag it @flaky with a ticket (docs/CI.md).`)
    }
  }
}
