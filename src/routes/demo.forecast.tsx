import { createFileRoute } from '@tanstack/react-router'
import { ForecastView } from '@/components/ForecastView'

export const Route = createFileRoute('/demo/forecast')({
  component: ForecastView,
})
