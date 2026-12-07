import { CalculatorScreen } from '@/features/calculator/CalculatorScreen';
import { useHasUnread } from '@/features/sync/useUnread';

export default function Home() {
  return <CalculatorScreen memory={useHasUnread()} />;
}
