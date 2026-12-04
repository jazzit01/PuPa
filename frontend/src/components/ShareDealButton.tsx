import { Linking } from 'react-native';
import { useToast } from '../context/ToastContext';
import { Button } from '../design/primitives';

type Props = { deal: { id: number; title: string; discount_label: string } };

export default function ShareDealButton({ deal }: Props) {
  const toast = useToast();
  const share = async () => {
    const message = `${deal.title} · ${deal.discount_label}\nClaim your pass on WSON: https://wson.app/deals/${deal.id}`;
    try {
      await Linking.openURL(`https://wa.me/?text=${encodeURIComponent(message)}`);
    } catch {
      toast('could not share');
    }
  };
  return <Button title="Share to WhatsApp" secondary onPress={() => void share()} />;
}
