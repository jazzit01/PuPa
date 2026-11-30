import React from 'react';
import { ScrollView, type ScrollViewProps, View } from 'react-native';
import { FeedViewport, useFeedViewport } from './FeedViewport';

export default function FeedScrollView(props: ScrollViewProps) {
  const { viewport, subscribe, measure } = useFeedViewport();
  return <FeedViewport.Provider value={subscribe}>
    <View ref={viewport} collapsable={false} style={{ flex: 1 }} onLayout={measure}>
      <ScrollView {...props} onScroll={measure} onContentSizeChange={measure} scrollEventThrottle={16} />
    </View>
  </FeedViewport.Provider>;
}
