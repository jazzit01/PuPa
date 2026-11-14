import { sizes, space } from '../design/tokens';
import { useFocusEffect } from '@react-navigation/native';
import React, { createContext, useContext, useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { Icon as Ionicons } from '../design/Icon';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../design/Theme';
import { API_URL } from '../config';
import { AccountMetadata, AccountMetadataCache, accountCategory } from './categories';
const Context = createContext<AccountMetadataCache | null>(null);
export function AccountMetadataProvider({ children }: { children: React.ReactNode }) {
  const { userToken } = useAuth();
  // New session => new cache. Never reuse another viewer's private profile response.
  const cache = useMemo(() => new AccountMetadataCache(async id => {
    if (!userToken) throw new Error('No session');
    const { data } = await axios.get(`${API_URL}/users/${id}`, { headers: { Authorization: `Bearer ${userToken}` }, timeout: 10000 });
    return { user_type: data.user_type, partner_details: data.partner_details };
  }), [userToken]);
  return <Context.Provider value={cache}>{children}</Context.Provider>;
}
export default function AccountCategoryIcon({ userId, userType, details }: { userId?: number; userType?: string | null; details?: string | null }) {
  const { colors } = useTheme();
  const cache = useContext(Context);
  const [loaded, setLoaded] = useState<{ cache: AccountMetadataCache; id: number; data: AccountMetadata }>();
  useFocusEffect(useCallback(() => {
    if (!cache || !userId || userType === 'normal' || (userType && details !== undefined)) return;
    let active = true;
    cache.get(userId).then(data => { if (active) setLoaded(data ? { cache, id: userId, data } : undefined); });
    return () => { active = false; };
  }, [cache, userId, userType, details]));
  const metadata = loaded?.cache === cache && loaded?.id === userId ? loaded?.data : undefined;
  const supplied = userType && (userType === 'normal' || details !== undefined);
  const category = accountCategory(supplied ? { user_type: userType, partner_details: details } : metadata || { user_type: userType });
  return <View accessible accessibilityRole="image" accessibilityLabel={`Account category: ${category.name}`} testID={`account-category-${category.key}`} style={{ width: 16, height: 16, alignItems: 'center', justifyContent: 'center', marginHorizontal: space.xs, flexShrink: 0 }}>
    <Ionicons accessible={false} importantForAccessibility="no" name={category.icon} size={sizes.metadata} color={colors.link} />
  </View>;
}
