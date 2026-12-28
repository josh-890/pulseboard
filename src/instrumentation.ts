// Runs once per server start (Next.js instrumentation). Node-only code is imported conditionally.
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startStagingRefreshScheduler } = await import('./lib/staging-refresh-scheduler')
    startStagingRefreshScheduler()
  }
}
