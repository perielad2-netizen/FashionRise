import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/services/auth/AuthProvider'
import {
  fetchStarsWallet,
  type StarsWallet,
} from '@/services/starsShopApi'

/** Defaults match backend AI_STARS_*_COST env used in production. */
export const DEFAULT_AI_STAR_COSTS: AiStarCosts = Object.freeze({
  magic: 10,
  croquis: 10,
  pdf: 50,
  fabric: 5,
  try_on_person: 20,
  fitting_room: 10,
})

export type AiStarCosts = {
  magic: number
  croquis: number
  pdf: number
  fabric: number
  try_on_person: number
  fitting_room: number
}

/**
 * Live Stars balance from auth, plus feature costs from `/auth/stars`
 * (falls back to known production defaults while loading).
 */
export function useAiStarsWallet() {
  const { user, refreshUser, applyWalletSnapshot } = useAuth()
  const unlimited = Boolean(user?.ai_stars_unlimited)
  const balance = unlimited ? null : Number(user?.ai_stars ?? 0)
  const [costs, setCosts] = useState<AiStarCosts>({ ...DEFAULT_AI_STAR_COSTS })
  const [loaded, setLoaded] = useState(false)

  const reload = useCallback(async () => {
    try {
      const wallet: StarsWallet = await fetchStarsWallet()
      setCosts({
        magic: wallet.ai_stars_costs?.magic ?? DEFAULT_AI_STAR_COSTS.magic,
        croquis: wallet.ai_stars_costs?.croquis ?? DEFAULT_AI_STAR_COSTS.croquis,
        pdf: wallet.ai_stars_costs?.pdf ?? DEFAULT_AI_STAR_COSTS.pdf,
        fabric: wallet.ai_stars_costs?.fabric ?? DEFAULT_AI_STAR_COSTS.fabric,
        try_on_person:
          wallet.ai_stars_costs?.try_on_person ?? DEFAULT_AI_STAR_COSTS.try_on_person,
        fitting_room:
          wallet.ai_stars_costs?.fitting_room ?? DEFAULT_AI_STAR_COSTS.fitting_room,
      })
      void refreshUser()
    } catch {
      /* keep defaults — spend confirm still shows a cost */
    } finally {
      setLoaded(true)
    }
  }, [refreshUser])

  useEffect(() => {
    void reload()
  }, [reload])

  return {
    userId: user?.id ?? null,
    balance,
    unlimited,
    costs,
    loaded,
    reload,
    refreshUser,
    applyWalletSnapshot,
  }
}
