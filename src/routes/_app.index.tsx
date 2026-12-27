import { createFileRoute } from '@tanstack/react-router'
import { LedgerView } from '@/components/LedgerView'

export const Route = createFileRoute('/_app/')({
  component: LedgerView,
})
