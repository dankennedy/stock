import type { ProviderId } from '#shared/types'
import { coingeckoProvider } from './coingecko'
import type { PriceProvider } from './types'
import { yahooProvider } from './yahoo'

const PROVIDERS: Record<ProviderId, PriceProvider> = {
  yahoo: yahooProvider,
  coingecko: coingeckoProvider,
}

export function getProvider(id: ProviderId): PriceProvider {
  const provider = PROVIDERS[id]
  if (!provider) throw new Error(`Unknown price provider: ${id}`)
  return provider
}

export { ProviderError } from './types'
export type { FetchOptions, PriceProvider } from './types'
