import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useUnreadMessages } from '@/features/chat/useChat';
import { useSync } from '@/features/sync/SyncProvider';
import { useOpenSpace } from '@/features/vault/session';
import { useTheme } from '@/shared/theme';
import type { IconName } from '@/shared/ui';
import { SpaceHeader } from './SpaceHeader';

type TabSpec = { name: string; title: string; icon: IconName };

export const SPACE_TABS: TabSpec[] = [
  { name: 'chat', title: 'Chat', icon: 'chatbubbles-outline' },
  { name: 'gallery', title: 'Gallery', icon: 'images-outline' },
  { name: 'notes', title: 'Notes', icon: 'document-text-outline' },
  { name: 'files', title: 'Files', icon: 'folder-outline' },
];

export function SpaceTabs() {
  const space = useOpenSpace();
  const t = useTheme();
  const { readSeq, members } = useSync();
  const unread = useUnreadMessages(readSeq);
  const badges: Record<string, number | undefined> = { chat: members.length && unread ? unread : undefined };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }} edges={['top', 'left', 'right']}>
      <StatusBar style="auto" />
      <SpaceHeader />
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: space.meta.accent,
          tabBarInactiveTintColor: t.mut,
          tabBarStyle: { backgroundColor: t.bg, borderTopColor: t.line },
          sceneStyle: { backgroundColor: t.bg },
        }}
      >
        <Tabs.Screen name="index" options={{ href: null }} />
        {SPACE_TABS.map((tab) => (
          <Tabs.Screen
            key={tab.name}
            name={tab.name}
            options={{
              title: tab.title,
              tabBarBadge: badges[tab.name],
              tabBarBadgeStyle: { backgroundColor: space.meta.accent },
              tabBarIcon: ({ color, size }) => <Ionicons name={tab.icon} color={String(color)} size={size} />,
            }}
          />
        ))}
      </Tabs>
    </SafeAreaView>
  );
}
