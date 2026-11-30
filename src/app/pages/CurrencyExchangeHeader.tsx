// The Currency & Exchange Rates page's header: one title over CoA line tabs
// (Currency Library | Exchange Rates). Drawn by whichever tab is open so it can
// supply its own actions; see CurrencyExchangePage.
//
// How it works (30 Nov 2026) is built as Chart of Accounts builds its chart
// page's: the "i" button is the header's last secondary action, the first
// button before the primary one (Eli, CoA design review, 8 Oct 2026), and it
// opens the Reading Room over the page. One guide for both tabs, opening on
// the open tab's first heading (pages/currency/howItWorks.tsx).
import { useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { Coins } from 'lucide-react'
import { PageHeader } from '../coa/components/PageHeader'
import { HowItWorksButton } from '../coa/components/ui'
import { ReadingRoom } from '../coa/components/ReadingRoom'
import { todayIso } from '../coa/lib/utils'
import { useCurrencies } from '../context/CurrencyContext'
import { useExchangeRates } from '../context/ExchangeRateContext'
import { corporateRateInEffect, settleStandardRate } from '../data/exchangeRates'
import { GUIDE_OPENS_AT, currencyExchangeGuide } from './currency/howItWorks'

export const CX_TITLE = 'Currency & Exchange Rates'
export const CX_PATHS = { currencies: '/accounting/currencies', rates: '/accounting/exchange-rates' } as const
export type CxTab = keyof typeof CX_PATHS

const CX_TABS = [
  { id: 'currencies', label: 'Currency Library' },
  { id: 'rates', label: 'Exchange Rates' },
]

export function CurrencyExchangeHeader({ tab, secondaryActions, primaryAction }: {
  tab: CxTab
  secondaryActions?: ReactNode
  primaryAction?: ReactNode
}) {
  const navigate = useNavigate()
  const [guideOpen, setGuideOpen] = useState(false)
  return (
    <>
      <PageHeader
        icon={<Coins size={16} />}
        title={CX_TITLE}
        subtitle="Manage the currencies available across your system and the exchange rates used to convert between them."
        tabs={CX_TABS}
        activeTab={tab}
        onTabChange={id => navigate(CX_PATHS[id as CxTab])}
        secondaryActions={<>
          {secondaryActions}
          <HowItWorksButton place="page" open={guideOpen} onClick={() => setGuideOpen(o => !o)} />
        </>}
        primaryAction={primaryAction}
      />
      {guideOpen && createPortal(
        <div className="fixed inset-0 z-50">
          <CurrencyExchangeGuide openAt={GUIDE_OPENS_AT[tab]} onClose={() => setGuideOpen(false)} />
        </div>,
        document.body,
      )}
    </>
  )
}

/* The guide, with its worked examples read off today's USD rates. Mounted only
   while open, so the page doesn't keep it in step with the rates otherwise. */
function CurrencyExchangeGuide({ openAt, onClose }: { openAt: string; onClose: () => void }) {
  const { currencies } = useCurrencies()
  const { midMarketRates, standardRates } = useExchangeRates()
  const config = useMemo(() => {
    const corp = corporateRateInEffect('USD', standardRates, todayIso())
    return currencyExchangeGuide({
      currencyCount: currencies.length,
      usdMid: midMarketRates.find(r => r.sourceCurrency === 'USD')?.rate ?? 0,
      usdCorporate: corp ? settleStandardRate(corp, todayIso()).standardRate : null,
    })
  }, [currencies.length, midMarketRates, standardRates])
  return <ReadingRoom open onClose={onClose} config={config} openAt={openAt} />
}
