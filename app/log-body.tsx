import { useLocalSearchParams } from 'expo-router';
import { QuickLog, type QuickLogTab } from '@/src/components/QuickLog';

/** Quick log sheet, opened on Weight (or the tab in ?tab=). */
export default function LogBody() {
  const { tab } = useLocalSearchParams<{ tab?: QuickLogTab }>();
  return <QuickLog initial={tab === 'measurements' || tab === 'steps' ? tab : 'weight'} />;
}
