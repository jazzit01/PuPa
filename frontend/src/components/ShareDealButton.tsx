import { Linking, View } from 'react-native';
import { useToast } from '../context/ToastContext';
import { useNavigation } from '@react-navigation/native';
import { space } from '../design/tokens';
import { Button } from '../design/primitives';

type Props = { deal: { id: number; title: string; discount_label: string } };

export default function ShareDealButton({ deal }: Props) {
  const toast = useToast();
  const navigation = useNavigation<any>();
  const share = async () => {
    const message = `${deal.title} · ${deal.discount_label}\nClaim your pass on WSON: https://wson.app/deals/${deal.id}`;
    try {
      await Linking.openURL(`https://wa.me/?text=${encodeURIComponent(message)}`);
    } catch {
      toast('could not share');
    }
  };
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
    <Button title="Share to WhatsApp" secondary onPress={() => void share()} />
    <Button title="Share via Ping" secondary onPress={() => navigation.navigate('Inbox', { sharePing: { shared_deal_id: deal.id } })} />
  </View>;
}
