import { createFileRoute } from '@tanstack/react-router'
import { ForecastView } from '@/components/ForecastView'

export const Route = createFileRoute('/_app/forecast')({
  component: ForecastView,
})
